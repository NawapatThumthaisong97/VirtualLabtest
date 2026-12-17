/** ขั้นที่ 2: lab ของวิชา — Route: /courses/:courseId */
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { cn } from '../../lib/utils';
import { BackLink, Badge, cardMotion, Chevron, ErrorNotice, focusRing, Notice, Page, PlaceIcon, StepLabel } from '../../components/student/ui';
import { courseService } from '../../services/course';
import { classStatus, classWhen, isClassNow } from '../../utils/labTime';
import { useNow } from '../../utils/useNow';
import { courseLabsQuery } from './queries';

export default function PickLabPage() {
  const { courseId = '' } = useParams();
  const now = useNow();
  const course = useQuery({ queryKey: ['course-detail', courseId], queryFn: () => courseService.getById(courseId), enabled: !!courseId });
  const { data: labs = [], isPending, isError } = useQuery(courseLabsQuery(courseId));

  return (
    <Page>
      <BackLink to="/courses">Courses</BackLink>
      <header className="flex flex-col gap-1.5">
        <StepLabel>Step 2 of 4{course.data && ` · ${course.data.code} ${course.data.name}`}</StepLabel>
        <h1 className="m-0 text-[26px] font-semibold">Pick a lab</h1>
      </header>
      {isError ? (
        <ErrorNotice>This course was not found, or its labs could not be loaded.</ErrorNotice>
      ) : isPending ? (
        <Notice>Loading labs…</Notice>
      ) : labs.length === 0 ? (
        <Notice>No labs in this course yet. They show up here once your lecturer publishes them.</Notice>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {labs.map((lab) => (
            <li key={lab.id}>
              <Link
                to={`/labs/${lab.id}`}
                className={cn('flex flex-wrap items-center gap-x-[18px] gap-y-3 rounded-lg border border-[#BDBDBD] bg-white px-5 py-4 text-[#111] no-underline', cardMotion, focusRing)}
              >
                <PlaceIcon slot={lab.nextClass} />
                <span className="flex min-w-0 flex-[1_1_200px] flex-col gap-1">
                  <span className="text-[17px] font-semibold">Lab {lab.orderNo} : {lab.title}</span>
                  <span className="text-sm text-[#333]">{classWhen(lab.nextClass)}</span>
                </span>
                <Badge on={isClassNow(lab.nextClass, now)}>{classStatus(lab.nextClass, now)}</Badge>
                <Chevron />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
