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

export default function LabSheet({ lab }: { lab: LabDetail }) {
  const [zoom, setZoom] = useState(1);
  const [pages, setPages] = useState(0);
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
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-white">Lab sheet</span>
        {pages > 0 && <span>{pages} {pages === 1 ? 'page' : 'pages'}</span>}
        <button type="button" aria-label="Zoom out" className={tool} disabled={zoom <= ZOOM.min} onClick={() => setZoom(zoom - ZOOM.step)}>−</button>
        <span aria-live="polite">{Math.round(zoom * 100)}%</span>
        <button type="button" aria-label="Zoom in" className={tool} disabled={zoom >= ZOOM.max} onClick={() => setZoom(zoom + ZOOM.step)}>+</button>
        <a href={labService.docUrl(lab.id)} target="_blank" rel="noreferrer" aria-label="Open the PDF in a new tab" className={tool}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M14 4h6v6" />
            <path d="M20 4l-9 9" />
            <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
          </svg>
        </a>
      </div>
      <div className="max-h-[85vh] overflow-auto bg-[#E6E6E6] p-3 sm:px-5 sm:py-7">
        <div className="mx-auto max-w-[820px]">
          <LabDocViewer buffer={buffer} zoom={zoom} onPageCount={setPages} />
        </div>
      </div>
    </section>
  );
}
