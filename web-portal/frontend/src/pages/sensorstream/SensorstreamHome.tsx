/**
 * หน้าแรกของ Sensorstream (เมนู Stream Design) ตาม prototype SensorstreamPage.dc.html ใน FaaSr.zip
 * กด Let's start: banner หุบ + sidebar จาง + เนื้อหาเลื่อนขึ้น (760 ms) แล้วค่อยเปิด Stream designer
 * กลับจาก designer (state.returning): เริ่มแบบหุบแล้วกางออก
 */
import { Fragment, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import type { ShellContext } from '../../components/Layout';
import css from '../../components/sensorstream/sensorstream.module.css';
import banner from '../../assets/sensorstream/banner-sensorstream.jpg';

const EASE = 'cubic-bezier(0.65, 0, 0.35, 1)';
const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** ไอคอนตาม prototype (Pete จะหาไอคอนใหม่มาแทน) */
const STEPS: { title: string; icon: ReactNode }[] = [
  {
    title: 'Connect your sensors',
    icon: (
      <>
        <rect x="7" y="7" width="10" height="13" rx="1.5" />
        <path d="M12 7V3" />
        <path d="M9 4.5a4.5 4.5 0 0 1 6 0" />
        <path d="M7 2.5a7 7 0 0 1 10 0" />
        <path d="M10 11h4M10 14h4" />
      </>
    ),
  },
  {
    title: 'Choose processing',
    icon: (
      <>
        <path d="M4 6h16" />
        <path d="M7 12h10" />
        <path d="M10 18h4" />
      </>
    ),
  },
  {
    title: 'Store & forecast',
    icon: (
      <>
        <ellipse cx="12" cy="5.5" rx="7" ry="2.5" />
        <path d="M5 5.5v6c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-6" />
        <path d="M5 11.5v6c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-6" />
      </>
    ),
  },
  {
    title: 'Test your stream',
    icon: (
      <>
        <rect x="3" y="4" width="18" height="13" rx="1.5" />
        <path d="M8 21h8" />
        <path d="M6 13l3-3 3 2 5-5" />
      </>
    ),
  },
];

export default function SensorstreamHomePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const shell = useOutletContext<ShellContext | undefined>();
  const returning = !!(location.state as { returning?: boolean } | null)?.returning;
  const [collapsed, setCollapsed] = useState(returning);
  const timer = useRef<number | undefined>(undefined);

  // กลับมาจาก designer: เริ่มแบบหุบ แล้วกางในเฟรมถัดไป
  useEffect(() => {
    if (!returning) return;
    shell?.setNavFaded(true);
    const id = window.setTimeout(() => { setCollapsed(false); shell?.setNavFaded(false); }, 40);
    return () => window.clearTimeout(id);
  }, [returning, shell]);
  useEffect(() => () => { window.clearTimeout(timer.current); shell?.setNavFaded(false); }, [shell]);

  const start = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // เปิดแท็บใหม่ได้ตามปกติ
    e.preventDefault();
    if (collapsed) return;
    if (reduceMotion()) { navigate('/sensorstream/designer', { state: { fromHome: true } }); return; }
    setCollapsed(true);
    shell?.setNavFaded(true);
    timer.current = window.setTimeout(() => navigate('/sensorstream/designer', { state: { fromHome: true } }), 760);
  };

  return (
    <div className="flex flex-col">
      <div className="grid" style={{ gridTemplateRows: collapsed ? '0fr' : '1fr', opacity: collapsed ? 0 : 1, transition: `grid-template-rows 750ms ${EASE}, opacity 450ms ease` }}>
        <section className="min-h-0 overflow-hidden bg-black">
          <img
            src={banner}
            alt="Virtual Lab Sensorstream: collect, process, and forecast from real-world sensors. Researchers connect their sensors once, and data flows automatically from the field to the cloud."
            className="block aspect-[2045/769] h-auto w-full"
          />
        </section>
      </div>
      <section
        className="flex flex-col gap-3 px-10 pt-9 pb-10 text-[#111]"
        style={{ opacity: collapsed ? 0 : 1, transform: collapsed ? 'translateY(-16px)' : 'none', transition: `opacity 380ms ease, transform 520ms ${EASE}` }}
      >
        <h1 className="m-0 text-[26px] font-semibold">Design IoT stream</h1>
        <p className="m-0 text-[17px] leading-normal">
          Follow these steps before creating your stream
          <br />
          <span className="text-[#555]">(Estimated time: 10–15 minutes)</span>
        </p>
        <Link to="/sensorstream/designer" onClick={start}
          className={`${css.dark} flex min-h-11 items-center self-start rounded-md bg-black px-7 text-[17px] font-semibold text-white`}>
          Let’s start!
        </Link>
        <ol className="mt-1 mb-0 flex w-full max-w-[880px] list-none flex-wrap items-start gap-y-6 self-center p-0">
          {STEPS.map((step, i) => (
            <Fragment key={step.title}>
              {i > 0 && (
                <li aria-hidden="true" className="mt-[54px] flex-[0_1_48px]">
                  <svg width="48" height="20" viewBox="0 0 48 20" fill="none" stroke="#111111" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" className="block w-full">
                    <path d="M3 10h40" />
                    <path d="M35 3l8 7-8 7" />
                  </svg>
                </li>
              )}
              <li className="flex flex-[1_1_120px] flex-col items-center gap-2 text-center">
                <div className="box-border flex size-32 items-center justify-center rounded-[14px] border border-[#E3E3E3] bg-[#F5F5F5]">
                  <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {step.icon}
                  </svg>
                </div>
                <span className="text-[15px] font-bold">{step.title}</span>
              </li>
            </Fragment>
          ))}
        </ol>
      </section>
    </div>
  );
}
