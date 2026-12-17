/** ขั้นที่ 1: วิชาที่ลงเรียน — Route: /courses */
import { useQueries, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';
import { Badge, cardMotion, ErrorNotice, focusRing, Notice, Page, StepLabel } from '../../components/student/ui';
import { courseCover } from '../../constants/courseCover';
import { coursesService, type Courses } from '../../services/courses';
import type { LabSummary } from '../../services/lab';
import { isClassNow } from '../../utils/labTime';
import { useNow } from '../../utils/useNow';
import { courseLabsQuery } from './queries';

function CourseCard({ course, labs, now }: { course: Courses; labs: LabSummary[] | undefined; now: number }) {
  const cover = courseCover(course);
  const classes = labs?.filter((lab) => isClassNow(lab.nextClass, now)).length ?? 0;
  return (
    <Link
      to={`/courses/${course.id}`}
      className={cn('flex flex-col overflow-hidden rounded-md border border-[#D4D4D4] bg-white text-[#111] no-underline shadow-[0_1px_2px_rgba(0,0,0,0.08)]', cardMotion, focusRing)}
    >
      <span className="truncate bg-black px-3.5 py-3 text-center text-[17px] leading-6 font-bold text-white">{course.code}</span>
      <img src={cover.src} alt="" className={cn('block h-[220px] w-full bg-[#252D3A]', cover.uploaded ? 'object-cover' : 'object-contain')} />
      <span className="flex flex-1 flex-col items-start gap-2.5 px-4 pt-3.5 pb-4">
        <span className="flex flex-1 flex-col gap-0.5">
          <span className="text-[17px] font-semibold">{course.name}</span>
          <span className="text-[13px] text-[#333]">{course.lecturerName}</span>
          {labs && <span className="text-[13px] text-[#333]">{labs.length} {labs.length === 1 ? 'lab' : 'labs'}</span>}
        </span>
        {labs && <Badge on={classes > 0}>{classes ? `${classes} class now` : 'No class now'}</Badge>}
      </span>
    </Link>
  );
}

export default function ChooseCoursePage() {
  const now = useNow();
  const { data: courses = [], isPending, isError } = useQuery({ queryKey: ['courses'], queryFn: coursesService.getAll });
  const labs = useQueries({ queries: courses.map((course) => courseLabsQuery(course.id)) });

  return (
    <Page>
      <header className="flex flex-col gap-1.5">
        <StepLabel>Step 1 of 4</StepLabel>
        <h1 className="m-0 text-[26px] font-semibold">Choose your course</h1>
        <p className="m-0 text-base text-[#333]">Courses you're enrolled in.</p>
      </header>
      {isError ? (
        <ErrorNotice>Could not load your courses. Refresh the page to try again.</ErrorNotice>
      ) : isPending ? (
        <Notice>Loading your courses…</Notice>
      ) : courses.length === 0 ? (
        <Notice>You are not enrolled in any course yet. Ask your lecturer to add you.</Notice>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(260px,100%),1fr))] gap-8">
          {courses.map((course, i) => (
            <CourseCard key={course.id} course={course} labs={labs[i]?.data} now={now} />
          ))}
        </div>
      )}
    </Page>
  );
}
