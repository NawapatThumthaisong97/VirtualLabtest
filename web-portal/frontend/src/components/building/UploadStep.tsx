/**
 * ฟอร์มอัปโหลด image — ใช้ทั้งตอนสร้าง lab ใหม่ และตอนอัปตัวใหม่แทนตัวที่สแกนไม่ผ่าน (ส่ง lab มา)
 * lab ถูกสร้างเป็น draft ตั้งแต่ตอนนี้ ปิดหน้าไปแล้วจึงกลับมาทำต่อได้
 */
import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { cn } from '../../lib/utils';
import { coursesService } from '../../services/courses';
import { labService } from '../../services/lab';
import { apiErrorMessage, labImageService, MAX_ARCHIVE_BYTES, type CreateLabImagePayload } from '../../services/labImage';
import { startUpload } from '../../services/labImageUploads';
import { repositoryFor, tagNow } from '../../utils/labImageName';
import { ErrorNotice, primaryButton } from '../student/ui';
import AdvancedSettings from './AdvancedSettings';
import { FileDrop, Panel } from './Panel';
import { LAB_DEFAULTS, toImageConfig } from './settings';
import { fieldInput, fieldLabel } from './styles';

interface LabRef {
  id: string;
  title: string;
  orderNo: number;
  course: { id: string; code: string };
}

interface Props {
  heading: string;
  lab?: LabRef;
  /** image ผูกกับ lab และเริ่มอัปแล้ว */
  onStarted: (labId: string) => void;
}

export default function UploadStep({ heading, lab, onStarted }: Props) {
  const { data: courses = [], isPending, isError } = useQuery({ queryKey: ['courses'], queryFn: coursesService.getAll, enabled: !lab });
  const [courseId, setCourseId] = useState('');
  const [title, setTitle] = useState('');
  const [settings, setSettings] = useState(LAB_DEFAULTS);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // สร้าง lab แล้วแต่ขอลิงก์อัปไม่สำเร็จ: กดซ้ำต้องใช้ lab เดิม ไม่สร้างเพิ่ม
  const created = useRef<LabRef | undefined>(lab);

  const choose = (next: File) => {
    const problem = !/\.tar$/i.test(next.name)
      ? 'This file is not a .tar file. Export your image with docker save.'
      : next.size > MAX_ARCHIVE_BYTES
        ? 'This file is larger than 5 GB.'
        : '';
    setFileError(problem);
    setFile(problem ? null : next);
  };

  const ready = Boolean(file) && (Boolean(lab) || (Boolean(courseId) && title.trim() !== ''));

  const upload = async () => {
    if (!file || !ready || busy) return;
    const config = toImageConfig(settings);
    if (typeof config === 'string') return setError(config);
    setError('');
    setBusy(true);
    try {
      let target = created.current;
      if (!target) {
        const course = courses.find((c) => c.id === courseId)!;
        const made = await labService.create({ courseId, title: title.trim() });
        target = { id: made.id, title: made.title, orderNo: made.orderNo, course: { id: course.id, code: course.code } };
        created.current = target;
      }
      const payload: CreateLabImagePayload = {
        courseId: target.course.id,
        repository: repositoryFor(target.course.code, target.orderNo),
        tag: tagNow(),
        fileSizeBytes: file.size,
        description: target.title,
        ...config,
      };
      const link = await labImageService.createUpload(payload);
      await labService.update(target.id, { imageId: link.imageId });
      // ไฟล์อัปเบื้องหลัง เปลี่ยนหน้าในเว็บได้ (services/labImageUploads.ts)
      void startUpload(link, file, payload);
      onStarted(target.id);
    } catch (e) {
      setError(apiErrorMessage(e, 'Could not start the upload. Please try again.'));
      setBusy(false);
    }
  };

  // lab สร้างไปแล้ว ชื่อกับวิชาแก้ตรงนี้ไม่ได้อีก
  const fixed = created.current;
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void upload();
      }}
    >
      <Panel
        title={heading}
        side={
          <>
            {fixed ? (
              <p className="m-0 text-[15px] leading-normal">
                <strong>{fixed.title}</strong>
                <br />
                {fixed.course.code}
              </p>
            ) : (
              <>
                <label className={fieldLabel}>
                  Course
                  <select value={courseId} onChange={(e) => setCourseId(e.target.value)} disabled={busy || isPending} className={fieldInput}>
                    <option value="">{isPending ? 'Loading…' : 'Choose a course'}</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={fieldLabel}>
                  Lab name
                  <input type="text" maxLength={255} value={title} onChange={(e) => setTitle(e.target.value)} disabled={busy} placeholder="SQL basics" className={fieldInput} />
                </label>
              </>
            )}
            <button type="submit" disabled={!ready || busy} className={cn(primaryButton, 'mt-auto min-h-10 text-[15px]')}>
              {busy ? 'Preparing…' : 'Upload image'}
            </button>
          </>
        }
      >
        <FileDrop accept=".tar" what="image" hint="Docker image archive (.tar), up to 5 GB" file={file} error={fileError} disabled={busy} onFile={choose} />
      </Panel>
      {isError && <ErrorNotice>Could not load your courses. Refresh the page to try again.</ErrorNotice>}
      {!isPending && !isError && !lab && courses.length === 0 && <ErrorNotice>Create a course in Courses management first.</ErrorNotice>}
      {error && <ErrorNotice>{error}</ErrorNotice>}
      <AdvancedSettings values={settings} disabled={busy} onChange={setSettings} />
    </form>
  );
}
