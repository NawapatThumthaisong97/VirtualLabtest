/**
 * Building Lab: เลือกประเภทวิชา → แผน → อัปโหลด + สแกน → ทดสอบ → เอกสาร → เสร็จ
 * Route: /instructor/build และ /instructor/build/:labId (?step=test|sheet|done)
 *
 * หน้าตาและจังหวะ animation ตามหน้าจำลอง: ทุกขั้นวางซ้อนกันในหน้าเดียว ไม่ถอดออก
 * ก่อนอัปโหลด ขั้นอยู่ใน state ของหน้านี้ หลังอัปโหลดอยู่ใน URL + backend ปิดหน้าแล้วจึงกลับมาทำต่อได้
 */
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { cn } from '../../lib/utils';
import AdvancedSettings from '../../components/building/AdvancedSettings';
import DetectiveWindow from '../../components/building/DetectiveWindow';
import FileDrop from '../../components/building/FileDrop';
import LabSheetStep from '../../components/building/LabSheetStep';
import ScanNotice from '../../components/building/ScanNotice';
import TestStep from '../../components/building/TestStep';
import UnfinishedLabs from '../../components/building/UnfinishedLabs';
import styles from '../../components/building/building.module.css';
import { LAB_PLANS } from '../../components/building/plans';
import { scanView } from '../../components/building/scanView';
import { LAB_DEFAULTS, settingsOf, type LabSettings } from '../../components/building/settings';
import { fieldInput, fieldLabel, nextButton, secondaryButton } from '../../components/building/styles';
import { useBuildLab } from '../../components/building/useBuildLab';
import { useLabUpload } from '../../components/building/useLabUpload';
import { BackLink, ErrorNotice, focusRing, Notice, Page, primaryButton } from '../../components/student/ui';
import banner from '../../assets/instructor/banner-lecturer.jpg';
import labCreated from '../../assets/instructor/lab-created.jpg';
import { coursesService } from '../../services/courses';
import { apiErrorMessage, MAX_ARCHIVE_BYTES } from '../../services/labImage';
import { copyText } from '../../utils/copyText';
import { layer } from '../../utils/layer';
import { useNow } from '../../utils/useNow';
import { BUILD_STEPS } from './steps';

const STEPS = ['subject', 'plan', 'upload', 'test', 'sheet'] as const;
type Step = (typeof STEPS)[number];
type Stage = 'loading' | 'intro' | Step | 'done';
const isStep = (s: Stage): s is Step => (STEPS as readonly string[]).includes(s);

const HEADS: Record<Step, [string, string]> = {
  subject: ['What type is your subject?', 'Select type of subject to see image compatibility requirements'],
  plan: ['Lab Plan Modification', 'Use this lab plan to modify your image so it meets our requirements'],
  upload: ['Upload, then scan and validate', 'Upload your image to our system, then we will validate and scan it'],
  test: ['Test your lab', 'See that your lab opens before your students do'],
  sheet: ['Add a lab sheet (optional)', 'Upload the PDF your students follow during the lab, or skip and add it later'],
};
const AREA_HEIGHT: Record<Step, number> = { subject: 268, plan: 400, upload: 400, test: 400, sheet: 400 };
const COLLAPSE_MS = 760;

function Arrow() {
  return (
    <svg width="48" height="20" viewBox="0 0 48 20" fill="none" stroke="#111" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 10h40" />
      <path d="M35 3l8 7-8 7" />
    </svg>
  );
}

function Intro({ onStart }: { onStart: () => void }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="m-0 text-[26px] font-semibold">Building Lab</h2>
      <p className="m-0 text-[17px] leading-normal">
        Follow these steps before creating a lab environment
        <br />
        <span className="text-[#555]">(Estimated time: 10–15 minutes)</span>
      </p>
      <button type="button" onClick={onStart} className={cn(primaryButton, nextButton, 'self-start')}>
        Let’s start!
      </button>
      <ol className="mx-auto mt-1 mb-0 flex w-full max-w-[880px] list-none flex-wrap items-start gap-y-6 p-0">
        {BUILD_STEPS.map((step, i) => (
          <Fragment key={step.title}>
            {i > 0 && (
              <li aria-hidden="true" className="mt-[54px] hidden flex-[0_1_48px] md:block">
                <Arrow />
              </li>
            )}
            <li className="flex flex-[1_1_120px] flex-col items-center gap-1.5 text-center">
              <img src={step.image} alt="" className="size-32 object-contain" />
              <span className="text-[15px] font-bold">{step.title}</span>
            </li>
          </Fragment>
        ))}
      </ol>
      <UnfinishedLabs />
    </div>
  );
}

