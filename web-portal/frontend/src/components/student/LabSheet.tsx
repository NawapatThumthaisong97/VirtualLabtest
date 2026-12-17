/** เอกสาร lab (PDF) พร้อมแถบซูม */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { cn } from '../../lib/utils';
import scroll from '../../assets/student/icon-scroll.jpg';
import { labService, type LabDetail } from '../../services/lab';
import LabDocViewer from '../LabDocViewer';
import { ErrorNotice, focusRing, Notice } from './ui';

const ZOOM = { min: 0.5, max: 2, step: 0.25 };
const tool = cn('flex size-8 items-center justify-center rounded text-lg text-white hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40', focusRing);

/** "database-sql-1-lab-sheet.pdf" — เก็บอักษรไทยไว้ด้วย */
function sheetName(title: string): string {
  const slug = title.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  return `${slug ? `${slug}-` : ''}lab-sheet.pdf`;
}

function download(buffer: ArrayBuffer, name: string) {
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** หน้าที่อยู่กลางกรอบตอนนี้ */
function pageInView(frame: HTMLElement): number {
  const middle = frame.getBoundingClientRect().top + frame.clientHeight / 2;
  const reached = [...frame.querySelectorAll('[data-page]')].filter((page) => page.getBoundingClientRect().top <= middle);
  return Math.max(1, reached.length);
}

export default function LabSheet({ lab }: { lab: LabDetail }) {
  const [zoom, setZoom] = useState(1);
  const [pages, setPages] = useState(0);
  const [current, setCurrent] = useState(1);
  const name = sheetName(lab.title);
  // โหลดผ่าน apiClient ให้ cookie ติดไปด้วย ปล่อยให้ react-pdf โหลด URL เองจะโดน 401
  const { data: buffer, isError } = useQuery({
    queryKey: ['lab-doc', lab.id],
    queryFn: () => labService.fetchDoc(lab.id),
    enabled: !!lab.docUrl,
  });

  if (!lab.docUrl) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-[#BDBDBD] px-6 py-12 text-center">
        <img src={scroll} alt="" className="size-[72px] object-contain" />
        <p className="m-0 text-[17px] font-semibold">No lab sheet yet</p>
        <p className="m-0 text-[15px] text-[#555]">
          Your lecturer has not uploaded one for this lab.{lab.imageId && ' You can still start the lab.'}
        </p>
      </div>
    );
  }
  if (isError) return <ErrorNotice>Could not open the lab sheet. Refresh the page to try again.</ErrorNotice>;
  if (!buffer) return <Notice>Loading the lab sheet…</Notice>;

  return (
    <section aria-label="Lab sheet" className="overflow-hidden rounded-lg border border-[#CFCFCF]">
      <div className="flex items-center gap-3 bg-[#3A3A3A] px-3 py-2 text-[13px] text-[#DDD]">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
          <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
          <path d="M14 3v5h5" />
        </svg>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-white">{name}</span>
        {pages > 0 && <span className="whitespace-nowrap">Page {current} / {pages}</span>}
        <button type="button" aria-label="Zoom out" className={tool} disabled={zoom <= ZOOM.min} onClick={() => setZoom(zoom - ZOOM.step)}>−</button>
        <span aria-live="polite">{Math.round(zoom * 100)}%</span>
        <button type="button" aria-label="Zoom in" className={tool} disabled={zoom >= ZOOM.max} onClick={() => setZoom(zoom + ZOOM.step)}>+</button>
        <button type="button" aria-label="Download PDF" className={tool} onClick={() => download(buffer, name)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 4v11" />
            <path d="M7 10l5 5 5-5" />
            <path d="M5 20h14" />
          </svg>
        </button>
      </div>
      <div onScroll={(event) => setCurrent(pageInView(event.currentTarget))} className="max-h-[85vh] overflow-auto bg-[#E6E6E6] p-3 sm:px-5 sm:py-7">
        <div className="mx-auto max-w-[820px]">
          <LabDocViewer buffer={buffer} zoom={zoom} onPageCount={setPages} />
        </div>
      </div>
    </section>
  );
}
