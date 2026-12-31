import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import UploadTray from '../components/UploadTray';
import BuildingLabPage from '../pages/instructor/BuildingLab';
import { LAB_DEFAULTS, toImageConfig } from '../components/building/settings';
import { clock, scanPhase } from '../components/building/scanView';
import { coursesService, type Courses } from '../services/courses';
import { labService, type Lab, type LabDetail } from '../services/lab';
import { labImageService, type LabImage, type LabImageUpload } from '../services/labImage';
import { resetUploads, setWatchedUpload, useUploadStore, type UploadItem } from '../services/labImageUploads';

const COURSE: Courses = { id: 'c1', code: 'SE301', name: 'Software Engineer', lecturerName: 'K', imageUrl: null, backgroundKey: null, iconKey: null };
const LAB: LabDetail = {
  id: 'l1', title: 'SQL basics', description: null, docUrl: null, orderNo: 3, dueAt: null, status: 'draft',
  imageId: 'i1', nextClass: null, course: { id: 'c1', code: 'SE301', name: 'Software Engineer' },
};
const image = (o: Partial<LabImage> = {}): LabImage => ({
  id: 'i1', courseId: 'c1', repository: 'vlab/se301-lab3', tag: 'v1', imageDigest: null, sizeMb: 1, description: null, cpuRequirement: '2+',
  memoryRequirement: '4+', diskSize: 50, lifespanMinutes: 120, exposedPorts: [], entrypointScript: null, workdir: null, envVars: null,
  status: 'pending', scanStatus: 'queued', scanAttempts: 0, scanSummary: null, archiveUploadedAt: null, scanStartedAt: null, scanFinishedAt: null,
  createdAt: '2026-12-17T08:00:00Z', ...o,
});
const tar = () => new File(['x'], 'lab.tar');

