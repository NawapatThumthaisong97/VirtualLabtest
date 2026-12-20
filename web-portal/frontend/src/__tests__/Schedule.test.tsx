import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

import { bangkokNow, daySlots, mergeCalendars, shiftMonth } from '../components/schedule/slots';
import SchedulePage from '../pages/instructor/Schedule';
import { bookingService, type BookingItem, type CalendarEventItem, type SchedulerOptions } from '../services/adminDashboard';
import { coursesService, type Courses, type EnrolledStudent } from '../services/courses';
import { labService, type Lab } from '../services/lab';
import { labImageService, type LabImage } from '../services/labImage';

const event = (o: Partial<CalendarEventItem>): CalendarEventItem => ({
  id: 'e1', title: '', date: '2030-03-05', start: '10:00', end: '12:00', room: 'LC-123', courseId: 'c9', courseName: '-', labId: null,
  machines: 1, status: 'scheduled', mode: 'onsite', mine: false, ...o,
});
const NOW = { date: '2030-03-05', time: '09:00' };

describe('slots', () => {
  it('is busy when the room or the course is taken, or the time has passed', () => {
    const free = (events: CalendarEventItem[], room: string | null, date = '2030-03-05') => daySlots(date, events, { courseId: 'c1', room }, NOW).map((s) => s.free);
    expect(free([event({})], 'LC-123')).toEqual([false, false, true, true]);
    expect(free([event({})], 'LC-200')).toEqual([false, true, true, true]);
    expect(free([event({})], null)).toEqual([false, true, true, true]);
    // วิชาเดียวกันชนแม้คนละห้อง / online และคาบยาวกินหลายช่วง
    expect(free([event({ courseId: 'c1', start: '11:00', end: '14:00' })], null)).toEqual([false, false, false, true]);
    expect(free([], null, '2030-03-04')).toEqual([false, false, false, false]);
  });
  it('merges calendars and keeps the detailed copy of my own class', () => {
    const merged = mergeCalendars([[event({})], [event({ mine: true, courseId: 'c2' })], [event({})]]);
    expect(merged).toHaveLength(1);
    expect(merged[0].mine).toBe(true);
  });
  it('months and Thai time', () => {
    expect([shiftMonth('2026-12', 1), shiftMonth('2026-01', -1)]).toEqual(['2027-01', '2025-12']);
    expect(bangkokNow(Date.parse('2026-12-31T18:30:00Z'))).toEqual({ date: '2027-01-01', time: '01:30' });
  });
});

describe('page', () => {
  const COURSE: Courses = { id: 'c1', code: 'SE301', name: 'Software', lecturerName: 'K', imageUrl: null, backgroundKey: null, iconKey: null };
  const image = { id: 'i1', status: 'approved', machine: { instanceType: 't3a.large', region: 'ap-southeast-1', diskGb: 30, usdPerHour: 0.1, prelaunchMinutes: 10 } } as LabImage;
  const labs = [
    { id: 'l0', title: 'Reading', imageId: null },
    { id: 'l1', title: 'SQL', imageId: 'i1' },
  ] as Lab[];
  const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;

  beforeEach(() => {
    // วันที่จริงเดินตามปกติ เทสเลือกเดือนหน้าเสมอ จึงไม่เจอช่วงที่เลยเวลา
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    vi.spyOn(coursesService, 'getAll').mockResolvedValue([COURSE]);
    vi.spyOn(coursesService, 'getStudents').mockResolvedValue([{ roleInCourse: 'student' }, { roleInCourse: 'student' }] as EnrolledStudent[]);
    vi.spyOn(labService, 'getByCourse').mockResolvedValue(labs);
    vi.spyOn(labImageService, 'listByCourse').mockResolvedValue([image]);
    vi.spyOn(bookingService, 'courseCalendar').mockResolvedValue({ month: '', events: [] });
    vi.spyOn(bookingService, 'courseOptions').mockResolvedValue({ courses: [], labs: [], rooms: [{ room: 'LC-123', pcsTotal: 1 }] } as SchedulerOptions);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  const open = (path = '/instructor/schedule') =>
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={[path]}>
          <SchedulePage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  async function toSlots(mode: RegExp) {
    open();
    await waitFor(() => expect(button('Book a lab session').disabled).toBe(false));
    fireEvent.click(button('Book a lab session'));
    expect(button('Continue').disabled).toBe(true);
    fireEvent.click(button(/SE301/));
    fireEvent.click(button(mode));
    fireEvent.click(button('Continue'));
    expect(button('Continue').disabled).toBe(true);
    fireEvent.click(button('Next month'));
    const day = await screen.findByRole('button', { name: /\b15 \w+, 4 free slots/ });
    fireEvent.click(day);
    fireEvent.click(button('Select 13:00–15:00'));
  }

  it('on-site: sends one class with the room and edited head count', async () => {
    const send = vi.spyOn(bookingService, 'sendRequest').mockResolvedValue({ validFrom: '2030-01-15' } as BookingItem);
    await toSlots(/On-site session/);
    expect(screen.getByText('Only 1 seat for 2 students')).toBeTruthy();
    fireEvent.click(button('Edit'));
    fireEvent.click(button('Fewer students'));
    fireEvent.click(button('Continue'));
    expect(screen.getByText(/no AWS cost/)).toBeTruthy();
    fireEvent.click(button('Send request'));
    expect(await screen.findByText(/Waiting for admin approval\./)).toBeTruthy();
    const body = send.mock.calls[0][0];
    expect(body).toMatchObject({ courseId: 'c1', labId: 'l1', mode: 'onsite', room: 'LC-123', machines: 1, startTime: '13:00', endTime: '15:00' });
    expect(body.validFrom).toBe(body.validUntil);
    expect(body.weekday).toBe((new Date(`${body.validFrom}T00:00:00`).getDay() + 6) % 7);
  });

  it('online: no room, cost for every enrolled student, and shows why a request failed', async () => {
    const send = vi.spyOn(bookingService, 'sendRequest').mockRejectedValue(new Error('boom'));
    await toSlots(/Online session/);
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    fireEvent.click(button('Continue'));
    expect(screen.getByText('$0.43')).toBeTruthy();
    fireEvent.click(button('Send request'));
    expect((await screen.findByRole('alert')).textContent).toContain('boom');
    expect(send.mock.calls[0][0]).not.toHaveProperty('room');
  });

  it('opens the booking for the lab it was linked from', async () => {
    open('/instructor/schedule?lab=l1');
    await waitFor(() => expect(button(/SE301/).getAttribute('aria-pressed')).toBe('true'));
    expect((screen.getByLabelText(/Labs associated with SE301/) as HTMLSelectElement).value).toBe('l1');
  });

  it('a link from the course page opens booking with that course chosen', async () => {
    open('/instructor/schedule?course=c1');
    expect(await screen.findByText('Labs associated with SE301')).toBeTruthy();
  });
});
