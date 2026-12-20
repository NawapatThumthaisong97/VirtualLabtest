import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';
import type { LabImage } from '../../services/labImage';
import { describeImageState } from '../instructor/ScanStatusBadge';
import { LabPlaceIcon, placeOf } from '../labs/parts';
import type { CourseLabs } from '../labs/staffLabs';
import { focusRing } from '../student/ui';
import Plus from './Plus';

const PLACE = { online: 'Online', onsite: 'On-site' };

function ScanBadge({ image }: { image: LabImage | undefined }) {
  const passed = image?.scanStatus === 'passed';
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-xl px-2.5 py-0.5 text-xs leading-[18px] font-bold whitespace-nowrap', passed ? 'bg-[#E6F4EA] text-[#1E6B34]' : 'bg-[#F1F1F1] text-[#444]')}>
      {passed && (
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12l5 5 9-10" />
        </svg>
      )}
      {passed ? 'Trivy passed' : image ? describeImageState(image).label : 'No image'}
    </span>
  );
}

export default function LabsTab({ group }: { group: CourseLabs }) {
  return (
    <div className="flex flex-col gap-3">
      {group.labs.map((lab) => {
        const image = group.images.find((i) => i.id === lab.imageId);
        const place = placeOf(lab);
        return (
          <div key={lab.id} className="flex min-h-[75px] flex-wrap items-center gap-4 rounded-md border border-[#D4D4D4] px-[18px] py-3">
            <LabPlaceIcon lab={lab} className="h-[38px] w-[52px]" />
            <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-0.5">
              <span className="font-semibold [overflow-wrap:anywhere]">{lab.title}</span>
              <span className="text-[13px] text-[#333] [overflow-wrap:anywhere]">
                {image && `${image.repository}:${image.tag} · `}
                {place ? PLACE[place] : 'No class yet'}
                {lab.status !== 'published' && ` · ${lab.status === 'draft' ? 'Draft' : 'Archived'}`}
              </span>
            </div>
            <ScanBadge image={image} />
            <Link to={`/instructor/labs/${lab.id}`} aria-label={`View ${lab.title}`} className={cn('rounded text-sm font-semibold text-[#0A6CC2] no-underline hover:underline', focusRing)}>
              View
            </Link>
          </div>
        );
      })}
      <Link
        to={`/instructor/build?course=${group.course.id}`}
        className={cn('flex min-h-[50px] items-center justify-center gap-2 rounded-md border border-dashed border-[#BDBDBD] px-4 text-[15px] font-semibold text-[#111] no-underline hover:bg-[#F6F6F6]', focusRing)}
      >
        <Plus />
        Build a new lab for this course
      </Link>
    </div>
  );
}
