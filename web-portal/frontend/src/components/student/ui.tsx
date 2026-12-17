/** ชิ้นส่วนที่ใช้ซ้ำในหน้านักศึกษา (docs/UI_REDESIGN.md PR 3) */
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';
import cloudIcon from '../../assets/student/icon-cloud.png';
import pcIcon from '../../assets/student/icon-pc.png';
import type { LabClassTime } from '../../services/lab';
import styles from './student.module.css';

export const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A6CC2]';
export const primaryButton = cn(
  'inline-flex items-center justify-center gap-2.5 rounded-md bg-black font-semibold text-white no-underline hover:bg-[#2A2A2A] disabled:cursor-not-allowed disabled:opacity-60',
  focusRing,
);
export const ghostButton = cn(
  'inline-flex items-center justify-center rounded-md border border-[#BDBDBD] bg-white font-semibold text-[#111] hover:bg-[#F1F1F1]',
  focusRing,
);
export const cardMotion = styles.card;

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-5 px-5 pt-8 pb-10 text-[#111] sm:px-10 sm:pt-9', styles.enter, className)}>
      {children}
    </div>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return <p className="m-0 rounded-lg border border-dashed border-[#BDBDBD] px-6 py-10 text-center text-[15px] text-[#555]">{children}</p>;
}

export function ErrorNotice({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="m-0 rounded-lg border border-[#E3B4B4] bg-[#FDF5F5] px-5 py-4 text-sm text-[#B42318]">
      {children}
    </p>
  );
}

export function StepLabel({ children }: { children: ReactNode }) {
  return <span className="text-[13px] font-bold text-[#555]">{children}</span>;
}

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className={cn('flex min-h-9 items-center gap-1.5 self-start rounded-md pr-3 pl-1.5 text-sm font-semibold text-[#111] no-underline hover:bg-[#F1F1F1]', focusRing)}
    >
      <Chevron className="rotate-180" />
      {children}
    </Link>
  );
}

export function Chevron({ className }: { className?: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={cn('flex-none', className)}>
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

export function Badge({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span className={cn('rounded-xl px-2.5 py-[3px] text-xs font-bold', on ? 'bg-[#E6F4EA] text-[#1E6B34]' : 'bg-[#F1F1F1] text-[#444]')}>
      {children}
    </span>
  );
}

/** ก้อนเมฆ = เปิดจากที่ไหนก็ได้ (รวม lab ที่ยังไม่มีคาบ) / คอมพิวเตอร์ = คาบในห้องแลป */
export function PlaceIcon({ slot }: { slot: LabClassTime | null | undefined }) {
  const onSite = !!slot && !slot.online;
  return <img src={onSite ? pcIcon : cloudIcon} alt={onSite ? 'On-site' : 'Online'} className="h-[42px] w-14 flex-none object-contain" />;
}
