import { cn } from '../../lib/utils';
import type { LabImage } from '../../services/labImage';

const SCAN_LABEL: Record<LabImage['scanStatus'], string> = {
  not_started: 'Waiting for upload',
  queued: 'Queued for scan',
  running: 'Scanning',
  passed: 'Trivy passed',
  failed: 'Failed scan',
  error: 'Scan error',
};

/** image ที่อนุมัติไว้ก่อนมีระบบสแกน = Ready */
function label(image: LabImage | undefined): string {
  if (!image) return 'No image';
  if (image.status === 'rejected') return 'Rejected';
  if (image.status === 'approved' && image.scanStatus !== 'passed') return 'Ready';
  return SCAN_LABEL[image.scanStatus];
}

export default function ScanBadge({ image }: { image: LabImage | undefined }) {
  const passed = image?.scanStatus === 'passed' && image.status !== 'rejected';
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-xl px-2.5 py-0.5 text-xs leading-[18px] font-bold whitespace-nowrap', passed ? 'bg-[#E6F4EA] text-[#1E6B34]' : 'bg-[#F1F1F1] text-[#444]')}>
      {passed && (
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12l5 5 9-10" />
        </svg>
      )}
      {label(image)}
    </span>
  );
}
