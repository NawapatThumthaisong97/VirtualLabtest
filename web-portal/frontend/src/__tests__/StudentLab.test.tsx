import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

vi.mock('../components/LabDocViewer', () => ({ default: () => null }));

import LabPage from '../pages/student/Lab';
import PickLabPage from '../pages/student/PickLab';
import { courseService } from '../services/course';
import { labService, type LabClassTime, type LabDetail } from '../services/lab';
import { findActiveLab, sessionService, type ActiveLab } from '../services/session';
import { classStatus, classWhen, isClassNow, parseUtc, startNote, timeLeft } from '../utils/labTime';

const at = (iso: string) => new Date(iso).getTime();
const SLOT: LabClassTime = { startsAt: '2026-12-17T06:00:00+00:00', endsAt: '2026-12-17T08:00:00+00:00', room: 'LC-123', online: false };

const LAB: LabDetail = {
  id: 'l1', title: 'SQL', description: null, docUrl: null, orderNo: 1, dueAt: null, status: 'published',
  imageId: 'i1', nextClass: null, course: { id: 'c1', code: 'CS251', name: 'Database' },
};
const RUNNING: ActiveLab = {
  sessionId: 's1', ready: true, endpoints: { '8443': 'http://lab:8443', '9999': 'http://lab:9999' }, cloud: true, nodeName: null,
  expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
};

