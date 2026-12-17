/**
 * ขั้นที่ 3-4: อ่านเอกสาร แล้ว Start lab — Route: /labs/:labId
 * กด Start แล้วหน้าแบ่งเป็นแท็บ Instruction / Session เอกสารยังอยู่ที่เดิม สลับไปมาได้โดยไม่เสียหน้าที่อ่านค้างไว้
 */
import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { cn } from '../../lib/utils';
import scroll from '../../assets/student/icon-scroll.jpg';
import Elapsed from '../../components/student/Elapsed';
import LabSheet from '../../components/student/LabSheet';
import LabTabs, { panelId, tabId, type LabTab } from '../../components/student/LabTabs';
import LaunchProgress from '../../components/student/LaunchProgress';
import RunningLab from '../../components/student/RunningLab';
import { useLabSession } from '../../components/student/useLabSession';
import { BackLink, ErrorNotice, ghostButton, Notice, Page, PlaceIcon, primaryButton, StepLabel } from '../../components/student/ui';
import { labService } from '../../services/lab';
import { classWhen, isClassNow, startNote } from '../../utils/labTime';
import { useNow } from '../../utils/useNow';

export default function LabPage() {
  const { labId = '' } = useParams();
  // key: เปลี่ยน lab แล้วข้อความ error / สถานะของ lab ก่อนหน้าต้องไม่ติดมา
  return <LabContent key={labId} labId={labId} />;
}

function LabContent({ labId }: { labId: string }) {
  const now = useNow();
  const { data: lab, isPending, isError } = useQuery({ queryKey: ['lab', labId], queryFn: () => labService.getDetail(labId), enabled: !!labId });
  const session = useLabSession(labId);
  const [tab, setTab] = useState<LabTab>('session');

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

  const card = (badge: ReactNode, action: ReactNode) => (
    <section className="flex flex-wrap items-center gap-4 rounded-[10px] border border-[#BDBDBD] px-5 py-4">
      <PlaceIcon slot={lab.nextClass} />
      <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="m-0 text-xl font-semibold">{title}</h2>
          {badge}
        </div>
        <span className="text-sm text-[#333]">{classWhen(lab.nextClass)}</span>
        <span className={cn('text-[13px] font-semibold', classNow ? 'text-[#1E6B34]' : 'text-[#555]')}>
          {lab.imageId ? startNote(lab.nextClass, now) : 'Reading only. This lab has nothing to start.'}
        </span>
      </div>
      {action}
    </section>
  );
  const step = (n: number) => <StepLabel>Step {n} of 4 · {lab.course.code} {lab.course.name}</StepLabel>;

  return (
    <Page className="max-w-[1060px] gap-[22px]">
      <BackLink to={`/courses/${lab.course.id}`}>Labs</BackLink>

      {opened && (
        <>
          <div className="flex flex-col gap-2">
            {step(4)}
            {card(
              <span
                role="status"
                className={cn('rounded-xl px-2.5 py-[3px] text-xs font-bold', session.running ? 'bg-[#E6F4EA] text-[#1E6B34]' : 'bg-[#FDEFC8] text-[#8A3B12]')}
              >
                {session.running ? 'Running' : 'Starting'}
              </span>,
              session.running ? (
                <button type="button" onClick={() => setTab('session')} className={cn(ghostButton, 'min-h-12 px-[26px] text-[17px]')}>
                  Open session
                </button>
              ) : (
                <button type="button" disabled className="min-h-12 cursor-not-allowed rounded-md border-0 bg-[#E0E0E0] px-[26px] text-[17px] font-semibold text-[#555]">
                  Starting…
                </button>
              ),
            )}
          </div>
          {session.error && <ErrorNotice>{session.error}</ErrorNotice>}
          <LabTabs
            value={tab}
            onChange={setTab}
            ready={session.running !== null}
            status={session.running ? 'Ready' : <>Starting… <Elapsed since={session.startedAt} /></>}
          />
          <div role="tabpanel" id={panelId('session')} aria-labelledby={tabId('session')} hidden={tab !== 'session'}>
            {session.running ? (
              <RunningLab lab={session.running} stopping={session.stopping} onStop={session.stop} />
            ) : (
              <LaunchProgress title={lab.title} pending={session.pending} startedAt={session.startedAt} onRead={() => setTab('instruction')} />
            )}
          </div>
        </>
      )}

      {/* อยู่ตำแหน่งเดิมทั้งก่อนและหลังกด Start เอกสารจึงไม่โหลดใหม่ */}
      <div
        key="instruction"
        {...(opened && { role: 'tabpanel', id: panelId('instruction'), 'aria-labelledby': tabId('instruction'), hidden: tab !== 'instruction' })}
        className={cn('flex-col gap-[22px]', opened && tab !== 'instruction' ? 'hidden' : 'flex')}
      >
        <header className="flex flex-col gap-1.5">
          {step(3)}
          <div className="flex items-center gap-3.5">
            <img src={scroll} alt="" className="h-[58px] w-[52px] flex-none object-contain" />
            <h1 className="m-0 font-[Lora,Georgia,serif] text-[32px] font-semibold text-[#222] sm:text-[40px]">Instruction</h1>
            <span aria-hidden="true" className="ml-4 h-px min-w-10 flex-1 bg-[#8A8A8A]" />
          </div>
        </header>
        {!opened && session.error && <ErrorNotice>{session.error}</ErrorNotice>}
        {!opened && card(null, lab.imageId && (
          <button
            type="button"
            onClick={() => {
              setTab('session');
              session.start();
            }}
            disabled={session.checking}
            className={cn(primaryButton, 'min-h-12 px-7 text-[17px]')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M8 5v14l11-7z" />
            </svg>
            Start lab
          </button>
        ))}
        {lab.description && <p className="m-0 text-[15px] leading-[1.7] whitespace-pre-line text-[#333]">{lab.description}</p>}
        <LabSheet lab={lab} />
      </div>
    </Page>
  );
}
