/** แปลงสถานะจริงของ image เป็นภาพนักสืบ + ข้อความ (ตารางใน docs/UI_REDESIGN.md) */
import type { LabImage } from '../../services/labImage';
import type { UploadItem } from '../../services/labImageUploads';
import type { DetectiveMode } from './DetectiveWindow';

export type ScanPhase = 'uploading' | 'upload_failed' | 'missing' | 'waiting' | 'queued' | 'running' | 'passed' | 'failed' | 'error';

export function scanPhase(image: LabImage | undefined, upload: UploadItem | undefined): ScanPhase {
  if (!image) return 'missing';
  if (image.status === 'approved') return 'passed';
  if (image.status === 'rejected') return 'failed';
  if (image.scanStatus !== 'not_started') return image.scanStatus;
  // ยังไม่เข้าคิว: ดูว่าแท็บนี้กำลังอัปอยู่ไหม
  if (upload?.status === 'uploading') return 'uploading';
  if (upload?.status === 'failed' || upload?.status === 'canceled') return 'upload_failed';
  return 'waiting';
}

export const clock = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

interface View {
  mode: DetectiveMode;
  title: string;
  text: string;
  hint?: string;
}

export function scanView(phase: Exclude<ScanPhase, 'missing'>, percent: number, elapsedMs: number): View {
  switch (phase) {
    case 'uploading':
      return { mode: 'progress', title: `UPLOADING ${percent}%`, text: 'UPLOADING IMAGE...', hint: 'You can use other pages, but keep this browser tab open until the upload finishes.' };
    case 'upload_failed':
      return { mode: 'fail', title: 'UPLOAD STOPPED', text: 'THE FILE DID NOT ARRIVE' };
    case 'waiting':
      return { mode: 'wait', title: 'CHECKING FILE', text: 'WAITING FOR YOUR FILE...' };
    case 'queued':
      return { mode: 'wait', title: 'WAITING IN QUEUE', text: 'YOUR SCAN STARTS SOON', hint: 'You can leave this page. Your scan keeps its place in the queue.' };
    case 'running':
      return { mode: 'scan', title: `SCANNING ${clock(elapsedMs)}`, text: 'LOOKING FOR VULNERABILITIES...', hint: 'Large images can take a while. You can leave this page and come back.' };
    case 'passed':
      return { mode: 'pass', title: 'SCAN PASSED', text: 'YOUR IMAGE IS READY' };
    case 'failed':
      return { mode: 'fail', title: 'SCAN FAILED', text: 'SEE THE REASONS BELOW' };
    case 'error':
      return { mode: 'fail', title: 'SCAN ERROR', text: 'THE SCAN DID NOT FINISH' };
  }
}
