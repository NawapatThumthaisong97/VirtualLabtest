import { cn } from '../../lib/utils';
import { MONTHS, WEEKDAYS_SHORT } from '../scheduler/date';
import { focusRing } from '../student/ui';
import { shiftMonth } from './slots';

const round = cn('flex size-9 items-center justify-center rounded-full border border-[#D4D4D4] bg-white text-base hover:bg-[#F1F1F1]', focusRing);

export function MonthNav({ month, onChange }: { month: string; onChange: (month: string) => void }) {
  const [year, m] = month.split('-').map(Number);
  return (
    <div className="flex items-center gap-2.5">
      <button type="button" aria-label="Previous month" onClick={() => onChange(shiftMonth(month, -1))} className={round}>
        ‹
      </button>
      <span aria-live="polite" className="min-w-[150px] text-center text-[17px] font-bold">
        {MONTHS[m - 1]} {year}
      </span>
      <button type="button" aria-label="Next month" onClick={() => onChange(shiftMonth(month, 1))} className={round}>
        ›
      </button>
    </div>
  );
}

export function WeekHead() {
  return (
    <div className="grid grid-cols-[repeat(7,minmax(0,1fr))] bg-black text-[13px] font-semibold text-white">
      {WEEKDAYS_SHORT.map((d) => (
        <span key={d} className="px-2 py-2.5">
          {d}
        </span>
      ))}
    </div>
  );
}
