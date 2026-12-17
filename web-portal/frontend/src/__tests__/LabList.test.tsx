import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import { formula, onlineCost } from '../components/labs/cost';
import LabListPage from '../pages/instructor/LabList';
import { coursesService, type Courses, type EnrolledStudent } from '../services/courses';
import { labService, type Lab } from '../services/lab';
import { labImageService, type LabImage, type LabMachine } from '../services/labImage';
import { labPreviewService } from '../services/labPreview';

const MACHINE: LabMachine = { instanceType: 't3a.large', region: 'ap-southeast-1', diskGb: 30, usdPerHour: 0.1, prelaunchMinutes: 10 };
const course = (id: string, code: string): Courses => ({ id, code, name: `${code} name`, lecturerName: 'K', imageUrl: null, backgroundKey: null, iconKey: null });
const slot = (online: boolean) => ({ startsAt: '2030-12-17T06:00:00Z', endsAt: '2030-12-17T08:00:00Z', room: online ? null : 'LC-123', online });
const lab = (o: Partial<Lab>): Lab => ({
  id: 'l1', courseId: 'c1', title: 'SQL', orderNo: 1, description: null, docUrl: null, imageId: 'i1', dueAt: null, status: 'published',
  runTarget: 'kubernetes', createdAt: '', updatedAt: null, nextClass: null, ...o,
});
const IMAGE = { id: 'i1', repository: 'vlab/sql', tag: 'v1', status: 'approved', scanFinishedAt: '2026-12-10T00:00:00Z', machine: MACHINE } as LabImage;
const person = (id: string, roleInCourse: 'student' | 'ta') => ({ id, roleInCourse }) as EnrolledStudent;

const LABS: Record<string, Lab[]> = {
  c1: [lab({ id: 'l1', title: 'SQL online', nextClass: slot(true) }), lab({ id: 'l2', title: 'SQL draft', status: 'draft' })],
  c2: [lab({ id: 'l3', courseId: 'c2', title: 'Node room', nextClass: slot(false) })],
};

function open(path = '/instructor/labs') {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/instructor/labs/:labId?" element={<LabListPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  vi.spyOn(coursesService, 'getAll').mockResolvedValue([course('c1', 'CS251'), course('c2', 'CS261')]);
  vi.spyOn(coursesService, 'getStudents').mockResolvedValue([person('a', 'student'), person('b', 'student'), person('t', 'ta')]);
  vi.spyOn(labService, 'getByCourse').mockImplementation((id) => Promise.resolve(LABS[id]));
  vi.spyOn(labImageService, 'listByCourse').mockResolvedValue([IMAGE]);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('cost counts the machines from prelaunch to the end of class', () => {
  expect(onlineCost(MACHINE, 30, 120).total).toBeCloseTo(30 * (130 / 60) * 0.1);
  expect(formula(MACHINE, 30, 120)).toBe('30 students × 2.17 h (2 h class + 10 min prewarm) × $0.1 per hour');
});

describe('list', () => {
  it('groups by course with cost, room and date', async () => {
    open();
    const online = await screen.findByRole('link', { name: /SQL online/ });
    expect(online.textContent).toContain('2 students'); // ไม่นับ TA
    expect(online.textContent).toContain('$0.43');
    expect(online.textContent).toContain('Tue 17 Dec 2030, 13:00–15:00');
    const room = await screen.findByRole('link', { name: /Node room/ });
    expect(room.textContent).toContain('LC-123');
    expect(room.textContent).toContain('$0.00');
    expect(screen.getByRole('link', { name: /SQL draft/ }).textContent).toContain('Not scheduled');
  });

  it('filters by type and course', async () => {
    open();
    await screen.findByRole('link', { name: /Node room/ });
    fireEvent.click(screen.getByRole('button', { name: 'On-site' }));
    expect(screen.queryByRole('link', { name: /SQL/ })).toBeNull();
    fireEvent.change(screen.getByLabelText('Filter by course'), { target: { value: 'c1' } });
    expect(screen.getByText('No labs match this filter.')).toBeTruthy();
  });
});

describe('detail', () => {
  it('recalculates for another class size', async () => {
    open('/instructor/labs/l1');
    fireEvent.change(await screen.findByLabelText('Students'), { target: { value: '60' } });
    expect(screen.getByText('$13.00')).toBeTruthy();
    expect(screen.queryByText('If run online')).toBeNull();
  });

  it('warns before publishing a lab nobody previewed', async () => {
    vi.spyOn(labPreviewService, 'get').mockRejectedValue(new Error('none'));
    const update = vi.spyOn(labService, 'update').mockResolvedValue({} as Lab);
    open('/instructor/labs/l2');
    fireEvent.click(await screen.findByRole('button', { name: 'Publish' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Publish anyway' }));
    await waitFor(() => expect(update).toHaveBeenCalledWith('l2', { status: 'published' }));
  });

  it('asks before deleting, then goes back to the list', async () => {
    const remove = vi.spyOn(labService, 'delete').mockResolvedValue();
    open('/instructor/labs/l1');
    fireEvent.click(await screen.findByRole('button', { name: 'Delete lab' }));
    expect(remove).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete lab' }));
    expect(await screen.findByRole('heading', { name: 'Lab list' })).toBeTruthy();
    expect(remove).toHaveBeenCalledWith('l1');
  });

  it('says so when the lab is not in my courses', async () => {
    open('/instructor/labs/nope');
    expect(await screen.findByText(/not found in your courses/)).toBeTruthy();
  });
});
