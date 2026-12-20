import { queryOptions } from '@tanstack/react-query';
import { coursesService } from '../../services/courses';

// คาบ / นักศึกษา / ค่าใช้จ่ายเปลี่ยนจากหน้าอื่นและจากคนอื่นได้ เปิดหน้าเมื่อไรถามใหม่เสมอ
const fresh = { staleTime: 0, refetchOnMount: 'always' } as const;

export const overviewQuery = (courseId: string) =>
  queryOptions({ queryKey: ['course-overview', courseId], queryFn: () => coursesService.getOverview(courseId), ...fresh });
export const studentsQuery = (courseId: string) =>
  queryOptions({ queryKey: ['course-students', courseId], queryFn: () => coursesService.getStudents(courseId), ...fresh });
export const archivedQuery = queryOptions({ queryKey: ['courses', 'archived'], queryFn: coursesService.getArchived, ...fresh });
