/** lab ที่ยังทำไม่จบ ให้กลับมาทำต่อได้หลังปิดหน้า */
import { useQueries, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';
import { coursesService, type Courses } from '../../services/courses';
import { labService } from '../../services/lab';
import { labImageService } from '../../services/labImage';
import { describeImageState } from '../instructor/ScanStatusBadge';
import { Badge, Chevron, focusRing } from '../student/ui';

const RECENT_MS = 7 * 24 * 3_600_000;

/** draft ที่มี image แล้ว และ image ยังไม่ผ่าน หรือเพิ่งอัปไม่เกิน 7 วัน (GET /labs ไม่ส่งวันที่สร้าง lab) */
async function findUnfinished(course: Courses) {
  const [labs, images] = await Promise.all([labService.getByCourse(course.id, 'draft'), labImageService.listByCourse(course.id)]);
  return labs.flatMap((lab) => {
    const image = images.find((i) => i.id === lab.imageId);
    if (!image) return [];
    const ok = image.status === 'approved';
    if (ok && Date.now() - new Date(image.createdAt).getTime() > RECENT_MS) return [];
    return [{ lab, course, uploadedAt: image.createdAt, state: ok ? 'Scan passed' : describeImageState(image).label, ok }];
  });
}

export default function UnfinishedLabs() {
  const { data: courses = [] } = useQuery({ queryKey: ['courses'], queryFn: coursesService.getAll });
  const results = useQueries({
    queries: courses.map((course) => ({ queryKey: ['unfinished-labs', course.id], queryFn: () => findUnfinished(course), staleTime: 0, refetchOnMount: 'always' as const })),
  });
  const rows = results.flatMap((r) => r.data ?? []).sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  if (rows.length === 0) return null;
  return (
    <section className="mt-6 flex flex-col gap-3">
      <h3 className="m-0 text-[22px] font-semibold">Continue where you left off</h3>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {rows.map(({ lab, course, state, ok }) => (
          <li key={lab.id}>
            <Link
              to={`/instructor/build/${lab.id}`}
              className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border border-[#D4D4D4] bg-white px-5 py-3 text-[#111] no-underline hover:border-[#111]', focusRing)}
            >
              <span className="min-w-0 flex-1 basis-40 font-semibold [overflow-wrap:anywhere]">{lab.title}</span>
              <span className="text-sm text-[#555]">{course.code}</span>
              <Badge on={ok}>{state}</Badge>
              <Chevron />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
