/**
 * Developer Console: Infrastructure key (DEMO)
 * หน้าตาตาม prototype ของ Pete (docs/key-management.zip) 1:1 ที่เพิ่มคือจำนวน key ที่มีปัญหาใต้ชื่อเครื่อง
 * สถานะ Dead / Can't check และบรรทัดรายละเอียดของแต่ละ key
 * ดูอย่างเดียว ข้อมูลมีแค่ชื่อ สถานะ และ 4 ตัวท้ายของ key ID
 */
import { useEffect, useState, type CSSProperties, type MouseEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import logo from '../../assets/keymgmt/devconsole-logo.png';
import serverIcon from '../../assets/keymgmt/node-server.png';
import workstationIcon from '../../assets/keymgmt/node-workstation.png';

type KeyStatus = 'Active' | 'Deprecated' | 'Dead' | "Can't check";
type NodeKey = { name: string; use: string; tail: string; status: KeyStatus };
type Report = { checkedAt: string; nodes: Record<string, NodeKey[]> };
type MapNode = { id: string; name: string; sub: string; x: number; y: number; route: string; img?: string; w?: number; h?: number };

// x / y เป็น % ของแผนที่ route คือเส้นที่สว่างตอนเลือก (SVG 0–100)
const NODES: MapNode[] = [
  { id: 'master', name: 'Master node', sub: 'Control plane', x: 29, y: 34, route: 'M29 34 V56 H50 V76' },
  { id: 'register', name: 'Register node', sub: 'Image registry', x: 50, y: 34, route: 'M50 34 V76' },
  { id: 'web', name: 'Webserver', sub: 'Public site', x: 71, y: 34, route: 'M71 34 V56 H50 V76' },
  {
    id: 'workstation', name: 'Developer Workstation', sub: 'Your machine', x: 50, y: 76, img: workstationIcon, w: 104, h: 85,
    route: 'M50 76 V56 M29 56 H71 M29 34 V56 M50 34 V56 M71 34 V56',
  },
];

const BASE_LINES = 'M29 34 V56 M50 34 V56 M71 34 V56 M29 56 H71 M50 56 V76';
const ZOOM = 1.2;

const WARNING = 'M12 3.5L2.5 20h19z M12 10v4.5 M12 17.5h.01';
const CIRCLE = 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z';
// onMap = สีบนพื้นดำของแผนที่
const STATUS: Record<KeyStatus, { color: string; onMap: string; icon: string }> = {
  Active: { color: '#12946B', onMap: '#AEB6C4', icon: `${CIRCLE} M8 12.5l2.7 2.7L16 9.5` },
  Deprecated: { color: '#B54708', onMap: '#FDB022', icon: WARNING },
  Dead: { color: '#D92D20', onMap: '#FF6B5E', icon: `${CIRCLE} M9 9l6 6 M15 9l-6 6` },
  "Can't check": { color: '#667085', onMap: '#AEB6C4', icon: `${CIRCLE} M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5 M12 16.5h.01` },
};
// ใต้ชื่อเครื่องบอกแค่เรื่องที่แย่ที่สุด
const PROBLEMS: KeyStatus[] = ['Dead', 'Deprecated', "Can't check"];

function problemOf(keys: NodeKey[]) {
  const status = PROBLEMS.find((p) => keys.some((k) => k.status === p));
  if (!status) return null;
  const label = { Dead: 'dead', Deprecated: 'deprecated', "Can't check": "can't check", Active: '' }[status];
  return { text: `${keys.filter((k) => k.status === status).length} ${label}`, color: STATUS[status].onMap };
}

function ago(iso: string, now: number) {
  const minutes = Math.max(0, Math.floor((now - Date.parse(iso)) / 60000));
  if (minutes < 1) return 'just now';
  return minutes < 60 ? `${minutes} min ago` : `${Math.floor(minutes / 60)} h ago`;
}

async function loadReport(): Promise<Report> {
  const response = await fetch('/dev/key-status.local.json', { cache: 'no-store' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

const CSS = `
@keyframes km-pop{from{opacity:0;transform:translateX(16px) scale(.94)}to{opacity:1;transform:none}}
@keyframes km-dash{to{stroke-dashoffset:-12}}
.km-pop{animation:km-pop 320ms cubic-bezier(0.2,0.8,0.2,1) both}
.km-route{stroke-dasharray:4 4;animation:km-dash .6s linear infinite}
.km-ico{transition:filter .3s ease,transform .2s ease}
.km-node:hover .km-ico{transform:translateY(-3px)}
.km-node:focus{outline:none}
.km-node:focus-visible{outline:2px solid #4DA3FF;outline-offset:3px}
.km-sec:hover{color:#0A6CC2 !important}
.km-list > div:last-child{border-bottom:0 !important}
@media (prefers-reduced-motion: reduce){.km-pop,.km-route{animation:none}.km-layer,.km-ico{transition:none !important}}
`;

export default function InfrastructureKeysPage() {
  const { data, isError } = useQuery({ queryKey: ['demo-key-status'], queryFn: loadReport, refetchInterval: 5000, retry: false });
  const [now, setNow] = useState(() => Date.now());
  const [selId, setSelId] = useState<string | null>(null);
  const [navOpen, setNavOpen] = useState(true);
  const sel = NODES.find((n) => n.id === selId) || null;

  const keysOf = (id: string) => data?.nodes[id] ?? [];

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSelId(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Pan + zoom so the chosen node lands left of centre, leaving room for the card.
  const layerTransform = sel
    ? `translate(${(34 - ZOOM * sel.x).toFixed(2)}%, ${((sel.y > 50 ? 74 : 34) - ZOOM * sel.y).toFixed(2)}%) scale(${ZOOM})`
    : 'none';

  const pick = (id: string) => (e: MouseEvent) => { e.stopPropagation(); setSelId((cur) => (cur === id ? null : id)); };

  return (
    <div style={{ minHeight: 'max(900px, 100vh)', display: 'flex', flexDirection: 'column',
      fontFamily: "'Noto Sans', system-ui, sans-serif", color: '#111', background: '#FFFFFF' }}>
      <style>{CSS}</style>

      <header style={{ height: 56, flex: 'none', background: '#0B0B0B', borderBottom: '1px solid #2A2A2A',
          display: 'flex', alignItems: 'center', gap: 16, padding: '0 20px' }}>
          <button type="button" aria-label="Open menu" style={iconBtn(44)}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M4 7h16" /><path d="M4 12h16" /><path d="M4 17h16" />
            </svg>
          </button>
          <div style={{ flex: 1, display: 'flex', justifyContent: 'center', minWidth: 0 }}>
            <label style={{ width: '100%', maxWidth: 368, height: 32, boxSizing: 'border-box', display: 'flex', alignItems: 'center',
              gap: 8, padding: '0 8px 0 12px', background: '#1E1E1E', border: '1px solid #2E2E2E', borderRadius: 8 }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#9A9A9A" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" />
              </svg>
              <input type="search" placeholder="Search labs, courses..." aria-label="Search labs and courses"
                style={{ flex: 1, minWidth: 0, border: 0, outline: 'none', background: 'transparent', color: '#FFFFFF', font: 'inherit', fontSize: 13 }} />
              <span style={{ flex: 'none', fontSize: 11, color: '#9A9A9A', border: '1px solid #444', borderRadius: 4, padding: '1px 5px' }}>⌘K</span>
            </label>
          </div>
          <button type="button" aria-label="Account" style={{ ...iconBtn(36), borderRadius: '50%', border: '1px solid #555' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="9" r="3.5" /><path d="M5.5 19c1.2-3 3.7-4.5 6.5-4.5s5.3 1.5 6.5 4.5" />
            </svg>
          </button>
        </header>

      <div style={{ flex: 1, display: 'flex', flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 220px', maxWidth: '100%', boxSizing: 'border-box', background: '#FFFFFF', borderRight: '10px solid #DADADA' }}>
            <nav aria-label="Main" style={{ position: 'sticky', top: 0, boxSizing: 'border-box', padding: '24px 24px 28px',
              display: 'flex', flexDirection: 'column', gap: 6 }}>
              <img src={logo} alt="Virtual Lab Developer Console" style={{ display: 'block', width: 172, height: 'auto', marginBottom: 18 }} />
              <button type="button" className="km-sec" onClick={() => setNavOpen((o) => !o)} aria-expanded={navOpen}
                style={{ display: 'flex', alignItems: 'center', gap: 8, border: 0, background: 'transparent', padding: '6px 0',
                  font: 'inherit', fontSize: 14, fontWeight: 700, color: '#111', cursor: 'pointer', textAlign: 'left' }}>
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" style={{ flex: 'none', transform: navOpen ? 'none' : 'rotate(-90deg)' }}>
                  <path d="M1 3h8L5 8z" fill="currentColor" />
                </svg>
                Key management
              </button>
              {navOpen && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingLeft: 18 }}>
                  <a href="#keys" aria-current="page" style={{ fontSize: 14, fontWeight: 500, color: '#0A6CC2', padding: '6px 0', textDecoration: 'none' }}>
                    Infrastructure key
                  </a>
                </div>
              )}
            </nav>
          </div>

        <main id="keys" aria-label="Infrastructure key" style={{ flex: '999 1 560px', minWidth: 0, boxSizing: 'border-box',
          padding: '32px 36px 40px', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 600 }}>Infrastructure Key management</h1>
          <p style={{ margin: '0 0 18px', fontSize: 14, color: '#555' }}>Select a node to see the keys it uses.</p>

          {/* Map */}
          <div role="group" aria-label="Infrastructure map" onClick={() => setSelId(null)}
            style={{ position: 'relative', height: 480, borderRadius: 10, overflow: 'hidden', backgroundColor: '#0B0B0B',
              backgroundImage: 'linear-gradient(rgba(255,255,255,.06) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.06) 1px, transparent 1px)',
              backgroundSize: '28px 28px', backgroundPosition: '-1px -1px', boxShadow: 'inset 0 0 80px rgba(0,0,0,.9)' }}>

            <div className="km-layer" style={{ position: 'absolute', inset: 0, transformOrigin: '0 0', transform: layerTransform,
              transition: 'transform 520ms cubic-bezier(0.2,0.7,0.2,1)' }}>
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
                <path d={BASE_LINES} fill="none" stroke="#3A4150" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
                <path className="km-route" d={sel ? sel.route : 'M0 0'} fill="none" stroke="#4DA3FF" strokeWidth="2"
                  vectorEffect="non-scaling-stroke" style={{ opacity: sel ? 1 : 0, transition: 'opacity .3s ease' }} />
              </svg>

              {NODES.map((n) => {
                const on = sel && sel.id === n.id;
                const dim = sel && !on;
                const keys = keysOf(n.id);
                const problem = problemOf(keys);
                return (
                  <button key={n.id} type="button" className="km-node" onClick={pick(n.id)} aria-pressed={!!on}
                    aria-label={`${n.name}, ${keys.length} keys${problem ? `, ${problem.text}` : ''}`}
                    style={{ position: 'absolute', left: `${n.x}%`, top: `${n.y}%`, transform: 'translate(-50%, -67%)',
                      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: 0, border: 0,
                      background: 'transparent', whiteSpace: 'nowrap', font: 'inherit', cursor: 'pointer' }}>
                    <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '3px 8px', borderRadius: 6, background: '#0B0B0B' }}>
                      <span style={{ fontSize: 14, fontWeight: 600, color: on ? '#4DA3FF' : dim ? '#8A93A6' : '#FFFFFF' }}>{n.name}</span>
                      <span style={{ fontSize: 11, color: dim ? '#8A93A6' : '#AEB6C4' }}>
                        {n.sub} · {keys.length} {keys.length === 1 ? 'key' : 'keys'}
                        {problem && <span style={{ color: problem.color, fontWeight: 600 }}> · {problem.text}</span>}
                      </span>
                    </span>
                    <img className="km-ico" src={n.img ?? serverIcon} alt="" width={n.w ?? 64} height={n.h ?? 90}
                      style={{ display: 'block', width: n.w ?? 64, height: n.h ?? 90,
                        filter: on ? 'drop-shadow(0 0 14px rgba(77,163,255,.75))' : dim ? 'grayscale(.7) brightness(.5)' : 'none' }} />
                  </button>
                );
              })}
            </div>

            {/* Key list card */}
            {sel && (
              <section key={sel.id} className="km-pop" onClick={(e) => e.stopPropagation()} aria-label={`Key list for ${sel.name}`}
                style={{ position: 'absolute', top: 24, right: 24, maxHeight: 'calc(100% - 48px)', width: 300, boxSizing: 'border-box',
                  display: 'flex', flexDirection: 'column', background: '#FFFFFF', borderRadius: 4, overflow: 'hidden',
                  boxShadow: '0 18px 50px rgba(0,0,0,.55)' }}>
                <div style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 8, padding: '12px 10px 12px 16px', background: '#111', color: '#FFFFFF' }}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 14, fontWeight: 600 }}>Key list</span>
                    <span style={{ display: 'block', fontSize: 12, color: '#B8BEC9' }}>{sel.name}</span>
                  </span>
                  <button type="button" onClick={() => setSelId(null)} aria-label="Close key list"
                    style={{ width: 32, height: 32, border: 0, borderRadius: 6, background: 'transparent', color: '#FFFFFF', cursor: 'pointer', fontSize: 18, lineHeight: 1 }}>×</button>
                </div>
                <div className="km-list" style={{ flex: 1, overflow: 'auto' }}>
                  {keysOf(sel.id).map((key) => {
                    const { color, icon } = STATUS[key.status];
                    return (
                      <div key={key.name} style={{ padding: '14px 16px', borderBottom: '1px solid #EEEEEE', display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <span style={{ display: 'block', fontSize: 14, fontWeight: 600 }}>{key.name}</span>
                          <span style={{ display: 'block', fontSize: 12, color: '#667085' }}>{key.use}{key.tail && ` · …${key.tail}`}</span>
                        </span>
                        <span style={{ flex: 'none', display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color }}>
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2"
                            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d={icon} />
                          </svg>
                          {key.status}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <p style={{ position: 'absolute', left: 20, bottom: 14, margin: 0, fontSize: 12, color: '#7C8496', pointerEvents: 'none' }}>
              {sel ? 'Press Esc or click the map to zoom out' : 'Click a node to view its keys'}
            </p>
            <p role="status" style={{ position: 'absolute', right: 20, bottom: 14, margin: 0, fontSize: 12, color: isError ? '#FDB022' : '#7C8496', pointerEvents: 'none' }}>
              {isError ? 'No check results yet' : data ? `Checked ${ago(data.checkedAt, now)}` : ''}
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}

function iconBtn(size: number): CSSProperties {
  return { width: size, height: size, flex: 'none', border: 0, background: 'transparent',
    display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' };
}
