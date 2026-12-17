import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import { decodeCsv, parseStudents } from '../components/courses/studentCsv';
import CourseDetailPage from '../pages/instructor/CourseDetail';
import CourseListPage from '../pages/instructor/CourseList';
import { coursesService, type CourseDetail, type CourseSession, type EnrolledStudent } from '../services/courses';
import { labService, type Lab } from '../services/lab';
import { labImageService, type LabImage } from '../services/labImage';

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { name: 'Dr. K' } }) }));

describe('student csv', () => {
  it('finds the columns from the header, joins first and last name, reports file rows', () => {
    const csv = parseStudents('﻿No,Student ID,First name,Last name,Major,Email\r\n1,6609610100,Anan,K.,CS,anan@dome.tu.ac.th\r\n\r\n2,,Nobody,X,CS,\r\n');
    expect(csv).toEqual({ students: [{ studentId: '6609610100', name: 'Anan K.', email: 'anan@dome.tu.ac.th' }], lines: [2], skipped: [4] });
  });
  it('works without a header, with semicolons, quotes and line breaks in a cell', () => {
    const csv = parseStudents('6609610100;"K., ""Nan""\nAnan";a@tu.ac.th\n6609610137;Busaba;b@tu.ac.th');
    expect(csv.students.map((s) => s.name)).toEqual(['K., "Nan"\nAnan', 'Busaba']);
    expect(csv.lines).toEqual([1, 3]);
  });
  it('reads a Thai file saved by Excel', () => {
    // "กข" ใน windows-874
    expect(decodeCsv(new Uint8Array([0xa1, 0xa2]).buffer)).toBe('กข');
    expect(decodeCsv(new TextEncoder().encode('กข').buffer as ArrayBuffer)).toBe('กข');
  });
});