function CopyPlan({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(id);
  }, [copied]);
  return (
    <button
      type="button"
      onClick={() => setCopied(copyText(text))}
      aria-label="Copy lab plan"
      className={cn('absolute top-2.5 right-2.5 flex h-8 items-center gap-1.5 rounded-md border border-[#D4D4D4] bg-white px-2.5 text-[13px] font-semibold hover:bg-[#F1F1F1]', focusRing)}
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={copied ? '#1E8E3E' : '#111'} strokeWidth={copied ? 2.6 : 2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {copied ? (
          <path d="M5 12l5 5 9-10" />
        ) : (
          <>
            <rect x="9" y="9" width="11" height="11" rx="2" />
            <path d="M5 15V5a2 2 0 0 1 2-2h10" />
          </>
        )}
      </svg>
      <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
    </button>
  );
}

function CardTitle({ children }: { children: ReactNode }) {
  return <span className="block h-12 flex-none truncate bg-black px-3.5 py-3 text-center text-[17px] leading-6 font-bold text-white">{children}</span>;
}

export default function BuildingLabPage() {
  const { labId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();

  const [local, setLocal] = useState<Stage>(labId ? 'loading' : 'intro');
  // การ์ดใหญ่ที่ขยายออกมาจากการ์ดวิชาที่เลือก
  const [picked, setPicked] = useState(0);
  const [big, setBig] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const [courseId, setCourseId] = useState(() => params.get('course') ?? '');
  const [title, setTitle] = useState('');
  const [edited, setEdited] = useState<LabSettings | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState('');
  const [started, setStarted] = useState<{ labId: string; imageId: string } | null>(null);
  const [replacing, setReplacing] = useState<string | undefined>();
  const [sheetBusy, setSheetBusy] = useState(false);

  const mine = started && started.labId === labId ? started : null;
  const { lab, image, upload, phase, loading, error, lost, rescan, reload } = useBuildLab(labId, labId ? mine?.imageId : started?.imageId);
  const courses = useQuery({ queryKey: ['courses'], queryFn: coursesService.getAll });
  const starter = useLabUpload((id, imageId) => {
    setStarted({ labId: id, imageId });
    setReplacing(undefined);
    if (id === labId) void reload();
    else navigate(`/instructor/build/${id}`, { replace: true });
  });

  // เข้าหน้า lab แล้ว ขั้นอยู่ใน URL — กลับมาที่ /instructor/build เมื่อไรให้เริ่มจากหน้าแรก
  useEffect(() => {
    if (labId && !loading) setLocal('intro');
  }, [labId, loading]);
  // เปิด lab อื่นที่ไม่ได้เริ่มจากรอบนี้: ไม่เอาของที่กรอกค้างไว้ติดไปด้วย
  useEffect(() => {
    if (!labId || mine) return;
    setBig(false);
    setEdited(null);
    setFile(null);
    setReplacing(undefined);
  }, [labId, mine]);

  let stage: Stage = local === 'loading' ? 'intro' : local;
  if (labId && loading) stage = mine ? 'upload' : local;
  else if (labId) {
    // เปิดลิงก์ขั้นหลัง ๆ ตรง ๆ ไม่ได้ถ้า image ยังไม่ผ่าน
    const asked = params.get('step');
    stage = image?.status === 'approved' && (asked === 'test' || asked === 'sheet' || asked === 'done') ? asked : 'upload';
  }

  // ขั้นที่ค้างไว้ใต้ intro / done ระหว่างที่ชั้นนี้กำลังจางออก
  const [held, setHeld] = useState<Step>('subject');
  if (isStep(stage) && stage !== held) setHeld(stage);
  const step = isStep(stage) ? stage : held;
  const at = STEPS.indexOf(step);

  // เปลี่ยนขั้น: เลื่อนขึ้นบนสุด และย้าย focus ไปหัวข้อใหม่ (ปุ่มที่เพิ่งกดถูกซ่อนไปแล้ว)
  const root = useRef<HTMLDivElement>(null);
  const before = useRef(stage);
  useEffect(() => {
    if (before.current === stage) return;
    const first = before.current === 'loading';
    before.current = stage;
    if (first) return;
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
    root.current?.querySelector<HTMLElement>(`[data-head="${stage}"]`)?.focus({ preventScroll: true });
  }, [stage]);

  const now = useNow(phase === 'running' ? 1_000 : 30_000);

  if (labId && error) {
    return (
      <Page>
        <BackLink to="/instructor/build">Building Lab</BackLink>
        <ErrorNotice>{apiErrorMessage(error, 'Could not load this lab. Refresh the page to try again.')}</ErrorNotice>
      </Page>
    );
  }

  const plan = LAB_PLANS[picked];
  const fromPlan = big && (!labId || Boolean(mine));
  const showBig = big || at >= STEPS.indexOf('upload');
  const wide = expanded || at >= STEPS.indexOf('upload');
  const uploading = at >= STEPS.indexOf('upload');
  const currentImage = image?.id ?? upload?.id;
  // true = ยังต้องเลือกไฟล์ / false = มีไฟล์แล้ว ให้นักสืบบอกสถานะ
  const form = labId ? !loading && (phase === 'missing' || lost || (Boolean(currentImage) && replacing === currentImage)) : !started;
  const scan = phase === 'missing' ? null : scanView(phase, upload?.percent ?? 0, image?.scanStartedAt ? now - new Date(image.scanStartedAt).getTime() : 0);
  const settings = edited ?? (image ? settingsOf(image) : LAB_DEFAULTS);
  const hasSheet = Boolean(lab?.docUrl);

  const start = () => {
    window.clearTimeout(timer.current);
    setBig(false);
    setExpanded(false);
    // มาจากปุ่มสร้าง lab ในหน้าวิชา = เลือกวิชานั้นไว้ให้
    setCourseId(params.get('course') ?? '');
    setTitle('');
    setEdited(null);
    setFile(null);
    setFileError('');
    setStarted(null);
    starter.clearError();
    setLocal('subject');
  };
  const pick = (i: number) => {
    window.clearTimeout(timer.current);
    setPicked(i);
    setExpanded(false);
    setBig(true);
    setLocal('plan');
    // รอให้การ์ดใหญ่วาดทับที่เดิมก่อน แล้วค่อยขยาย
    timer.current = window.setTimeout(() => setExpanded(true), 40);
  };
  const go = (next: 'upload' | 'test' | 'sheet' | 'done') => navigate(`/instructor/build/${labId}${next === 'upload' ? '' : `?step=${next}`}`);
  const leave = () => navigate('/instructor/build');
  const back = () => {
    if (step === 'sheet') return go('test');
    if (step === 'test') return go('upload');
    if (labId) return leave();
    if (step === 'upload') return setLocal('plan');
    if (step === 'plan') {
      window.clearTimeout(timer.current);
      setExpanded(false);
      setLocal('subject');
      timer.current = window.setTimeout(() => setBig(false), COLLAPSE_MS);
      return;
    }
    setLocal('intro');
  };
  const backLabel = { subject: 'Building Lab', plan: 'subject types', upload: labId ? 'Building Lab' : 'lab plan', test: 'upload', sheet: 'testing' }[step];

  const next = () => {
    if (step === 'plan') setLocal('upload');
    if (step === 'upload') go('test');
    if (step === 'test') go('sheet');
    if (step === 'sheet') go('done');
  };
  const nextDisabled = (step === 'upload' && phase !== 'passed') || (step === 'sheet' && (!hasSheet || sheetBusy));

  const choose = (f: File) => {
    const problem = !/\.tar$/i.test(f.name)
      ? 'This file is not a .tar file. Export your image with docker save.'
      : f.size > MAX_ARCHIVE_BYTES
        ? 'This file is larger than 5 GB.'
        : '';
    setFileError(problem);
    setFile(problem ? null : f);
  };
  const bad = phase === 'failed' || phase === 'error' || phase === 'upload_failed';
  const ready = Boolean(file) && (Boolean(lab) || (Boolean(courseId) && title.trim() !== ''));
  const submit = () => {
    if (!form) {
      // อัปตัวใหม่แทนตัวที่ไม่ผ่าน ใช้ lab เดิม
      setFile(null);
      setReplacing(currentImage);
      return;
    }
    if (!ready || starter.busy) return;
    void starter.start({ file: file!, settings, lab, course: courses.data?.find((c) => c.id === courseId), title });
  };
  const uploadLabel = form
    ? starter.busy
      ? 'Preparing…'
      : 'Upload image'
    : bad
      ? 'Upload again'
      : phase === 'queued'
        ? 'In queue…'
        : phase === 'running'
          ? 'Scanning…'
          : phase === 'passed'
            ? 'Uploaded'
            : 'Uploading…';

  return (
    <div ref={root} className="flex min-w-0 flex-col text-[#111]">
      <h1 className="sr-only">Building Lab</h1>
      <div className={styles.hero} {...layer(stage === 'intro')}>
        <div className="min-h-0 overflow-hidden bg-black">
          <img
            src={banner}
            alt="Virtual Lab, Laboratory. Build, launch, and manage labs for every student."
            className="block aspect-[1960/690] h-auto w-full object-cover"
          />
        </div>
      </div>

      <div className={styles.stage}>
        {stage === 'loading' && <Notice>Loading your lab…</Notice>}

        <div className={styles.layer} data-past={stage !== 'intro'} {...layer(stage === 'intro')}>
          <div tabIndex={-1} data-head="intro" className="outline-none">
            <Intro onStart={start} />
          </div>
        </div>

        <div className={cn(styles.layer, 'flex flex-col gap-5')} data-past={stage === 'done'} {...layer(isStep(stage))}>
          <button type="button" onClick={back} className={cn('min-h-8 self-start rounded text-sm text-[#555] hover:text-[#0A6CC2]', focusRing)}>
            ← Back to {backLabel}
          </button>

          <div className="grid">
            {STEPS.map((s, i) => (
              <div key={s} className={cn(styles.head, 'flex flex-col gap-5')} data-past={i < at} {...layer(i === at)}>
                <h2 tabIndex={-1} data-head={s} className="m-0 text-[26px] font-semibold outline-none">
                  {HEADS[s][0]}
                </h2>
                <p className="m-0 text-[17px] leading-normal">{HEADS[s][1]}</p>
              </div>
            ))}
          </div>

          <div className={styles.area} style={{ minHeight: AREA_HEIGHT[step] }}>
            <div className={styles.cards} {...layer(step === 'subject')}>
              {LAB_PLANS.map((p, i) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => pick(i)}
                  className={cn('flex flex-col overflow-hidden rounded-md shadow-[0_1px_2px_rgba(0,0,0,0.08)]', focusRing)}
                >
                  <span className="block h-12 w-full bg-black px-3.5 py-3 text-[17px] leading-6 font-bold text-white">{p.name}</span>
                  <img src={p.image} alt="" className="block h-[220px] w-full bg-[#252D3A] object-contain" />
                </button>
              ))}
            </div>

            {showBig && (
              <form
                className={styles.big}
                style={{ '--i': picked } as React.CSSProperties}
                data-expanded={wide}
                {...layer(step === 'plan' || step === 'upload' || (step === 'subject' && big))}
                onSubmit={(e) => {
                  e.preventDefault();
                  submit();
                }}
              >
                <div className={styles.left}>
                  <CardTitle>{fromPlan ? plan.name : (lab?.course.code ?? '')}</CardTitle>
                  <div className={styles.side} data-form={uploading}>
                    <div className={cn(styles.fade, 'flex flex-col items-center justify-center gap-4 p-4 text-center')} {...layer(!uploading)}>
                      <img src={plan.image} alt="" className="size-[200px] object-contain" />
                      <span className={cn(styles.fade, 'text-sm leading-normal text-[#E5E7EB]')} data-slow="true" data-on={wide}>
                        {plan.detail}
                      </span>
                    </div>
                    <div className={cn(styles.fade, 'p-3.5')} {...layer(uploading)}>
                      <div className="flex h-full flex-col gap-3 overflow-auto rounded bg-white p-4">
                        {lab ? (
                          <p className="m-0 text-[15px] leading-normal [overflow-wrap:anywhere]">
                            <strong>{lab.title}</strong>
                            <br />
                            {lab.course.code}
                          </p>
                        ) : (
                          <>
                            <label className={fieldLabel}>
                              Course
                              <select value={courseId} onChange={(e) => setCourseId(e.target.value)} disabled={starter.busy || !form || courses.isPending} className={fieldInput}>
                                <option value="">{courses.isPending ? 'Loading…' : 'Choose a course'}</option>
                                {courses.data?.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.code} {c.name}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className={fieldLabel}>
                              Lab name
                              <input type="text" maxLength={255} value={title} onChange={(e) => setTitle(e.target.value)} disabled={starter.busy || !form} placeholder="SQL basics" className={fieldInput} />
                            </label>
                          </>
                        )}
                        <button type="submit" disabled={form ? !ready || starter.busy : !bad} className={cn(primaryButton, 'mt-1.5 min-h-10 flex-none rounded text-[15px] disabled:opacity-40')}>
                          {uploadLabel}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
                <div className={styles.right}>
                  <div className={cn(styles.fade, 'h-full')} data-slow="true" data-on={wide}>
                    <div className="grid h-full grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] rounded bg-white">
                      <div className={cn(styles.fade, 'relative flex')} {...layer(!uploading)}>
                        <pre className="m-0 min-w-0 flex-1 overflow-auto py-[18px] pr-24 pl-5 font-[inherit] text-[15px] leading-[1.6] whitespace-pre-wrap [overflow-wrap:anywhere]">{plan.plan}</pre>
                        <CopyPlan text={plan.plan} />
                      </div>
                      <div className={cn(styles.fade, 'flex')} {...layer(uploading && form)}>
                        <FileDrop accept=".tar" what="image" hint="Docker image archive (.tar), up to 5 GB" file={file} error={fileError} disabled={starter.busy} onFile={choose} />
                      </div>
                      <div className={cn(styles.fade, 'flex')} {...layer(uploading && !form)}>
                        <DetectiveWindow mode={scan?.mode ?? 'progress'} progress={(upload?.percent ?? 0) / 100} title={scan?.title ?? 'READY'} text={scan?.text ?? ''} />
                      </div>
                    </div>
                  </div>
                </div>
              </form>
            )}

            <div className={styles.step} {...layer(step === 'test')}>
              <TestStep />
            </div>
            <div className={styles.step} {...layer(step === 'sheet')}>
              {lab && <LabSheetStep key={lab.id} labId={lab.id} hasDoc={hasSheet} onBusy={setSheetBusy} onUploaded={reload} />}
            </div>
          </div>

          {step === 'upload' && (
            <div className="flex w-full max-w-[880px] flex-col gap-5">
              {lost && <ErrorNotice>The last upload did not finish, so the file never arrived. Choose it again.</ErrorNotice>}
              {!labId && courses.isError && <ErrorNotice>Could not load your courses. Refresh the page to try again.</ErrorNotice>}
              {!labId && courses.data?.length === 0 && <ErrorNotice>Create a course in Courses management first.</ErrorNotice>}
              {starter.error && <ErrorNotice>{starter.error}</ErrorNotice>}
              {!form && <ScanNotice phase={phase} hint={scan?.hint} image={image} upload={upload} rescan={rescan} />}
              <AdvancedSettings values={settings} disabled={!form || starter.busy} onChange={setEdited} />
            </div>
          )}

          <div className={cn(styles.fade, 'flex w-full max-w-[880px] justify-end gap-3')} data-slow={step === 'plan'} {...layer(step !== 'subject' && wide)}>
            {step === 'sheet' && !hasSheet && !sheetBusy && (
              <button type="button" onClick={next} className={secondaryButton}>
                Skip for now
              </button>
            )}
            <button type="button" disabled={nextDisabled} onClick={next} className={cn(primaryButton, nextButton, 'transition-opacity duration-250 disabled:opacity-40')}>
              {step === 'test' ? 'Finish Testing' : step === 'sheet' ? 'Finish' : 'Next Step'}
            </button>
          </div>
        </div>

        <div
          role="status"
          className={cn(styles.layer, 'flex min-h-[calc(100vh-150px)] flex-col items-center justify-center gap-3.5 px-6 pt-10 pb-6 text-center')}
          {...layer(stage === 'done')}
        >
          <button type="button" onClick={leave} aria-label="Close and go back to Building Lab" className={cn('absolute top-0 right-0 flex size-11 items-center justify-center rounded-full border border-[#D4D4D4] bg-white hover:bg-[#F1F1F1]', focusRing)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12" />
              <path d="M18 6L6 18" />
            </svg>
          </button>
          <img src={labCreated} alt="" className="block h-auto w-[260px]" />
          <h2 tabIndex={-1} data-head="done" className="m-0 text-[28px] font-bold outline-none">
            Lab is created!
          </h2>
          {stage === 'done' && lab && (
            <p className="m-0 max-w-[460px] text-[17px] leading-[1.55] text-[#333]">
              <strong>{lab.title}</strong> is saved as a draft in {lab.course.code}. Students see it after you publish it.
              {!hasSheet && ' It has no lab sheet yet. You can add one later in Courses management.'}
            </p>
          )}
          <button type="button" onClick={leave} className={cn(primaryButton, nextButton, 'mt-2.5')}>
            Back to Building Lab
          </button>
        </div>
      </div>
    </div>
  );
}
