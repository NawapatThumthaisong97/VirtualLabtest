/**
 * หน้าต่างนักสืบ ใช้ทั้งตอนอัปโหลด image และ PDF (docs/UI_REDESIGN.md "นักสืบตอนสแกน image")
 * mode บอกว่าระบบรู้อะไรอยู่จริงตอนนั้น จะได้ไม่แสดง % หลอก
 *   progress = รู้ % จริง (อัปโหลด)   → เดินตาม % แถบเต็มตาม %
 *   wait     = รอคิว                 → ยืนรอหน้าเซิร์ฟเวอร์
 *   scan     = รู้แค่ว่ากำลังทำ        → เดินวนไปกลับ แถบเป็นไฟวิ่ง
 *   pass     = ผ่าน                  → เดินไปชนเซิร์ฟเวอร์ แถบเขียว
 *   fail     = ไม่ผ่าน / error        → หยุดตรงที่อยู่ แถบแดง
 */
import { useEffect, useRef, useState } from 'react';
import { cn } from '../../lib/utils';
import styles from './detective.module.css';

export type DetectiveMode = 'progress' | 'wait' | 'scan' | 'pass' | 'fail';

const SEGMENTS = 16;
const PACE_MS = 4000; // เดินสุดทางเที่ยวละเท่านี้
const ARRIVE_MS = 700;
const FILL: Partial<Record<DetectiveMode, string>> = {
  progress: 'border-[#0369A1] bg-[#38BDF8]',
  pass: 'border-[#15803D] bg-[#22C55E]',
  fail: 'border-[#991B1B] bg-[#EF4444]',
};

/** 0 = ซ้ายสุด, 1 = ติดเซิร์ฟเวอร์ — จอแคบกว่าทั้งสองตัวรวมกัน นักสืบยืนที่ซ้ายสุด */
const leftAt = (p: number) => `calc(12px + max(0px, 100% - 356px) * ${p})`;
const calmMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

interface Props {
  mode: DetectiveMode;
  /** 0–1 ใช้กับ mode progress */
  progress?: number;
  title: string;
  text: string;
}

export default function DetectiveWindow({ mode, progress = 0, title, text }: Props) {
  const walker = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState({ left: leftAt(0), ms: 0, right: true, moving: false });
  const [arrived, setArrived] = useState(false);

  useEffect(() => {
    setArrived(false);
    if (mode === 'wait') setStep({ left: leftAt(1), ms: ARRIVE_MS, right: true, moving: false });
    if (mode === 'scan') {
      if (calmMotion()) return;
      let right = false;
      const turn = () => {
        setStep({ left: leftAt(right ? 1 : 0), ms: PACE_MS, right, moving: true });
        right = !right;
      };
      turn();
      const id = window.setInterval(turn, PACE_MS);
      return () => window.clearInterval(id);
    }
    if (mode === 'pass') {
      // เปลี่ยนปลายทางกลางทางได้ CSS transition เริ่มต่อจากจุดที่ยืนอยู่เอง
      setStep({ left: leftAt(1), ms: ARRIVE_MS, right: true, moving: true });
      const id = window.setTimeout(() => {
        setArrived(true);
        setStep((s) => ({ ...s, moving: false }));
      }, ARRIVE_MS);
      return () => window.clearTimeout(id);
    }
    if (mode === 'fail') {
      const left = walker.current ? getComputedStyle(walker.current).left : leftAt(1);
      setStep((s) => ({ ...s, left, ms: 0, moving: false }));
    }
  }, [mode]);

  useEffect(() => {
    if (mode === 'progress') setStep({ left: leftAt(progress), ms: 300, right: true, moving: true });
  }, [mode, progress]);

  const filled = mode === 'progress' ? Math.round(progress * SEGMENTS) : mode === 'pass' || mode === 'fail' ? SEGMENTS : 0;

  return (
    <div className={cn('flex min-w-0 flex-1 flex-col overflow-hidden rounded border-[3px] border-[#1E3A8A] bg-[#ECEAE6]', styles.window)}>
      <div className="flex h-10 flex-none items-center justify-between gap-2 bg-[#1D4ED8] pr-1.5 pl-3">
        <span className="truncate text-[26px] tracking-[0.04em] text-white sm:text-[30px]">{title}</span>
        <span aria-hidden="true" className="hidden gap-1 sm:flex">
          {['_', '□', '×'].map((c) => (
            <span key={c} className="flex h-[22px] w-6 items-center justify-center border-2 border-[#111] bg-[#E5E7EB] text-xl leading-none text-[#111]">
              {c}
            </span>
          ))}
        </span>
      </div>
      <div aria-hidden="true" className="relative min-h-[180px] flex-1 overflow-hidden">
        <div className={cn('absolute right-6 bottom-4', arrived && styles.bump)}>
          <div className={styles.server} />
        </div>
        <div ref={walker} className="absolute bottom-3" style={{ left: step.left, transition: `left ${step.ms}ms linear` }}>
          <div className={cn(styles.detective, step.moving && styles.walking, !step.right && '-scale-x-100')} />
        </div>
      </div>
      <div className="flex flex-none flex-col items-center gap-2 px-3.5 pt-2 pb-3">
        <div aria-hidden="true" className="flex w-full gap-1">
          {Array.from({ length: SEGMENTS }, (_, k) => (
            <span
              key={k}
              className={cn('h-[18px] flex-1 rounded-sm border-2', k < filled ? FILL[mode] : 'border-[#C9C6C0]', mode === 'scan' && styles.run)}
              style={{ animationDelay: `${k * 100}ms` }}
            />
          ))}
        </div>
        <span role="status" className="max-w-full truncate text-[22px] tracking-[0.06em] text-[#111] sm:text-[26px]">
          {text}
        </span>
      </div>
    </div>
  );
}
