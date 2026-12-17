import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';
import type { Lab } from '../../services/lab';
import type { LabImage } from '../../services/labImage';
import { classDate, parseUtc } from '../../utils/labTime';
import { cardMotion, focusRing } from '../student/ui';
import { onlineCost, usd } from './cost';
import { LabPlaceIcon, placeOf, Tags } from './parts';

export const classMinutes = (lab: Lab) =>
  lab.nextClass ? (parseUtc(lab.nextClass.endsAt).getTime() - parseUtc(lab.nextClass.startsAt).getTime()) / 60_000 : 120;

function classCost(lab: Lab, image: LabImage | undefined, students: number): string {
  const place = placeOf(lab);
  if (place === 'onsite') return '$0.00';
  if (place === null || !image?.machine) return '—';
  return usd(onlineCost(image.machine, students, classMinutes(lab)).total);
}

export default function LabCard({ lab, image, students }: { lab: Lab; image: LabImage | undefined; students: number }) {
  const room = lab.nextClass ? (lab.nextClass.online ? '— (cloud)' : (lab.nextClass.room ?? '—')) : '—';
  const rows = [
    ['Students', `${students} ${students === 1 ? 'student' : 'students'}`],
    ['Room', room],
    ['Cost per class', classCost(lab, image, students)],
    ['Date', lab.nextClass ? classDate(lab.nextClass) : 'Not scheduled'],
  ];
  return (
    <Link
      to={`/instructor/labs/${lab.id}`}
      className={cn('flex min-h-[150px] flex-col gap-3.5 rounded-md border border-[#BDBDBD] bg-white px-[18px] pt-[18px] pb-4 text-[#111] no-underline', cardMotion, focusRing)}
    >
      <span className="flex items-start justify-between gap-2.5">
        <span className="flex min-w-0 flex-col gap-1.5">
          <span role="heading" aria-level={3} className="text-lg leading-[1.3] font-semibold [overflow-wrap:anywhere]">
            {lab.title}
          </span>
          <span className="flex flex-wrap gap-1.5">
            <Tags lab={lab} />
          </span>
        </span>
        <LabPlaceIcon lab={lab} className="h-8 w-[46px]" />
      </span>
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-[#555]">{label}</dt>
            <dd className={cn('m-0', label === 'Cost per class' && 'font-semibold')}>{value}</dd>
          </div>
        ))}
      </dl>
    </Link>
  );
}
