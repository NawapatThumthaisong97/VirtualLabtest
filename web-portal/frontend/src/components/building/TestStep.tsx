/**
 * ขั้นทดสอบ lab — ยังเป็น mock: ตัวทดสอบจริง (smoke test) ยังไม่มี
 * ตอนต่อของจริง เปลี่ยน EXAMPLE_PORTS เป็นผลจาก backend แล้วเอาข้อความ "not available yet" ออก
 */
import { cn } from '../../lib/utils';
import { primaryButton } from '../student/ui';
import { nextButton } from './styles';

const EXAMPLE_PORTS = ['Port 1', 'Port 2', 'Port 3'];

export default function TestStep({ onNext }: { onNext: () => void }) {
  return (
    <>
      <p className="m-0 rounded-md border border-[#E5D9A8] bg-[#FFFBEB] px-5 py-3 text-[15px] leading-normal">
        The automatic test is not available yet. The addresses below are examples, and nothing has been tested.
      </p>
      <section className="overflow-hidden rounded-md border border-[#DDD] bg-white">
        <h2 className="m-0 bg-black px-6 py-3 text-[17px] leading-7 font-semibold text-white">Container ports</h2>
        <ul className="m-0 flex list-none flex-col gap-4 p-5">
          {EXAMPLE_PORTS.map((name) => (
            <li key={name} className="flex min-h-[68px] flex-wrap items-center gap-x-5 gap-y-1 rounded-md border border-[#D4D4D4] px-5 py-3">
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
      </section>
      <div className="flex justify-end">
        <button type="button" onClick={onNext} className={cn(primaryButton, nextButton)}>
          Next step
        </button>
      </div>
    </>
  );
}
