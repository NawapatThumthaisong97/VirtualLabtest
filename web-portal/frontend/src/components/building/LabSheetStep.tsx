/** ขั้นอัปโหลดเอกสาร (PDF) ของ lab ข้ามได้ — หน้าตาเดียวกับขั้นอัปโหลด image ไฟล์ที่อัปคือ Instruction ที่นักศึกษาเห็น */
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { cn } from '../../lib/utils';
import { labService } from '../../services/lab';
import { apiErrorMessage } from '../../services/labImage';
import { primaryButton } from '../student/ui';
import DetectiveWindow from './DetectiveWindow';
import FileDrop from './FileDrop';
import styles from './building.module.css';

/** ตรงกับ DOC_MAX_BYTES ของ backend */
const MAX_BYTES = 50 * 1024 * 1024;

interface Props {
  labId: string;
  /** lab มีเอกสารอยู่แล้ว */
  hasDoc: boolean;
  onBusy: (busy: boolean) => void;
  onUploaded: () => Promise<unknown>;
}

export default function LabSheetStep({ labId, hasDoc, onBusy, onUploaded }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState('');
  const [percent, setPercent] = useState(0);
  const { mutate, reset, isPending, isSuccess, isError, error } = useMutation({
    mutationFn: (f: File) => labService.uploadDoc(labId, f, setPercent),
    onMutate: () => onBusy(true),
    onSuccess: onUploaded,
    onSettled: () => onBusy(false),
  });

  const choose = (next: File) => {
    const problem = !/\.pdf$/i.test(next.name)
      ? 'This file is not a PDF. Choose a .pdf file.'
      : next.size > MAX_BYTES
        ? 'This file is larger than 50 MB. Choose a smaller PDF.'
        : '';
    reset();
    setFileError(problem);
    setFile(problem ? null : next);
  };
  const replace = () => {
    reset();
    setFile(null);
    setPercent(0);
  };

  return (
    <div className={styles.big} data-expanded="true" data-on="true">
      <div className={styles.left}>
        <span className="block bg-black px-3.5 py-3 text-center text-[17px] leading-6 font-bold text-white">Lab sheet</span>
        <div className="flex min-h-0 flex-1 p-3.5">
          <div className="flex flex-1 flex-col gap-3 rounded bg-white p-4">
            <p className="m-0 text-[13px] leading-normal text-[#555]">Students read this on the Instruction page of the lab.</p>
            {hasDoc && !isSuccess && <p className="m-0 text-[13px] leading-normal">This lab already has a lab sheet. A new file replaces it.</p>}
            <button
              type="button"
              disabled={isPending || (!isSuccess && !file)}
              onClick={() => (isSuccess ? replace() : file && mutate(file))}
              className={cn(primaryButton, 'mt-1.5 min-h-10 rounded text-[15px]')}
            >
              {isSuccess ? 'Replace PDF' : isPending ? 'Uploading…' : 'Upload PDF'}
            </button>
          </div>
        </div>
      </div>
      <div className={styles.right}>
        <div className="flex h-full rounded bg-white">
          {isPending || isSuccess ? (
            <DetectiveWindow
              mode={isSuccess ? 'pass' : percent < 100 ? 'progress' : 'scan'}
              progress={percent / 100}
              title={isSuccess ? 'UPLOAD FINISHED' : percent < 100 ? `UPLOADING ${percent}%` : 'SAVING'}
              text={isSuccess ? 'YOUR LAB SHEET IS READY' : 'UPLOADING PDF...'}
            />
          ) : (
            <FileDrop
              accept="application/pdf,.pdf"
              what="PDF"
              hint="PDF, up to 50 MB"
              file={file}
              error={fileError || (isError ? apiErrorMessage(error, 'Could not upload the PDF. Please try again.') : '')}
              onFile={choose}
            />
          )}
        </div>
      </div>
    </div>
  );
}
