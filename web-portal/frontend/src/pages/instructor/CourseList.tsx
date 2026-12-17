/** Courses management: วิชาที่สอน + สร้างวิชา + เอาวิชาที่ archive ไว้กลับมา — Route: /instructor/courses */
import { useState } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import CourseDialog from '../../components/courses/CourseDialog';
import Plus from '../../components/courses/Plus';
import { archivedQuery, overviewQuery } from '../../components/courses/queries';
import { cardMotion, ErrorNotice, focusRing, ghostButton, Notice, Page, primaryButton } from '../../components/student/ui';
import { courseCover } from '../../constants/courseCover';
import { useToast } from '../../hooks/useToast';
import { cn } from '../../lib/utils';
import { coursesService, type CourseOverview, type Courses } from '../../services/courses';
import { apiErrorMessage } from '../../services/labImage';
import { classWhen, parseUtc } from '../../utils/labTime';
import { useNow } from '../../utils/useNow';

function CourseCard({ course, overview, failed, now }: { course: Courses; overview: CourseOverview | undefined; failed: boolean; now: number }) {
  const cover = courseCover(course);
  const next = overview?.sessions.find((s) => parseUtc(s.endsAt).getTime() > now);
  return (
    <Link
      to={`/instructor/courses/${course.id}`}
      className={cn('flex flex-col overflow-hidden rounded-md border border-[#D4D4D4] bg-white text-[#111] no-underline shadow-[0_1px_2px_rgba(0,0,0,0.08)]', cardMotion, focusRing)}
    >
      <span className="block h-12 flex-none truncate bg-black px-3.5 py-3 text-center text-[17px] leading-6 font-bold text-white">{course.code}</span>
      <img src={cover.src} alt="" className={cn('block h-[200px] w-full bg-[#252D3A]', cover.uploaded ? 'object-cover' : 'object-contain')} />
      <span className="flex flex-1 flex-col gap-2 px-4 pt-3 pb-4">
        <span className="flex-1 text-[17px] font-semibold">{course.name}</span>
        <span className="grid grid-cols-3">
          {(
            [
              [overview?.students, 'student'],
              [overview?.labs, 'lab'],
              [overview?.sessions.length, 'session'],
            ] as const
          ).map(([n, label]) => (
            <span key={label} className="flex flex-col">
              <span className="text-lg leading-[25px] font-bold">{n ?? '–'}</span>
              <span className="text-xs text-[#555]">{n === 1 ? label : `${label}s`}</span>
            </span>
          ))}
        </span>
        <span className="border-t border-[#EEE] pt-2 text-[13px] text-[#333]">
          {overview ? (next ? `Next: ${classWhen(next)}` : 'No upcoming class') : failed ? 'Could not load the details' : 'Loading…'}
        </span>
      </span>
    </Link>
  );
}

function Archived() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data: courses = [] } = useQuery(archivedQuery);
  const restore = useMutation({
    mutationFn: (course: Courses) => coursesService.restore(course.id),
    onSuccess: async (_, course) => {
      await queryClient.invalidateQueries({ queryKey: ['courses'] });
      toast.success(`${course.code} restored`);
    },
    onError: (e) => toast.error('Could not restore the course', apiErrorMessage(e)),
  });
  if (courses.length === 0) return null;
  return (
    <details className="mt-4">
      <summary className={cn('w-fit cursor-pointer rounded text-[15px] font-semibold', focusRing)}>Archived courses ({courses.length})</summary>
      <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0">
        {courses.map((course) => (
          <li key={course.id} className="flex items-center justify-between gap-4 rounded-md border border-[#DDD] px-4 py-2.5 text-[15px]">
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {course.code} · {course.name}
            </span>
            <button type="button" disabled={restore.isPending} onClick={() => restore.mutate(course)} aria-label={`Restore ${course.code}`} className={cn(ghostButton, 'min-h-[34px] flex-none px-3.5 text-sm')}>
              Restore
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}

export default function CourseListPage() {
  const now = useNow();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const { data: courses = [], isPending, isError } = useQuery({ queryKey: ['courses'], queryFn: coursesService.getAll });
  const overviews = useQueries({ queries: courses.map((c) => overviewQuery(c.id)) });

  return (
    <Page className="max-w-[1120px] gap-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="m-0 text-[28px] leading-10 font-semibold">Courses management</h1>
          <p className="m-0 text-[17px] text-[#333]">Your courses this semester. Manage students, labs and class sessions in one place.</p>
        </div>
        <button type="button" onClick={() => setCreating(true)} className={cn(primaryButton, 'h-11 px-5 text-[15px]')}>
          <Plus />
          New course
        </button>
      </header>
      {isError ? (
        <ErrorNotice>Could not load your courses. Refresh the page to try again.</ErrorNotice>
      ) : isPending ? (
        <Notice>Loading your courses…</Notice>
      ) : courses.length === 0 ? (
        <Notice>You have no courses yet. Create one with New course.</Notice>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(280px,100%),1fr))] gap-8">
          {courses.map((course, i) => (
            <CourseCard key={course.id} course={course} overview={overviews[i]?.data} failed={Boolean(overviews[i]?.isError)} now={now} />
          ))}
        </div>
      )}
      <Archived />
      {creating && <CourseDialog onClose={() => setCreating(false)} onSaved={(course) => navigate(`/instructor/courses/${course.id}`)} />}
    </Page>
  );
}