function open(path: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/labs/:labId" element={<LabPage />} />
          <Route path="/courses/:courseId" element={<PickLabPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('lab times', () => {
  it('shows Thai time and where the class is', () => {
    expect(classWhen(SLOT)).toBe('Thu 17 Dec, 13:00–15:00 · LC-123');
    expect(classWhen({ ...SLOT, room: null, online: true })).toContain('Online');
    expect(classWhen(null)).toBe('No class scheduled');
  });

  it('a class is on from its start until just before its end', () => {
    expect(isClassNow(SLOT, at('2026-12-17T05:59:59Z'))).toBe(false);
    expect(isClassNow(SLOT, at('2026-12-17T06:00:00Z'))).toBe(true);
    expect(isClassNow(SLOT, at('2026-12-17T08:00:00Z'))).toBe(false);
    expect(classStatus(SLOT, at('2026-12-17T07:00:00Z'))).toBe('Class now');
    expect(classStatus(SLOT, at('2026-12-16T07:00:00Z'))).toBe('Class Thu 17 Dec');
    expect(startNote(SLOT, at('2026-12-17T07:00:00Z'))).toBe('Class is on until 15:00');
  });

  it('times without an offset are UTC, not local', () => {
    expect(parseUtc('2026-12-17T08:05:00').getTime()).toBe(at('2026-12-17T08:05:00Z'));
    expect(timeLeft('2026-12-17T08:05:00', at('2026-12-17T07:00:00Z'))).toBe('1 h 05 min (stops at 15:05)');
    expect(timeLeft('2026-12-17T08:05:00', at('2026-12-17T08:05:00Z'))).toBe('Time is up');
  });
});

describe('findActiveLab', () => {
  const row = (over: object) => ({
    id: 's1', lab_id: 'l1', status: 'running', endpoints: {}, is_cloud: true, node_name: null, expires_at: null,
    prelaunched_at: null, claimed_at: null, is_preview: false, ...over,
  }) as Parameters<typeof findActiveLab>[0][number];

  it.each([
    ['another lab', { lab_id: 'l2' }],
    ['stopped', { status: 'stopped' }],
    ['preview', { is_preview: true }],
    ['machine waiting for the student to press Start', { prelaunched_at: 'x' }],
  ])('ignores %s', (_, over) => expect(findActiveLab([row(over)], 'l1')).toBeNull());

  it('a claimed machine counts, and running wins over pending', () => {
    const found = findActiveLab([row({ id: 'p', status: 'pending' }), row({ prelaunched_at: 'x', claimed_at: 'y' })], 'l1');
    expect(found).toMatchObject({ sessionId: 's1', ready: true });
  });
});

describe('Lab page', () => {
  beforeEach(() => {
    vi.spyOn(labService, 'getDetail').mockResolvedValue(LAB);
    vi.spyOn(sessionService, 'getActive').mockResolvedValue(null);
  });

  it('start → ready → stop returns to the instruction', async () => {
    let ready: (lab: ActiveLab) => void = () => {};
    vi.spyOn(sessionService, 'create').mockReturnValue(new Promise((resolve) => { ready = resolve; }));
    const remove = vi.spyOn(sessionService, 'remove').mockResolvedValue();
    open('/labs/l1');
    const start = await screen.findByRole('button', { name: 'Start lab' });
    await waitFor(() => expect(start).toHaveProperty('disabled', false));
    fireEvent.click(start);
    await screen.findByRole('heading', { name: 'Starting your lab…' });
    expect(screen.queryByRole('button', { name: 'Start lab' })).toBeNull();

    ready(RUNNING);
    await screen.findByRole('heading', { name: 'Your lab is ready' });
    expect(screen.getByText('IDE Server Tools').closest('a')?.getAttribute('href')).toBe('http://lab:8443');
    expect(screen.getByText('Port 9999')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Stop lab' }));
    await screen.findByRole('button', { name: 'Start lab' });
    expect(remove).toHaveBeenCalledWith('s1');
  });

  it('a lab that is already open comes back after a reload', async () => {
    vi.spyOn(sessionService, 'getActive').mockResolvedValue(RUNNING);
    open('/labs/l1');
    await screen.findByRole('heading', { name: 'Your lab is ready' });
  });

  it('shows why the lab could not start and lets the student try again', async () => {
    vi.spyOn(sessionService, 'create').mockRejectedValue({ response: { data: { message: 'No capacity' } } });
    open('/labs/l1');
    const start = await screen.findByRole('button', { name: 'Start lab' });
    await waitFor(() => expect(start).toHaveProperty('disabled', false));
    fireEvent.click(start);
    expect((await screen.findByRole('alert')).textContent).toBe('No capacity');
    expect(screen.getByRole('button', { name: 'Start lab' })).toHaveProperty('disabled', false);
  });

  it('keeps the lab on screen when stopping fails', async () => {
    vi.spyOn(sessionService, 'getActive').mockResolvedValue(RUNNING);
    vi.spyOn(sessionService, 'remove').mockRejectedValue(new Error('x'));
    open('/labs/l1');
    fireEvent.click(await screen.findByRole('button', { name: 'Stop lab' }));
    await screen.findByText('Could not stop the lab. Try again.');
    expect(screen.getByRole('heading', { name: 'Your lab is ready' })).toBeDefined();
  });

  it('a reading-only lab has no Start button', async () => {
    vi.spyOn(labService, 'getDetail').mockResolvedValue({ ...LAB, imageId: null });
    open('/labs/l1');
    await screen.findByText('Reading only. This lab has nothing to start.');
    expect(screen.queryByRole('button', { name: 'Start lab' })).toBeNull();
  });
});

describe('Pick a lab', () => {
  it('lists labs with their class status and links to each one', async () => {
    const now = Date.now();
    const iso = (min: number) => new Date(now + min * 60_000).toISOString();
    vi.spyOn(courseService, 'getById').mockResolvedValue({ code: 'CS251', name: 'Database' } as never);
    vi.spyOn(labService, 'listByCourse').mockResolvedValue([
      { ...LAB, progressStatus: null, nextClass: { startsAt: iso(-5), endsAt: iso(60), room: 'LC-123', online: false } },
      { ...LAB, id: 'l2', orderNo: 2, progressStatus: null, nextClass: null },
    ]);
    open('/courses/c1');
    await screen.findByText('Class now');
    expect(screen.getByText('No class yet')).toBeDefined();
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/courses', '/labs/l1', '/labs/l2']);
    expect(screen.getByAltText('On-site')).toBeDefined();
  });
});
