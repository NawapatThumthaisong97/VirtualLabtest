import cloudIcon from '../../assets/student/icon-cloud.png';
import pcIcon from '../../assets/student/icon-pc.png';
import { cn } from '../../lib/utils';
import type { Lab } from '../../services/lab';

/** รูปแบบคาบถัดไป — null = ยังไม่มีคาบ จึงยังไม่รู้ว่า online หรือในห้อง */
export type Place = 'online' | 'onsite' | null;
export const placeOf = (lab: Lab): Place => (lab.nextClass ? (lab.nextClass.online ? 'online' : 'onsite') : null);

const tag = 'flex-none rounded-[10px] px-2 py-0.5 text-xs font-bold';

export function Tags({ lab }: { lab: Lab }) {
  const place = placeOf(lab);
  return (
    <>
      {place === 'online' && <span className={cn(tag, 'bg-[#E0F0FF] text-[#0B5CAD]')}>Online</span>}
      {place === 'onsite' && <span className={cn(tag, 'bg-[#E8EEF7] text-[#1F4E8C]')}>On-site</span>}
      {place === null && <span className={cn(tag, 'bg-[#F1F1F1] text-[#444]')}>No class yet</span>}
      {lab.status !== 'published' && <span className={cn(tag, 'bg-[#FFF4D6] text-[#7A4B00]')}>{lab.status === 'draft' ? 'Draft' : 'Archived'}</span>}
    </>
  );
}

export function LabPlaceIcon({ lab, className }: { lab: Lab; className: string }) {
  const place = placeOf(lab);
  if (!place) return null;
  return (
    <img
      src={place === 'online' ? cloudIcon : pcIcon}
      alt={place === 'online' ? 'Runs in the cloud' : 'Runs on lab room machines'}
      className={cn('flex-none object-contain', className)}
    />
  );
}
