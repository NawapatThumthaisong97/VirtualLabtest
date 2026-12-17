/**
 * ขั้นทดสอบ lab — ยังเป็น mock: ตัวทดสอบจริง (smoke test) ยังไม่มี
 * ตอนต่อของจริง เปลี่ยน EXAMPLE_PORTS เป็นผลจาก backend แล้วเอาบรรทัด "Example addresses" ออก
 */
import { useState } from 'react';
import { cn } from '../../lib/utils';
import { focusRing } from '../student/ui';
import styles from './building.module.css';

const EXAMPLE_PORTS = ['Port 1', 'Port 2', 'Port 3'];

export default function TestStep() {
  const [open, setOpen] = useState(true);
  return (
    <div className="overflow-hidden rounded-md border border-[#DDD] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className={cn('flex h-[52px] w-full items-center justify-between bg-black pr-5 pl-6 text-[17px] font-semibold text-white', focusRing)}
      >
        Container ports
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={cn('transition-transform duration-250', !open && '-rotate-90')}>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      <div className={styles.fold} data-on={open}>
        <div>
          <ul className="m-0 flex list-none flex-col gap-4 p-6 pb-4">
            {EXAMPLE_PORTS.map((name) => (
              <li key={name} className="flex min-h-[68px] flex-wrap items-center gap-x-5 gap-y-1 rounded-md border border-[#D4D4D4] px-6 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
                <svg width="40" height="40" viewBox="0 0 30 30" aria-hidden="true" className="flex-none">
                  <rect x="1" y="1" width="28" height="28" rx="2" fill="none" stroke="#1F4E8C" strokeWidth="2" />
                  <rect x="5" y="5" width="9" height="9" fill="#1F4E8C" />
                  <rect x="16" y="5" width="9" height="9" fill="#4A7DBE" />
                  <rect x="5" y="16" width="9" height="9" fill="#4A7DBE" />
                  <rect x="16" y="16" width="9" height="9" fill="#A9C1E3" />
                </svg>
                <span className="flex-1 text-lg font-medium">{name}</span>
                <span className="font-mono text-[15px] text-[#1F4E8C]">xxx.xxx.xxx.xxx:5555</span>
              </li>
            ))}
          </ul>
          <p className="m-0 px-6 pb-4 text-[13px] text-[#555]">Example addresses. The automatic test is not ready yet, so nothing has been tested.</p>
        </div>
      </div>
    </div>
  );
}
