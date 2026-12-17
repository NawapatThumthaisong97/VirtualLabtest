/** คู่มือสร้าง lab ของอาจารย์ — Route: /instructor/docs (เขียนเฉพาะสิ่งที่ระบบทำได้จริงตอนนี้) */
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Page, StepLabel } from '../../components/student/ui';
import scroll from '../../assets/student/icon-scroll.jpg';
import { BUILD_STEPS } from './steps';

const STEPS = [...BUILD_STEPS, { title: 'Add a lab sheet (optional)', image: scroll, text: 'Upload the PDF students follow. Skip it if the sheet is not ready.' }];

const PLACES: [string, string, string][] = [
  ['Runs on', 'Cloud machines (AWS)', 'Lab room PCs'],
  ['Cost', 'Paid per machine-hour', 'No AWS cost'],
  ['Good for', 'Students working from anywhere', 'Classes held in a lab room'],
];

const PROBLEMS: [string, string][] = [
  ['The scan failed', 'The image has a problem listed on the page, such as a critical vulnerability with a fix available. Update it, then upload again.'],
  ['Scan error', 'The system could not finish the scan. Press Scan again. You don’t need to upload the file a second time.'],
  ['The lab stops right after it starts', 'The image needs a command that keeps running. Set CMD in your Dockerfile, or fill in Entrypoint under Advanced.'],
  ['Students get no link', 'Add EXPOSE to your Dockerfile, or fill in Ports under Advanced. Your app must listen on 0.0.0.0, not 127.0.0.1.'],
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3.5">
      <h2 className="m-0 text-[22px] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export default function BuildingDocsPage() {
  const link = 'font-semibold text-[#0A6CC2] underline';
  return (
    <Page className="max-w-[960px] gap-8 text-base leading-relaxed">
      <header className="flex flex-col gap-1.5">
        <StepLabel>Document Guide</StepLabel>
        <h1 className="m-0 font-[Lora,Georgia,serif] text-[32px] leading-tight font-semibold text-[#222] sm:text-[40px]">Building Docs</h1>
        <p className="m-0 text-lg text-[#333]">Turn a Docker image into a lab that every student can open, from the lab room or from home.</p>
      </header>

      <Section title="Build a lab">
        <p className="m-0">
          Open <Link to="/instructor/build" className={link}>Building Lab</Link> and follow the steps. Your progress is saved once the upload starts, so you can leave and come back.
        </p>
        <ol className="m-0 flex list-none flex-col gap-3.5 p-0">
          {STEPS.map((step, i) => (
            <li key={step.title} className="flex items-center gap-[18px]">
              <img src={step.image} alt="" className="size-[72px] flex-none object-contain" />
              <span className="flex min-w-0 flex-col">
                <strong>{i + 1}. {step.title}</strong>
                <span className="text-[15px] text-[#333]">{step.text}</span>
              </span>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="Save your image as a .tar file">
        <pre className="m-0 overflow-x-auto rounded-md bg-[#1B1B1B] px-5 py-4 text-sm leading-relaxed text-[#EEE]">
          {'docker build --platform linux/amd64 -t my-lab:1 .\ndocker save my-lab:1 -o my-lab.tar'}
        </pre>
      </Section>

      <Section title="Publish and schedule">
        <p className="m-0">
          A new lab is a draft. Open your course in <Link to="/instructor/courses" className={link}>Courses management</Link> to publish it and to request a class time. An admin approves the request before the class is booked. The lab stops when its time limit is up, counted from when the student presses Start lab.
        </p>
      </Section>

      <Section title="Online or on-site?">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] border-collapse text-left text-[15px]">
            <thead>
              <tr className="border-b-2 border-[#111]">
                <td />
                <th scope="col" className="p-2.5">Online</th>
                <th scope="col" className="p-2.5">On-site</th>
              </tr>
            </thead>
            <tbody>
              {PLACES.map(([name, online, onsite]) => (
                <tr key={name} className="border-b border-[#DDD]">
                  <th scope="row" className="py-2.5 pr-2.5">{name}</th>
                  <td className="p-2.5">{online}</td>
                  <td className="p-2.5">{onsite}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="If something goes wrong">
        <dl className="m-0 flex flex-col gap-3">
          {PROBLEMS.map(([problem, fix]) => (
            <div key={problem} className="rounded-md border border-[#DDD] px-[18px] py-3.5">
              <dt className="font-semibold">{problem}</dt>
              <dd className="m-0 text-[15px] text-[#333]">{fix}</dd>
            </div>
          ))}
        </dl>
      </Section>
    </Page>
  );
}
