/** lab ที่เปิดอยู่แล้ว: ลิงก์เข้าเครื่องมือ เวลาที่เหลือ และปุ่ม Stop */
import { useState } from 'react';
import { cn } from '../../lib/utils';
import type { ActiveLab } from '../../services/session';
import { timeLeft } from '../../utils/labTime';
import { useNow } from '../../utils/useNow';
import ContainerIcon from '../ContainerIcon';
import { Chevron, focusRing } from './ui';

/** ชื่อที่คนอ่านรู้เรื่องของพอร์ตที่ image ของ lab เปิดไว้ */
const PORT_LABELS: Record<string, string> = {
  '5173': 'Client Server',
  '8080': 'Backend Server',
  '8443': 'IDE Server Tools',
};

function Fact({ label, children }: { label: string; children: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-md bg-[#F4F4F5] px-3.5 py-3">
      <dt className="text-xs text-[#555]">{label}</dt>
      <dd className="m-0 text-base font-bold">{children}</dd>
    </div>
  );
}

export default function RunningLab({ lab, stopping, onStop }: { lab: ActiveLab; stopping: boolean; onStop: () => void }) {
  const [open, setOpen] = useState(true);
  const now = useNow();
  const ports = Object.entries(lab.endpoints);

  return (
    <div className="flex flex-col gap-[18px]">
      <section className="overflow-hidden rounded-md border border-[#DDD] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex h-[52px] w-full items-center justify-between bg-black pr-5 pl-6 text-[17px] font-semibold text-white focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white"
        >
          Container ports
          <Chevron className={cn('transition-transform motion-reduce:transition-none', open && 'rotate-90')} />
        </button>
        {open && (
          <div className="flex flex-col gap-4 p-4 sm:p-6">
            {ports.length === 0 && <p className="m-0 text-[15px] text-[#555]">This lab did not report any links. Stop it and start again.</p>}
            {ports.map(([port, url]) => (
              <a
                key={port}
                href={url}
                target="_blank"
                rel="noreferrer"
                className={cn('flex min-h-[68px] flex-wrap items-center gap-x-5 gap-y-2 rounded-md border border-[#D4D4D4] px-5 py-3 text-[#111] no-underline shadow-[0_1px_2px_rgba(0,0,0,0.06)] hover:border-[#1F4E8C]', focusRing)}
              >
                <ContainerIcon />
                <span className="flex-[1_1_140px] text-lg font-medium">{PORT_LABELS[port] ?? `Port ${port}`}</span>
                <span className="min-w-0 font-mono text-sm break-all text-[#1F4E8C] underline">{url}</span>
              </a>
            ))}
          </div>
        )}
      </section>

      <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3">
        <Fact label="Running on">{lab.cloud ? 'Cloud machine' : `Lab room PC${lab.nodeName ? ` (${lab.nodeName})` : ''}`}</Fact>
        <Fact label="Time left">{timeLeft(lab.expiresAt, now)}</Fact>
      </dl>

      <div className="flex flex-wrap items-center justify-between gap-3.5">
        <p className="m-0 flex-[1_1_280px] text-[13px] text-[#555]">
          Files are deleted when the lab stops. Save your work somewhere else first.
        </p>
        <button
          type="button"
          onClick={onStop}
          disabled={stopping}
          className={cn('min-h-12 rounded-md border border-[#E3B4B4] bg-white px-6 text-base font-semibold text-[#B42318] hover:bg-[#F1F1F1] disabled:cursor-not-allowed disabled:opacity-60', focusRing)}
        >
          {stopping ? 'Stopping…' : 'Stop lab'}
        </button>
      </div>
    </div>
  );
}