describe('pages', () => {
  const HOUR = 3_600_000;
  const session = (id: string, start: number, o: Partial<CourseSession> = {}): CourseSession => ({
    id, startsAt: new Date(Date.now() + start * HOUR).toISOString(), endsAt: new Date(Date.now() + (start + 2) * HOUR).toISOString(),
    labId: 'l1', labTitle: id, labImageId: 'i1', room: null, online: true, ...o,
  });
  const COURSE: CourseDetail = { id: 'c1', code: 'CS261', name: 'Software', lecturerName: 'Dr. K', semester: '2/2026', imageUrl: null, backgroundKey: null, iconKey: null, announcementIds: null, announcements: [] };
  const people = [
    { id: 'u1', name: 'Anan', studentId: '6609610100', email: 'a@x', roleInCourse: 'student', lastLab: 'SQL', signedIn: true },
    { id: 'u2', name: 'Darin', studentId: '6609610211', email: 'd@x', roleInCourse: 'student', lastLab: null, signedIn: false },
    { id: 'u3', name: 'Helper', studentId: null, email: 'h@x', roleInCourse: 'ta', lastLab: null, signedIn: true },
  ] as EnrolledStudent[];
  const image = { id: 'i1', repository: 'vlab/se', tag: 'v1', status: 'approved', scanStatus: 'passed', machine: { usdPerHour: 0.12, prelaunchMinutes: 10 } } as LabImage;
  const rows = () => screen.getAllByRole('row').slice(1).map((r) => r.textContent);

  beforeEach(() => {
    vi.spyOn(coursesService, 'getAll').mockResolvedValue([COURSE]);
    vi.spyOn(coursesService, 'getById').mockResolvedValue(COURSE);
    vi.spyOn(coursesService, 'getArchived').mockResolvedValue([]);
    vi.spyOn(coursesService, 'getStudents').mockResolvedValue(people);
    vi.spyOn(coursesService, 'getOverview').mockResolvedValue({
      students: 2, labs: 2, awsCostUsd: 11.371,
      sessions: [session('Old', -50), session('Yesterday', -20), session('Room', 5, { online: false, room: 'LC-123' }), session('Cloud', 30)],
    });
    vi.spyOn(labService, 'getByCourse').mockResolvedValue([{ id: 'l1', title: 'SQL', imageId: 'i1', status: 'published' }, { id: 'l2', title: 'Reading', imageId: null, status: 'draft' }] as Lab[]);
    vi.spyOn(labImageService, 'listByCourse').mockResolvedValue([image]);
    // jsdom ไม่มี <dialog>.showModal
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event('close')); };
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  const open = (path: string) =>
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnMount: false, staleTime: 300_000 } } })}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/instructor/courses" element={<CourseListPage />} />
            <Route path="/instructor/courses/:courseId" element={<CourseDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

  it('list card counts and shows the next class, not a past one', async () => {
    open('/instructor/courses');
    const card = await screen.findByRole('link', { name: /CS261/ });
    await waitFor(() => expect(card.textContent).toMatch(/2students2labs4sessionsNext: .* · LC-123/));
  });

  it('students: status, TA, search', async () => {
    open('/instructor/courses/c1');
    await screen.findByText('Darin');
    expect(rows()).toEqual(['6609610100AnanSQLActiveRemove', '6609610211Darin—Not signed in yetRemove', '—Helper (TA)—ActiveRemove']);
    fireEvent.change(screen.getByLabelText('Search by name or student ID'), { target: { value: '0211' } });
    expect(rows()).toHaveLength(1);
    expect(screen.getByText('$11.37')).toBeTruthy();
  });

  it('add student keeps the dialog open and shows why a row was refused', async () => {
    const add = vi.spyOn(coursesService, 'addStudents').mockResolvedValue({ added: 0, alreadyEnrolled: 0, errors: [{ index: 0, message: 'Add a name' }] });
    open('/instructor/courses/c1');
    fireEvent.click(await screen.findByRole('button', { name: 'Add student' }));
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.change(dialog.getByLabelText('Student ID'), { target: { value: '6609610999' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Add student' }));
    expect((await dialog.findByRole('alert')).textContent).toBe('Add a name');
    expect(add).toHaveBeenCalledWith('c1', [{ studentId: '6609610999', name: '', email: '' }]);
  });

  it('labs: only a passed scan gets the Trivy badge', async () => {
    open('/instructor/courses/c1?tab=labs');
    // lab 1 แถว + image 1 แถว
    expect(await screen.findAllByText('Trivy passed')).toHaveLength(2);
    expect(screen.getByText('No image')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Build a new lab for this course' }).getAttribute('href')).toBe('/instructor/build?course=c1');
  });

  it('images: an unused one can be deleted, a used one warns which lab loses it', async () => {
    vi.mocked(labImageService.listByCourse).mockResolvedValue([image, { ...image, id: 'i2', tag: 'old', scanStatus: 'failed', status: 'pending', sizeMb: 2048 } as LabImage]);
    const remove = vi.spyOn(labImageService, 'remove').mockResolvedValue({ detachedLabs: 0 });
    open('/instructor/courses/c1?tab=labs');
    fireEvent.click(await screen.findByRole('button', { name: 'Delete vlab/se:v1' }));
    expect(screen.getByText(/These labs will have no image and can't start: SQL\./)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('2.0 GB · Not used by any lab')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete vlab/se:old' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete image' }));
    await waitFor(() => expect(remove).toHaveBeenCalledWith('i2'));
  });

  it('sessions: upcoming first, then past; only online costs money', async () => {
    open('/instructor/courses/c1?tab=sessions');
    await screen.findByText('Cloud');
    expect(rows().map((r) => r!.match(/Room|Cloud|Yesterday|Old/)![0])).toEqual(['Room', 'Cloud', 'Yesterday', 'Old']);
    // 2 นักศึกษา (ไม่นับ TA) × 2 ชม. 10 นาที × $0.12
    expect(rows()[0]).toMatch(/LC-123\$0\.00$/);
    expect(rows()[1]).toMatch(/Online\$0\.52$/);
  });

  it('archive goes back to a refreshed list', async () => {
    const archive = vi.spyOn(coursesService, 'archive').mockResolvedValue();
    open('/instructor/courses');
    fireEvent.click(await screen.findByRole('link', { name: /CS261/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Archive' }));
    vi.mocked(coursesService.getAll).mockResolvedValue([]);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Archive' }));
    expect(await screen.findByText(/You have no courses yet/)).toBeTruthy();
    expect(archive).toHaveBeenCalledWith('c1');
  });
});
