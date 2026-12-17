/** แท็บ Instruction / Session ของ lab ที่กด Start แล้ว */
import type { KeyboardEvent, ReactNode } from 'react';
import { cn } from '../../lib/utils';
import { focusRing } from './ui';

export type LabTab = 'instruction' | 'session';
export const tabId = (tab: LabTab) => `lab-tab-${tab}`;
export const panelId = (tab: LabTab) => `lab-panel-${tab}`;

type Props = { value: LabTab; onChange: (tab: LabTab) => void; ready: boolean; status: ReactNode };

export default function LabTabs({ value, onChange, ready, status }: Props) {
  // มีแค่ 2 แท็บ ลูกศรซ้าย / ขวาจึงไปอีกแท็บเสมอ
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const next = value === 'session' ? 'instruction' : 'session';
    onChange(next);
    document.getElementById(tabId(next))?.focus();
  };
  const tab = (id: LabTab, children: ReactNode) => (
    <button
      type="button"
      role="tab"
      id={tabId(id)}
      aria-controls={panelId(id)}
      aria-selected={value === id}
      tabIndex={value === id ? 0 : -1}
      onClick={() => onChange(id)}
      className={cn(
        '-mb-px flex min-h-[46px] items-center gap-2 border-0 border-b-[3px] border-solid bg-transparent px-[18px] text-base font-semibold',
        value === id ? 'border-[#111] text-[#111]' : 'border-transparent text-[#666] hover:text-[#111]',
        focusRing,
      )}
    >
      {children}
    </button>
  );

  return (
    <div role="tablist" aria-label="Lab" onKeyDown={onKeyDown} className="flex gap-1 border-b border-[#DDD]">
      {tab('instruction', 'Instruction')}
      {tab('session', (
        <>
          <span aria-hidden="true" className={cn('size-2.5 rounded-full', ready ? 'bg-[#12B76A]' : 'bg-[#F79F3B]')} />
          Session{' '}
          <span className="text-[13px] font-normal text-[#444] tabular-nums">{status}</span>
        </>
      ))}
    </div>
  );
}
