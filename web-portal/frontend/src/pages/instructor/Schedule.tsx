/**
 * Schedule Lab ของอาจารย์: ปฏิทินคาบทุกวิชา + จองคาบ (admin อนุมัติ) — Route: /instructor/schedule (?lab= / ?course= เปิดจองเลย)
 * หน้าตาและจังหวะสลับหน้าตามหน้าจำลอง (web-prototype/src/pages/SchedulePage.jsx)
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { cn } from '../../lib/utils';
import { useStaffLabs } from '../../components/labs/staffLabs';
import BookingFlow from '../../components/schedule/BookingFlow';
import ClassCalendar from '../../components/schedule/ClassCalendar';
import { bangkokNow, mergeCalendars, monthKey } from '../../components/schedule/slots';
import styles from '../../components/shell/layers.module.css';
import { ErrorNotice, focusRing, Notice, primaryButton } from '../../components/student/ui';
import { bookingService, type CalendarEventItem } from '../../services/adminDashboard';
import { layer } from '../../utils/layer';

const MOTION = { '--fade': '400ms', '--move': '560ms', '--wait': '250ms', '--next': 'translateY(16px)', '--past': 'translateY(-16px)' } as CSSProperties;

export default function SchedulePage() {
  const [params, setParams] = useSearchParams();
  const linkedLab = params.get('lab') ?? undefined;
  const linkedCourse = params.get('course') ?? undefined;
  const linked = Boolean(linkedLab || linkedCourse);
  const queryClient = useQueryClient();
  const { courses, data: groups, isPending, isError } = useStaffLabs();

  const [booking, setBooking] = useState(linked);
  // key ใหม่ = เริ่มจองใหม่จากขั้นแรก
  const [round, setRound] = useState(0);
  const [sent, setSent] = useState('');
  const [month, setMonth] = useState(() => monthKey(bangkokNow().date));

  const calendars = useQueries({
    queries: courses.map((c) => ({
      queryKey: ['staff-calendar', c.id, month],
      queryFn: () => bookingService.courseCalendar(c.id, month),
      staleTime: 0,
      refetchOnMount: 'always' as const,
    })),
  });
  const events = mergeCalendars(calendars.map((q) => q.data?.events ?? []));
  const failed = calendars.some((q) => q.isError);

  const names = useMemo(() => {
    const code = new Map(groups.map((g) => [g.course.id, g.course.code]));
    const lab = new Map(groups.flatMap((g) => g.labs.map((l) => [l.id, l.title] as const)));
    return { code, lab };
  }, [groups]);
  const label = (e: CalendarEventItem) =>
    e.mine === false ? 'Another course' : [names.code.get(e.courseId) ?? e.courseName, e.labId && names.lab.get(e.labId)].filter(Boolean).join(' · ');

  const root = useRef<HTMLElement>(null);
  const before = useRef(booking);
  useEffect(() => {
    if (before.current === booking) return;
    before.current = booking;
    window.scrollTo({ top: 0 });
    root.current?.querySelector<HTMLElement>(`[data-head="${booking ? 'book' : 'calendar'}"]`)?.focus({ preventScroll: true });
  }, [booking]);

  useEffect(() => {
    if (!sent) return;
    const id = window.setTimeout(() => setSent(''), 8_000);
    return () => window.clearTimeout(id);
  }, [sent]);

  const close = () => {
    setBooking(false);
    if (linked) setParams({}, { replace: true });
  };
  const open = () => {
    setRound(round + 1);
    setSent('');
    setBooking(true);
  };

  return (
    <section ref={root} className="px-5 pt-8 pb-14 text-[#111] sm:px-10 sm:pt-9">
      <div className={styles.stack} style={MOTION}>
        <div className={cn(styles.layer, 'flex flex-col gap-5')} data-past="true" {...layer(!booking)}>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-2">
              <h1 tabIndex={-1} data-head="calendar" className="m-0 text-[26px] font-semibold outline-none">
                Scheduling
              </h1>
              <p className="m-0 text-[17px]">Book class time for lab service</p>
            </div>
            <button type="button" onClick={open} disabled={groups.length === 0} className={cn(primaryButton, 'min-h-11 gap-2 px-[22px] text-base')}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <path d="M12 5v14" />
                <path d="M5 12h14" />
              </svg>
              Book a lab session
            </button>
          </div>
          <div role="status" className="empty:-mt-5">
            {sent && (
              <div className="flex items-center gap-2.5 rounded-md border border-[#86EFAC] bg-[#ECFDF3] px-4 py-3 text-[15px] text-[#14532D]">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#15803D" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
                  <path d="M5 12l5 5 9-10" />
                </svg>
                Request sent: {sent}. Waiting for admin approval.
              </div>
            )}
          </div>
          {(isError || failed) && <ErrorNotice>Could not load all of your classes. Refresh the page to try again.</ErrorNotice>}
          <ClassCalendar month={month} onMonth={setMonth} events={events.filter((e) => e.mine !== false)} label={label} />
        </div>

        <div className={cn(styles.layer, 'flex max-w-[880px] flex-col gap-7')} {...layer(booking)}>
          <div className="flex flex-col gap-2.5">
            <button type="button" onClick={close} className={cn('min-h-8 self-start rounded text-sm text-[#555] hover:text-[#0A6CC2]', focusRing)}>
              ← Back to schedule
            </button>
            <h1 tabIndex={-1} data-head="book" className="m-0 text-[26px] font-semibold outline-none">
              Book a lab session
            </h1>
            <p className="m-0 text-[17px]">Choose the course, how the class meets, and when</p>
          </div>
          {isPending ? (
            <Notice>Loading your courses…</Notice>
          ) : groups.length === 0 ? (
            <Notice>You have no courses to book for yet.</Notice>
          ) : (
            <BookingFlow
              key={round}
              groups={groups}
              events={events}
              eventsLoading={calendars.some((q) => q.isPending)}
              eventsFailed={failed}
              month={month}
              onMonth={setMonth}
              label={label}
              initialLab={linkedLab}
              initialCourse={linkedCourse}
              onCancel={close}
              onSent={(b, when) => {
                close();
                setSent(when);
                setMonth(monthKey(b.validFrom));
                void queryClient.invalidateQueries({ queryKey: ['staff-calendar'] });
              }}
            />
          )}
        </div>
      </div>
    </section>
  );
}
