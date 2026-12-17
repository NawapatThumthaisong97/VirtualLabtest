/**
 * ขั้นที่ 3-4: อ่านเอกสาร แล้ว Start lab — Route: /labs/:labId
 * เปิด lab แล้วเอกสารยังอยู่ด้านล่าง ทำตามไปพร้อมกันได้โดยไม่ต้องสลับหน้า
 */
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { cn } from '../../lib/utils';
import scroll from '../../assets/student/icon-scroll.jpg';
import LabLoader from '../../components/LabLoader';
import LabSheet from '../../components/student/LabSheet';
import RunningLab from '../../components/student/RunningLab';
import { useLabSession } from '../../components/student/useLabSession';
import { BackLink, ErrorNotice, Notice, Page, PlaceIcon, primaryButton, StepLabel } from '../../components/student/ui';
import { labService } from '../../services/lab';
import { classWhen, isClassNow, startNote } from '../../utils/labTime';
import { useNow } from '../../utils/useNow';

const STARTING = [
  'Getting your machine ready. From home this takes about 2 minutes.',
  'You can keep reading the lab sheet below while you wait.',
];

export default function LabPage() {
  const { labId = '' } = useParams();
  // key: เปลี่ยน lab แล้วข้อความ error / สถานะของ lab ก่อนหน้าต้องไม่ติดมา
  return <LabContent key={labId} labId={labId} />;
}

function LabContent({ labId }: { labId: string }) {
  const now = useNow();
  const { data: lab, isPending, isError } = useQuery({ queryKey: ['lab', labId], queryFn: () => labService.getDetail(labId), enabled: !!labId });
  const session = useLabSession(labId);

  if (isPending) return <Page><Notice>Loading the lab…</Notice></Page>;
  if (isError || !lab) {
    return (
      <Page>
        <BackLink to="/courses">Courses</BackLink>
        <ErrorNotice>This lab was not found, or it could not be loaded.</ErrorNotice>
      </Page>
    );
  }

  const opened = session.starting || session.running !== null;
  const title = `Lab ${lab.orderNo} : ${lab.title}`;
  const classNow = isClassNow(lab.nextClass, now);

  return (
    <Page className="max-w-[1060px] gap-[22px]">
      <BackLink to={`/courses/${lab.course.id}`}>Labs</BackLink>

      {opened ? (
        <>
          <header className="flex flex-col gap-1.5" aria-live="polite">
            <StepLabel>Step 4 of 4 · {lab.course.code} {lab.course.name}</StepLabel>
            <h1 className="m-0 text-[26px] font-semibold">{session.running ? 'Your lab is ready' : 'Starting your lab…'}</h1>
            <p className="m-0 text-base text-[#333]">{title}</p>
          </header>
          {session.error && <ErrorNotice>{session.error}</ErrorNotice>}
          {session.running ? (
            <RunningLab lab={session.running} stopping={session.stopping} onStop={session.stop} />
          ) : (
            <div className="flex justify-center rounded-lg border border-[#BDBDBD] px-6 py-10">
              <LabLoader size={32} captions={STARTING} captionInterval={8} label="Starting your lab" />
            </div>
          )}
          <h2 className="m-0 mt-2 text-[20px] font-semibold">Instruction</h2>
        </>
      ) : (
        <>
          <header className="flex flex-col gap-1.5">
            <StepLabel>Step 3 of 4 · {lab.course.code} {lab.course.name}</StepLabel>
            <div className="flex items-center gap-3.5">
              <img src={scroll} alt="" className="h-[58px] w-[52px] flex-none object-contain" />
              <h1 className="m-0 font-[Lora,Georgia,serif] text-[32px] font-semibold text-[#222] sm:text-[40px]">Instruction</h1>
              <span aria-hidden="true" className="ml-4 h-px min-w-10 flex-1 bg-[#8A8A8A]" />
            </div>
          </header>
          {session.error && <ErrorNotice>{session.error}</ErrorNotice>}
          <section className="flex flex-wrap items-center gap-4 rounded-[10px] border border-[#BDBDBD] px-5 py-4">
            <PlaceIcon slot={lab.nextClass} />
            <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-1">
              <h2 className="m-0 text-xl font-semibold">{title}</h2>
              <span className="text-sm text-[#333]">{classWhen(lab.nextClass)}</span>
              <span className={cn('text-[13px] font-semibold', classNow ? 'text-[#1E6B34]' : 'text-[#555]')}>
                {lab.imageId ? startNote(lab.nextClass, now) : 'Reading only. This lab has nothing to start.'}
              </span>
            </div>
            {lab.imageId && (
              <button type="button" onClick={session.start} disabled={session.checking} className={cn(primaryButton, 'min-h-12 px-7 text-[17px]')}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M8 5v14l11-7z" />
                </svg>
                Start lab
              </button>
            )}
          </section>
        </>
      )}

      {lab.description && <p className="m-0 text-[15px] leading-[1.7] whitespace-pre-line text-[#333]">{lab.description}</p>}
      <LabSheet lab={lab} />
    </Page>
  );
}
