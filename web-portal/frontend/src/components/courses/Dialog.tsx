/** กรอบหน้าต่างของหน้า Courses management — เมาท์เมื่อเปิด ปิดด้วย Esc หรือปุ่ม */
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cn } from '../../lib/utils';
import { secondaryButton } from '../building/styles';
import { primaryButton } from '../student/ui';

interface Props {
  title: string;
  children: ReactNode;
  /** ไม่ส่ง = มีแค่ปุ่มปิด */
  submit?: { label: string; disabled?: boolean; busy?: boolean; onSubmit: () => void };
  closeLabel?: string;
  onClose: () => void;
}

export default function Dialog({ title, children, submit, closeLabel = 'Cancel', onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(e) => submit?.busy && e.preventDefault()}
      className="m-auto w-[min(560px,calc(100vw-32px))] rounded-lg border border-[#BDBDBD] bg-white p-0 text-[#111] backdrop:bg-black/50"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit?.onSubmit();
        }}
        className="flex flex-col gap-4 p-6"
      >
        <h2 id={titleId} className="m-0 text-xl font-semibold">
          {title}
        </h2>
        {children}
        <div className="mt-1 flex justify-end gap-3">
          <button type="button" disabled={submit?.busy} onClick={() => dialog.current?.close()} className={cn(secondaryButton, 'min-h-10 px-5 text-[15px]')}>
            {closeLabel}
          </button>
          {submit && (
            <button type="submit" disabled={submit.disabled || submit.busy} className={cn(primaryButton, 'min-h-10 px-5 text-[15px]')}>
              {submit.label}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
