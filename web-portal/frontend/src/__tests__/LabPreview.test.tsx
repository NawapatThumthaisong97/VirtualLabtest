import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

const get = vi.fn();
const start = vi.fn();
const stop = vi.fn();
vi.mock('../services/labPreview', () => ({
  labPreviewService: {
    get: (...a: unknown[]) => get(...a),
    start: (...a: unknown[]) => start(...a),
    stop: (...a: unknown[]) => stop(...a),
  },
}));

import LabPreviewModal, { formatCountdown, secondsLeft } from '../components/instructor/LabPreviewModal';
import { needsPublishWarning } from '../components/instructor/LabsTab';
import type { LabImage } from '../services/labImage';

const image = (status: LabImage['status'] = 'approved') =>
  ({ id: 'img-1', repository: 'vlab/web', tag: 'v1', status, scanStatus: 'passed' }) as LabImage;

const state = (active: unknown = null, lastSuccessAt: string | null = null) => ({
  labId: 'lab-1', imageId: 'img-1', active, lastSuccessAt, minutes: 10,
});

const renderModal = (img: LabImage | undefined = image()) =>
  render(<LabPreviewModal labId="lab-1" labTitle="Lab 1" image={img} onClose={vi.fn()} />);

afterEach(() => {
  get.mockReset();
  start.mockReset();
  stop.mockReset();
  vi.useRealTimers();
});

describe('needsPublishWarning: warn (not block) before publishing a lab nobody previewed', () => {
  const next = { status: 'published', imageId: 'img-1' };

  it('warns for a new lab published with an image', () => {
    expect(needsPublishWarning(next, null, null)).toBe(true);
  });

  it('does not warn when the current image was previewed', () => {
    expect(needsPublishWarning(next, { status: 'draft', imageId: 'img-1' }, { imageId: 'img-1', lastSuccessAt: '2026-11-20T00:00:00Z' })).toBe(false);
  });

  it('warns when the image is being changed (the old preview does not count)', () => {
    expect(needsPublishWarning({ status: 'published', imageId: 'img-2' }, { status: 'draft', imageId: 'img-1' },
      { imageId: 'img-1', lastSuccessAt: '2026-11-20T00:00:00Z' })).toBe(true);
  });

  it('does not warn for drafts, reading-only labs, or labs already published with the same image', () => {
    expect(needsPublishWarning({ status: 'draft', imageId: 'img-1' }, null, null)).toBe(false);
    expect(needsPublishWarning({ status: 'published', imageId: null }, null, null)).toBe(false);
    expect(needsPublishWarning(next, { status: 'published', imageId: 'img-1' }, null)).toBe(false);
  });
});

describe('LabPreviewModal', () => {
  it('cannot start while the image has not passed the scan', async () => {
    get.mockResolvedValue(state());
    await act(async () => { renderModal(image('pending')); });
    expect(screen.getByText('The image has not passed the security scan yet.')).toBeDefined();
    expect((screen.getByRole('button', { name: /Start preview/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('starts and shows the links of a running preview', async () => {
    get.mockResolvedValue(state());
    start.mockResolvedValue(state({
      sessionId: 's1', status: 'running', startedAt: null,
      expiresAt: new Date(Date.now() + 9 * 60_000).toISOString(),
      endpoints: { '8080': 'https://l-abc-8080.example.test' },
    }));
    await act(async () => { renderModal(); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Start preview/ })); });

    expect(start).toHaveBeenCalledWith('lab-1');
    const link = screen.getByRole('link', { name: /Port 8080/ });
    expect(link.getAttribute('href')).toBe('https://l-abc-8080.example.test');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(screen.getByRole('button', { name: /Stop preview/ })).toBeDefined();
  });

  it('shows why the preview failed', async () => {
    get.mockResolvedValue(state());
    start.mockRejectedValue({ response: { data: { error: { message: 'vlab: port 8080 not ready after 180s' } } } });
    await act(async () => { renderModal(); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Start preview/ })); });

    expect(screen.getByRole('alert').textContent).toContain('port 8080 not ready');
  });

  it('a preview still starting from before keeps being polled', async () => {
    vi.useFakeTimers();
    get.mockResolvedValueOnce(state({ sessionId: 's1', status: 'pending', endpoints: null, startedAt: null, expiresAt: null }));
    get.mockResolvedValue(state({ sessionId: 's1', status: 'running', endpoints: { '8080': 'http://x' }, startedAt: null, expiresAt: null }));
    await act(async () => { renderModal(); });
    expect(screen.getByText(/Starting the lab/)).toBeDefined();

    await act(async () => { vi.advanceTimersByTime(5_000); });
    expect(get).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/The lab is running/)).toBeDefined();
  });

  it('says when the current image was last previewed', async () => {
    get.mockResolvedValue(state(null, '2026-11-20T03:00:00Z'));
    await act(async () => { renderModal(); });
    expect(screen.getByText(/Last successful preview of this image/)).toBeDefined();
  });
});

describe('countdown helpers', () => {
  it('formats minutes and seconds, never negative', () => {
    expect(formatCountdown(605)).toBe('10:05');
    expect(formatCountdown(-3)).toBe('0:00');
  });

  it('computes seconds left from expiresAt', () => {
    expect(secondsLeft('2026-11-20T00:01:00Z', Date.parse('2026-11-20T00:00:00Z'))).toBe(60);
    expect(secondsLeft(null, 0)).toBeNull();
  });
});
