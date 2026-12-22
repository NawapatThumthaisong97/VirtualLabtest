/**
 * Stream designer: วาง / ลาก / ต่อการ์ด แล้ว Save, Validate, Deploy กับ backend จริง
 * หน้าตาตาม prototype (canvas Main.dc.html) ตรวจกราฟด้วย POST /validate ของ backend ไม่เดาเอง
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  apiError, sensorstream, type CatalogFunction, type Graph, type GraphEdge, type GraphNode, type JobItem,
  type NodeKind, type StackDetail, type ValidationResult,
} from '../../services/sensorstream';
import {
  BRIDGE_MINUTES, FN_KINDS, KINDS, KIND_OF_SERVER, bridgeMinutes, defaultGraph, isFn, slugOf,
} from '../../components/sensorstream/kinds';
import css from '../../components/sensorstream/sensorstream.module.css';
import StatusBadge from '../../components/sensorstream/StatusBadge';
import InstructionPage from '../../components/sensorstream/lab/InstructionPage';
import DataFlowQuiz from '../../components/sensorstream/lab/DataFlowQuiz';
import { useToastStore } from '../../hooks/useToast';

const W = 190;
const H = 56;
const PLAT_LABEL: Record<string, string> = { lambda: 'AWS Lambda', github: 'GitHub Actions', openwhisk: 'OpenWhisk' };
const DEPLOY_LABEL: Record<string, string> = {
  validate: 'Check the stack', record: 'Note what will be created', devices: 'Set up devices',
  lambda: 'Create AWS Lambda functions', actions: 'Write GitHub Actions workflows',
  workflow_json: 'Publish the workflow JSON', control: 'Tell the edge VM',
};
const WARN_ICON = 'M12 8v5M12 16h.01M10.3 3.9L2.4 17.5A2 2 0 0 0 4.1 20.5h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z';
const LINK_ICON = 'M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1';

type Sel = { kind: 'node' | 'edge'; id: string } | null;
type Wire = { from: string; x: number; y: number } | null;
type Field =
  | { type: 'text'; label: string; id: string; value: string; onChange: (v: string) => void; inputType?: string; note?: string }
  | { type: 'select'; label: string; id: string; value: string; options: { v: string; t: string }[]; onChange: (v: string) => void; note?: string }
  | { type: 'fixed'; label: string; value: string; note?: string };

const label = (n: GraphNode) => (isFn(n) ? `${n.name}()` : n.name);
const curve = (x1: number, y1: number, x2: number, y2: number) => {
  const k = Math.max(40, Math.abs(x2 - x1) / 2);
  return `M${x1} ${y1} C${x1 + k} ${y1}, ${x2 - k} ${y2}, ${x2} ${y2}`;
};
const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const inputStyle: CSSProperties = {
  height: 40, boxSizing: 'border-box', border: '1px solid #DADADA', borderRadius: 4, padding: '0 12px',
  font: 'inherit', fontSize: 15, background: '#F4F4F4', width: '100%',
};
const ghostBtn: CSSProperties = {
  minHeight: 38, padding: '0 14px', border: '1px solid #C8C8C8', borderRadius: 6, background: '#FFFFFF',
  font: 'inherit', fontSize: 14, fontWeight: 600, cursor: 'pointer', color: '#111',
};

function Logo({ kind, size, radius, border }: { kind: NodeKind; size: number; radius: number; border?: boolean }) {
  const t = KINDS[kind];
  return (
    <span
      style={{
        width: size, height: size, flex: 'none', borderRadius: radius, overflow: 'hidden', background: t.tint,
        border: border ? '1px solid #E2E2E2' : undefined, boxSizing: 'border-box', display: 'flex',
        alignItems: 'center', justifyContent: 'center', pointerEvents: 'none',
      }}
    >
      <img src={t.logo} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
    </span>
  );
}

function FieldView({ f }: { f: Field }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {f.type === 'fixed' ? (
        <span style={{ fontSize: 13, color: '#333' }}>{f.label}</span>
      ) : (
        <label htmlFor={f.id} style={{ fontSize: 13, color: '#333' }}>{f.label}</label>
      )}
      {f.type === 'text' && (
        <input id={f.id} type={f.inputType ?? 'text'} value={f.value} onChange={(e) => f.onChange(e.target.value)} style={inputStyle} />
      )}
      {f.type === 'select' && (
        <select id={f.id} value={f.value} onChange={(e) => f.onChange(e.target.value)} style={{ ...inputStyle, padding: '0 8px', cursor: 'pointer' }}>
          {f.options.map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}
        </select>
      )}
      {f.type === 'fixed' && (
        <span style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 30, color: '#137333', fontSize: 14, fontWeight: 700 }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
          {f.value}
        </span>
      )}
      {f.note && <span style={{ fontSize: 12, color: '#666' }}>{f.note}</span>}
    </div>
  );
}

type Tab = 'instruction' | 'dataflow' | 'scratch';
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'instruction', label: 'Instruction', icon: 'M6 3h12v18l-6-4-6 4z' },
  { id: 'dataflow', label: 'Data flow', icon: 'M3 12h4l3-7 4 14 3-7h4' },
  { id: 'scratch', label: 'Scratch pad', icon: 'M4 4h7v7H4zM13 13h7v7h-7zM11 7.5h4.5V13' },
];

export default function StreamDesignerPage() {
  const { stackId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const toast = useToastStore();
  const fromHome = !!(location.state as { fromHome?: boolean } | null)?.fromHome;
  const [shown, setShown] = useState(!fromHome || reduceMotion());
  const [closing, setClosing] = useState(false);
  // stack ใหม่เริ่มที่ Instruction → Data flow → Scratch pad / เปิด stack เดิมเข้า Scratch pad เลย
  const [tab, setTab] = useState<Tab>(stackId ? 'scratch' : 'instruction');
  // เปลี่ยนแท็บแล้วเริ่มที่บนสุด ไม่ค้างตำแหน่งเลื่อนของแท็บก่อน
  useEffect(() => { document.getElementById('stream')?.scrollTo(0, 0); }, [tab]);
  useEffect(() => {
    if (shown) return;
    const id = window.setTimeout(() => setShown(true), 40);
    return () => window.clearTimeout(id);
  }, [shown]);
  const backHome = (e: MouseEvent<HTMLAnchorElement>) => {
    if (stackId || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    if (reduceMotion()) { navigate('/sensorstream', { state: { returning: true } }); return; }
    setClosing(true);
    window.setTimeout(() => navigate('/sensorstream', { state: { returning: true } }), 420);
  };

  const catalogQ = useQuery({ queryKey: ['sensorstream', 'catalog'], queryFn: sensorstream.catalog, staleTime: Infinity });
  const stackQ = useQuery({ queryKey: ['sensorstream', 'stack', stackId], queryFn: () => sensorstream.getStack(stackId!), enabled: !!stackId });
  const catalog = useMemo(() => {
    const map: Record<string, CatalogFunction> = {};
    (catalogQ.data?.functions ?? []).forEach((f) => { map[f.name] = f; });
    return map;
  }, [catalogQ.data]);

  const [stack, setStack] = useState<StackDetail | null>(null);
  const [name, setName] = useState('capy');
  const [graph, setGraph] = useState<Graph>(defaultGraph);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sel, setSel] = useState<Sel>({ kind: 'node', id: 'n1' });
  const [wire, setWire] = useState<Wire>(null);
  const [checked, setChecked] = useState(false);
  const [check, setCheck] = useState<ValidationResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [job, setJob] = useState<JobItem | null>(null);
  const [jobError, setJobError] = useState<string | null>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const seq = useRef(20);
  const copyTimer = useRef<number | undefined>(undefined);

  // โหลด stack เดิม (เฉพาะครั้งแรกของแต่ละ id ไม่ทับที่กำลังแก้)
  const loadedId = useRef<string | null>(null);
  useEffect(() => {
    const s = stackQ.data;
    if (!s || loadedId.current === s.id) return;
    loadedId.current = s.id;
    setStack(s);
    setName(s.name);
    setGraph(s.graph);
    setDirty(false);
    setSel(s.graph.nodes[0] ? { kind: 'node', id: s.graph.nodes[0].id } : null);
    const max = Math.max(20, ...s.graph.nodes.map((n) => Number(n.id.replace(/\D/g, '')) || 0), ...s.graph.edges.map((e) => Number(e.id.replace(/\D/g, '')) || 0));
    seq.current = max;
  }, [stackQ.data]);

  const slug = stack?.slug ?? slugOf(name);

  // ตรวจกับ backend ทุกครั้งที่กราฟเปลี่ยน (หน่วง 400 ms) ได้ทั้งปัญหาและ JSON ของ FaaSr ตัวจริง
  useEffect(() => {
    let live = true;
    const timer = window.setTimeout(() => {
      sensorstream.validateGraph(graph, slug).then((r) => { if (live) setCheck(r); }).catch(() => { if (live) setCheck(null); });
    }, 400);
    return () => { live = false; window.clearTimeout(timer); };
  }, [graph, slug]);

  useEffect(() => () => window.clearTimeout(copyTimer.current), []);

  const node = useCallback((id: string) => graph.nodes.find((n) => n.id === id), [graph.nodes]);
  const touch = (next: Graph) => { setGraph(next); setDirty(true); setChecked(false); };
  const updNode = (id: string, patch: Partial<GraphNode>) => touch({ ...graph, nodes: graph.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)) });
  const updProp = (id: string, key: string, value: unknown) =>
    touch({ ...graph, nodes: graph.nodes.map((n) => (n.id === id ? { ...n, props: { ...n.props, [key]: value } } : n)) });

  const issues = check?.issues ?? [];
  const bad = new Set(issues.map((i) => i.nodeId).filter(Boolean) as string[]);
  const badEdges = new Set(issues.map((i) => i.edgeId).filter(Boolean) as string[]);
  const ok = !!check?.valid;

  const subOf = (n: GraphNode) => {
    if (n.kind === 'trigger') return 'Coming soon';
    if (n.kind === 'device') return 'Webcam YOLO';
    if (n.kind === 'broker') return 'Managed by Virtual Lab';
    if (n.kind === 'bridge') return `Every ${bridgeMinutes(n)} minutes`;
    if (n.kind === 'datastore') return `stacks/${slug}/`;
    return KINDS[n.kind].sub;
  };
  const topic = (n: GraphNode) => `sensors/${slug}-${n.name}/bear`;

  // ---------- Save / Deploy ----------
  const save = async (): Promise<StackDetail | null> => {
    if (saving) return null;
    setSaving(true);
    try {
      let saved: StackDetail;
      if (!stack) {
        saved = await sensorstream.createStack({ name: name.trim() || 'stack', graph });
        loadedId.current = saved.id;
        navigate(`/sensorstream/designer/${saved.id}`, { replace: true });
      } else if (dirty || name !== stack.name) {
        saved = await sensorstream.saveStack(stack.id, { name: name.trim() || stack.name, graph, baseRevision: stack.latestRevision });
      } else {
        return stack;
      }
      setStack(saved);
      setDirty(false);
      qc.setQueryData(['sensorstream', 'stack', saved.id], saved);
      qc.invalidateQueries({ queryKey: ['sensorstream', 'stacks'] });
      return saved;
    } catch (error) {
      const e = apiError(error);
      toast.error(e.status === 409 && stack ? 'Someone saved this stack after you opened it' : 'Could not save', e.status === 409 && stack ? 'Reload the page to get the latest version.' : e.message);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const pollJob = useCallback((id: string, first: JobItem) => {
    let current = first;
    const tick = async () => {
      if (current.status === 'succeeded' || current.status === 'failed') {
        const fresh = await sensorstream.getStack(id).catch(() => null);
        if (fresh) { setStack(fresh); qc.setQueryData(['sensorstream', 'stack', id], fresh); }
        qc.invalidateQueries({ queryKey: ['sensorstream', 'stacks'] });
        return;
      }
      window.setTimeout(async () => {
        try {
          current = await sensorstream.job(id, current.id);
          setJob(current);
        } catch (error) {
          setJobError(apiError(error).message);
          return;
        }
        tick();
      }, reduceMotion() ? 3000 : 1500);
    };
    tick();
  }, [qc]);

  const deploy = async () => {
    if (!ok) { setChecked(true); return; }
    const saved = await save();
    if (!saved) return;
    setJobError(null);
    try {
      const first = await sensorstream.deploy(saved.id);
      setJob(first);
      setStack({ ...saved, status: 'deploying' });
      pollJob(saved.id, first);
    } catch (error) {
      const e = apiError(error);
      setJob({ id: '', stackId: saved.id, kind: 'deploy', revision: null, status: 'failed', steps: [], error: e.message, startedAt: null, finishedAt: null, createdAt: '' });
      setJobError(e.message);
    }
  };

  // ---------- canvas ----------
  const pt = (e: PointerEvent, el: Element) => {
    const r = el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const canvasOf = (e: PointerEvent) => (e.currentTarget as HTMLElement).closest('[data-canvas]')!;

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current && !wire) return;
    const p = pt(e, e.currentTarget);
    const r = e.currentTarget.getBoundingClientRect();
    if (drag.current) {
      const d = drag.current;
      const x = Math.max(8, Math.min(r.width - W - 12, Math.round(p.x - d.dx)));
      const y = Math.max(8, Math.min(r.height - H - 8, Math.round(p.y - d.dy)));
      setGraph((g) => ({ ...g, nodes: g.nodes.map((n) => (n.id === d.id ? { ...n, x, y } : n)) }));
      setDirty(true);
    } else if (wire) {
      setWire({ ...wire, x: p.x, y: p.y });
    }
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    drag.current = null;
    if (!wire) return;
    const p = pt(e, e.currentTarget);
    const target = graph.nodes.find((n) => n.id !== wire.from && n.kind !== 'trigger' && n.kind !== 'device'
      && p.x >= n.x - 14 && p.x <= n.x + W && p.y >= n.y - 8 && p.y <= n.y + H + 8);
    const exists = target && graph.edges.some((x) => x.from === wire.from && x.to === target.id);
    setWire(null);
    if (target && !exists) touch({ ...graph, edges: [...graph.edges, { id: `e${++seq.current}`, from: wire.from, to: target.id }] });
  };

  const addNode = (kind: NodeKind) => {
    if (kind === 'trigger') return;
    const id = `n${++seq.current}`;
    const fnNames = Object.keys(catalog);
    const used = graph.nodes.filter(isFn).map((n) => n.name);
    const server = KINDS[kind].server;
    const fits = (f: string) => !!server && catalog[f].platforms.includes(server);
    const fn = fnNames.find((f) => !used.includes(f) && fits(f)) ?? fnNames.find(fits) ?? fnNames[0] ?? 'report';
    const same = graph.nodes.filter((n) => n.kind === kind).length + 1;
    const base: Record<string, [string, Record<string, unknown>]> = {
      device: ['home-cam', { detect: 'teddy bear', every: '5' }], broker: ['mosquitto', {}],
      bridge: ['bridge', { interval_seconds: 300 }], datastore: ['sensor-data', {}],
    };
    const nm = FN_KINDS.includes(kind) ? fn : `${base[kind][0]}-${same}`;
    const props = FN_KINDS.includes(kind) ? {} : { ...base[kind][1] };
    const n: GraphNode = { id, kind, name: nm, props, x: 30 + (seq.current % 5) * 24, y: 24 + (seq.current % 5) * 18 };
    touch({ ...graph, nodes: [...graph.nodes, n] });
    setSel({ kind: 'node', id });
  };

  const removeSel = () => {
    if (!sel) return;
    if (sel.kind === 'edge') touch({ ...graph, edges: graph.edges.filter((e) => e.id !== sel.id) });
    else touch({ nodes: graph.nodes.filter((n) => n.id !== sel.id), edges: graph.edges.filter((e) => e.from !== sel.id && e.to !== sel.id) });
    setSel(null);
  };

  // ---------- การ์ดตั้งค่า ----------
  const selNode = sel?.kind === 'node' ? node(sel.id) ?? null : null;
  const selEdge: GraphEdge | null = sel?.kind === 'edge' ? graph.edges.find((e) => e.id === sel.id) ?? null : null;
  const ins = selNode ? graph.edges.filter((e) => e.to === selNode.id).map((e) => node(e.from)).filter(Boolean) as GraphNode[] : [];
  const outs = selNode ? graph.edges.filter((e) => e.from === selNode.id).map((e) => node(e.to)).filter(Boolean) as GraphNode[] : [];
  const names = (arr: GraphNode[]) => (arr.length ? arr.map(label).join(', ') : '—');
  const devices = graph.nodes.filter((n) => n.kind === 'device');

  let comp: Field[] = [];
  let run: Field[] = [];
  let info: { k: string; v: string }[] = [];
  if (selNode) {
    const p = selNode.props ?? {};
    const k = selNode.kind;
    if (k === 'trigger') {
      comp = [{ type: 'fixed', label: 'Schedule trigger', value: 'Coming soon', note: 'For now a Bridge starts the workflow. Delete this box to deploy.' }];
      info = [{ k: 'Starts', v: names(outs) }];
    } else if (isFn(selNode)) {
      const c = catalog[selNode.name];
      comp = [{
        type: 'select', label: 'R function', id: 'f-fn', value: selNode.name, note: c?.description,
        options: Object.keys(catalog).map((f) => ({ v: f, t: f })),
        onChange: (f) => {
          const plats = catalog[f].platforms.map((s) => KIND_OF_SERVER[s]);
          updNode(selNode.id, { name: f, kind: plats.includes(selNode.kind) ? selNode.kind : plats[0] });
        },
      }];
      // มีกล้องมากกว่าหนึ่งตัว backend ต้องรู้ว่าฟังก์ชันนี้สรุปของตัวไหน (argument device)
      if (c?.arguments.some((a) => a.name === 'device') && devices.length > 1) {
        comp.push({
          type: 'select', label: 'Device', id: 'f-device', value: String(p.device ?? ''),
          options: [{ v: '', t: 'Choose a device' }, ...devices.map((d) => ({ v: d.name, t: d.name }))],
          onChange: (v) => updProp(selNode.id, 'device', v),
        });
      }
      const plats = c ? c.platforms.map((s) => KIND_OF_SERVER[s]) : FN_KINDS;
      run = [{
        type: 'select', label: 'Platform', id: 'f-plat', value: selNode.kind,
        options: plats.map((o) => ({ v: o, t: PLAT_LABEL[o] })),
        onChange: (v) => updNode(selNode.id, { kind: v as NodeKind }),
        note: plats.length === 1 ? 'Only OpenWhisk can read the files on the edge VM.' : plats.length < 3 ? 'GitHub Actions is for the last step only.' : undefined,
      }];
      info = [{ k: 'Receives from', v: names(ins) }, { k: 'Invokes next', v: names(outs) }];
    } else if (k === 'device') {
      comp = [
        { type: 'text', label: 'Device name', id: 'f-name', value: selNode.name, onChange: (v) => updNode(selNode.id, { name: v.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-') || 'unnamed' }) },
        { type: 'fixed', label: 'Type', value: 'Webcam YOLO' },
        { type: 'text', label: 'Detect', id: 'f-detect', value: String(p.detect ?? ''), onChange: (v) => updProp(selNode.id, 'detect', v) },
        { type: 'text', label: 'Send every (seconds)', id: 'f-every', value: String(p.every ?? ''), inputType: 'number', onChange: (v) => updProp(selNode.id, 'every', v) },
      ];
      run = [{ type: 'fixed', label: 'MQTT topic', value: topic(selNode), note: 'Set by Virtual Lab from the stack and device name.' }];
      info = [{ k: 'Sends to broker', v: names(outs) }];
    } else if (k === 'broker') {
      comp = [{ type: 'fixed', label: 'Broker', value: 'Managed by Virtual Lab' }, { type: 'fixed', label: 'Authentication', value: 'On', note: 'Always on: devices must log in.' }];
      info = [{ k: 'Devices sending in', v: names(ins) }, { k: 'Bridges receiving', v: names(outs) }];
    } else if (k === 'bridge') {
      comp = [{
        type: 'select', label: 'Start the workflow every', id: 'f-every', value: bridgeMinutes(selNode),
        options: BRIDGE_MINUTES.map((m) => ({ v: m, t: `${m} minutes` })),
        onChange: (v) => updProp(selNode.id, 'interval_seconds', Number(v) * 60),
      }];
      run = [{ type: 'fixed', label: 'Saves to', value: `stacks/${slug}/raw/<date>.csv` }];
      info = [{ k: 'Receives from broker', v: names(ins) }, { k: 'Starts workflow', v: names(outs.filter(isFn)) }];
    } else if (k === 'datastore') {
      comp = [{ type: 'fixed', label: 'Storage', value: 'Virtual Lab S3' }, { type: 'fixed', label: 'Folder', value: `stacks/${slug}/`, note: 'Only this stack can read or write here.' }];
      info = [{ k: 'Read / written by', v: names(ins.concat(outs).filter(isFn)) }];
    }
  }

  const faasrText = check?.faasrJson
    ? JSON.stringify(check.faasrJson, null, 2)
    : `// The FaaSr JSON appears when the stack has no problems.\n// ${issues.length} thing${issues.length === 1 ? '' : 's'} to fix: press Validate to see them.`;
  const preview = (() => {
    if (!selNode || isFn(selNode) || selNode.kind === 'trigger') return { title: 'FaaSr JSON', text: faasrText } as { title: string; text: string; badge?: string; note?: string };
    const p = selNode.props ?? {};
    if (selNode.kind === 'device') {
      const msg = { ts: '2026-12-20T16:50:04+07:00', bear: 1, conf: 0.82, x: 312, y: 188, moved: 1 };
      return { title: 'Preview', text: `// published to ${topic(selNode)} every ${p.every ?? 5} s\n${JSON.stringify(msg, null, 2)}`, badge: 'Images never leave this device' };
    }
    if (selNode.kind === 'broker') {
      return { title: 'Preview', text: '# Runs on the Virtual Lab edge VM (nothing to set up)\nlogin:   one password per device (Your stack → Devices)\naccess:  each device may publish only to its own topic\nnetwork: Tailscale only, no port open to the internet' };
    }
    if (selNode.kind === 'bridge') {
      const nxt = outs.filter(isFn).map((m) => `${m.name}()`).join(', ') || '—';
      const dev = `${slug}-${devices[0]?.name ?? 'home-cam'}`;
      return {
        title: 'Preview',
        text: `# stacks/${slug}/raw/2026-12-20.csv\nts,device,bear,conf,x,y,moved\n2026-12-20T16:50:04,${dev},1,0.82,312,188,1\n2026-12-20T16:50:09,${dev},1,0.79,318,190,0\n2026-12-20T16:50:14,${dev},0,0.00,,,0`,
        note: `Next workflow run every ${bridgeMinutes(selNode)} minutes → ${nxt}`,
      };
    }
    return { title: 'Preview', text: `stacks/${slug}/\n  raw/2026-12-20.csv\n  clean/clean.csv\n  summary.json\n  history/2026-12-20.json\n  report.html`, note: 'Your own folder in the Virtual Lab bucket. Deleted with the stack.' };
  })();

  const copy = () => {
    navigator.clipboard?.writeText(preview.text).catch(() => {});
    setCopied(true);
    window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(false), 1600);
  };

  const status = stack?.status ?? 'draft';
  const saveText = saving ? 'Saving…' : !stack ? 'Not saved yet' : dirty || name !== stack.name ? 'Unsaved changes' : `Saved · revision ${stack.latestRevision}`;
  const jobDone = job?.status === 'succeeded';
  const jobFailed = job?.status === 'failed';
  const head = selNode
    ? { title: label(selNode), sub: subOf(selNode), kind: selNode.kind as NodeKind | null, icon: '', color: '', tint: '' }
    : selEdge
      ? { title: `${label(node(selEdge.from)!)} → ${label(node(selEdge.to)!)}`, sub: 'Connection', kind: null, icon: LINK_ICON, color: '#2E90FA', tint: '#E3F0FF' }
      : { title: 'No component selected', sub: 'Click a box or a line on the canvas', kind: null, icon: 'M4 4h16v16H4z', color: '#999', tint: '#F4F4F4' };

  if (stackId && stackQ.isError) {
    return <div style={{ padding: 32, fontSize: 14 }}>Could not open this stack: {apiError(stackQ.error).message}. <Link to="/sensorstream/stacks" style={{ color: '#0A6CC2' }}>Back to Your stack</Link></div>;
  }

  const tile = (k: NodeKind) => {
    const t = KINDS[k];
    const off = k === 'trigger';
    const fn = FN_KINDS.includes(k);
    return (
      <button
        key={k}
        type="button"
        className={css.pal}
        onClick={() => addNode(k)}
        disabled={off}
        title={off ? 'Schedule triggers are coming later' : `Add ${fn ? `an R function on ${t.sub}` : t.title}`}
        style={{ position: 'relative', width: 150, height: 150, boxSizing: 'border-box', border: '1.5px solid #3A3A3A', borderRadius: 8, background: '#FFFFFF', padding: '10px 8px', font: 'inherit', color: '#111', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, cursor: 'pointer', boxShadow: '0 2px 0 #E4E4E4', opacity: off ? 0.45 : 1 }}
      >
        {off && <span style={{ position: 'absolute', top: 8, left: 8, padding: '2px 7px', borderRadius: 999, background: '#F2F4F7', color: '#344054', fontSize: 11, fontWeight: 700 }}>Coming soon</span>}
        <span style={{ position: 'absolute', top: 10, right: 10, width: 12, height: 12, borderRadius: '50%', background: t.color }} />
        <Logo kind={k} size={64} radius={8} />
        <span style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.2, textAlign: 'center' }}>{fn ? t.sub : t.title}</span>
        <span style={{ fontSize: 13, color: '#666', lineHeight: 1.2, textAlign: 'center' }}>{fn ? 'R function' : t.sub}</span>
      </button>
    );
  };

  const backLink = (
    <Link to={stack ? `/sensorstream/stacks/${stack.id}` : '/sensorstream'} onClick={backHome} className={css.back} aria-label={stack ? 'Back to the stack' : 'Back to Sensorstream'} title={stack ? 'Back to the stack' : 'Back to Sensorstream'} style={{ width: 36, height: 40, flex: 'none', marginLeft: -8, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#111' }}>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
      </Link>
  );

  return (
    <div style={{ height: 'calc(100vh - 56px)', minHeight: 640, overflow: 'hidden', display: 'flex', position: 'relative', color: '#111', background: '#FFFFFF',
      opacity: shown && !closing ? 1 : 0, transform: shown && !closing ? 'none' : 'translateY(18px)',
      transition: 'opacity 450ms ease, transform 550ms cubic-bezier(0.65, 0, 0.35, 1)' }}>
      <aside aria-label="Components" style={{ flex: 'none', width: 270, boxSizing: 'border-box', overflowY: 'auto', overscrollBehavior: 'contain', background: '#FFFFFF', borderRight: '10px solid #DADADA' }}>
        <div style={{ padding: '28px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span style={{ fontSize: 14, fontWeight: 700 }}>Components</span>
          <span style={{ fontSize: 12, fontWeight: 700, color: '#555', textTransform: 'uppercase', letterSpacing: '.05em', marginTop: 6 }}>IoT side</span>
          <div style={{ display: 'grid', gridTemplateColumns: '150px', justifyContent: 'center', gap: 12 }}>
            {(['device', 'broker', 'bridge', 'datastore'] as NodeKind[]).map(tile)}
          </div>
          <span style={{ fontSize: 12, fontWeight: 700, color: '#555', textTransform: 'uppercase', letterSpacing: '.05em', marginTop: 6 }}>Workflow</span>
          <div style={{ display: 'grid', gridTemplateColumns: '150px', justifyContent: 'center', gap: 12 }}>
            {(['trigger', 'lambda', 'github', 'openwhisk'] as NodeKind[]).map(tile)}
          </div>
          <span style={{ fontSize: 12, color: '#777', lineHeight: 1.4 }}>Click a component to add it to the canvas.</span>
        </div>
      </aside>

      <main id="stream" style={{ flex: 1, minWidth: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
        <div role="tablist" aria-label="Sensorstream lab" style={{ flex: 'none', margin: '20px 32px 0', display: 'flex', gap: 8, borderBottom: '1px solid #E4E4E4' }}>
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`panel-${t.id}`} onClick={() => setTab(t.id)} className={css.tab}
              style={{ height: 48, padding: '0 18px', marginBottom: -1, border: 0, borderBottom: `3px solid ${tab === t.id ? '#111111' : 'transparent'}`, background: 'transparent', font: 'inherit', fontSize: 16, fontWeight: 600, color: tab === t.id ? '#111111' : '#555555', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={t.icon} /></svg>
              {t.label}
            </button>
          ))}
        </div>

        <div role="tabpanel" id="panel-instruction" aria-labelledby="tab-instruction" hidden={tab !== 'instruction'}>
          <InstructionPage back={backLink} onStart={() => setTab('dataflow')} />
        </div>
        <div role="tabpanel" id="panel-dataflow" aria-labelledby="tab-dataflow" hidden={tab !== 'dataflow'} style={{ padding: '32px 32px 48px' }}>
          <DataFlowQuiz onFinish={() => setTab('scratch')} />
        </div>

        <div role="tabpanel" id="panel-scratch" aria-labelledby="tab-scratch" hidden={tab !== 'scratch'} style={{ display: tab === 'scratch' ? 'flex' : 'none', flexDirection: 'column' }}>
        <section style={{ padding: '24px 32px 28px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              {backLink}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <h1 style={{ margin: 0, fontSize: 26, fontWeight: 600 }}>Design IoT stream</h1>
                <span style={{ fontSize: 14, color: '#555' }}>Drag components to move them. Drag from a blue dot to another component to connect.</span>
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'flex-end', marginLeft: 'auto' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, height: 38, boxSizing: 'border-box', padding: '0 10px', background: '#F4F4F5', borderRadius: 6, fontSize: 13, color: '#555' }}>
                Stack
                <input value={name} onChange={(e) => { setName(e.target.value); setChecked(false); }} aria-label="Stack name" maxLength={80} style={{ width: 110, border: 0, outline: 'none', background: 'transparent', fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 13, color: '#111' }} />
              </label>
              <StatusBadge status={status} size={16} fontSize={13} />
              <span style={{ fontSize: 12, color: '#555' }}>{saveText}</span>
              <button type="button" className={css.ghost} onClick={save} disabled={saving} style={ghostBtn}>Save</button>
              <button type="button" className={css.ghost} onClick={() => setChecked(true)} style={ghostBtn}>Validate</button>
              <button type="button" className={css.dark} onClick={deploy} disabled={status === 'deploying' || saving || (!!job && !jobDone && !jobFailed)} style={{ minHeight: 38, padding: '0 16px', border: 0, borderRadius: 6, background: '#000000', color: '#FFFFFF', font: 'inherit', fontSize: 14, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>Deploy stream
              </button>
            </div>
          </div>

          {checked && (
            <div role="status" style={{ border: `1px solid ${ok ? '#ABEFC6' : '#FECDCA'}`, background: ok ? '#ECFDF3' : '#FEF3F2', borderRadius: 8, padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 700, color: ok ? '#067647' : '#B42318' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ok ? 'M5 12l5 5 9-10' : WARN_ICON} /></svg>
                {!check ? 'Checking…' : ok ? 'No problems found. The FaaSr JSON is ready to deploy.' : `${issues.length} ${issues.length === 1 ? 'thing' : 'things'} to fix before you deploy`}
              </div>
              {issues.map((i, idx) => {
                const target = i.nodeId ? node(i.nodeId) : null;
                return (
                  <button
                    key={`${i.code}-${idx}`}
                    type="button"
                    onClick={() => { if (i.nodeId) setSel({ kind: 'node', id: i.nodeId }); else if (i.edgeId) setSel({ kind: 'edge', id: i.edgeId }); }}
                    style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 10, border: 0, background: 'transparent', padding: '2px 0', font: 'inherit', fontSize: 13, color: '#111', cursor: 'pointer', textAlign: 'left' }}
                  >
                    <span style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12, padding: '1px 6px', borderRadius: 4, background: '#FFFFFF', border: '1px solid #F1C1BD', color: '#B42318' }}>{i.code}</span>
                    {i.message}
                    {target && <span style={{ color: '#0A6CC2', fontWeight: 600 }}>→ {label(target)}</span>}
                  </button>
                );
              })}
            </div>
          )}

          <div
            data-canvas="1"
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerLeave={onUp}
            onPointerDown={() => setSel(null)}
            style={{ position: 'relative', height: 'clamp(520px, calc(100vh - 500px), 620px)', border: '1px solid #D4D4D4', borderRadius: 10, overflow: 'hidden', touchAction: 'none', userSelect: 'none', backgroundColor: '#FFFFFF', backgroundImage: 'linear-gradient(#EFEFEF 1px, transparent 1px), linear-gradient(90deg, #EFEFEF 1px, transparent 1px)', backgroundSize: '20px 20px' }}
          >
            <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, overflow: 'visible' }} aria-hidden="true">
              {graph.edges.map((e) => {
                const a = node(e.from);
                const b = node(e.to);
                if (!a || !b) return null;
                const on = selEdge?.id === e.id;
                const red = checked && badEdges.has(e.id);
                const d = curve(a.x + W + 8, a.y + 28, b.x - 1, b.y + 27);
                return (
                  <g key={e.id}>
                    <path d={d} fill="none" stroke="transparent" strokeWidth={14} style={{ cursor: 'pointer', pointerEvents: 'stroke' }} onPointerDown={(ev) => { ev.stopPropagation(); setSel({ kind: 'edge', id: e.id }); }} />
                    <path d={d} fill="none" stroke={on ? '#2E90FA' : red ? '#D92D20' : '#6B7280'} strokeWidth={on || red ? 3 : 2} strokeLinecap="round" style={{ pointerEvents: 'none' }} />
                  </g>
                );
              })}
              {wire && (() => {
                const a = node(wire.from);
                return a ? <path d={curve(a.x + W + 8, a.y + 28, wire.x, wire.y)} fill="none" stroke="#2E90FA" strokeWidth={2.5} strokeDasharray="6 5" style={{ pointerEvents: 'none' }} /> : null;
              })()}
            </svg>
            {graph.nodes.map((n) => {
              const on = selNode?.id === n.id;
              const red = checked && bad.has(n.id);
              return (
                <div
                  key={n.id}
                  className={css.node}
                  onPointerDown={(e) => {
                    e.preventDefault(); e.stopPropagation();
                    const p = pt(e, canvasOf(e));
                    drag.current = { id: n.id, dx: p.x - n.x, dy: p.y - n.y };
                    setSel({ kind: 'node', id: n.id });
                  }}
                  style={{ position: 'absolute', left: n.x, top: n.y, width: W, height: H, boxSizing: 'border-box', background: '#FFFFFF', border: red ? '2px solid #D92D20' : on ? '2px solid #2E90FA' : '1px solid #D4D4D4', borderRadius: n.kind === 'trigger' ? 28 : 10, boxShadow: red ? '0 0 0 4px rgba(217,45,32,.12)' : on ? '0 0 0 4px rgba(46,144,250,.15)' : '0 1px 3px rgba(0,0,0,.08)', cursor: 'grab', display: 'flex', alignItems: 'center' }}
                >
                  {n.kind !== 'trigger' && n.kind !== 'device' && (
                    <span style={{ position: 'absolute', left: -7, top: 21, width: 12, height: 12, boxSizing: 'border-box', borderRadius: '50%', background: '#FFFFFF', border: '2px solid #8A8A8A' }} />
                  )}
                  <span style={{ marginLeft: 10, display: 'flex' }}><Logo kind={n.kind} size={36} radius={6} border /></span>
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 1, padding: '0 20px 0 10px', minWidth: 0 }}>
                    <span style={{ fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label(n)}</span>
                    <span style={{ fontSize: 12, color: '#555', whiteSpace: 'nowrap' }}>{subOf(n)}</span>
                  </span>
                  <span
                    className={css.port}
                    title="Drag to connect"
                    onPointerDown={(e) => {
                      e.preventDefault(); e.stopPropagation();
                      const p = pt(e, canvasOf(e));
                      setWire({ from: n.id, x: p.x, y: p.y });
                      setSel({ kind: 'node', id: n.id });
                    }}
                    style={{ position: 'absolute', right: -8, top: 20, width: 16, height: 16, borderRadius: '50%', background: '#2E90FA', boxShadow: '0 0 0 3px #FFFFFF', cursor: 'crosshair' }}
                  />
                </div>
              );
            })}
          </div>
        </section>

        <section aria-label="Component settings" style={{ borderTop: '10px solid #DADADA', padding: '24px 32px 32px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20 }}>
            {head.kind ? (
              <Logo kind={head.kind} size={56} radius={4} border />
            ) : (
              <span style={{ width: 56, height: 56, flex: 'none', borderRadius: 4, background: head.tint, border: '1px solid #E2E2E2', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke={head.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={head.icon} /></svg>
              </span>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
              <span style={{ fontSize: 20, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{head.title}</span>
              <span style={{ fontSize: 15, color: '#444' }}>{head.sub}</span>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 20, alignItems: 'start' }}>
            <div style={{ border: '1px solid #D4D4D4', background: '#FFFFFF' }}>
              <h3 style={{ margin: 0, padding: '18px 20px 6px', fontSize: 20, fontWeight: 700 }}>Component</h3>
              <div style={{ padding: '8px 20px 20px 36px', display: 'flex', flexDirection: 'column', gap: 14 }}>
                {selNode && comp.map((f) => <FieldView key={f.label} f={f} />)}
                {selEdge && (
                  <>
                    <span style={{ fontSize: 13, color: '#333' }}>Connection</span>
                    <span style={{ fontSize: 15, fontFamily: 'ui-monospace, Menlo, monospace' }}>{head.title}</span>
                  </>
                )}
                {!selNode && !selEdge && <span style={{ fontSize: 14, color: '#555', lineHeight: 1.5 }}>Select a component or a line on the canvas to edit it.</span>}
              </div>
            </div>

            <div style={{ border: '1px solid #D4D4D4', background: '#FFFFFF' }}>
              <h3 style={{ margin: 0, padding: '18px 20px 6px', fontSize: 20, fontWeight: 700 }}>Runs on</h3>
              <div style={{ padding: '8px 20px 20px 36px', display: 'flex', flexDirection: 'column', gap: 14 }}>
                {run.map((f) => <FieldView key={f.label} f={f} />)}
                {selNode && (
                  <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 12px', fontSize: 14 }}>
                    {info.map((i) => [<dt key={`${i.k}-t`} style={{ color: '#555' }}>{i.k}</dt>, <dd key={`${i.k}-d`} style={{ margin: 0, fontWeight: 600 }}>{i.v}</dd>])}
                  </dl>
                )}
                {(selNode || selEdge) && (
                  <button type="button" className={css.ghost} onClick={removeSel} style={{ alignSelf: 'flex-start', minHeight: 38, padding: '0 14px', border: '1px solid #E3B4B4', borderRadius: 6, background: '#FFFFFF', color: '#B42318', font: 'inherit', fontSize: 14, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#B42318" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16" /><path d="M9 7V4h6v3" /><path d="M6 7l1 13h10l1-13" /></svg>
                    {selEdge ? 'Remove connection' : 'Delete component'}
                  </button>
                )}
                {!selNode && !selEdge && <span style={{ fontSize: 14, color: '#555' }}>Nothing selected.</span>}
              </div>
            </div>

            <div style={{ border: '1px solid #D4D4D4', background: '#FFFFFF' }}>
              <div style={{ padding: '14px 16px 6px 20px', display: 'flex', alignItems: 'center', gap: 10 }}>
                <h3 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>{preview.title}</h3>
                <span style={{ flex: 1 }} />
                <button type="button" className={css.ghost} onClick={copy} style={{ height: 32, padding: '0 10px', border: '1px solid #C8C8C8', borderRadius: 6, background: '#FFFFFF', color: '#111', font: 'inherit', fontSize: 13, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#111111" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></svg>
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
              {preview.badge && (
                <div style={{ margin: '10px 20px 0', display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', background: '#F0ECFF', color: '#4A2FBD', fontSize: 13, fontWeight: 600 }}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z" /></svg>
                  {preview.badge}
                </div>
              )}
              <pre style={{ margin: '12px 20px', border: '1px solid #E4E4E4', padding: '12px 14px', maxHeight: 260, overflow: 'auto', background: '#FAFAFA', fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12, lineHeight: 1.5 }}>{preview.text}</pre>
              {preview.note && <p style={{ margin: '0 20px 18px', fontSize: 13, color: '#444' }}>{preview.note}</p>}
            </div>
          </div>
        </section>
        </div>
      </main>

      {job && (
        <div style={{ position: 'absolute', inset: 0, zIndex: 30, background: 'rgba(0,0,0,.35)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: 140 }}>
          <div role="dialog" aria-modal="true" aria-label="Deploying stream" style={{ width: 460, maxWidth: 'calc(100% - 32px)', boxSizing: 'border-box', background: '#FFFFFF', borderRadius: 10, boxShadow: '0 20px 48px rgba(0,0,0,.25)', padding: '24px 24px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>{jobDone ? 'Your stream is running' : jobFailed ? 'Deploy stopped' : `Deploying ${slug}…`}</h2>
              <span style={{ fontSize: 14, color: jobFailed ? '#B42318' : '#555' }}>
                {jobDone ? `The edge VM starts the workflow every ${bridgeMinutes(graph.nodes.find((n) => n.kind === 'bridge'))} minutes.` : jobFailed ? (job.error ?? jobError ?? 'A step failed.') : 'This takes about a minute. You can leave this page.'}
              </span>
            </div>
            {job.steps.length > 0 && (
              <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
                {job.steps.map((st) => {
                  const done = st.status === 'done';
                  const now = st.status === 'running';
                  const failed = st.status === 'failed';
                  return (
                    <li key={st.name} style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 14, color: done || now || failed ? '#111' : '#8A8A8A' }}>
                      <span style={{ width: 22, height: 22, flex: 'none', boxSizing: 'border-box', borderRadius: '50%', border: `2px solid ${done ? '#17B26A' : failed ? '#D92D20' : now ? '#2E90FA' : '#D0D5DD'}`, background: done ? '#17B26A' : failed ? '#D92D20' : '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {(done || failed) && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={done ? 'M5 12l5 5 9-10' : 'M7 7l10 10M17 7L7 17'} /></svg>}
                      </span>
                      <span style={{ flex: 1 }}>{DEPLOY_LABEL[st.name] ?? st.name}</span>
                      <span style={{ fontSize: 12, color: failed ? '#B42318' : '#777', fontFamily: 'ui-monospace, Menlo, monospace' }}>{done ? 'done' : now ? 'running' : failed ? 'failed' : ''}</span>
                    </li>
                  );
                })}
              </ol>
            )}
            {jobDone && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', background: '#F0ECFF', color: '#4A2FBD', fontSize: 13, fontWeight: 600 }}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
                Next: give {devices[0]?.name ?? 'your device'} its password in Your stack → Devices.
              </div>
            )}
            {(jobDone || jobFailed) && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className={css.ghost} onClick={() => setJob(null)} style={{ ...ghostBtn, minHeight: 40 }}>Back to designer</button>
                {stack && (
                  <Link to={`/sensorstream/stacks/${stack.id}`} className={css.dark} style={{ minHeight: 40, padding: '0 16px', borderRadius: 6, background: '#000000', color: '#FFFFFF', fontSize: 14, fontWeight: 600, display: 'flex', alignItems: 'center' }}>Open Your stack</Link>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
