/** ข้อความใต้การ์ดอัปโหลด: ปิดหน้าได้ไหม / ไม่ผ่านเพราะอะไร ต้องทำอะไรต่อ */
import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';
import { apiErrorMessage, type LabImage } from '../../services/labImage';
import { retryUpload, type UploadItem } from '../../services/labImageUploads';
import { primaryButton } from '../student/ui';
import type { ScanPhase } from './scanView';

interface Props {
  phase: ScanPhase;
  hint?: string;
  image: LabImage | undefined;
  upload: UploadItem | undefined;
  rescan: { mutate: (id: string) => void; isPending: boolean; isError: boolean; error: Error | null };
}

export default function ScanNotice({ phase, hint, image, upload, rescan }: Props) {
  const summary = image?.scanSummary;
  const reasons = summary?.reasons?.length ? summary.reasons : ['No details were recorded.'];
  const action = cn(primaryButton, 'mt-1 min-h-10 self-start px-5 text-[15px]');
  if (phase === 'upload_failed') {
    return (
      <Problem heading="The upload stopped" items={[upload?.error ?? 'The upload was canceled.']}>
        {upload && upload.retryable !== false && (
          <button type="button" onClick={() => void retryUpload(upload.id)} className={action}>
            Try again
          </button>
        )}
      </Problem>
    );
  }
  if (phase === 'failed') {
    return <Problem heading="This image did not pass the scan" items={reasons} next="Fix these in your image, then upload it again." />;
  }
  if (phase === 'error' && image) {
    return (
      <Problem heading="We could not finish the scan" items={reasons} next="This is a problem on our side, not in your image. You don’t need to upload it again.">
        <button type="button" disabled={rescan.isPending} onClick={() => rescan.mutate(image.id)} className={action}>
          {rescan.isPending ? 'Starting…' : 'Scan again'}
        </button>
        {rescan.isError && <span className="text-sm font-semibold text-[#B42318]">{apiErrorMessage(rescan.error)}</span>}
      </Problem>
    );
  }
  if (phase === 'passed' && summary?.warnings?.length) {
    return (
      <div className="rounded-md border border-[#E5D9A8] bg-[#FFFBEB] px-5 py-4 text-[15px]">
        <strong>Good to know</strong>
        <ul className="m-0 mt-1 list-disc pl-5">{summary.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
      </div>
    );
  }
  return hint ? <p className="m-0 text-[15px] text-[#555]">{hint}</p> : null;
}

function Problem({ heading, items, next, children }: { heading: string; items: string[]; next?: string; children?: ReactNode }) {
  return (
    <div role="alert" className="flex flex-col gap-2 rounded-md border border-[#E3B4B4] bg-[#FEF6F5] px-5 py-4 text-[15px] leading-normal">
      <strong className="text-base text-[#8F1D14]">{heading}</strong>
      <ul className="m-0 list-disc pl-5 [overflow-wrap:anywhere]">{items.map((r) => <li key={r}>{r}</li>)}</ul>
      {next && <span>{next}</span>}
      {children}
    </div>
  );
}
