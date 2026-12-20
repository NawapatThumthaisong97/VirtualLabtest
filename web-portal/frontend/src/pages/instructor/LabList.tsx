/**
 * Lab list ของอาจารย์: lab ทุกตัวแยกตามวิชา + รายละเอียด — Route: /instructor/labs/:labId?
 * หน้าตาและจังหวะสลับหน้าตามหน้าจำลอง (web-prototype/src/pages/LabListPage.jsx)
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { cn } from '../../lib/utils';
import LabCard from '../../components/labs/LabCard';
import LabDetail from '../../components/labs/LabDetail';
import { placeOf } from '../../components/labs/parts';
import { useStaffLabs } from '../../components/labs/staffLabs';
import styles from '../../components/shell/layers.module.css';
import { Chevron, ErrorNotice, focusRing, Notice } from '../../components/student/ui';
import { layer } from '../../utils/layer';

const TYPES = [
  ['all', 'All types'],
  ['online', 'Online'],
  ['onsite', 'On-site'],
] as const;
const MOTION = { '--fade': '360ms', '--move': '480ms', '--wait': '160ms', '--next': 'translateY(12px)' } as CSSProperties;

export default function LabListPage() {
  const { labId } = useParams();
  const navigate = useNavigate();
  const { courses, data, isPending, isError } = useStaffLabs();
  const [course, setCourse] = useState('all');
  const [type, setType] = useState<(typeof TYPES)[number][0]>('all');

  // lab ที่เพิ่งปิด ยังต้องเห็นอยู่ระหว่างที่หน้ารายละเอียดจางออก
  const [held, setHeld] = useState(labId);
  if (labId && labId !== held) setHeld(labId);
  const shown = labId ?? held;
  const group = data.find((g) => g.labs.some((l) => l.id === shown));
  const lab = group?.labs.find((l) => l.id === shown);

  const groups = data
    .filter((g) => course === 'all' || g.course.id === course)
    .map((g) => ({ ...g, labs: g.labs.filter((l) => type === 'all' || placeOf(l) === type) }))
    .filter((g) => g.labs.length > 0);

  const root = useRef<HTMLElement>(null);
  const before = useRef(labId);
  useEffect(() => {
    if (before.current === labId) return;
    before.current = labId;
    window.scrollTo({ top: 0 });
    root.current?.querySelector<HTMLElement>(`[data-head="${labId ? 'detail' : 'list'}"]`)?.focus({ preventScroll: true });
  }, [labId]);

  return (
    <section ref={root} className="max-w-[1040px] px-5 pt-8 pb-14 text-[#111] sm:px-10 sm:pt-9" style={MOTION}>
      <div className={styles.stack}>
        <div className={cn(styles.layer, 'flex flex-col gap-7')} {...layer(!labId)}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex flex-col gap-2">
              <h1 tabIndex={-1} data-head="list" className="m-0 text-[26px] font-semibold outline-none">
                Lab list
              </h1>
              <p className="m-0 text-[17px]">Every lab in your courses, grouped by course</p>
            </div>
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
              Filter by course
              <select
                value={course}
                onChange={(e) => setCourse(e.target.value)}
                className={cn('h-[42px] max-w-full min-w-60 cursor-pointer rounded-md border border-[#111] bg-white px-3 text-[15px] font-normal hover:bg-[#F6F6F6]', focusRing)}
              >
                <option value="all">All courses</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            {TYPES.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={type === value}
                onClick={() => setType(value)}
                className={cn(
                  'min-h-9 rounded-[18px] border px-3.5 text-sm font-semibold transition-colors',
                  type === value ? 'border-black bg-black text-white' : 'border-[#C8C8C8] bg-white hover:border-[#111] hover:bg-[#F1F1F1]',
                  focusRing,
                )}
              >
                {label}
              </button>
            ))}
          </div>
          {isError && <ErrorNotice>Could not load all of your labs. Refresh the page to try again.</ErrorNotice>}
          {groups.map((g) => (
            <div key={g.course.id} className="flex flex-col gap-3.5">
              <h2 className="m-0 text-2xl font-semibold">
                {g.course.code} · {g.course.name}
              </h2>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(min(260px,100%),1fr))] gap-[18px]">
                {g.labs.map((l) => (
                  <LabCard key={l.id} lab={l} image={g.images.find((i) => i.id === l.imageId)} students={g.students} />
                ))}
              </div>
            </div>
          ))}
          {isPending && <Notice>Loading your labs…</Notice>}
          {!isPending && !isError && groups.length === 0 && (
            <Notice>
              {data.some((g) => g.labs.length > 0) ? (
                'No labs match this filter.'
              ) : (
                <>
                  You have no labs yet. Create one in{' '}
                  <Link to="/instructor/build" className="text-[#0A6CC2]">
                    Building Lab
                  </Link>
                  .
                </>
              )}
            </Notice>
          )}
        </div>

        <div className={cn(styles.layer, 'flex flex-col gap-6')} {...layer(Boolean(labId))}>
          <button type="button" onClick={() => navigate('/instructor/labs')} className={cn('flex min-h-9 items-center gap-1.5 self-start rounded-md pr-3 pl-1.5 text-sm font-semibold hover:bg-[#F1F1F1]', focusRing)}>
            <Chevron className="rotate-180" />
            Lab list
          </button>
          {group && lab ? (
            <LabDetail key={lab.id} lab={lab} group={group} />
          ) : (
            labId && (isPending ? <Notice>Loading this lab…</Notice> : <ErrorNotice>This lab was not found in your courses.</ErrorNotice>)
          )}
        </div>
      </div>
    </section>
  );
}
