/** เลือกวันแล้วซูมเข้าไปเลือกช่วงเวลา — หนึ่งวันมี 4 ช่วง */
import { useState, type CSSProperties } from 'react';
import type { CalendarEventItem } from '../../services/adminDashboard';
import { cn } from '../../lib/utils';
import { layer } from '../../utils/layer';
import { fromISO, monthGrid, toISO } from '../scheduler/date';
import styles from '../shell/layers.module.css';
import { focusRing } from '../student/ui';
import { MonthNav, WeekHead } from './MonthHead';
import { bangkokNow, blocks, daySlots, monthKey, SLOTS } from './slots';

export interface Picked {
  date: string;
  slot: number;
}

const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
export const shortDay = (date: string) => DAY.format(fromISO(date)).replace(',', '');

const MONTH_MOTION = { '--fade': '320ms', '--move': '420ms', '--wait': '0ms', '--wait-move': '0ms', '--next': 'scale(1.06)', '--past': 'scale(1.06)' };
const DAY_MOTION = { ...MONTH_MOTION, '--wait': '120ms', '--next': 'scale(0.9)', '--past': 'scale(0.9)' };

interface Props {
  month: string;
  onMonth: (month: string) => void;
  events: CalendarEventItem[];
  loading: boolean;
  courseId: string;
  /** null = online */
  room: string | null;
  picked: Picked | null;
  onPick: (picked: Picked) => void;
  label: (event: CalendarEventItem) => string;
}

