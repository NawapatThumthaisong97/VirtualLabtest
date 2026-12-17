/** รายละเอียด lab: ค่าใช้จ่ายต่อคาบ, template, นักศึกษา, คาบ + publish / แก้ / ทำซ้ำ / ลบ */
import { useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import calculator from '../../assets/instructor/calculator.jpg';
import { useToast } from '../../hooks/useToast';
import { cn } from '../../lib/utils';
import { labService, type Lab, type UpdateLabPayload } from '../../services/lab';
import { apiErrorMessage, isImageReady, type LabImage } from '../../services/labImage';
import { labPreviewService } from '../../services/labPreview';
import { classDate, fullDay, isClassNow } from '../../utils/labTime';
import ConfirmModal from '../ConfirmModal';
import LabPreviewModal from '../instructor/LabPreviewModal';
import { needsPublishWarning } from '../instructor/LabsTab';
import { fieldInput } from '../building/styles';
import { Chevron, focusRing } from '../student/ui';
import { CostTile, estimateNote, formula, hoursLabel, MachinePrice, onlineCost, usd } from './cost';
import EditLabDialog from './EditLabDialog';
import { classMinutes } from './LabCard';
import { LabPlaceIcon, placeOf, Tags } from './parts';
import type { CourseLabs } from './staffLabs';

const ghost = cn('min-h-[38px] rounded-md border border-[#C8C8C8] bg-white px-3.5 text-sm font-semibold hover:bg-[#F1F1F1] disabled:opacity-50', focusRing);

function Cost({ lab, image, students }: { lab: Lab; image: LabImage | undefined; students: number }) {
  const [typed, setTyped] = useState(String(students));
  const place = placeOf(lab);
  const machine = image?.machine;
  const n = Math.max(0, parseInt(typed, 10) || 0);
  const minutes = classMinutes(lab);

  if (!machine) {
    return (
      <p className="m-0 flex-1 self-center text-[15px] text-[#555]">
        {image ? 'This lab asks for more CPU or memory than any AWS machine we offer, so it can only run in the lab room.' : 'This lab has no image, so it does not use any machine.'}
      </p>
    );
  }
  const online = onlineCost(machine, n, minutes);
  const math = formula(machine, n, minutes);
  return (
    <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-3.5">
      <div className="flex flex-wrap items-end gap-x-5 gap-y-4">
        <MachinePrice machine={machine} />
        <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
          Students
          <input type="number" min={0} value={typed} onChange={(e) => setTyped(e.target.value)} className={cn(fieldInput, 'h-10 w-[90px]')} />
        </label>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">
        <CostTile label="Cloud machine-hours per class">{place === 'online' ? hoursLabel(online.machineHours) : '0 h'}</CostTile>
        <CostTile label="Cost per class" dark>
          {place === 'online' ? usd(online.total) : '$0.00'}
        </CostTile>
        {place !== 'online' && <CostTile label="If run online">{usd(online.total)}</CostTile>}
      </div>
      <span className="text-[13px] leading-normal text-[#555]">
        {place === 'online' && `${math}. ${estimateNote(machine)}`}
        {place === 'onsite' && `This lab runs on ${lab.nextClass?.room ?? 'lab room'} PCs, so it has no AWS cost. "If run online" shows what the same class would cost in the cloud (${math}).`}
        {place === null && `This lab has no class yet. "If run online" shows a 2 h class in the cloud (${math}). ${estimateNote(machine)}`}
      </span>
    </div>
  );
}

function OverviewCard({ title, icon, to, link, children }: { title: string; icon: ReactNode; to: string; link: string; children: ReactNode }) {
  return (
    <div className="flex flex-col rounded-md border border-[#DDD] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
      <div className="flex flex-1 flex-col gap-3.5 px-5 py-[18px]">
        <div className="flex items-center gap-2.5">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#0A6CC2" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {icon}
          </svg>
          <h3 className="m-0 text-[17px] font-semibold">{title}</h3>
        </div>
        {children}
      </div>
      <Link to={to} className={cn('flex items-center gap-1 border-t border-[#EEE] px-5 py-3 text-[13px] font-medium text-[#0A6CC2] no-underline hover:bg-[#F5F9FD] hover:underline', focusRing)}>
        {link}
        <Chevron className="size-3.5" />
      </Link>
    </div>
  );
}

function Facts({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3.5 gap-y-1 text-[13px]">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-[#333]">{label}</dt>
          <dd className="m-0 font-semibold [overflow-wrap:anywhere]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function scheduleText(lab: Lab): string {
  const slot = lab.nextClass;
  if (!slot) return 'No class booked yet.';
  return `${isClassNow(slot) ? 'Class is on now' : 'Next class'}: ${classDate(slot)}${slot.online ? ', online.' : slot.room ? ` in ${slot.room}.` : '.'}`;
}

export default function LabDetail({ lab, group }: { lab: Lab; group: CourseLabs }) {
  const { course, images, students } = group;
  const image = images.find((i) => i.id === lab.imageId);
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<'edit' | 'delete' | 'preview' | null>(null);
  // รอยืนยันว่าจะ publish ทั้งที่ยังไม่มีใคร preview
  const [unpreviewed, setUnpreviewed] = useState<UpdateLabPayload | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['staff-labs', course.id] });
  const save = useMutation({
    mutationFn: async ({ payload, sure }: { payload: UpdateLabPayload; sure?: boolean }) => {
      const next = { status: payload.status ?? lab.status, imageId: payload.imageId === undefined ? lab.imageId : payload.imageId };
      if (!sure && needsPublishWarning(next, lab, null) && needsPublishWarning(next, lab, await labPreviewService.get(lab.id).catch(() => null))) {
        setUnpreviewed(payload);
        return false;
      }
      await labService.update(lab.id, payload);
      await refresh();
      return true;
    },
    onSuccess: (saved, { payload }) => {
      if (!saved) return;
      setUnpreviewed(null);
      setDialog(null);
      toast.success(payload.status === 'published' ? 'Lab published' : payload.status === 'draft' ? 'Lab hidden from students' : 'Lab saved');
    },
    onError: (e) => {
      setUnpreviewed(null);
      toast.error('Could not save the lab', apiErrorMessage(e));
    },
  });
  const duplicate = useMutation({
    mutationFn: () =>
      labService.create({ courseId: course.id, title: `${lab.title.slice(0, 248)} (copy)`, description: lab.description, imageId: lab.imageId, runTarget: lab.runTarget }),
    onSuccess: async (copy) => {
      await refresh();
      navigate(`/instructor/labs/${copy.id}`);
      toast.success('Lab duplicated', 'The copy is a draft. The lab sheet and schedule are not copied.');
    },
    onError: (e) => toast.error('Could not duplicate the lab', apiErrorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: () => labService.delete(lab.id),
    onSuccess: async () => {
      setDialog(null);
      navigate('/instructor/labs');
      toast.success('Lab deleted');
      await refresh();
    },
    onError: (e) => {
      setDialog(null);
      toast.error('Could not delete the lab', apiErrorMessage(e));
    },
  });
  const busy = save.isPending || duplicate.isPending || remove.isPending;
  const published = lab.status === 'published';

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-4">
          <LabPlaceIcon lab={lab} className="mt-0.5 h-12 w-16" />
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 tabIndex={-1} data-head="detail" className="m-0 text-[26px] font-semibold outline-none [overflow-wrap:anywhere]">
                {lab.title}
              </h1>
              <Tags lab={lab} />
            </div>
            <p className="m-0 text-base text-[#333]">
              {[`${course.code} · ${course.name}`, lab.nextClass ? classDate(lab.nextClass) : 'Not scheduled', lab.nextClass && (lab.nextClass.online ? 'Cloud' : lab.nextClass.room)]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => save.mutate({ payload: { status: published ? 'draft' : 'published' } })}
            className={cn(ghost, !published && 'border-black bg-black text-white hover:bg-[#2A2A2A]')}
          >
            {published ? 'Unpublish' : 'Publish'}
          </button>
          {image && isImageReady(image) && (
            <button type="button" onClick={() => setDialog('preview')} className={ghost}>
              Preview
            </button>
          )}
          <button type="button" disabled={busy} onClick={() => setDialog('edit')} className={ghost}>
            Edit
          </button>
          <button type="button" disabled={busy} onClick={() => duplicate.mutate()} className={ghost}>
            Duplicate
          </button>
          <button type="button" disabled={busy} onClick={() => setDialog('delete')} className={cn(ghost, 'border-[#E3B4B4] text-[#B42318]')}>
            Delete lab
          </button>
        </div>
      </div>

      <section className="flex flex-col gap-3.5 rounded-md border border-[#BDBDBD] px-[22px] py-5">
        <h2 className="m-0 text-lg font-bold">Cost and pricing</h2>
        <div className="flex flex-wrap items-stretch gap-6">
          <img src={calculator} alt="" className="h-[124px] w-[110px] flex-none self-center object-contain" />
          <Cost key={lab.id} lab={lab} image={image} students={students} />
        </div>
      </section>

      <section className="flex flex-col gap-3.5">
        <h2 className="m-0 text-lg font-bold">Overview</h2>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-[18px]">
          <OverviewCard
            title="Template"
            to={`/instructor/build/${lab.id}`}
            link={image ? 'Manage template' : 'Add an image'}
            icon={
              <>
                <path d="M9 3h6" />
                <path d="M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3" />
                <path d="M7 15h10" />
              </>
            }
          >
            <Facts
              rows={[
                ['Image', image ? `${image.repository}:${image.tag}` : 'None'],
                ['Last scanned', image?.scanFinishedAt ? fullDay(image.scanFinishedAt) : 'Not yet'],
              ]}
            />
          </OverviewCard>
          <OverviewCard
            title="Users"
            to={`/instructor?course=${course.id}&tab=students`}
            link="View students"
            icon={
              <>
                <circle cx="9" cy="8" r="3.2" />
                <path d="M3.5 19c.8-3.2 3-5 5.5-5s4.7 1.8 5.5 5" />
                <circle cx="17" cy="9" r="2.4" />
                <path d="M16 14.2c2.3.2 3.9 1.8 4.5 4.3" />
              </>
            }
          >
            <Facts rows={[['Allocated students', String(students)]]} />
          </OverviewCard>
          <OverviewCard
            title="Schedules"
            to={`/instructor/courses/${course.id}/schedule`}
            link="Set lab schedules"
            icon={
              <>
                <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
                <path d="M3.5 10h17" />
                <path d="M8 3v4" />
                <path d="M16 3v4" />
                <circle cx="16" cy="16" r="3" fill="#FFF" />
                <path d="M16 14.8v1.4l1 .7" />
              </>
            }
          >
            <p className="m-0 text-[13px] text-[#333]">{scheduleText(lab)}</p>
          </OverviewCard>
        </div>
      </section>

      {dialog === 'edit' && <EditLabDialog lab={lab} images={images} busy={save.isPending} onSave={(payload) => save.mutate({ payload })} onClose={() => setDialog(null)} />}
      {dialog === 'preview' && <LabPreviewModal labId={lab.id} labTitle={lab.title} image={image} onClose={() => setDialog(null)} />}
      <ConfirmModal
        isOpen={dialog === 'delete'}
        onClose={() => setDialog(null)}
        onConfirm={() => remove.mutate()}
        title="Delete this lab?"
        message={`"${lab.title}" disappears for students and lecturers. Its image and booked classes are not deleted.`}
        confirmText="Delete lab"
        isLoading={remove.isPending}
      />
      <ConfirmModal
        isOpen={Boolean(unpreviewed)}
        onClose={() => setUnpreviewed(null)}
        onConfirm={() => unpreviewed && save.mutate({ payload: unpreviewed, sure: true })}
        title="Publish without a preview?"
        message="Nobody has opened this lab with its current image yet. A preview on a cloud machine shows whether it starts before students try it."
        confirmText="Publish anyway"
        cancelText="Go back"
        variant="warning"
        isLoading={save.isPending}
      />
    </>
  );
}
