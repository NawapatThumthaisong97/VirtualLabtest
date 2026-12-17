/**
 * ระหว่างรอเครื่อง: แขนคีบ เวลาที่รอมาแล้ว และขั้นที่ backend รายงานจริง ไม่มีการขยับขั้นตามเวลา
 * โหลด image กับเปิดเครื่องมือเป็นงานก้อนเดียวบนเครื่อง ขั้นที่ 3 จึงจบพร้อมขั้นที่ 4 แล้วหน้าเปลี่ยนเป็น Container ports
 */
import { cn } from '../../lib/utils';
import type { ActiveLab } from '../../services/session';
import LabLoader from '../LabLoader';
import Elapsed from './Elapsed';
import styles from './student.module.css';
import { ghostButton } from './ui';

type Props = { title: string; pending: ActiveLab | null; startedAt: number | null; onRead: () => void };

export default function LaunchProgress({ title, pending, startedAt, onRead }: Props) {
  const current = pending?.loading ? 1 : 0;
  const steps = ['Reserving your machine', `Loading ${title}`, 'Opening your tools', 'Ready'];
  const onLabPc = pending !== null && !pending.cloud;

  return (
    <div className="flex flex-col items-center rounded-[10px] border border-[#DDD] px-5 pt-8 pb-[30px]">
      <LabLoader size={19} captions={null} label="Starting your lab" />
      <h2 className="m-0 mt-[34px] text-center text-xl font-semibold">Getting your machine ready…</h2>
      <p className="m-0 mt-1.5 text-center text-[15px] text-[#333]">
        {onLabPc ? 'On a lab PC this can take 2 minutes the first time' : 'From home this takes about 2 minutes'} ·{' '}
        <strong><Elapsed since={startedAt} /></strong>
      </p>
      <ol className="m-0 mt-4 flex list-none flex-col gap-3 p-0">
        {steps.map((label, i) => (
          <li
            key={label}
            aria-current={i === current ? 'step' : undefined}
            className={cn('flex items-center gap-3 text-[15px]', i <= current ? 'font-semibold text-[#111]' : 'text-[#9A9A9A]')}
          >
            <span className={cn('flex size-6 flex-none items-center justify-center rounded-full', i < current ? 'bg-[#1E8E3E]' : i > current && 'bg-[#DDD]')}>
              {i < current && (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#FFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="Done">
                  <path d="M5 12l5 5 9-10" />
                </svg>
              )}
              {i === current && (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true" className={styles.spin}>
                  <path d="M12 3a9 9 0 1 0 9 9" />
                </svg>
              )}
            </span>
            {label}
          </li>
        ))}
      </ol>
      <button type="button" onClick={onRead} className={cn(ghostButton, 'mt-4 min-h-10 px-4 text-sm')}>
        Read the instruction while you wait
      </button>
    </div>
  );
}
