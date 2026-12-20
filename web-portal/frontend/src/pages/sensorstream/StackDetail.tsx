/**
 * หน้ารายละเอียด stack: Pause / Resume / Stop / Delete + แท็บ Runs, Results, Devices
 * หน้าตาตาม prototype YourStack.dc.html ข้อมูลจริงจาก backend เท่านั้น
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  apiError, sensorstream, type Catalog, type DeviceCredentials, type Graph, type JobItem, type Period,
  type RunItem, type StackDetail as Stack, type StackItem, type Summary,
} from '../../services/sensorstream';
import { KINDS, intervalOf, isFn } from '../../components/sensorstream/kinds';
import StatusBadge from '../../components/sensorstream/StatusBadge';
import css from '../../components/sensorstream/sensorstream.module.css';
import { useToastStore } from '../../hooks/useToast';
import { revText } from './YourStack';

type Tab = 'runs' | 'results' | 'devices';
type Note = { msg: string; warn?: boolean } | null;

const DEL_LABEL: Record<string, string> = {
  control: 'Stop letting devices in', lambda: 'Remove the summarize Lambda', actions: 'Remove the GitHub workflow',
  workflow_json: 'Remove the FaaSr workflow file', data: 'Remove stacks/<slug>/ and run logs', finish: 'Mark stack deleted',
};

const th = 'border-y border-[#E4E4E4] bg-[#F2F2F2] px-4 py-3 text-left font-bold text-[#111]';
const cell = 'border-b border-[#F0F0F0] px-4 py-3';
const ghost = `${css.ghost} min-h-10 rounded-md border border-[#CFCFCF] bg-white px-3.5 text-sm font-semibold text-[#111]`;
const card = 'min-w-0 rounded-[10px] border border-[#E4E4E4] bg-white';
const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** เวลาตามที่เขียนใน ISO (เวลาท้องถิ่นของกล้อง) ไม่แปลง timezone */
const hm = (iso?: string | null) => (iso ? iso.slice(11, 16) : '');
const localHm = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '-';
const dur = (n: number) =>
  n >= 3600 ? `${Math.floor(n / 3600)} h ${Math.round((n % 3600) / 60)} min` : `${Math.round(n / 60)} min`;
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** ฟังก์ชันในกราฟเรียงตามทางเดิน bridge → fn → fn (ไว้แปลชื่อ action เป็นชื่อฟังก์ชัน + platform) */
function chain(graph: Graph, catalog?: Catalog) {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const fns = graph.nodes.filter(isFn);
  const starts = fns.filter((n) => graph.edges.some((e) => e.to === n.id && byId.get(e.from)?.kind === 'bridge'));
  const order: typeof fns = [];
  const queue = [...starts];
  while (queue.length) {
    const n = queue.shift()!;
    if (order.includes(n)) continue;
    order.push(n);
    graph.edges.filter((e) => e.from === n.id).forEach((e) => { const t = byId.get(e.to); if (isFn(t)) queue.push(t!); });
  }
  fns.forEach((n) => { if (!order.includes(n)) order.push(n); });
  return order.map((n) => {
    const fn = catalog?.functions.find((f) => f.name === n.name);
    return { name: n.name, action: fn?.actionName ?? n.name, where: KINDS[n.kind].sub };
  });
}

function actColor(run: RunItem, i: number) {
  const a = run.actions[i];
  if (a.done) return '#1F9D55';
  const first = run.actions.findIndex((x) => !x.done);
  if (i !== first) return '#E4E4E4';
  return run.status === 'running' ? '#0A6CC2' : run.status === 'failed' ? '#D92D20' : '#E4E4E4';
}

