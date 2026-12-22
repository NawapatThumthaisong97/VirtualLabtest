/**
 * หน้าแรกของ Sensorstream (เมนู Stream Design) ตาม prototype SensorstreamPage.dc.html ใน FaaSr.zip
 * กด Let's start: banner หุบ + sidebar จาง + เนื้อหาเลื่อนขึ้น (760 ms) แล้วค่อยเปิด Stream designer
 * กลับจาก designer (state.returning): เริ่มแบบหุบแล้วกางออก
 */
import { Fragment, useEffect, useRef, useState, type MouseEvent } from 'react';
import { Link, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import type { ShellContext } from '../../components/Layout';
import css from '../../components/sensorstream/sensorstream.module.css';
import banner from '../../assets/sensorstream/banner-sensorstream.jpg';
import missionImg from '../../assets/sensorstream/step1-mission.jpg';
import dataflowImg from '../../assets/sensorstream/step2-dataflow.jpg';
import designImg from '../../assets/sensorstream/step3-design.jpg';
import connectImg from '../../assets/sensorstream/step4-connect.jpg';

const EASE = 'cubic-bezier(0.65, 0, 0.35, 1)';
const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** 4 ขั้นตามที่ใช้จริง รูปจาก Pictures.zip หน้าตาเหมือน 4 ขั้นในหน้าแรกของ Lab service */
const STEPS: { title: string; image: string }[] = [
  { title: 'Read the mission', image: missionImg },
  { title: 'Learn the data flow', image: dataflowImg },
  { title: 'Design & deploy', image: designImg },
  { title: 'Connect & see results', image: connectImg },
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
                <li aria-hidden="true" className="mt-[54px] hidden flex-[0_1_48px] md:block">
                  <svg width="48" height="20" viewBox="0 0 48 20" fill="none" stroke="#111111" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" className="block w-full">
                    <path d="M3 10h40" />
                    <path d="M35 3l8 7-8 7" />
                  </svg>
                </li>
              )}
              <li className="flex flex-[1_1_120px] flex-col items-center gap-2 text-center">
                <img src={step.image} alt="" className="size-32 object-contain" />
                <span className="text-[15px] font-bold">{step.title}</span>
              </li>
            </Fragment>
          ))}
        </ol>
      </section>
    </div>
  );
}
