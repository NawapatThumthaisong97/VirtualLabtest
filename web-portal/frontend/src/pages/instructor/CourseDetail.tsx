/** วิชาเดียว: นักศึกษา / lab / คาบ — Route: /instructor/courses/:courseId (?tab=labs|sessions) */
import { useRef, useState, type KeyboardEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import ConfirmModal from '../../components/ConfirmModal';
import CourseDialog from '../../components/courses/CourseDialog';
import LabsTab from '../../components/courses/LabsTab';
import { overviewQuery } from '../../components/courses/queries';
import SessionsTab from '../../components/courses/SessionsTab';
import StudentsTab from '../../components/courses/StudentsTab';
import { usd } from '../../components/labs/cost';
import { courseLabsQuery } from '../../components/labs/staffLabs';
import { BackLink, ErrorNotice, focusRing, ghostButton, Notice, Page } from '../../components/student/ui';
import { courseCover } from '../../constants/courseCover';
import { useToast } from '../../hooks/useToast';
import { cn } from '../../lib/utils';
import { coursesService, type Courses } from '../../services/courses';
import { apiErrorMessage } from '../../services/labImage';

const TABS = ['students', 'labs', 'sessions'] as const;
type Tab = (typeof TABS)[number];
const LABELS: Record<Tab, string> = { students: 'Students', labs: 'Labs', sessions: 'Sessions' };

function Tile({ label, value, dark }: { label: string; value: string | number | undefined; dark?: boolean }) {
  return (
    <div className={cn('flex h-[75px] flex-col justify-center gap-0.5 rounded-md px-3.5', dark ? 'bg-[#111] text-white' : 'bg-[#F4F4F4]')}>
      <dt className={cn('text-xs', dark ? 'text-[#D4D4D4]' : 'text-[#555]')}>{label}</dt>
      <dd className="m-0 text-[22px] leading-7 font-bold">{value ?? '–'}</dd>
    </div>
  );
}

function Detail({ course }: { course: Courses }) {
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t === params.get('tab')) ?? 'students';
  const tabs = useRef<HTMLDivElement>(null);
  const [dialog, setDialog] = useState<'edit' | 'archive' | null>(null);
  const overview = useQuery(overviewQuery(course.id));
  const group = useQuery({ ...courseLabsQuery(course), enabled: tab !== 'students' });
  const cover = courseCover(course);

  const archive = useMutation({
    mutationFn: () => coursesService.archive(course.id),
    onSuccess: async () => {
      // ถามรายการวิชาใหม่ก่อนกลับไป ไม่งั้นการ์ดวิชานี้ยังอยู่ (ทั้งเว็บปิด refetchOnMount ไว้)
      await queryClient.invalidateQueries({ queryKey: ['courses'], exact: true, refetchType: 'all' });
      navigate('/instructor/courses');
      toast.success(`${course.code} archived`);
    },
    onError: (e) => {
      setDialog(null);
      toast.error('Could not archive the course', apiErrorMessage(e));
    },
  });

  const open = (next: Tab) => setParams(next === 'students' ? {} : { tab: next }, { replace: true });
  const onKey = (e: KeyboardEvent) => {
    const move = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!move) return;
    e.preventDefault();
    const i = (TABS.indexOf(tab) + move + TABS.length) % TABS.length;
    open(TABS[i]);
    tabs.current?.querySelectorAll('button')[i].focus();
  };
  const counts = { students: overview.data?.students, labs: overview.data?.labs, sessions: overview.data?.sessions.length };

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <img src={cover.src} alt="" className="size-[72px] flex-none rounded-md bg-[#252D3A] object-cover" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 className="m-0 text-[26px] leading-9 font-semibold [overflow-wrap:anywhere]">
              {course.code} · {course.name}
            </h1>
            <p className="m-0 text-[15px] text-[#333]">{[course.semester && `Semester ${course.semester}`, course.lecturerName].filter(Boolean).join(' · ')}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setDialog('edit')} className={cn(ghostButton, 'h-[38px] px-3.5 text-sm')}>
            Edit course
          </button>
          <button type="button" onClick={() => setDialog('archive')} className={cn(ghostButton, 'h-[38px] px-3.5 text-sm')}>
            Archive
          </button>
        </div>
      </header>

      <dl className="m-0 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Students" value={counts.students} />
        <Tile label="Labs" value={counts.labs} />
        <Tile label="Sessions booked" value={counts.sessions} />
        <Tile label="AWS cost so far (est.)" value={overview.data && usd(overview.data.awsCostUsd)} dark />
      </dl>
      {overview.isError && <ErrorNotice>Could not load the course numbers. Refresh the page to try again.</ErrorNotice>}

      <div className="flex flex-col gap-6">
        <div ref={tabs} role="tablist" aria-label="Course" onKeyDown={onKey} className="flex gap-1 overflow-x-auto border-b border-[#D4D4D4]">
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              id={`tab-${t}`}
              aria-selected={t === tab}
              aria-controls="course-panel"
              tabIndex={t === tab ? 0 : -1}
              onClick={() => open(t)}
              className={cn(
                'flex h-[46px] flex-none items-center gap-2 border-b-3 px-[18px] text-base font-semibold',
                t === tab ? 'border-black text-[#111]' : 'border-transparent text-[#555] hover:text-[#111]',
                focusRing,
                'focus-visible:-outline-offset-2',
              )}
            >
              {LABELS[t]}{' '}
              {counts[t] !== undefined && <span className="rounded-[10px] bg-[#F1F1F1] px-2 text-xs leading-5 font-bold text-[#333]">{counts[t]}</span>}
            </button>
          ))}
        </div>
        <div role="tabpanel" id="course-panel" aria-labelledby={`tab-${tab}`}>
          {tab === 'students' ? (
            <StudentsTab courseId={course.id} />
          ) : group.isError || (tab === 'sessions' && overview.isError) ? (
            <ErrorNotice>Could not load this tab. Refresh the page to try again.</ErrorNotice>
          ) : !group.data || (tab === 'sessions' && !overview.data) ? (
            <Notice>Loading…</Notice>
          ) : tab === 'labs' ? (
            <LabsTab group={group.data} />
          ) : (
            <SessionsTab sessions={overview.data!.sessions} group={group.data} />
          )}
        </div>
      </div>

      {dialog === 'edit' && (
        <CourseDialog
          course={course}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            toast.success('Course saved');
          }}
        />
      )}
      <ConfirmModal
        isOpen={dialog === 'archive'}
        onClose={() => setDialog(null)}
        onConfirm={() => archive.mutate()}
        title={`Archive ${course.code}?`}
        message="Students and lecturers no longer see this course or its labs. Nothing is deleted, and you can restore it from Courses management."
        confirmText="Archive"
        variant="warning"
        isLoading={archive.isPending}
      />
    </>
  );
}

export default function CourseDetailPage() {
  const { courseId = '' } = useParams();
  const { data: course, error } = useQuery({
    queryKey: ['courses', 'detail', courseId],
    queryFn: () => coursesService.getById(courseId),
    staleTime: 0,
    refetchOnMount: 'always',
  });
  return (
    <Page className="max-w-[1120px] gap-6">
      <BackLink to="/instructor/courses">Courses</BackLink>
      {course ? <Detail key={course.id} course={course} /> : error ? <ErrorNotice>{apiErrorMessage(error, 'Could not load this course. Refresh the page to try again.')}</ErrorNotice> : <Notice>Loading this course…</Notice>}
    </Page>
  );
}