export default function SlotPicker({ month, onMonth, events, loading, courseId, room, picked, onPick, label }: Props) {
  const [finding, setFinding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  // วันที่เพิ่งปิด ยังต้องเห็นอยู่ระหว่างซูมออก
  const [held, setHeld] = useState('');
  const [origin, setOrigin] = useState('50% 50%');
  const day = open ?? held;
  const now = bangkokNow();
  const want = { courseId, room };
  const [year, m] = month.split('-').map(Number);
  const days = monthGrid(year, m - 1);

  const changeMonth = (next: string) => {
    setOpen(null);
    onMonth(next);
  };
  const zoom = (date: string, index: number) => {
    setOrigin(`${(index % 7) * 14.28 + 7}% ${Math.floor(index / 7) * 18 + 10}%`);
    setOpen(date);
    setHeld(date);
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MonthNav month={month} onChange={changeMonth} />
        <button
          type="button"
          aria-pressed={finding}
          onClick={() => {
            setFinding(!finding);
            setOpen(null);
          }}
          className={cn(
            'inline-flex min-h-10 items-center gap-2 rounded-md border px-[18px] text-[15px] font-semibold transition-colors duration-200',
            finding ? 'border-[#15803D] bg-[#15803D] text-white' : 'border-[#111] bg-white hover:bg-[#F1F1F1]',
            focusRing,
          )}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          {finding ? 'Showing free days' : 'Find available slot'}
        </button>
      </div>

      <div className={styles.stack} aria-busy={loading}>
        <div className={styles.layer} style={{ ...MONTH_MOTION, transformOrigin: origin } as CSSProperties} {...layer(!open)}>
          <div className="overflow-hidden rounded-md border border-[#DDD]">
            <WeekHead />
            <div className="grid grid-cols-[repeat(7,minmax(0,1fr))]">
              {days.map((d, i) => {
                const date = toISO(d);
                if (monthKey(date) !== month) return <span key={date} className="min-h-[104px] border-r border-b border-[#EEE] bg-[#FAFAFA]" />;
                const chosen = picked?.date === date;
                const free = loading ? 0 : daySlots(date, events, want, now).filter((s, k) => s.free && !(chosen && picked.slot === k)).length;
                const past = date < now.date;
                return (
                  <button
                    key={date}
                    type="button"
                    disabled={past || loading}
                    onClick={() => zoom(date, i)}
                    aria-label={`${shortDay(date)}, ${free} free slots${chosen ? ', your class' : ''}`}
                    className={cn(
                      'flex min-h-[104px] min-w-0 flex-col gap-[3px] border-r border-b border-[#EEE] p-1.5 text-left transition-colors duration-250',
                      past ? 'bg-[#FAFAFA]' : finding ? (free > 0 ? 'bg-[#DCFCE7]' : 'bg-[#F4F4F5]') : 'bg-white hover:bg-[#F8F8F8]',
                      chosen && 'outline-3 -outline-offset-3 outline-[#111]',
                      focusRing,
                    )}
                  >
                    <span className="flex flex-wrap items-center justify-between gap-1">
                      <span className={cn('text-xs font-medium', past ? 'text-[#767676]' : date === now.date && 'font-bold text-[#0A6CC2]')}>{d.getDate()}</span>
                      {finding && !past && free > 0 && <span className="rounded-lg bg-[#15803D] px-1.5 py-px text-[10px] font-bold text-white">{free} free</span>}
                    </span>
                    {events
                      .filter((e) => e.date === date && blocks(e, want))
                      .map((e) => (
                        <span
                          key={`${e.id}${e.start}`}
                          className={cn('block max-w-full truncate rounded-[3px] border-l-3 px-[5px] py-0.5 text-[10px] leading-[1.35]', e.mine === false ? 'border-l-[#D97706] bg-[#FFF1E6]' : 'border-l-[#1F4E8C] bg-[#E8EEF7]')}
                        >
                          {e.start} {label(e).split(' · ')[0]}
                        </span>
                      ))}
                    {chosen && <span className="block max-w-full truncate rounded-[3px] bg-[#111] px-[5px] py-0.5 text-[10px] leading-[1.35] text-white">{SLOTS[picked.slot][0]} Your class</span>}
                  </button>
                );
              })}
            </div>
          </div>
          <span className="mt-2 block text-[13px] text-[#555]">
            {loading ? 'Loading bookings…' : finding ? 'Green days still have free slots. Click one to see them.' : 'Each day has 4 slots. Click a day to zoom in and pick a free slot.'}
          </span>
        </div>

        <div className={cn(styles.layer, 'flex flex-col gap-3')} style={{ ...DAY_MOTION, transformOrigin: origin, transitionDelay: open ? undefined : '120ms, 0ms, 120ms' } as CSSProperties} {...layer(Boolean(open))}>
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <button type="button" onClick={() => setOpen(null)} className={cn('min-h-9 rounded-md border border-[#C8C8C8] bg-white px-3.5 text-sm font-semibold hover:bg-[#F1F1F1]', focusRing)}>
              ← Back to month
            </button>
            <span className="text-lg font-bold">{day && `${shortDay(day)} · ${room ?? 'Online'}`}</span>
          </div>
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
            {day &&
              daySlots(day, events, want, now).map((state, i) => {
                const selected = state.free && picked?.date === day && picked.slot === i;
                const [start, end] = SLOTS[i];
                return (
                  <li
                    key={start}
                    className={cn(
                      'flex min-h-16 flex-wrap items-center gap-x-3.5 gap-y-1 rounded-md border px-4 py-2.5',
                      !state.free ? 'border-[#E5E5E5] bg-[#F4F4F5]' : selected ? 'border-[#111] bg-white outline-3 -outline-offset-3 outline-[#111]' : 'border-[#86EFAC] bg-[#F0FDF4]',
                    )}
                  >
                    <span className="min-w-[120px] text-[17px] font-bold tabular-nums">
                      {start}–{end}
                    </span>
                    <span className={cn('min-w-0 flex-1 text-sm', !state.free ? 'text-[#555]' : selected ? 'text-[#111]' : 'text-[#14532D]')}>
                      {state.free ? (selected ? 'Your class' : 'Available') : state.by ? `${state.by.pending ? 'Waiting for approval' : 'Booked'} · ${label(state.by)}` : 'Already started'}
                    </span>
                    {state.free && (
                      <button
                        type="button"
                        aria-pressed={selected}
                        aria-label={`${selected ? 'Selected' : 'Select'} ${start}–${end}`}
                        onClick={() => onPick({ date: day, slot: i })}
                        className={cn('min-h-[38px] rounded-md px-[18px] text-sm font-semibold text-white', selected ? 'bg-[#111]' : 'bg-[#15803D] hover:bg-[#126B33]', focusRing)}
                      >
                        {selected ? 'Selected' : 'Select'}
                      </button>
                    )}
                  </li>
                );
              })}
          </ul>
        </div>
      </div>
    </>
  );
}
