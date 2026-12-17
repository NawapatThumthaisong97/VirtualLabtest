/**
 * สร้าง lab ต่อจากที่อัปโหลดแล้ว: สแกน → ทดสอบ → เอกสาร → เสร็จ — Route: /instructor/build/:labId
 * สถานะทั้งหมดอ่านจาก backend ปิดหน้าแล้วกลับมาจึงอยู่ขั้นเดิม ขั้นหลังสแกนผ่านอยู่ใน ?step=
 */
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { cn } from '../../lib/utils';
import DetectiveWindow from '../../components/building/DetectiveWindow';
import LabSheetStep from '../../components/building/LabSheetStep';
import TestStep from '../../components/building/TestStep';
import UploadStep from '../../components/building/UploadStep';
import { scanPhase, scanView } from '../../components/building/scanView';
import { nextButton, secondaryButton } from '../../components/building/styles';
import { BackLink, ErrorNotice, Notice, Page, primaryButton } from '../../components/student/ui';
import labCreated from '../../assets/instructor/lab-created.jpg';
import { labService, type LabDetail } from '../../services/lab';
import { apiErrorMessage, labImageService, type LabImage } from '../../services/labImage';
import { retryUpload, useUploadStore } from '../../services/labImageUploads';
import { useNow } from '../../utils/useNow';

const POLL_MS = 5_000;
const STEPS = ['scan', 'test', 'sheet', 'done'] as const;
type Step = (typeof STEPS)[number];

const isSettled = (image: LabImage | undefined) =>
  !image || image.status !== 'pending' || image.scanStatus === 'failed' || image.scanStatus === 'error';

function ScanStep({ lab, image, reload, onNext }: { lab: LabDetail; image: LabImage | undefined; reload: () => Promise<unknown>; onNext: () => void }) {
  const upload = useUploadStore((s) => s.uploads.find((u) => u.id === image?.id));
  const [replacing, setReplacing] = useState(false);
  const phase = scanPhase(image, upload);
  const now = useNow(phase === 'running' ? 1_000 : 30_000);

  // ไฟล์อยู่ใน R2 แล้วแต่ backend ยังไม่รู้ (ปิดแท็บตอนอัปเพิ่งจบ): แจ้งให้หนึ่งครั้ง 409 = ไฟล์ไม่เคยถึง
  const confirm = useMutation({ mutationFn: labImageService.confirmUpload, onSettled: reload });
  const asked = useRef('');
  const { mutate } = confirm;
  useEffect(() => {
    if (phase !== 'waiting' || !image || asked.current === image.id) return;
    asked.current = image.id;
    mutate(image.id);
  }, [phase, image, mutate]);
  const rescan = useMutation({ mutationFn: labImageService.rescan, onSuccess: reload });

  const lost = phase === 'waiting' && confirm.isError;
  if (!image || phase === 'missing' || replacing || lost) {
    return (
      <>
        {lost && <ErrorNotice>The last upload did not finish, so the file never arrived. Choose it again.</ErrorNotice>}
        <UploadStep
          heading="Upload a new image"
          lab={lab}
          onStarted={() => {
            void reload().then(() => setReplacing(false));
          }}
        />
      </>
    );
  }

  const view = scanView(phase, upload?.percent ?? 0, image.scanStartedAt ? now - new Date(image.scanStartedAt).getTime() : 0);
  const summary = image.scanSummary;
  const reasons = summary?.reasons?.length ? summary.reasons : ['No details were recorded.'];
  return (
    <>
      <div className="flex min-h-[360px]">
        <DetectiveWindow mode={view.mode} progress={(upload?.percent ?? 0) / 100} title={view.title} text={view.text} />
      </div>
      {view.hint && <p className="m-0 text-[15px] text-[#555]">{view.hint}</p>}

      {phase === 'upload_failed' && (
        <Problem heading="The upload stopped" items={[upload?.error ?? 'The upload was canceled.']}>
          {upload?.retryable !== false && (
            <button type="button" onClick={() => void retryUpload(image.id)} className={cn(primaryButton, 'min-h-10 px-5 text-[15px]')}>
              Try again
            </button>
          )}
          <NewImageButton onClick={() => setReplacing(true)} />
        </Problem>
      )}
      {phase === 'failed' && (
        <Problem heading="This image did not pass the scan" items={reasons} next="Fix these in your image, then upload it again.">
          <NewImageButton onClick={() => setReplacing(true)} />
        </Problem>
      )}
      {phase === 'error' && (
        <Problem heading="We could not finish the scan" items={reasons} next="This is a problem on our side, not in your image. You don’t need to upload it again.">
          <button type="button" disabled={rescan.isPending} onClick={() => rescan.mutate(image.id)} className={cn(primaryButton, 'min-h-10 px-5 text-[15px]')}>
            {rescan.isPending ? 'Starting…' : 'Scan again'}
          </button>
          <NewImageButton onClick={() => setReplacing(true)} />
          {rescan.isError && (
            <span role="alert" className="w-full text-sm font-semibold text-[#B42318]">
              {apiErrorMessage(rescan.error)}
            </span>
          )}
        </Problem>
      )}
      {phase === 'passed' && Boolean(summary?.warnings?.length) && (
        <div className="rounded-md border border-[#E5D9A8] bg-[#FFFBEB] px-5 py-4 text-[15px]">
          <strong>Good to know</strong>
          <ul className="m-0 mt-1 pl-5">{summary!.warnings!.map((w) => <li key={w}>{w}</li>)}</ul>
        </div>
      )}
      <div className="flex justify-end">
        <button type="button" disabled={phase !== 'passed'} onClick={onNext} className={cn(primaryButton, nextButton)}>
          Next step
        </button>
      </div>
    </>
  );
}

function NewImageButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={cn(secondaryButton, 'min-h-10 px-5 text-[15px]')}>
      Upload a new image
    </button>
  );
}

function Problem({ heading, items, next, children }: { heading: string; items: string[]; next?: string; children: React.ReactNode }) {
  return (
    <div role="alert" className="flex flex-col gap-2 rounded-md border border-[#E3B4B4] bg-[#FEF6F5] px-5 py-4 text-[15px] leading-normal">
      <strong className="text-base text-[#8F1D14]">{heading}</strong>
      <ul className="m-0 list-disc pl-5 [overflow-wrap:anywhere]">{items.map((r) => <li key={r}>{r}</li>)}</ul>
      {next && <span>{next}</span>}
      <div className="mt-1 flex flex-wrap gap-2.5">{children}</div>
    </div>
  );
}

function Done({ lab }: { lab: LabDetail }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3.5 text-center">
      <img src={labCreated} alt="" className="block h-auto w-[260px]" />
      <h1 className="m-0 text-[28px] font-bold">Lab is created!</h1>
      <p className="m-0 max-w-[460px] text-[17px] leading-normal text-[#333]">
        <strong>{lab.title}</strong> is saved as a draft in {lab.course.code}. Students see it after you publish it.
        {!lab.docUrl && ' It has no lab sheet yet. You can add one later.'}
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-3">
        <Link to={`/instructor/courses/${lab.course.id}`} className={cn(primaryButton, nextButton)}>
          Go to {lab.course.code}
        </Link>
        <Link to="/instructor/build" className={secondaryButton}>
          Back to Building Lab
        </Link>
      </div>
    </div>
  );
}

const HEADS: Record<Exclude<Step, 'done'>, [string, string]> = {
  scan: ['Upload, then scan', 'We check your image for known vulnerabilities before anyone uses it.'],
  test: ['Test your lab', 'See that your lab opens before your students do.'],
  sheet: ['Add a lab sheet (optional)', 'Upload the PDF your students follow during the lab, or skip and add it later.'],
};

export default function BuildLabPage() {
  const { labId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const lab = useQuery({ queryKey: ['build-lab', labId], queryFn: () => labService.getDetail(labId), staleTime: 0, refetchOnMount: 'always' });
  const imageId = lab.data?.imageId;
  const courseId = lab.data?.course.id ?? '';
  const images = useQuery({
    queryKey: ['build-images', courseId],
    queryFn: () => labImageService.listByCourse(courseId),
    enabled: Boolean(courseId),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchInterval: (query) => (isSettled(query.state.data?.find((i) => i.id === imageId)) ? false : POLL_MS),
  });

  const reload = async () => {
    await queryClient.invalidateQueries({ queryKey: ['build-lab', labId] });
    await queryClient.invalidateQueries({ queryKey: ['build-images', courseId] });
  };
  const go = (step: Step) => setParams(step === 'scan' ? {} : { step });

  if (lab.isError || images.isError) {
    return (
      <Page>
        <BackLink to="/instructor/build">Building Lab</BackLink>
        <ErrorNotice>{apiErrorMessage(lab.error ?? images.error, 'Could not load this lab. Refresh the page to try again.')}</ErrorNotice>
      </Page>
    );
  }
  if (!lab.data || !images.data) {
    return (
      <Page>
        <Notice>Loading your lab…</Notice>
      </Page>
    );
  }

  const image = images.data.find((i) => i.id === imageId);
  // เปิดลิงก์ขั้นหลัง ๆ ตรง ๆ ไม่ได้ถ้า image ยังไม่ผ่าน
  const asked = STEPS.find((s) => s === params.get('step')) ?? 'scan';
  const step: Step = image?.status === 'approved' ? asked : 'scan';

  if (step === 'done') {
    return (
      <Page>
        <Done lab={lab.data} />
      </Page>
    );
  }
  const base = `/instructor/build/${labId}`;
  const [title, text] = HEADS[step];
  return (
    <Page key={step}>
      {step === 'scan' && <BackLink to="/instructor/build">Building Lab</BackLink>}
      {step === 'test' && <BackLink to={base}>Scan</BackLink>}
      {step === 'sheet' && <BackLink to={`${base}?step=test`}>Test your lab</BackLink>}
      <header className="flex flex-col gap-1.5">
        <span className="text-[13px] font-bold text-[#555] [overflow-wrap:anywhere]">
          {lab.data.course.code} · {lab.data.title}
        </span>
        <h1 className="m-0 text-[26px] font-semibold">{title}</h1>
        <p className="m-0 text-[17px]">{text}</p>
      </header>
      <div className="flex max-w-[880px] flex-col gap-5">
        {step === 'scan' && <ScanStep lab={lab.data} image={image} reload={reload} onNext={() => go('test')} />}
        {step === 'test' && <TestStep onNext={() => go('sheet')} />}
        {step === 'sheet' && <LabSheetStep lab={lab.data} onUploaded={reload} onNext={() => go('done')} />}
      </div>
    </Page>
  );
}
