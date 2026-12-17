/**
 * เริ่มอัป image: สร้าง lab เป็น draft (ถ้ายังไม่มี) → ขอลิงก์อัป → ผูก image กับ lab → อัปเบื้องหลัง
 * lab มีตั้งแต่ตอนนี้ ปิดหน้าไปแล้วจึงกลับมาทำต่อได้
 */
import { useRef, useState } from 'react';
import type { Courses } from '../../services/courses';
import { labService } from '../../services/lab';
import { apiErrorMessage, labImageService, type CreateLabImagePayload } from '../../services/labImage';
import { setWatchedUpload, startUpload } from '../../services/labImageUploads';
import { repositoryFor, tagNow } from '../../utils/labImageName';
import { toImageConfig, type LabSettings } from './settings';

export interface LabRef {
  id: string;
  title: string;
  orderNo: number;
  course: { id: string; code: string };
}

interface Request {
  file: File;
  settings: LabSettings;
  /** lab ที่มีอยู่แล้ว (อัป image ตัวใหม่แทน) ไม่ส่ง = สร้างใหม่จาก course + title */
  lab?: LabRef;
  course?: Courses;
  title: string;
}

export function useLabUpload(onStarted: (labId: string, imageId: string) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // สร้าง lab แล้วแต่ขอลิงก์อัปไม่สำเร็จ: กดซ้ำต้องใช้ lab เดิม ไม่สร้างเพิ่ม
  const created = useRef<LabRef | undefined>(undefined);

  const start = async ({ file, settings, lab, course, title }: Request) => {
    const config = toImageConfig(settings);
    if (typeof config === 'string') return setError(config);
    setError('');
    setBusy(true);
    try {
      const name = title.trim();
      let target = lab ?? created.current;
      if (!target || (!lab && target.course.id !== course?.id)) {
        if (!course) return;
        const made = await labService.create({ courseId: course.id, title: name });
        target = { id: made.id, title: made.title, orderNo: made.orderNo, course: { id: course.id, code: course.code } };
        created.current = target;
      }
      const payload: CreateLabImagePayload = {
        courseId: target.course.id,
        repository: repositoryFor(target.course.code, target.orderNo),
        tag: tagNow(),
        fileSizeBytes: file.size,
        description: lab ? lab.title : name,
        ...config,
      };
      const link = await labImageService.createUpload(payload);
      await labService.update(target.id, { imageId: link.imageId, ...(lab || target.title === name ? {} : { title: name }) });
      setWatchedUpload(link.imageId);
      void startUpload(link, file, payload);
      created.current = undefined;
      onStarted(target.id, link.imageId);
    } catch (e) {
      setError(apiErrorMessage(e, 'Could not start the upload. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  return { start, busy, error, clearError: () => setError('') };
}
