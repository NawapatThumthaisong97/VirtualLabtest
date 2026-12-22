/**
 * สถานะแบบไอคอนวงกลม + ตัวหนาสีเดียวกัน ไม่มีพื้นหลัง (หน้า Your stack ตาม prototype)
 */
const PLAY = 'M10 8.5l5 3.5-5 3.5z';
const PAUSE = 'M10 8.5v7M14 8.5v7';
const STOP = 'M9.5 9.5h5v5h-5z';
const PEN = 'M8.5 15.5l1-3 4.5-4.5 2 2-4.5 4.5z';
const DASH = 'M8.5 12h7';
const UP = 'M12 16V8M8.5 11.5L12 8l3.5 3.5';
const CHECK = 'M8 12.5l2.7 2.7L16 9.8';
const CROSS = 'M9 9l6 6M15 9l-6 6';

type Look = { label: string; fg: string; dot: string; glyph: string; fill: string };

export const STATUS_LOOK: Record<string, Look> = {
  running: { label: 'Running', fg: '#137333', dot: '#1F9D55', glyph: PLAY, fill: '#FFFFFF' },
  paused: { label: 'Paused', fg: '#B54708', dot: '#F79009', glyph: PAUSE, fill: 'none' },
  stopped: { label: 'Stopped', fg: '#475467', dot: '#98A2B3', glyph: STOP, fill: '#FFFFFF' },
  draft: { label: 'Draft', fg: '#0A6CC2', dot: '#5B9BD5', glyph: PEN, fill: '#FFFFFF' },
  deploying: { label: 'Deploying', fg: '#175CD3', dot: '#2E90FA', glyph: UP, fill: 'none' },
  deleting: { label: 'Deleting', fg: '#B42318', dot: '#F04438', glyph: DASH, fill: 'none' },
  succeeded: { label: 'Succeeded', fg: '#137333', dot: '#1F9D55', glyph: CHECK, fill: 'none' },
  failed: { label: 'Failed', fg: '#B42318', dot: '#F04438', glyph: CROSS, fill: 'none' },
};

export default function StatusBadge({ status, size = 18, fontSize = 14 }: { status: string; size?: number; fontSize?: number }) {
  const look = STATUS_LOOK[status] ?? { label: status, fg: '#475467', dot: '#98A2B3', glyph: DASH, fill: 'none' };
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-bold" style={{ color: look.fg, fontSize }}>
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="flex-none">
        <circle cx="12" cy="12" r="11" fill={look.dot} />
        <path d={look.glyph} fill={look.fill} stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {look.label}
    </span>
  );
}
