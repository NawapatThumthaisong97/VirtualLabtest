/** แก้ข้อมูล lab: ชื่อ ลำดับ คำอธิบาย image กำหนดส่ง เครื่องที่ใช้รัน */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { cn } from '../../lib/utils';
import type { Lab, RunTarget, UpdateLabPayload } from '../../services/lab';
import { isImageReady, type LabImage } from '../../services/labImage';
import { fieldInput, fieldLabel, secondaryButton } from '../building/styles';
import { primaryButton } from '../student/ui';

const RUN_TARGETS: { value: RunTarget; label: string }[] = [
  { value: 'kubernetes', label: 'Lab machines (K3s)' },
  { value: 'aws', label: 'Cloud (AWS EC2)' },
  { value: 'auto', label: 'Auto' },
];

/** เวลาจาก backend (ISO) เป็นค่าที่ <input type="datetime-local"> รับ (เวลาท้องถิ่น) */
function toLocalInput(iso: string | null): string {
  const date = new Date(iso ?? '');
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

interface Props {
  lab: Lab;
  images: LabImage[];
  busy: boolean;
  onSave: (payload: UpdateLabPayload) => void;
  onClose: () => void;
}

export default function EditLabDialog({ lab, images, busy, onSave, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [values, setValues] = useState({
    title: lab.title,
    orderNo: String(lab.orderNo),
    description: lab.description ?? '',
    imageId: lab.imageId ?? '',
    dueAt: toLocalInput(lab.dueAt),
    runTarget: lab.runTarget,
  });
  useEffect(() => dialog.current?.showModal(), []);
  const set = (key: keyof typeof values) => (e: { target: { value: string } }) => setValues({ ...values, [key]: e.target.value });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave({
      title: values.title.trim(),
      orderNo: Number(values.orderNo),
      description: values.description.trim() || null,
      imageId: values.imageId || null,
      dueAt: values.dueAt ? new Date(values.dueAt).toISOString() : null,
      runTarget: values.runTarget,
    });
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby="edit-lab-title"
      onClose={onClose}
      className="m-auto w-[min(560px,calc(100vw-32px))] rounded-lg border border-[#BDBDBD] bg-white p-0 text-[#111] backdrop:bg-black/50"
    >
      <form onSubmit={submit} className="flex flex-col gap-4 p-6">
        <h2 id="edit-lab-title" className="m-0 text-xl font-semibold">
          Edit lab
        </h2>
        <div className="grid grid-cols-[1fr_88px] gap-4">
          <label className={fieldLabel}>
            Lab name
            <input required maxLength={255} value={values.title} onChange={set('title')} className={fieldInput} />
          </label>
          <label className={fieldLabel}>
            Order
            <input required type="number" min={1} value={values.orderNo} onChange={set('orderNo')} className={fieldInput} />
          </label>
        </div>
        <label className={fieldLabel}>
          Description
          <textarea rows={3} value={values.description} onChange={set('description')} className={cn(fieldInput, 'h-auto resize-y py-2')} />
        </label>
        <label className={fieldLabel}>
          Image
          <select value={values.imageId} onChange={set('imageId')} className={fieldInput}>
            <option value="">No image (reading only)</option>
            {images
              .filter((i) => isImageReady(i) || i.id === lab.imageId)
              .map((i) => (
                <option key={i.id} value={i.id}>
                  {i.repository}:{i.tag}
                  {isImageReady(i) ? '' : ' (not ready)'}
                </option>
              ))}
          </select>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={fieldLabel}>
            Runs on
            <select value={values.runTarget} onChange={(e) => setValues({ ...values, runTarget: e.target.value as RunTarget })} className={fieldInput}>
              {RUN_TARGETS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className={fieldLabel}>
            Due date (optional)
            <input type="datetime-local" value={values.dueAt} onChange={set('dueAt')} className={fieldInput} />
          </label>
        </div>
        <div className="mt-1 flex justify-end gap-3">
          <button type="button" onClick={() => dialog.current?.close()} className={cn(secondaryButton, 'min-h-10 px-5 text-[15px]')}>
            Cancel
          </button>
          <button type="submit" disabled={busy || !values.title.trim()} className={cn(primaryButton, 'min-h-10 px-5 text-[15px]')}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
