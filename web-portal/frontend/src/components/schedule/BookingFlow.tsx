/** จองคาบ 3 ขั้น: วิชา + รูปแบบ → วันเวลา → ค่าใช้จ่าย + ส่งคำขอให้ admin อนุมัติ */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import calculator from '../../assets/instructor/calculator.jpg';
import online from '../../assets/instructor/session-online.jpg';
import onsite from '../../assets/instructor/session-onsite.jpg';
import { courseCover } from '../../constants/courseCover';
import { cn } from '../../lib/utils';
import { bookingService, type BookingItem, type CalendarEventItem, type ClassMode } from '../../services/adminDashboard';
import { apiErrorMessage, isImageReady } from '../../services/labImage';
import { layer } from '../../utils/layer';
import { fieldInput, fieldLabel, secondaryButton } from '../building/styles';
import { CostTile, estimateNote, formula, hoursLabel, MachinePrice, onlineCost, usd } from '../labs/cost';
import type { CourseLabs } from '../labs/staffLabs';
import { fromISO } from '../scheduler/date';
import styles from '../shell/layers.module.css';
import { ErrorNotice, focusRing, primaryButton } from '../student/ui';
import SlotPicker, { shortDay, type Picked } from './SlotPicker';
import { monthKey, SLOT_MINUTES, SLOTS } from './slots';

const STEPS = ['Course & session', 'Date & time', 'AWS cost & send'];
const MOTION = { '--fade': '380ms', '--move': '520ms', '--wait': '220ms', '--wait-move': '220ms', '--next': 'translateX(24px)', '--past': 'translateX(-24px)' } as CSSProperties;

const MODES: { mode: ClassMode; image: string; title: string; text: string }[] = [
  { mode: 'onsite', image: onsite, title: 'On-site session', text: 'Everyone uses the lab room machines on campus' },
  { mode: 'online', image: online, title: 'Online session', text: 'Every student joins from home; the lab runs in the cloud' },
];

const ring = (on: boolean) => (on ? 'outline-3 -outline-offset-3 outline-[#111]' : '');
const circle = cn('flex size-10 items-center justify-center rounded-full border border-[#C8C8C8] bg-white text-lg leading-none hover:bg-[#F1F1F1]', focusRing);

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3.5">
      <h2 className="m-0 text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

interface Props {
  groups: CourseLabs[];
  events: CalendarEventItem[];
  eventsLoading: boolean;
  eventsFailed: boolean;
  month: string;
  onMonth: (month: string) => void;
  label: (event: CalendarEventItem) => string;
  /** lab ที่กดจองมาจากหน้า lab */
  initialLab?: string;
  /** วิชาที่กดจองมาจากหน้าวิชา */
  initialCourse?: string;
  onCancel: () => void;
  onSent: (booking: BookingItem, when: string) => void;
}

