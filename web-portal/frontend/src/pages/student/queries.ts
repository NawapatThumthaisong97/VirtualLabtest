import { queryOptions } from '@tanstack/react-query';
import { labService } from '../../services/lab';

/** lab ของวิชา — หน้าเลือกวิชาโหลดไว้แล้ว หน้าเลือก lab ใช้ cache เดียวกัน */
export const courseLabsQuery = (courseId: string) =>
  queryOptions({ queryKey: ['course-labs', courseId], queryFn: () => labService.listByCourse(courseId), enabled: !!courseId });
