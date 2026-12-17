/** Building Lab: เริ่มสร้าง lab (เลือกประเภทวิชา → แผน → อัปโหลด) — Route: /instructor/build */
import { Fragment, useEffect, useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { cn } from '../../lib/utils';
import UploadStep from '../../components/building/UploadStep';
import { LAB_PLANS } from '../../components/building/plans';
import { nextButton, secondaryButton } from '../../components/building/styles';
import { Badge, cardMotion, Chevron, focusRing, Page, primaryButton } from '../../components/student/ui';
import { describeImageState } from '../../components/instructor/ScanStatusBadge';
import banner from '../../assets/instructor/banner-lecturer.jpg';
import { coursesService, type Courses } from '../../services/courses';
import { labService } from '../../services/lab';
import { labImageService } from '../../services/labImage';
import { copyText } from '../../utils/copyText';
import { BUILD_STEPS } from './steps';

const RECENT_MS = 7 * 24 * 3_600_000;

/** lab ที่ยังทำไม่จบ: draft ที่มี image แล้ว และ image ยังไม่ผ่าน หรือเพิ่งสร้างไม่เกิน 7 วัน */
async function findUnfinished(course: Courses) {
  const [labs, images] = await Promise.all([labService.getByCourse(course.id, 'draft'), labImageService.listByCourse(course.id)]);
  return labs.flatMap((lab) => {
    const image = images.find((i) => i.id === lab.imageId);
    if (!image) return [];
    if (image.status === 'approved' && Date.now() - new Date(lab.createdAt).getTime() > RECENT_MS) return [];
    return [{ lab, course, state: image.status === 'approved' ? 'Scan passed' : describeImageState(image).label, ok: image.status === 'approved' }];
  });
}

function Unfinished() {
  const { data: courses = [] } = useQuery({ queryKey: ['courses'], queryFn: coursesService.getAll });
  const results = useQueries({
    queries: courses.map((course) => ({ queryKey: ['unfinished-labs', course.id], queryFn: () => findUnfinished(course), staleTime: 0, refetchOnMount: 'always' as const })),
  });
  const rows = results.flatMap((r) => r.data ?? []).sort((a, b) => b.lab.createdAt.localeCompare(a.lab.createdAt));
  if (rows.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="m-0 text-[22px] font-semibold">Continue where you left off</h2>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {rows.map(({ lab, course, state, ok }) => (
          <li key={lab.id}>
            <Link
              to={`/instructor/build/${lab.id}`}
              className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border border-[#D4D4D4] bg-white px-5 py-3 text-[#111] no-underline hover:border-[#111]', focusRing)}
            >
              <span className="min-w-0 flex-1 basis-40 font-semibold [overflow-wrap:anywhere]">{lab.title}</span>
              <span className="text-sm text-[#555]">{course.code}</span>
              <Badge on={ok}>{state}</Badge>
              <Chevron />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Intro({ onStart }: { onStart: () => void }) {
  return (
    <>
      <h1 className="sr-only">Building Lab</h1>
      <img
        src={banner}
        alt="Virtual Lab, Laboratory. Build, launch, and manage labs for every student."
        className="block aspect-[1960/690] h-auto w-full bg-black object-cover"
      />
      <Page className="gap-3">
        <h2 className="m-0 text-[26px] font-semibold">Building Lab</h2>
        <p className="m-0 text-[17px] leading-normal">Follow these steps to create a lab environment for your course.</p>
        <button type="button" onClick={onStart} className={cn(primaryButton, nextButton, 'self-start')}>
          Let’s start!
        </button>
        <ol className="mx-auto mt-1 mb-4 flex w-full max-w-[880px] list-none flex-wrap items-start gap-y-6 p-0">
          {BUILD_STEPS.map((step, i) => (
            <Fragment key={step.title}>
              {i > 0 && (
                <li aria-hidden="true" className="mt-[54px] hidden flex-[0_1_48px] justify-center md:flex">
                  <Chevron />
                </li>
              )}
              <li className="flex flex-[1_1_120px] flex-col items-center gap-2 text-center">
                <img src={step.image} alt="" className="size-32 object-contain" />
                <span className="text-[15px] font-bold">{step.title}</span>
              </li>
            </Fragment>
          ))}
        </ol>
        <Unfinished />
      </Page>
    </>
  );
}

export default function BuildingLabPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<'intro' | 'subject' | 'plan' | 'upload'>('intro');
  const [picked, setPicked] = useState(0);
  const [copied, setCopied] = useState(false);
  const plan = LAB_PLANS[picked];

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(id);
  }, [copied]);

  if (step === 'intro') return <Intro onStart={() => setStep('subject')} />;

  const back = { subject: 'intro', plan: 'subject', upload: 'plan' } as const;
  return (
    // key: เปลี่ยนขั้นแล้วเล่น animation เข้าใหม่
    <Page key={step}>
      <button type="button" onClick={() => setStep(back[step])} className={cn('flex min-h-9 items-center gap-1.5 self-start rounded-md pr-3 pl-1.5 text-sm font-semibold hover:bg-[#F1F1F1]', focusRing)}>
        <Chevron className="rotate-180" />
        {{ subject: 'Building Lab', plan: 'Subject types', upload: 'Lab plan' }[step]}
      </button>

      {step === 'subject' && (
        <>
          <header className="flex flex-col gap-1.5">
            <h1 className="m-0 text-[26px] font-semibold">Select your subject type</h1>
            <p className="m-0 text-[17px]">We’ll suggest a lab plan to start from.</p>
          </header>
          <div className="grid max-w-[880px] grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-8">
            {LAB_PLANS.map((p, i) => (
              <button
                key={p.name}
                type="button"
                onClick={() => {
                  setPicked(i);
                  setStep('plan');
                }}
                className={cn('flex flex-col overflow-hidden rounded-md border border-[#D4D4D4] text-center', cardMotion, focusRing)}
              >
                <span className="bg-black px-3.5 py-3 text-[17px] leading-6 font-bold text-white">{p.name}</span>
                <img src={p.image} alt="" className="block h-[220px] w-full bg-[#252D3A] object-contain" />
              </button>
            ))}
          </div>
        </>
      )}

      {step === 'plan' && (
        <>
          <header className="flex flex-col gap-1.5">
            <h1 className="m-0 text-[26px] font-semibold">Prepare your lab image</h1>
            <p className="m-0 text-[17px]">Copy this plan, change it to fit your class, and build your Docker image from it.</p>
          </header>
          <div className="flex max-w-[880px] flex-col overflow-hidden rounded-md border border-[#D4D4D4] md:flex-row">
            <div className="flex flex-none flex-col bg-[#252D3A] md:w-[290px]">
              <span className="bg-black px-3.5 py-3 text-center text-[17px] leading-6 font-bold text-white">{plan.name}</span>
              <img src={plan.image} alt="" className="m-auto hidden h-[220px] w-full object-contain md:block" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-4 p-5">
              <pre className="m-0 font-[inherit] text-[15px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{plan.plan}</pre>
              <button
                type="button"
                onClick={() => setCopied(copyText(plan.plan))}
                className={cn('min-h-10 self-end rounded-md border border-[#C8C8C8] px-5 text-[15px] font-semibold hover:bg-[#F1F1F1]', focusRing)}
              >
                <span aria-live="polite">{copied ? 'Copied' : 'Copy plan'}</span>
              </button>
            </div>
          </div>
          <div className="flex max-w-[880px] justify-end">
            <button type="button" onClick={() => setStep('upload')} className={cn(primaryButton, nextButton)}>
              Next step
            </button>
          </div>
        </>
      )}

      {step === 'upload' && (
        <>
          <header className="flex flex-col gap-1.5">
            <h1 className="m-0 text-[26px] font-semibold">Upload, then scan</h1>
            <p className="m-0 text-[17px]">Upload your image and we’ll scan it for known vulnerabilities.</p>
          </header>
          <div className="max-w-[880px]">
            <UploadStep heading={plan.name} onStarted={(labId) => navigate(`/instructor/build/${labId}`)} />
          </div>
        </>
      )}
      {step === 'subject' && (
        <Link to="/instructor/docs" className={cn(secondaryButton, 'self-start')}>
          Read the building guide
        </Link>
      )}
    </Page>
  );
}