export default function BookingFlow({ groups, events, eventsLoading, eventsFailed, month, onMonth, label, initialLab, initialCourse, onCancel, onSent }: Props) {
  const initial = groups.find((g) => g.labs.some((l) => l.id === initialLab));
  const [step, setStep] = useState(0);
  const [courseId, setCourseId] = useState(initial?.course.id ?? groups.find((g) => g.course.id === initialCourse)?.course.id ?? '');
  const [pickedLab, setPickedLab] = useState(initial ? initialLab! : '');
  const [mode, setMode] = useState<ClassMode | null>(null);
  const [pickedRoom, setPickedRoom] = useState('');
  const [when, setWhen] = useState<Picked | null>(null);
  /** null = นักศึกษาทุกคนในวิชา */
  const [custom, setCustom] = useState<string | null>(null);

  const group = groups.find((g) => g.course.id === courseId);
  // จองได้เฉพาะ lab ที่ image ผ่านแล้ว (backend เช็กซ้ำ)
  const imageOf = (id: string | null) => group?.images.find((i) => i.id === id && isImageReady(i));
  const bookable = group?.labs.filter((l) => imageOf(l.imageId)) ?? [];
  const lab = bookable.find((l) => l.id === pickedLab) ?? bookable[0];
  const machine = imageOf(lab?.imageId ?? null)?.machine;

  const options = useQuery({ queryKey: ['booking-options', courseId], queryFn: () => bookingService.courseOptions(courseId), enabled: Boolean(courseId) });
  const rooms = options.data?.rooms ?? [];
  const room = rooms.find((r) => r.room === pickedRoom) ?? rooms[0];

  const enrolled = group?.students ?? 0;
  // คาบ online ระบบเปิดเครื่องให้ทุกคนที่ลงทะเบียน กำหนดจำนวนเองไม่ได้
  const students = mode === 'online' || custom === null ? enrolled : Math.max(0, parseInt(custom, 10) || 0);
  const people = `${students} ${students === 1 ? 'student' : 'students'}`;
  const where = mode === 'online' ? 'online' : `in ${room?.room ?? 'the lab room'}`;
  const time = when ? SLOTS[when.slot] : null;

  const send = useMutation({
    mutationFn: () =>
      bookingService.sendRequest({
        courseId,
        labId: lab!.id,
        mode: mode!,
        weekday: (fromISO(when!.date).getDay() + 6) % 7,
        startTime: time![0],
        endTime: time![1],
        validFrom: when!.date,
        validUntil: when!.date,
        ...(mode === 'onsite' ? { room: room!.room, machines: students } : {}),
      }),
    onSuccess: (booking) => onSent(booking, `${group!.course.code} on ${shortDay(when!.date)}, ${time![0]}–${time![1]} ${where}`),
  });

  const ready = [Boolean(lab && mode && (mode === 'onsite' || enrolled > 0)), Boolean(when && students > 0 && (mode === 'online' || room)), !send.isPending][step];
  // เลื่อนหลังวาดขั้นใหม่แล้ว ถ้าเลื่อนตอนกดปุ่ม browser จะยกเลิกให้เองเมื่อปุ่มถูกปิด
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    window.scrollTo({ top: 0, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [step]);
  const back = () => {
    send.reset();
    if (step === 0) onCancel();
    else setStep(step - 1);
  };
  const forward = () => {
    if (step === 2) return send.mutate();
    setStep(step + 1);
  };
  // เปลี่ยนวิชา / รูปแบบ / ห้อง แล้วช่วงที่เลือกไว้อาจไม่ว่างอีก
  const pickCourse = (id: string) => {
    if (id === courseId) return;
    setCourseId(id);
    setPickedLab('');
    setWhen(null);
    setCustom(null);
  };
  const pickMode = (next: ClassMode) => {
    if (next === mode) return;
    setMode(next);
    setWhen(null);
  };

  const cost = machine ? onlineCost(machine, mode === 'online' ? students : 0, SLOT_MINUTES) : null;

  return (
    <>
      <ol aria-label="Booking progress" className="m-0 flex list-none flex-wrap items-center gap-2.5 p-0">
        {STEPS.map((name, i) => (
          <li key={name} aria-current={i === step ? 'step' : undefined} className={cn('flex items-center gap-2 text-sm font-semibold', i <= step ? 'text-[#111]' : 'text-[#6B6B6B]')}>
            <span className={cn('inline-flex size-[26px] items-center justify-center rounded-full text-[13px] text-white transition-colors duration-250', i <= step ? 'bg-black' : 'bg-[#767676]')}>{i + 1}</span>
            {name}
            {i < 2 && <span aria-hidden="true" className="ml-1 hidden h-0.5 w-10 bg-[#D4D4D4] sm:inline-block" />}
          </li>
        ))}
      </ol>

      <div className={styles.stack} style={MOTION}>
        <div className={cn(styles.layer, 'flex flex-col gap-7')} data-past={step > 0} {...layer(step === 0)}>
          <Section title="Select your course">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6">
              {groups.map(({ course }) => {
                const cover = courseCover(course);
                return (
                  <button
                    key={course.id}
                    type="button"
                    aria-pressed={course.id === courseId}
                    onClick={() => pickCourse(course.id)}
                    className={cn('flex flex-col overflow-hidden rounded-md text-center shadow-[0_1px_2px_rgba(0,0,0,0.08)]', focusRing, ring(course.id === courseId))}
                  >
                    <span className="w-full truncate bg-black px-3 py-2.5 text-base font-bold text-white">{course.code}</span>
                    <img src={cover.src} alt="" className={cn('block h-[120px] w-full bg-[#252D3A]', cover.uploaded ? 'object-cover' : 'object-contain')} />
                    <span className="w-full flex-1 bg-[#F4F4F5] px-2.5 py-2 text-[13px] text-[#333]">{course.name}</span>
                  </button>
                );
              })}
            </div>
          </Section>
          <Section title="Select the lab">
            <label className={fieldLabel}>
              Labs associated with {group?.course.code ?? 'the course you pick'}
              <select value={lab?.id ?? ''} disabled={bookable.length === 0} onChange={(e) => setPickedLab(e.target.value)} className={cn(fieldInput, 'h-10 max-w-[420px]')}>
                {!group && <option value="">Pick a course first</option>}
                {group && bookable.length === 0 && <option value="">No lab is ready to book</option>}
                {group?.labs.map((l) => (
                  <option key={l.id} value={l.id} disabled={!imageOf(l.imageId)}>
                    {l.title}
                    {imageOf(l.imageId) ? '' : ' (no approved image)'}
                  </option>
                ))}
              </select>
            </label>
          </Section>
          <Section title="Class session">
            <div className="grid gap-6 sm:grid-cols-2">
              {MODES.map((m) => (
                <button
                  key={m.mode}
                  type="button"
                  aria-pressed={mode === m.mode}
                  onClick={() => pickMode(m.mode)}
                  className={cn('flex flex-col items-center gap-1.5 overflow-hidden rounded-md border border-[#D4D4D4] bg-white pb-4 text-center shadow-[0_1px_2px_rgba(0,0,0,0.08)]', focusRing, ring(mode === m.mode))}
                >
                  <img src={m.image} alt="" className="block size-[200px] object-contain" />
                  <span className="text-lg font-bold">{m.title}</span>
                  <span className="px-4 text-[13px] text-[#555]">{m.text}</span>
                </button>
              ))}
            </div>
            {mode === 'online' && group && enrolled === 0 && <ErrorNotice>No students are enrolled in {group.course.code} yet, so there is nobody to open cloud machines for.</ErrorNotice>}
          </Section>
        </div>

        <div className={cn(styles.layer, 'flex flex-col gap-7')} data-past={step > 1} {...layer(step === 1)}>
          <Section title="Date and time">
            {mode === 'online' ? (
              <div className="rounded-md bg-[#F1EBFD] px-3.5 py-3 text-sm text-[#3B1A7A]">Online class: it runs in the cloud, so you don’t need a lab room. Only your course’s own classes can block a slot.</div>
            ) : (
              <div className="flex flex-col gap-2">
                <span className="text-[13px] font-semibold">Lab room</span>
                {options.isSuccess && rooms.length === 0 && <ErrorNotice>We could not read the lab rooms right now. Try again later, or book an online session.</ErrorNotice>}
                {options.isError && <ErrorNotice>{apiErrorMessage(options.error, 'Could not load the lab rooms.')}</ErrorNotice>}
                <div className="grid grid-cols-[repeat(auto-fill,minmax(min(220px,100%),1fr))] gap-3">
                  {rooms.map((r) => {
                    const count = events.filter((e) => e.room === r.room && monthKey(e.date) === month).length;
                    const fits = students <= r.pcsTotal;
                    return (
                      <button
                        key={r.room}
                        type="button"
                        aria-pressed={r.room === room?.room}
                        onClick={() => {
                          if (r.room === room?.room) return;
                          setPickedRoom(r.room);
                          setWhen(null);
                        }}
                        className={cn('flex flex-col gap-1 rounded-md border border-[#D4D4D4] bg-white px-3.5 py-3 text-left', focusRing, ring(r.room === room?.room))}
                      >
                        <span className="text-base font-bold">{r.room}</span>
                        <span className="text-[13px] text-[#555]">
                          {r.pcsTotal} {r.pcsTotal === 1 ? 'seat' : 'seats'} · {count} {count === 1 ? 'booking' : 'bookings'} this month
                        </span>
                        <span className={cn('text-xs font-semibold', fits ? 'text-[#15803D]' : 'text-[#B45309]')}>
                          {fits ? `Fits all ${people}` : `Only ${r.pcsTotal} ${r.pcsTotal === 1 ? 'seat' : 'seats'} for ${people}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {eventsFailed && <ErrorNotice>Could not load the bookings, so free slots may be wrong. Refresh the page to try again.</ErrorNotice>}
            <SlotPicker
              key={`${courseId}${mode}${room?.room}`}
              month={month}
              onMonth={onMonth}
              events={events}
              loading={eventsLoading}
              courseId={courseId}
              room={mode === 'online' ? null : (room?.room ?? null)}
              picked={when}
              onPick={setWhen}
              label={label}
            />
            <span aria-live="polite" className="text-[15px]">
              {when && time ? `Selected: ${shortDay(when.date)}, ${time[0]}–${time[1]} ${where}` : 'No slot selected yet. Pick a day, then a free slot.'}
            </span>
          </Section>
          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-semibold">Students</span>
            {mode === 'online' || custom === null ? (
              <div className="flex flex-wrap items-center gap-3 rounded-md border border-[#DDD] bg-[#F4F4F5] px-3.5 py-3">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="9" cy="8" r="3.2" />
                  <path d="M3.5 19c.8-3 3-4.6 5.5-4.6s4.7 1.6 5.5 4.6" />
                  <circle cx="17" cy="9" r="2.5" />
                  <path d="M16 14.6c2.1.1 3.7 1.5 4.4 4.4" />
                </svg>
                <span className="min-w-0 flex-1 text-[15px]">
                  Allocated to all students in <strong>{group?.course.code}</strong> · {enrolled} {enrolled === 1 ? 'student' : 'students'}
                </span>
                {mode === 'onsite' && (
                  <button type="button" onClick={() => setCustom(String(enrolled || 1))} className={cn('min-h-9 rounded-md border border-[#C8C8C8] bg-white px-4 text-sm font-semibold hover:bg-[#F1F1F1]', focusRing)}>
                    Edit
                  </button>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2.5">
                <button type="button" aria-label="Fewer students" onClick={() => setCustom(String(Math.max(1, students - 1)))} className={circle}>
                  −
                </button>
                <input type="number" min={1} max={200} value={custom} aria-label="Number of students" onChange={(e) => setCustom(e.target.value)} className={cn(fieldInput, 'h-10 w-20 text-center text-base font-semibold')} />
                <button type="button" aria-label="More students" onClick={() => setCustom(String(Math.min(200, students + 1)))} className={circle}>
                  +
                </button>
                <button type="button" onClick={() => setCustom(null)} className={cn('min-h-9 rounded px-3 text-sm text-[#0A6CC2] underline', focusRing)}>
                  Allocate to all {enrolled} students
                </button>
              </div>
            )}
          </div>
          <p className="m-0 text-[15px]">Lab machines are prepared automatically before class starts.</p>
        </div>

        <div className={cn(styles.layer, 'flex flex-col gap-7')} {...layer(step === 2)}>
          <Section title="Calculate AWS cost">
            <div className="flex flex-wrap items-stretch gap-6 rounded-md border border-[#DDD] p-5">
              <img src={calculator} alt="" className="h-36 w-[130px] flex-none self-center object-contain" />
              <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-3.5">
                {machine && <MachinePrice machine={machine} />}
                {mode === 'online' && !cost ? (
                  <p className="m-0 text-[15px]">This lab asks for more CPU or memory than any AWS machine we offer, so it cannot run online.</p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <CostTile label="Cloud machine-hours per class">{hoursLabel(cost?.machineHours ?? 0)}</CostTile>
                    <CostTile label="Cost per class" dark>
                      {usd(cost?.total ?? 0)}
                    </CostTile>
                  </div>
                )}
                <span className="text-[13px] leading-normal text-[#555]">
                  {mode === 'onsite' ? 'On-site classes run on the lab room machines, so there is no AWS cost.' : machine && `${formula(machine, students, SLOT_MINUTES)}. ${estimateNote(machine)}`}
                </span>
              </div>
            </div>
          </Section>
          <section className="overflow-hidden rounded-md border border-[#DDD]">
            <h2 className="m-0 bg-black px-5 py-3 text-base font-semibold text-white">Summary</h2>
            <div className="flex flex-col gap-3.5 px-5 py-[18px]">
              <span className="text-[15px]">
                {lab && when && time && (
                  <>
                    <strong>{lab.title}</strong> for {people} {where}, {shortDay(when.date)}, {time[0]}–{time[1]}
                  </>
                )}
              </span>
              <span className="text-sm text-[#555]">An admin reviews every request. You get an email when it is approved or rejected.</span>
            </div>
          </section>
          {send.isError && <ErrorNotice>{apiErrorMessage(send.error, 'Could not send the request. Please try again.')}</ErrorNotice>}
        </div>
      </div>

      <div className="flex justify-between gap-3">
        <button type="button" onClick={back} className={cn(secondaryButton, 'px-[22px] text-base')}>
          {step === 0 ? 'Cancel' : '← Back'}
        </button>
        <button
          type="button"
          disabled={!ready || (step === 2 && mode === 'online' && !machine)}
          onClick={forward}
          className={cn(primaryButton, 'min-h-11 px-[26px] text-base transition-opacity duration-200 disabled:opacity-40')}
        >
          {step < 2 ? 'Continue' : send.isPending ? 'Sending…' : 'Send request'}
        </button>
      </div>
    </>
  );
}
