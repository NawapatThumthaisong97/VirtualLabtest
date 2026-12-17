/** ปฏิทินคาบของทุกวิชาที่สอน รวมคำขอที่รออนุมัติ */
import type { CalendarEventItem } from '../../services/adminDashboard';
import { cn } from '../../lib/utils';
import { monthGrid, toISO } from '../scheduler/date';
import { MonthNav, WeekHead } from './MonthHead';
import { bangkokNow, monthKey } from './slots';

const LEGEND = [
  ['On-site', 'bg-[#1F4E8C]'],
  ['Online', 'bg-[#6D28D9]'],
  ['Waiting for approval', 'border border-dashed border-[#B45309] bg-[#FFFBEB]'],
] as const;

const look = (e: CalendarEventItem) =>
  e.pending
    ? 'border-l-[#B45309] bg-[#FFFBEB] outline-1 -outline-offset-1 outline-dashed outline-[#B45309]'
    : e.mode === 'online'
      ? 'border-l-[#6D28D9] bg-[#F1EBFD]'
      : 'border-l-[#1F4E8C] bg-[#E8EEF7]';

interface Props {
  month: string;
  events: CalendarEventItem[];
  /** "SE301 · SQL basics" */
  label: (event: CalendarEventItem) => string;
  onMonth: (month: string) => void;
}

export default function ClassCalendar({ month, events, label, onMonth }: Props) {
  const [year, m] = month.split('-').map(Number);
  const today = bangkokNow().date;
  return (
    <>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <h2 className="m-0 text-[22px] font-semibold">Your classes</h2>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-[#333]">
          {LEGEND.map(([name, color]) => (
            <span key={name} className="inline-flex items-center gap-1.5">
              <span className={cn('size-3 rounded-[3px]', color)} />
              {name}
            </span>
          ))}
          <MonthNav month={month} onChange={onMonth} />
        </div>
      </div>
      <div className="overflow-x-auto rounded-md border border-[#DDD]">
        <div className="min-w-[640px]">
          <WeekHead />
          <div className="grid grid-cols-[repeat(7,minmax(0,1fr))]">
            {monthGrid(year, m - 1).map((day) => {
              const date = toISO(day);
              const inside = monthKey(date) === month;
              return (
                <div key={date} className={cn('flex min-h-24 flex-col gap-1 border-r border-b border-[#EEE] p-1.5', !inside && 'bg-[#FAFAFA]')}>
                  <span className={cn('text-xs font-medium', !inside ? 'text-[#6B6B6B]' : date === today && 'font-bold text-[#0A6CC2]')}>{day.getDate()}</span>
                  {events
                    .filter((e) => e.date === date)
                    .map((e) => {
                      const full = `${label(e)}, ${e.start}–${e.end}${e.room ? `, ${e.room}` : ''}${e.pending ? ' (waiting for approval)' : ''}`;
                      return (
                        <span key={`${e.id}${e.start}`} title={full} className={cn('truncate rounded-[3px] border-l-3 px-1.5 py-[3px] text-[11px] leading-[1.35]', look(e))}>
                          {e.start} {label(e)}
                        </span>
                      );
                    })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}