function open(path: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/instructor/build/:labId?" element={<BuildingLabPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;

beforeEach(() => {
  resetUploads();
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  vi.spyOn(coursesService, 'getAll').mockResolvedValue([COURSE]);
  vi.spyOn(labService, 'getByCourse').mockResolvedValue([]);
  vi.spyOn(labService, 'getDetail').mockResolvedValue(LAB);
  vi.spyOn(labImageService, 'listByCourse').mockResolvedValue([image()]);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('settings', () => {
  it('blank ports / entrypoint / workdir fall back to the image', () => {
    expect(toImageConfig(LAB_DEFAULTS)).toEqual({
      cpuRequirement: '2+', memoryRequirement: '4+', diskSize: 50, lifespanMinutes: 120, exposedPorts: [], entrypointScript: null, workdir: null, envVars: null,
    });
  });
  it('reads ports and variables, and explains bad values', () => {
    expect(toImageConfig({ ...LAB_DEFAULTS, ports: '8080, 8443', env: 'A=1\nB=x=y' })).toMatchObject({ exposedPorts: [8080, 8443], envVars: { A: '1', B: 'x=y' } });
    expect(toImageConfig({ ...LAB_DEFAULTS, memory: '0' })).toContain('Memory');
    expect(toImageConfig({ ...LAB_DEFAULTS, ports: 'web' })).toContain('web');
    expect(toImageConfig({ ...LAB_DEFAULTS, env: 'oops' })).toContain('NAME=value');
  });
});

describe('scan state', () => {
  const upload = (status: UploadItem['status']) => ({ id: 'i1', status }) as UploadItem;
  it('follows the backend, and the upload only before the scan is queued', () => {
    const fresh = image({ scanStatus: 'not_started' });
    expect(scanPhase(undefined, undefined)).toBe('missing');
    expect(scanPhase(fresh, upload('uploading'))).toBe('uploading');
    expect(scanPhase(fresh, upload('failed'))).toBe('upload_failed');
    expect(scanPhase(fresh, undefined)).toBe('waiting');
    expect(scanPhase(image({ scanStatus: 'running' }), upload('done'))).toBe('running');
    // สแกนผ่านแต่ยังไม่ approve = ยังไปต่อไม่ได้ก็จริง แต่ backend ทำสองอย่างในรอบเดียวกัน
    expect(scanPhase(image({ status: 'approved', scanStatus: 'passed' }), undefined)).toBe('passed');
  });
  it('clock', () => expect(clock(65_400)).toBe('01:05'));
});

describe('start a lab', () => {
  async function toUpload() {
    open('/instructor/build');
    fireEvent.click(button('Let’s start!'));
    fireEvent.click(button('Database'));
    // ปุ่มขึ้นหลังการ์ดเริ่มขยาย
    fireEvent.click(await screen.findByRole('button', { name: 'Next Step' }));
    await screen.findByRole('option', { name: 'SE301 Software Engineer' });
    fireEvent.change(screen.getByLabelText('Course'), { target: { value: 'c1' } });
    fireEvent.change(screen.getByLabelText('Lab name'), { target: { value: 'SQL basics' } });
  }
  const link = { imageId: 'i1', courseId: 'c1', repository: 'vlab/se301-lab3', tag: 'v1' } as LabImageUpload;

  it('creates a draft, links the image, then uploads', async () => {
    const create = vi.spyOn(labService, 'create').mockResolvedValue({ ...LAB, courseId: 'c1' } as unknown as Lab);
    const update = vi.spyOn(labService, 'update').mockResolvedValue({} as Lab);
    const presign = vi.spyOn(labImageService, 'createUpload').mockResolvedValue(link);
    const put = vi.spyOn(labImageService, 'uploadArchive').mockReturnValue(new Promise(() => {}));
    vi.spyOn(labImageService, 'listByCourse').mockResolvedValue([image({ scanStatus: 'not_started' })]);
    await toUpload();
    expect(button('Upload image').disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Choose your image file'), { target: { files: [tar()] } });
    fireEvent.click(button('Upload image'));

    expect(await screen.findByText('UPLOADING 0%')).toBeTruthy();
    expect(create).toHaveBeenCalledWith({ courseId: 'c1', title: 'SQL basics' });
    expect(presign.mock.calls[0][0]).toMatchObject({ repository: 'vlab/se301-lab3', courseId: 'c1', lifespanMinutes: 120 });
    expect(update).toHaveBeenCalledWith('l1', { imageId: 'i1' });
    expect(put).toHaveBeenCalledTimes(1);
    // ถาดมุมจอไม่บอกซ้ำระหว่างอยู่หน้านี้ ออกไปหน้าอื่นแล้วถึงโผล่
    render(<UploadTray />);
    expect(screen.queryByLabelText('Image uploads')).toBeNull();
    act(() => setWatchedUpload(null));
    expect(screen.getByLabelText('Image uploads')).toBeTruthy();
  });

  it('a failed start can be retried without creating a second lab', async () => {
    const create = vi.spyOn(labService, 'create').mockResolvedValue({ ...LAB } as unknown as Lab);
    vi.spyOn(labService, 'update').mockResolvedValue({} as Lab);
    const presign = vi.spyOn(labImageService, 'createUpload').mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(link);
    vi.spyOn(labImageService, 'uploadArchive').mockReturnValue(new Promise(() => {}));
    await toUpload();
    fireEvent.change(screen.getByLabelText('Choose your image file'), { target: { files: [tar()] } });
    fireEvent.click(button('Upload image'));
    expect((await screen.findByRole('alert')).textContent).toContain('boom');
    fireEvent.click(button('Upload image'));
    await waitFor(() => expect(presign).toHaveBeenCalledTimes(2));
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('stays the same page when the upload gives it a lab, so the animation is not cut', async () => {
    vi.spyOn(labService, 'create').mockResolvedValue({ ...LAB } as unknown as Lab);
    vi.spyOn(labService, 'update').mockResolvedValue({} as Lab);
    vi.spyOn(labImageService, 'createUpload').mockResolvedValue(link);
    vi.spyOn(labImageService, 'uploadArchive').mockReturnValue(new Promise(() => {}));
    vi.spyOn(labImageService, 'listByCourse').mockResolvedValue([image({ scanStatus: 'not_started' })]);
    await toUpload();
    const card = screen.getByLabelText('Choose your image file').closest('form');
    fireEvent.change(screen.getByLabelText('Choose your image file'), { target: { files: [tar()] } });
    fireEvent.click(button('Upload image'));
    await screen.findByText('UPLOADING 0%');
    await waitFor(() => expect(button('← Back to Building Lab')).toBeTruthy());
    expect(screen.getByLabelText('Choose your image file').closest('form')).toBe(card);
  });

  it('only takes .tar files', async () => {
    await toUpload();
    fireEvent.change(screen.getByLabelText('Choose your image file'), { target: { files: [new File(['x'], 'Dockerfile')] } });
    expect(screen.getByRole('alert').textContent).toContain('docker save');
    expect(button('Upload image').disabled).toBe(true);
  });

  it('lists unfinished labs to continue', async () => {
    vi.spyOn(labService, 'getByCourse').mockResolvedValue([{ ...LAB, courseId: 'c1', createdAt: '2026-12-17T08:00:00Z' } as unknown as Lab]);
    open('/instructor/build');
    const row = await screen.findByRole('link', { name: /SQL basics/ });
    expect(row.getAttribute('href')).toBe('/instructor/build/l1');
    expect(row.textContent).toContain('Queued for scan');
  });
});

describe('continue a lab', () => {
  const show = (o: Partial<LabImage>, path = '/instructor/build/l1') => {
    vi.spyOn(labImageService, 'listByCourse').mockResolvedValue([image(o)]);
    return open(path);
  };

  it('cannot go on until the scan passes, even from a direct link', async () => {
    show({ scanStatus: 'running', scanStartedAt: new Date().toISOString() }, '/instructor/build/l1?step=done');
    expect(await screen.findByText(/^SCANNING 00:0/)).toBeTruthy();
    expect(button('Next Step').disabled).toBe(true);
  });

  it('system error: scan the same file again', async () => {
    const rescan = vi.spyOn(labImageService, 'rescan').mockResolvedValue(image());
    show({ scanStatus: 'error', scanSummary: { reasons: ['push to registry failed'] } });
    expect(await screen.findByText('push to registry failed')).toBeTruthy();
    fireEvent.click(button('Scan again'));
    await waitFor(() => expect(rescan.mock.calls[0][0]).toBe('i1'));
  });

  it('image problem: reasons and a new upload, but no rescan', async () => {
    show({ scanStatus: 'failed', scanSummary: { reasons: ['3 CRITICAL'] } });
    expect(await screen.findByText('3 CRITICAL')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Scan again' })).toBeNull();
    fireEvent.click(button('Upload again'));
    expect(screen.getByLabelText('Choose your image file')).toBeTruthy();
    expect(screen.queryByLabelText('Lab name')).toBeNull();
  });

  it('file that never arrived: asks once, then offers the upload form', async () => {
    const confirm = vi.spyOn(labImageService, 'confirmUpload').mockRejectedValue(new Error('409'));
    show({ scanStatus: 'not_started' });
    expect(await screen.findByText(/file never arrived/)).toBeTruthy();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(useUploadStore.getState().uploads).toHaveLength(0);
  });

  it('passed → example test step → skip the sheet → done as a draft', async () => {
    show({ status: 'approved', scanStatus: 'passed' });
    await screen.findByText('SCAN PASSED');
    fireEvent.click(button('Next Step'));
    expect(screen.getAllByText('xxx.xxx.xxx.xxx:5555')).toHaveLength(3);
    expect(screen.getByText(/nothing has been tested/)).toBeTruthy();
    fireEvent.click(button('Finish Testing'));
    expect(button('Finish').disabled).toBe(true);
    fireEvent.click(button('Skip for now'));
    expect(screen.getByRole('heading', { name: 'Lab is created!' })).toBeTruthy();
    expect(screen.getByText(/no lab sheet yet/)).toBeTruthy();
  });

  it('uploads the PDF, then finishes', async () => {
    const send = vi.spyOn(labService, 'uploadDoc').mockImplementation(() => {
      vi.spyOn(labService, 'getDetail').mockResolvedValue({ ...LAB, docUrl: '/doc.pdf' });
      return Promise.resolve({} as Lab);
    });
    show({ status: 'approved', scanStatus: 'passed' }, '/instructor/build/l1?step=sheet');
    // ช่องเลือกไฟล์อยู่ใน DOM ตั้งแต่ตอนโหลด (ชั้นที่ซ่อน) ต้องรอปุ่มที่กดได้จริง
    await screen.findByRole('button', { name: 'Upload PDF' });
    fireEvent.change(screen.getByLabelText('Choose your PDF file'), { target: { files: [new File(['x'], 'sheet.pdf')] } });
    fireEvent.click(button('Upload PDF'));
    expect(await screen.findByText('UPLOAD FINISHED')).toBeTruthy();
    expect(send.mock.calls[0][0]).toBe('l1');
    fireEvent.click(button('Finish'));
    expect(screen.getByRole('heading', { name: 'Lab is created!' })).toBeTruthy();
  });
});
