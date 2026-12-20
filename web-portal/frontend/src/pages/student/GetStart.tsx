/** หน้าแรกของนักศึกษา — Route: / */
import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';
import { Page, primaryButton } from '../../components/student/ui';
import banner from '../../assets/student/banner-student.jpg';
import { LAB_STEPS } from './steps';

export default function GetStartPage() {
  return (
    <>
      <section className="bg-black text-white">
        <h1 className="sr-only">Virtual Lab — Laboratory</h1>
        <div className="@container relative">
          <img src={banner} alt="" className="block aspect-[1960/690] h-auto w-full" />
          {/* ตัวอักษรย่อตามความกว้างแบนเนอร์ จอแคบจะเล็กจนอ่านไม่ได้ จึงย้ายลงมาใต้รูป */}
          <div className="flex flex-col gap-3 px-5 py-5 text-sm @2xl:absolute @2xl:top-[30.5%] @2xl:left-[4.4%] @2xl:w-1/2 @2xl:gap-[2.2cqw] @2xl:p-0 @2xl:text-[1.6cqw]">
            <p className="m-0 text-base leading-[1.3] font-bold @2xl:text-[1.85cqw]">
              Turn curiosity into creation, for every learner, everywhere.
            </p>
            <p className="m-0 leading-normal font-light">
              Every great idea starts with <em className="font-normal">what if I try this?</em> Virtual Lab gives every
              student a real, ready-to-use lab to find out, from the lab room or from home.
            </p>
          </div>
        </div>
      </section>

      <Page className="gap-3">
        <h2 className="m-0 text-[26px] font-semibold">Get into a lab</h2>
        <p className="m-0 text-[17px] leading-normal">
          Four quick steps and you're inside your lab
          <br />
          <span className="text-[#555]">(Estimated time: about 2 minutes)</span>
        </p>
        <Link to="/courses" className={cn(primaryButton, 'min-h-11 self-start px-7 text-[17px]')}>
          Let’s start!
        </Link>
        <ol className="mx-auto mt-1 mb-0 flex w-full max-w-[880px] list-none flex-wrap items-start gap-y-6 p-0">
          {LAB_STEPS.map((step, i) => (
            <Fragment key={step.title}>
              {i > 0 && (
                <li aria-hidden="true" className="mt-[54px] hidden flex-[0_1_48px] md:block">
                  <svg viewBox="0 0 48 20" fill="none" stroke="#111" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" className="block w-full">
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
      </Page>
    </>
  );
}
