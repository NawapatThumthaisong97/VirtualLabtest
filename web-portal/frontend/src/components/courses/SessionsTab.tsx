/** คาบที่ admin อนุมัติแล้ว: คาบที่ยังไม่จบก่อน แล้วตามด้วยคาบที่ผ่านไปแล้ว */
import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';
import type { CourseSession } from '../../services/courses';
import { classWhen, parseUtc } from '../../utils/labTime';
import { useNow } from '../../utils/useNow';
import { onlineCost, usd } from '../labs/cost';
import type { CourseLabs } from '../labs/staffLabs';
import { focusRing, Notice, primaryButton } from '../student/ui';
import Plus from './Plus';
import { cell, headCell, tableBox, tableHead, tableRow } from './table';

const time = (value: string) => parseUtc(value).getTime();

export default function SessionsTab({ sessions, group }: { sessions: CourseSession[]; group: CourseLabs }) {
  const now = useNow();
  const ended = (s: CourseSession) => time(s.endsAt) <= now;
  const rows = [...sessions.filter((s) => !ended(s)), ...sessions.filter(ended).reverse()];

  const cost = (s: CourseSession) => {
    if (!s.online) return usd(0);
    const machine = group.images.find((i) => i.id === s.labImageId)?.machine;
    return machine ? usd(onlineCost(machine, group.students, (time(s.endsAt) - time(s.startsAt)) / 60_000).total) : '—';
  };

  return (
    <div className="flex flex-col items-start gap-3">
      {rows.length === 0 ? (
        <div className="w-full">
          <Notice>No class sessions yet. A booking appears here after an admin approves it.</Notice>
        </div>
      ) : (
        <div className={cn(tableBox, 'w-full')}>
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead className={tableHead}>
              <tr>
                <th className={cn(headCell, 'w-[27%]')}>Date</th>
                <th className={headCell}>Lab</th>
                <th className={cn(headCell, 'w-[15.5%]')}>Where</th>
                <th className={cn(headCell, 'w-[17.5%]')}>Cost per class</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className={cn(tableRow, ended(s) && 'text-[#6B6B6B]')}>
                  <td className={cell}>
                    {classWhen({ startsAt: s.startsAt, endsAt: s.endsAt, room: null, online: false })}
                    {ended(s) && ' (ended)'}
                  </td>
                  <td className={cn(cell, 'font-medium')}>{s.labTitle ?? '—'}</td>
                  <td className={cell}>{s.online ? 'Online' : (s.room ?? 'Lab room')}</td>
                  <td className={cn(cell, 'font-bold')}>{cost(s)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {sessions.some((s) => s.online) && <p className="m-0 text-[13px] text-[#555]">Online cost is an estimate for the {group.students} students in the course now.</p>}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <Link to={`/instructor/schedule?course=${group.course.id}`} className={cn(primaryButton, 'h-[42px] px-[18px] text-[15px]')}>
          <Plus />
          Book a lab session
        </Link>
        <Link to={`/instructor/courses/${group.course.id}/schedule`} className={cn('rounded text-sm font-medium text-[#0A6CC2] no-underline hover:underline', focusRing)}>
          Weekly booking and your requests
        </Link>
      </div>
    </div>
  );
}
