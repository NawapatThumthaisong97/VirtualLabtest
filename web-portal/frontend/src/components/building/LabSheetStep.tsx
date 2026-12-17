/** ขั้นอัปโหลดเอกสาร (PDF) ของ lab ข้ามได้ — ไฟล์ที่อัปคือ Instruction ที่นักศึกษาเห็น */
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { cn } from '../../lib/utils';
import { labService, type LabDetail } from '../../services/lab';
import { apiErrorMessage } from '../../services/labImage';
import { ErrorNotice, primaryButton } from '../student/ui';
import DetectiveWindow from './DetectiveWindow';
import { FileDrop, Panel } from './Panel';
import { nextButton, secondaryButton } from './styles';

/** ตรงกับ DOC_MAX_BYTES ของ backend */
const MAX_BYTES = 50 * 1024 * 1024;

export default function LabSheetStep({ lab, onUploaded, onNext }: { lab: LabDetail; onUploaded: () => Promise<unknown>; onNext: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState('');
  const [percent, setPercent] = useState(0);
  const upload = useMutation({ mutationFn: (f: File) => labService.uploadDoc(lab.id, f, setPercent), onSuccess: onUploaded });

  const choose = (next: File) => {
    const problem = !/\.pdf$/i.test(next.name)
      ? 'This file is not a PDF. Choose a .pdf file.'
      : next.size > MAX_BYTES
        ? 'This file is larger than 50 MB. Choose a smaller PDF.'
        : '';
    setFileError(problem);
    setFile(problem ? null : next);
  };
  const replace = () => {
    upload.reset();
    setFile(null);
    setPercent(0);
  };

  const { isPending, isSuccess } = upload;
  return (
    <>
      <Panel
        title="Lab sheet"
        side={
          <>
            <p className="m-0 text-sm leading-normal text-[#555]">Students read this PDF on the Instruction page of the lab.</p>
            {lab.docUrl && !isSuccess && <p className="m-0 text-sm leading-normal">This lab already has a lab sheet. A new file replaces it.</p>}
            <button
              type="button"
              disabled={isPending || (!isSuccess && !file)}
              onClick={() => (isSuccess ? replace() : file && upload.mutate(file))}
              className={cn(primaryButton, 'mt-auto min-h-10 text-[15px]')}
            >
              {isSuccess ? 'Replace PDF' : isPending ? 'Uploading…' : 'Upload PDF'}
            </button>
          </>
        }
      >
        {isPending || isSuccess ? (
          <DetectiveWindow
            mode={isSuccess ? 'pass' : percent < 100 ? 'progress' : 'scan'}
            progress={percent / 100}
            title={isSuccess ? 'UPLOAD FINISHED' : percent < 100 ? `UPLOADING ${percent}%` : 'SAVING'}
            text={isSuccess ? 'YOUR LAB SHEET IS READY' : 'UPLOADING PDF...'}
          />
        ) : (
          <FileDrop accept="application/pdf,.pdf" what="PDF" hint="PDF, up to 50 MB" file={file} error={fileError} onFile={choose} />
        )}
      </Panel>
      {upload.isError && <ErrorNotice>{apiErrorMessage(upload.error, 'Could not upload the PDF. Please try again.')}</ErrorNotice>}
      <div className="flex justify-end gap-3">
        {!isSuccess && !lab.docUrl ? (
          <button type="button" disabled={isPending} onClick={onNext} className={secondaryButton}>
            Skip for now
          </button>
        ) : (
          <button type="button" disabled={isPending} onClick={onNext} className={cn(primaryButton, nextButton)}>
            Finish
          </button>
        )}
      </div>
    </>
  );
}
