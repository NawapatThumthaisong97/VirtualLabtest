/** ค่า AWS ต่อคาบ: ประมาณจากราคาเครื่องที่ backend ส่งมา อาจารย์แก้ราคาเองไม่ได้ */
import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';
import type { LabMachine } from '../../services/labImage';

export const usd = (value: number) => `$${value.toFixed(2)}`;
const round = (value: number, digits: number) => String(Number(value.toFixed(digits)));

/** คาบ online เปิดเครื่องให้นักศึกษาคนละเครื่อง ตั้งแต่ก่อนคาบจนจบคาบ */
export function onlineCost(machine: LabMachine, students: number, classMinutes: number) {
  const hours = (classMinutes + machine.prelaunchMinutes) / 60;
  return { hours, machineHours: students * hours, total: students * hours * machine.usdPerHour };
}

export const hoursLabel = (hours: number) => `${round(hours, 1)} h`;

/** "35 students × 2.17 h (2 h class + 10 min prewarm) × $0.0983 per hour" */
export function formula(machine: LabMachine, students: number, classMinutes: number): string {
  const { hours } = onlineCost(machine, students, classMinutes);
  return `${students} ${students === 1 ? 'student' : 'students'} × ${round(hours, 2)} h (${round(classMinutes / 60, 2)} h class + ${machine.prelaunchMinutes} min prewarm) × $${machine.usdPerHour} per hour`;
}

export const estimateNote = (machine: LabMachine) =>
  `Estimate only: ${machine.instanceType} in ${machine.region}, including the ${machine.diskGb} GB disk, excluding data transfer.`;

export function MachinePrice({ machine }: { machine: LabMachine }) {
  return (
    <dl className="m-0 flex flex-wrap gap-x-7 gap-y-3">
      {[
        ['Machine', `${machine.instanceType} (On-Demand)`],
        ['USD per machine-hour', `$${machine.usdPerHour}`],
      ].map(([label, value]) => (
        <div key={label} className="flex flex-col gap-1.5">
          <dt className="text-[13px] font-semibold">{label}</dt>
          <dd className="m-0 flex min-h-10 items-center text-[15px]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function CostTile({ label, dark, children }: { label: string; dark?: boolean; children: ReactNode }) {
  return (
    <div className={cn('flex flex-col gap-1 rounded-md px-3.5 py-3', dark ? 'bg-[#111] text-white' : 'bg-[#F4F4F5]')}>
      <span className={cn('text-xs', dark ? 'text-[#D4D4D4]' : 'text-[#555]')}>{label}</span>
      <span className="text-xl font-bold">{children}</span>
    </div>
  );
}