export default function StackDetailPage() {
  const { stackId = '' } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToastStore();
  const [tab, setTab] = useState<Tab>('runs');
  const [note, setNote] = useState<Note>(null);

  const catalogQ = useQuery({ queryKey: ['sensorstream', 'catalog'], queryFn: sensorstream.catalog, staleTime: Infinity });
  const stackQ = useQuery({
    queryKey: ['sensorstream', 'stack', stackId], queryFn: () => sensorstream.getStack(stackId),
    enabled: !!stackId, refetchInterval: 10000,
  });
  const stack = stackQ.data;

  const setStack = (s: StackItem) => {
    qc.setQueryData<Stack>(['sensorstream', 'stack', stackId], (old) => (old ? { ...old, ...s } : old));
    qc.invalidateQueries({ queryKey: ['sensorstream', 'stacks'] });
  };
  const every = stack ? `${intervalOf(stack.graph)} min` : '';
  const life = useMutation({
    mutationFn: (what: 'pause' | 'resume' | 'stop') => sensorstream[what](stackId),
    onSuccess: (s, what) => {
      setStack(s);
      setNote(
        what === 'pause' ? { msg: 'Paused. Devices still connect, but the workflow skips its runs until you resume.' }
          : what === 'resume' ? { msg: `Running again. The next run starts at the next ${every} mark.` }
            : { msg: 'Stopped. Devices of this stack can no longer connect. Resume lets them back in within 30 seconds.', warn: true },
      );
    },
    onError: (e) => toast.error('Could not change the stack', apiError(e).message),
  });

  if (stackQ.isLoading) return <Shell><p className="m-0 text-sm text-[#555]">Loading…</p></Shell>;
  if (stackQ.isError || !stack) {
    const err = apiError(stackQ.error);
    return (
      <Shell>
        <Link to="/sensorstream/stacks" className={`${css.back} text-sm font-semibold text-[#111]`}>← Your stack</Link>
        <p className="m-0 text-sm text-[#B42318]">{err.status === 404 ? 'This stack does not exist or was deleted.' : `Could not load the stack: ${err.message}`}</p>
      </Shell>
    );
  }

  const st = stack.status;
  const canPause = st === 'running';
  const canResume = st === 'paused' || st === 'stopped';
  const canStop = st === 'running' || st === 'paused';
  const busy = life.isPending;

  return (
    <Shell>
      <div className="flex flex-wrap items-center gap-3">
        <Link to="/sensorstream/stacks" aria-label="Back to your stacks" className={`${css.back} -ml-2 flex h-10 w-9 flex-none items-center justify-center rounded-lg text-[#111]`}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </Link>
        <div className="flex min-w-[220px] flex-1 flex-col gap-0.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="m-0 text-2xl font-bold text-[#111]">{stack.name}</h1>
            <StatusBadge status={st} size={20} fontSize={15} />
          </div>
          <span className="text-[13px] text-[#555]">Workflow sensorstream-{stack.slug} · {revText(stack)} · runs every {every}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {canPause && <button type="button" disabled={busy} onClick={() => life.mutate('pause')} className={ghost}>Pause</button>}
          {canResume && (
            <button type="button" disabled={busy} onClick={() => life.mutate('resume')} className={`${css.dark} min-h-10 rounded-md bg-black px-3.5 text-sm font-semibold text-white`}>Resume</button>
          )}
          {canStop && <button type="button" disabled={busy} onClick={() => life.mutate('stop')} className={ghost}>Stop</button>}
          <Link to={`/sensorstream/designer/${stack.id}`} className={`${ghost} flex items-center`}>Edit in designer</Link>
          <DeleteButton stack={stack} onDone={() => { qc.invalidateQueries({ queryKey: ['sensorstream', 'stacks'] }); navigate('/sensorstream/stacks'); }} />
        </div>
      </div>

      {note && (
        <div role="status" className="rounded-lg px-3.5 py-3 text-[13px] leading-normal"
          style={{ background: note.warn ? '#FEF3E2' : '#EAF2FB', color: note.warn ? '#7A2E0E' : '#0B4A86' }}>
          {note.msg}
        </div>
      )}

      <div role="tablist" aria-label="Stack sections" className="flex gap-1 border-b border-[#E4E4E4]">
        {(['runs', 'results', 'devices'] as Tab[]).map((id) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className="-mb-px flex min-h-11 items-center gap-2 border-0 border-b-2 bg-transparent px-3.5 text-sm font-semibold"
            style={{ borderBottomColor: tab === id ? '#111111' : 'transparent', color: tab === id ? '#111111' : '#555555' }}>
            {id === 'runs' ? 'Runs' : id === 'results' ? 'Results' : 'Devices'}
          </button>
        ))}
      </div>

      {tab === 'runs' && <RunsTab stack={stack} catalog={catalogQ.data} />}
      {tab === 'results' && <ResultsTab stack={stack} />}
      {tab === 'devices' && <DevicesTab stack={stack} catalog={catalogQ.data} />}
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-full bg-[#FAFAFA] text-[#111]">
      <div className="mx-auto flex max-w-[1180px] flex-col gap-5 px-6 pt-7 pb-16">{children}</div>
    </div>
  );
}

function Empty({ children, error }: { children: ReactNode; error?: boolean }) {
  return (
    <div role="status" className="rounded-[10px] border border-dashed border-[#CFCFCF] bg-white p-5 text-sm"
      style={{ color: error ? '#B42318' : '#555' }}>
      {children}
    </div>
  );
}

/** ข้อความเมื่อ backend ยังไม่เปิด cloud (501 sensorstream_disabled) หรือ error อื่น */
function errorText(e: unknown) {
  const err = apiError(e);
  return err.code === 'sensorstream_disabled' ? 'Sensorstream cloud is not turned on for this server yet.' : err.message;
}

/* ---------- Runs ---------- */

function RunsTab({ stack, catalog }: { stack: Stack; catalog?: Catalog }) {
  const fns = useMemo(() => chain(stack.graph, catalog), [stack.graph, catalog]);
  const deployed = stack.deployedRevision != null;
  const runsQ = useQuery({
    queryKey: ['sensorstream', 'runs', stack.id], queryFn: () => sensorstream.runs(stack.id),
    enabled: deployed, refetchInterval: 30000,
  });
  const runs = runsQ.data ?? [];
  const [picked, setPicked] = useState<string | null>(null);
  const sel = picked ?? runs[0]?.invocationId ?? null;
  const runQ = useQuery({
    queryKey: ['sensorstream', 'run', stack.id, sel], queryFn: () => sensorstream.run(stack.id, sel!),
    enabled: !!sel, refetchInterval: (q) => (q.state.data?.status === 'running' ? 30000 : false),
  });

  if (!deployed) return <Empty>This stack has not been deployed yet. Deploy it from the designer to see its runs.</Empty>;
  if (runsQ.isError) return <Empty error>Could not load runs: {errorText(runsQ.error)}</Empty>;

  const head = (fns.length ? fns.map((f) => f.name) : ['fetch_data', 'summarize', 'report']).join(' → ');
  const fnOf = (action: string) => fns.find((f) => f.action === action);
  const run = runQ.data ?? runs.find((r) => r.invocationId === sel);

  return (
    <div className="flex flex-wrap items-start gap-5">
      <div className={`${card} flex-[999_1_560px] overflow-x-auto`}>
        <table className="w-full min-w-[560px] border-separate border-spacing-0 text-sm" style={{ overflow: 'clip' }}>
          <thead>
            <tr>
              <th scope="col" className={th} style={{ width: '30%' }}>Run</th>
              <th scope="col" className={th} style={{ width: '26%' }}>Status</th>
              <th scope="col" className={th} style={{ width: '44%' }}>{head}</th>
            </tr>
          </thead>
          <tbody>
            {runs.map((r) => (
              <tr key={r.invocationId} style={{ background: r.invocationId === sel ? '#F5F9FE' : '#FFFFFF' }}>
                <td className={cell}>
                  <button type="button" onClick={() => setPicked(r.invocationId)}
                    className={`${css.link} border-0 bg-transparent p-0 font-semibold text-[#111] tabular-nums`}>
                    {localHm(r.startedAt)}
                  </button>
                  <div className="text-xs text-[#666]">{r.invocationId}</div>
                </td>
                <td className={cell}><StatusBadge status={r.status} /></td>
                <td className={cell}>
                  <div className="flex items-center gap-1.5">
                    {r.actions.map((a, i) => (
                      <span key={a.name} title={fnOf(a.name)?.name ?? a.name} className="h-2 w-[26px] rounded" style={{ background: actColor(r, i) }} />
                    ))}
                  </div>
                </td>
              </tr>
            ))}
            {runsQ.isLoading && <tr><td colSpan={3} className="px-4 py-6 text-[#555]">Loading…</td></tr>}
            {!runsQ.isLoading && runs.length === 0 && (
              <tr><td colSpan={3} className="px-4 py-6 text-[#555]">No runs yet. The first run starts at the next {intervalOf(stack.graph)} min mark.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {run && (
        <section aria-label="Run detail" className={`${card} box-border flex flex-[1_1_340px] flex-col gap-3 p-[18px]`}>
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-bold tracking-[.05em] text-[#555] uppercase">Run {localHm(run.startedAt)}</span>
            <span className="text-xs text-[#666]">{run.invocationId}</span>
          </div>
          {run.actions.map((a, i) => {
            const first = run.actions.findIndex((x) => !x.done);
            const now = !a.done && i === first && run.status === 'running';
            const bad = !a.done && i === first && run.status === 'failed';
            const fn = fnOf(a.name);
            const c = a.done ? '#1F9D55' : now ? '#0A6CC2' : bad ? '#D92D20' : '#D0D0D0';
            const fg = a.done ? '#137333' : now ? '#0A6CC2' : bad ? '#B42318' : '#666666';
            return (
              <div key={a.name} className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2 text-sm">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />
                  <span className="font-semibold">{fn?.name ?? a.name}</span>
                  {fn && <span className="text-xs whitespace-nowrap text-[#666]">{fn.where}</span>}
                  <span className="ml-auto text-xs font-semibold" style={{ color: fg }}>
                    {a.done ? 'Done' : now ? 'Running' : bad ? 'No finish mark after 15 min' : 'Waiting'}
                  </span>
                </div>
                <pre className="m-0 rounded-md bg-[#0B0B0B] px-3 py-2.5 font-mono text-xs leading-normal break-words whitespace-pre-wrap text-[#D6D6D6]">
                  {runQ.isLoading ? 'Loading…' : a.log || '(no log yet)'}
                </pre>
              </div>
            );
          })}
          <p className="m-0 text-xs text-[#666]">Logs show the last 20 KB. Keys and tokens are hidden.</p>
        </section>
      )}
    </div>
  );
}

/* ---------- Results ---------- */

function ResultsTab({ stack }: { stack: Stack }) {
  if (stack.deployedRevision == null) return <Empty>This stack has not been deployed yet. Results appear after its first run.</Empty>;
  return <Results stack={stack} />;
}

function Results({ stack }: { stack: Stack }) {
  const latestQ = useQuery({
    queryKey: ['sensorstream', 'summary', stack.id], queryFn: () => sensorstream.summary(stack.id),
    retry: false, refetchInterval: 60000,
  });
  const [picked, setPicked] = useState<string | null>(null);
  const latestDay = latestQ.data?.date;
  const day = picked ?? latestDay ?? today();
  const isLatest = !picked || picked === latestDay;
  const histQ = useQuery({
    queryKey: ['sensorstream', 'history', stack.id, day], queryFn: () => sensorstream.history(stack.id, day),
    enabled: !isLatest && !!day, retry: false,
  });
  const q = isLatest ? latestQ : histQ;
  const sum = q.data;
  const err = q.isError ? apiError(q.error) : null;
  const noResult = !sum && (err?.status === 404 || (!q.isLoading && !err));

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm text-[#555]">{isLatest ? 'Latest summary (results/summary)' : `Summary of ${day} (results/history)`}</span>
        <label className="flex items-center gap-2 text-sm text-[#333]">
          Day
          <input type="date" value={day} onChange={(e) => setPicked(e.target.value || null)}
            className="h-9 rounded-md border border-[#CFCFCF] bg-white px-2" />
        </label>
      </div>
      {q.isLoading && <Empty>Loading…</Empty>}
      {err && err.status !== 404 && <Empty error>Could not load the summary: {errorText(q.error)}</Empty>}
      {noResult && <Empty>No result for {day} yet. Results appear after the first run of the day finishes.</Empty>}
      {sum && <SummaryView sum={sum} day={day} reportUrl={sensorstream.reportUrl(stack.id)} showReport={isLatest} />}
    </>
  );
}

function SummaryView({ sum, day, reportUrl, showReport }: { sum: Summary; day: string; reportUrl: string; showReport: boolean }) {
  const tiles = [
    { k: 'Bear present', v: sum.present_pct == null ? '-' : `${sum.present_pct}%`, sub: 'present_pct' },
    { k: 'Watched', v: dur(sum.observed_seconds), sub: `${hm(sum.first_ts)} to ${hm(sum.last_ts)}` },
    { k: 'Moves', v: String(sum.moves), sub: 'times the bear moved' },
    { k: 'Missing', v: String(sum.missing.length), sub: `${sum.no_data.length} with no data` },
  ];
  const timeline = useMemo(() => {
    if (!sum.first_ts || !sum.last_ts) return [];
    const a = Date.parse(sum.first_ts);
    const b = Date.parse(sum.last_ts);
    const step = (b - a) / 24;
    const hit = (list: Period[], x: number, y: number) => list.some((r) => Date.parse(r.start) < y && Date.parse(r.end) > x);
    const offset = sum.first_ts.slice(19); // "+07:00" ให้ป้ายเวลาตรงกับเวลาของกล้อง
    const sign = offset.startsWith('-') ? -1 : 1;
    const [oh, om] = offset.slice(1).split(':').map(Number);
    const shift = offset ? sign * ((oh || 0) * 60 + (om || 0)) * 60000 : 0;
    return Array.from({ length: 24 }, (_, i) => {
      const x = a + i * step;
      const y = x + step;
      const c = hit(sum.no_data, x, y) ? '#F5B26B' : hit(sum.missing, x, y) ? '#D5D9DE' : '#1F7A4D';
      return { t: new Date(x + shift).toISOString().slice(11, 16), c };
    });
  }, [sum]);
  const periods = [
    ...sum.missing.map((r) => ({ kind: r.ongoing ? 'Missing (now)' : 'Missing', fg: '#475467', r })),
    ...sum.no_data.map((r) => ({ kind: 'No data', fg: '#B54708', r })),
  ].sort((p, q) => p.r.start.localeCompare(q.r.start));

  return (
    <>
      <div className="flex flex-wrap gap-3">
        {tiles.map((t) => (
          <div key={t.k} className={`${card} flex flex-[1_1_200px] flex-col gap-1 p-4`}>
            <span className="text-xs font-bold tracking-[.05em] text-[#555] uppercase">{t.k}</span>
            <span className="text-[26px] font-bold text-[#111] tabular-nums">{t.v}</span>
            <span className="text-xs text-[#666]">{t.sub}</span>
          </div>
        ))}
      </div>
      <section aria-label="Report preview" className={`${card} flex flex-col gap-3.5 p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-base font-bold">Day at a glance · {day}</span>
          {showReport && (
            <a href={reportUrl} target="_blank" rel="noopener noreferrer"
              className={`${css.ghost} box-border flex min-h-9 items-center rounded-md border border-[#CFCFCF] bg-white px-3 text-[13px] font-semibold text-[#111]`}>
              Open report.html
            </a>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] text-[#333]">From first reading to last, built from missing and no_data in the summary</span>
          <div className="flex gap-[3px]">
            {timeline.map((b, i) => <span key={i} title={b.t} className="h-7 flex-1 rounded-[3px]" style={{ background: b.c }} />)}
          </div>
          <div className="flex justify-between text-xs text-[#666]"><span>{hm(sum.first_ts)}</span><span>{hm(sum.last_ts)}</span></div>
        </div>
        <div className="flex flex-wrap gap-4 text-xs text-[#333]">
          <Legend bg="#1F7A4D">Present</Legend>
          <Legend bg="#D5D9DE">Not seen</Legend>
          <Legend bg="repeating-linear-gradient(45deg,#F5B26B 0 3px,#FFFFFF 3px 6px)">No data</Legend>
        </div>
      </section>
      {periods.length > 0 && (
        <section aria-label="Periods" className={`${card} overflow-x-auto`}>
          <table className="w-full min-w-[520px] border-separate border-spacing-0 text-sm" style={{ overflow: 'clip' }}>
            <thead>
              <tr>
                <th scope="col" className={th} style={{ width: '24%' }}>Kind</th>
                <th scope="col" className={th} style={{ width: '26%' }}>From</th>
                <th scope="col" className={th} style={{ width: '26%' }}>To</th>
                <th scope="col" className={`${th} !text-right`} style={{ width: '24%' }}>Length</th>
              </tr>
            </thead>
            <tbody>
              {periods.map((p) => (
                <tr key={`${p.kind}-${p.r.start}`}>
                  <td className={`${cell} font-semibold`} style={{ color: p.fg }}>{p.kind}</td>
                  <td className={`${cell} text-[#333] tabular-nums`}>{hm(p.r.start)}</td>
                  <td className={`${cell} text-[#333] tabular-nums`}>{hm(p.r.end)}</td>
                  <td className={`${cell} text-right text-[#333] tabular-nums`}>{dur(p.r.seconds)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}

function Legend({ bg, children }: { bg: string; children: ReactNode }) {
  return <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px]" style={{ background: bg }} />{children}</span>;
}

/* ---------- Devices ---------- */

function DevicesTab({ stack, catalog }: { stack: Stack; catalog?: Catalog }) {
  const toast = useToastStore();
  const devices = stack.graph.nodes.filter((n) => n.kind === 'device');
  const kind = catalog?.devices[0];
  const [creds, setCreds] = useState<DeviceCredentials | null>(null);
  const issue = useMutation({
    mutationFn: (device: string) => sensorstream.issueCredentials(stack.id, device),
    onSuccess: setCreds,
    onError: (e) => toast.error('Could not make a new password', errorText(e)),
  });
  const user = (name: string) => `${stack.slug}-${name}`;
  const shown = creds?.device ?? devices[0]?.name;
  const env = shown
    ? `MQTT_HOST=<VM Tailscale IP>\nMQTT_PORT=1883\nDEVICE_NAME=${user(shown)}\nMQTT_USER=${creds?.mqttUser ?? user(shown)}\nMQTT_PASSWORD=${creds?.password ?? '(press New password)'}`
    : '';

  return (
    <div className="flex flex-wrap items-start gap-5">
      <div className={`${card} flex-[999_1_520px] overflow-x-auto`}>
        <table className="w-full min-w-[520px] border-separate border-spacing-0 text-sm" style={{ overflow: 'clip' }}>
          <thead>
            <tr>
              <th scope="col" className={th} style={{ width: '40%' }}>Device</th>
              <th scope="col" className={th} style={{ width: '42%' }}>Topic</th>
              <th scope="col" className={th} style={{ width: '18%' }}><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {devices.map((d) => (
              <tr key={d.id}>
                <td className="px-4 py-3.5 font-semibold">
                  {d.name}
                  <div className="text-xs font-normal text-[#666]">{kind?.title ?? 'Device'} · user {user(d.name)}</div>
                </td>
                <td className="px-4 py-3.5 font-mono text-xs text-[#333]">
                  {creds?.device === d.name ? creds.topic : (kind?.topic ?? 'sensors/{user}/bear').replace('{user}', user(d.name))}
                </td>
                <td className="px-4 py-3.5 text-right">
                  <button type="button" disabled={issue.isPending} onClick={() => issue.mutate(d.name)}
                    className={`${css.ghost} min-h-9 rounded-md border border-[#CFCFCF] bg-white px-3 text-[13px] font-semibold whitespace-nowrap`}>
                    New password
                  </button>
                </td>
              </tr>
            ))}
            {devices.length === 0 && <tr><td colSpan={3} className="px-4 py-6 text-[#555]">This stack has no device card.</td></tr>}
          </tbody>
        </table>
      </div>
      <section aria-label="Device setup" className={`${card} box-border flex flex-[1_1_340px] flex-col gap-2.5 p-[18px]`}>
        <span className="text-sm font-bold">Set up the camera</span>
        <span className="text-[13px] leading-normal text-[#555]">Put these lines in the camera's .env file, then start camera.py. Images stay on the camera; only counts are sent.</span>
        <pre className="m-0 rounded-md bg-[#0B0B0B] px-3 py-2.5 font-mono text-xs leading-[1.6] break-all whitespace-pre-wrap text-[#D6D6D6]">{env}</pre>
        {creds && <span className="text-xs font-semibold text-[#B54708]">Shown once. Copy it now: leaving this page hides it.</span>}
      </section>
    </div>
  );
}

/* ---------- Delete ---------- */

function DeleteButton({ stack, onDone }: { stack: Stack; onDone: () => void }) {
  const toast = useToastStore();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [job, setJob] = useState<JobItem | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const poll = (j: JobItem) => {
    setJob(j);
    if (j.status === 'succeeded' || j.status === 'failed') return;
    timer.current = window.setTimeout(async () => {
      try {
        poll(await sensorstream.job(stack.id, j.id));
      } catch (e) {
        toast.error('Lost track of the delete', apiError(e).message);
      }
    }, reduceMotion() ? 3000 : 1500);
  };
  const start = useMutation({
    mutationFn: () => sensorstream.remove(stack.id, confirm),
    onSuccess: poll,
    onError: (e) => toast.error('Could not delete the stack', errorText(e)),
  });

  const done = job?.status === 'succeeded';
  const failed = job?.status === 'failed';
  const title = !job ? `Delete ${stack.name}?` : done ? `${stack.name} deleted` : failed ? `Could not delete ${stack.name}` : `Deleting ${stack.name}…`;
  const close = () => { if (!job || failed) { setOpen(false); setJob(null); } };

  return (
    <>
      <button type="button" onClick={() => { setOpen(true); setConfirm(''); setJob(null); }}
        className={`${css.danger} min-h-10 rounded-md border border-[#F2B8B5] bg-white px-3.5 text-sm font-semibold text-[#B42318]`}>
        Delete
      </button>
      {open && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 p-5" onKeyDown={(e) => { if (e.key === 'Escape') close(); }}>
          <div role="dialog" aria-modal="true" aria-label="Delete stack"
            className="box-border flex w-full max-w-[460px] flex-col gap-3.5 rounded-xl bg-white p-6 shadow-[0_20px_48px_rgba(0,0,0,.25)]">
            <h2 className="m-0 text-lg font-bold">{title}</h2>
            {!job ? (
              <>
                <p className="m-0 text-sm leading-[1.55] text-[#333]">This removes the Lambda, the GitHub workflow, the stack's files and its run logs. Devices stop being let in. It cannot be undone.</p>
                <label className="flex flex-col gap-1.5 text-[13px] text-[#333]">
                  <span>Type <b>{stack.name}</b> to confirm</span>
                  <input autoFocus value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off"
                    className="h-10 rounded-md border border-[#CFCFCF] px-2.5 text-sm" />
                </label>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={close} className={ghost}>Cancel</button>
                  <button type="button" disabled={confirm !== stack.name || start.isPending} onClick={() => start.mutate()}
                    className={`${css.red} min-h-10 rounded-md bg-[#B42318] px-3.5 text-sm font-semibold text-white`}>
                    Delete stack
                  </button>
                </div>
              </>
            ) : (
              <>
                <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
                  {job.steps.map((s) => {
                    const ok = s.status === 'done';
                    const now = s.status === 'running';
                    const bad = s.status === 'failed';
                    return (
                      <li key={s.name} className="flex items-center gap-2.5 text-sm" style={{ color: ok || now || bad ? '#111111' : '#888888' }}>
                        <span className="box-border flex h-[18px] w-[18px] flex-none items-center justify-center rounded-full border-2 text-[11px] text-white"
                          style={{ borderColor: ok ? '#1F9D55' : bad ? '#D92D20' : now ? '#0A6CC2' : '#CFCFCF', background: ok ? '#1F9D55' : bad ? '#D92D20' : '#FFFFFF' }}>
                          {ok ? '✓' : bad ? '!' : ''}
                        </span>
                        <span className="font-semibold">{s.name}</span>
                        <span className="text-xs text-[#666]">{(DEL_LABEL[s.name] ?? '').replace('<slug>', stack.slug)}</span>
                      </li>
                    );
                  })}
                </ol>
                {failed && <p className="m-0 text-[13px] text-[#B42318]">{job.error ?? 'A step failed.'} You can try Delete again.</p>}
                {(done || failed) && (
                  <div className="flex justify-end gap-2">
                    {failed && <button type="button" onClick={close} className={ghost}>Close</button>}
                    {done && (
                      <button type="button" onClick={onDone} className={`${css.dark} min-h-10 rounded-md bg-black px-4 text-sm font-semibold text-white`}>
                        Back to Your stack
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
