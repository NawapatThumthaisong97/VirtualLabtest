import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';
import { LabPlaceIcon, placeOf } from '../labs/parts';
import type { CourseLabs } from '../labs/staffLabs';
import { focusRing } from '../student/ui';
import CourseImages from './CourseImages';
import Plus from './Plus';
import ScanBadge from './ScanBadge';

const PLACE = { online: 'Online', onsite: 'On-site' };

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
      <CourseImages group={group} />
    </div>
  );
}
