/** lab ทุกตัวของวิชาที่สอน พร้อม image + จำนวนนักศึกษา — ใช้ใน Lab list และ Schedule Lab */
import { queryOptions, useQueries, useQuery } from '@tanstack/react-query';
import { coursesService, type Courses } from '../../services/courses';
import { labService, type Lab } from '../../services/lab';
import { labImageService, type LabImage } from '../../services/labImage';

export interface CourseLabs {
  course: Courses;
  labs: Lab[];
  images: LabImage[];
  /** ไม่นับ TA ตรงกับที่ระบบเปิดเครื่องให้ในคาบ online */
  students: number;
}

export const courseLabsQuery = (course: Courses) =>
  queryOptions({
    queryKey: ['staff-labs', course.id],
    queryFn: async (): Promise<CourseLabs> => {
      const [labs, images, people] = await Promise.all([
        labService.getByCourse(course.id),
        labImageService.listByCourse(course.id),
        coursesService.getStudents(course.id),
      ]);
      return { course, labs, images, students: people.filter((p) => p.roleInCourse === 'student').length };
    },
    staleTime: 0,
    refetchOnMount: 'always',
  });

export function useStaffLabs() {
  const courses = useQuery({ queryKey: ['courses'], queryFn: coursesService.getAll });
  const results = useQueries({ queries: (courses.data ?? []).map(courseLabsQuery) });
  return {
    courses: courses.data ?? [],
    data: results.flatMap((r) => (r.data ? [r.data] : [])),
    isPending: courses.isPending || results.some((r) => r.isPending),
    isError: courses.isError || results.some((r) => r.isError),
  };
}
