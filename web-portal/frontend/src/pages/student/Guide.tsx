/** คู่มือนักศึกษา + Help Desk (ย้ายมาจากหน้า Home เดิม) — Route: /guide */
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';
import { Page, primaryButton, StepLabel } from '../../components/student/ui';
import hero from '../../assets/student/student-guide-hero.jpg';
import book from '../../assets/student/icon-open-book.jpg';
import { LAB_STEPS } from './steps';

const SUPPORT_EMAIL = 'VirtualLabSupport@gmail.com';

const PLACES: [string, string, string][] = [
  ['Where', 'Anywhere, in your browser', 'At a PC in the lab room'],
  ['How to start', 'Press Start lab on the lab page', 'Sign in on any PC in the room, then press Start lab'],
  ['Starts in', 'About 2 minutes', 'Usually faster'],
  ['Look for', 'The cloud icon', 'The computer icon'],
];

function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="flex flex-col gap-4">
      <h2 className="m-0 text-[22px] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Box({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 rounded-md border border-[#DDD] px-[18px] py-4">
      <h3 className="m-0 text-[13px] font-bold text-[#555]">{label}</h3>
      <p className="m-0 text-[15px] leading-normal">{children}</p>
    </div>
  );
}

export default function GuidePage() {
  return (
    <Page className="max-w-[1060px] gap-7">
      <header className="flex flex-col gap-1.5">
        <StepLabel>Document Guide</StepLabel>
        <h1 className="m-0 font-[Lora,Georgia,serif] text-[32px] font-semibold text-[#222] sm:text-[40px]">Student guide</h1>
      </header>
      <img
        src={hero}
        alt="Pencil sketch of scholars gathered in a great hall, discussing and reading"
        className="block aspect-[1410/574] h-auto w-full rounded-[14px] border border-[#DDD] object-cover"
      />
      <div className="flex items-start gap-5 border-b border-[#8A8A8A] pb-5">
        <img src={book} alt="" className="hidden h-[87px] w-[92px] flex-none object-contain sm:block" />
        <p className="m-0 text-lg leading-[1.6] text-[#333]">
          Virtual Lab gives you a hands-on environment to learn and practice what you study in class. Pick your course,
          open a lab, and press Start lab. Everything you need is ready in a minute or two, from the lab room or from home.
        </p>
      </div>

      <Section title="Get into a lab in 4 steps">
        <ol className="m-0 flex list-none flex-col gap-3.5 p-0">
          {LAB_STEPS.map((step, i) => (
            <li key={step.title} className="flex items-center gap-[18px]">
              <img src={step.image} alt="" className="size-16 flex-none object-contain" />
              <div className="flex flex-col gap-0.5">
                <span className="text-base font-semibold">{i + 1}. {step.title}</span>
                <span className="text-[15px] leading-normal text-[#333]">{step.detail}</span>
              </div>
            </li>
          ))}
        </ol>
        <p className="m-0 rounded-md bg-[#F4F4F5] px-4 py-3 text-[15px] leading-[1.6] text-[#333]">
          The <strong>Start lab</strong> button works any time, so you can also practice from home before or after class.
        </p>
      </Section>

      <Section title="Online or On-site?">
        <div className="overflow-x-auto rounded-md border border-[#DDD]">
          <table className="w-full min-w-[520px] border-collapse text-left text-[15px]">
            <thead>
              <tr className="bg-[#F4F4F5]">
                <td />
                <th scope="col" className="px-3.5 py-2.5 font-semibold">Online</th>
                <th scope="col" className="px-3.5 py-2.5 font-semibold">On-site</th>
              </tr>
            </thead>
            <tbody>
              {PLACES.map(([label, online, onSite]) => (
                <tr key={label} className="border-t border-[#EEE]">
                  <th scope="row" className="px-3.5 py-2.5 font-semibold">{label}</th>
                  <td className="px-3.5 py-2.5">{online}</td>
                  <td className="px-3.5 py-2.5">{onSite}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Good to know">
        <ul className="m-0 list-disc pl-[22px] text-base leading-[1.7] text-[#333]">
          <li>Your lab stops on its own when its time limit is up. The time left is shown on the lab page.</li>
          <li>Files in the lab are deleted when it stops. Download your work or push it to Git first.</li>
          <li>You can close the page while your lab is running. Open the lab page again to get back to it.</li>
        </ul>
      </Section>

      <Section id="help" title="Help Desk">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(260px,100%),1fr))] gap-3.5">
          <Box label="Can’t run your lab?">
            Press <strong>Stop lab</strong>, then <strong>Start lab</strong> again. Save your files first, because the new
            lab starts empty. From home, give it about 2 minutes.
          </Box>
          <Box label="Contact us">
            Still stuck? Email{' '}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="break-all text-[#0A6CC2] underline">{SUPPORT_EMAIL}</a> with your
            course and lab.
          </Box>
        </div>
      </Section>

      <Link to="/courses" className={cn(primaryButton, 'min-h-11 self-start px-6 text-base')}>Go to my courses</Link>
    </Page>
  );
}
