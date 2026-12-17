/**
 * Sidebar ของ re-design: หัวข้อพับ / กางได้ เมนูหน้าปัจจุบันเป็นสีฟ้า
 * จอกว้าง = อยู่ข้างเนื้อหาและติดจอตอนเลื่อน / จอแคบ = ลิ้นชักทับเนื้อหา
 */
import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { cn } from '../../lib/utils';
import type { NavSection } from './navItems';
import { usePersistedFlag } from './usePersistedFlag';

const focusRing = 'rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A6CC2]';

function Section({ section, pathname }: { section: NavSection; pathname: string }) {
  const [open, setOpen] = usePersistedFlag(`vlab.sidebar.${section.id}`, true);
  const listId = `nav-${section.id}`;

  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen(!open)}
        className={cn('flex items-center gap-2 py-1.5 text-left text-sm font-bold text-[#111] hover:text-[#0A6CC2]', focusRing)}
      >
        <svg
          width="10"
          height="10"
          viewBox="0 0 10 10"
          aria-hidden="true"
          className={cn('flex-none transition-transform motion-reduce:transition-none', !open && '-rotate-90')}
        >
          <path d="M1 2.5h8L5 8z" fill="currentColor" />
        </svg>
        {section.label}
      </button>
      <ul id={listId} hidden={!open} className="m-0 list-none space-y-1.5 p-0 pl-[18px]">
        {section.items.map((item) => {
          const current = item.match.test(pathname);
          return (
            <li key={item.to}>
              <Link
                to={item.to}
                aria-current={current ? 'page' : undefined}
                className={cn('block py-1.5 text-sm font-medium hover:text-[#0A6CC2]', current ? 'text-[#0A6CC2]' : 'text-[#111]', focusRing)}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

type SidebarProps = {
  id: string;
  sections: NavSection[];
  /** ลิ้นชักของจอแคบ */
  drawer: boolean;
  onClose: () => void;
};

export default function Sidebar({ id, sections, drawer, onClose }: SidebarProps) {
  const { pathname } = useLocation();

  useEffect(() => {
    if (!drawer) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawer, onClose]);

  const nav = (
    <nav
      aria-label="Main"
      // กดเมนูในลิ้นชักแล้วปิดเลย รวมกรณีกดหน้าที่อยู่แล้ว
      onClick={(event) => {
        if (drawer && (event.target as HTMLElement).closest('a')) onClose();
      }}
      className={cn('flex flex-col gap-4 overflow-y-auto px-6 py-7', drawer ? 'h-full' : 'sticky top-0 max-h-screen')}
    >
      {sections.map((section) => (
        <Section key={section.id} section={section} pathname={pathname} />
      ))}
    </nav>
  );

  if (!drawer) {
    return (
      <div id={id} className="w-60 flex-none border-r-[10px] border-[#DADADA] bg-white">
        {nav}
      </div>
    );
  }
  return (
    <>
      <div className="fixed inset-x-0 top-14 bottom-0 z-30 bg-black/40" aria-hidden="true" onClick={onClose} />
      <div id={id} className="fixed top-14 bottom-0 left-0 z-30 w-64 max-w-[85vw] bg-white shadow-xl">
        {nav}
      </div>
    </>
  );
}
