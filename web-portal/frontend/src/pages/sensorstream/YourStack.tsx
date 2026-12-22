/**
 * Your stack: รายการ stack ของฉัน (GET /stacks) หน้าตาตาม prototype YourStack.dc.html
 */
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiError, sensorstream, type StackItem } from '../../services/sensorstream';
import StatusBadge from '../../components/sensorstream/StatusBadge';
import css from '../../components/sensorstream/sensorstream.module.css';

export function revText(s: Pick<StackItem, 'latestRevision' | 'deployedRevision'>) {
  const dep = s.deployedRevision;
  return `revision ${s.latestRevision}${dep == null ? ' · not deployed' : dep === s.latestRevision ? ' · deployed' : ` · deployed ${dep}`}`;
}

export const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const th = 'border-y border-[#E4E4E4] bg-[#F2F2F2] px-4 py-3 text-left font-bold text-[#111]';
const td = 'border-b border-[#F0F0F0] px-4 py-3.5 text-[#333]';

export default function YourStackPage() {
  const stacksQ = useQuery({ queryKey: ['sensorstream', 'stacks'], queryFn: sensorstream.listStacks, refetchInterval: 15000 });
  const stacks = stacksQ.data ?? [];

  return (
    <div className="min-h-full bg-[#FAFAFA] text-[#111]">
      <div className="mx-auto flex max-w-[1180px] flex-col gap-5 px-6 pt-7 pb-16">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 flex-[1_1_420px] items-center gap-5">
            <img src="/sensorstream/stack-tree.png" alt="" className="h-[104px] w-[180px] flex-none object-cover mix-blend-multiply" />
            <div className="flex min-w-0 flex-col gap-1.5">
              <h1 className="m-0 text-[30px] font-bold">Your stack</h1>
              <p className="m-0 text-[15px] leading-normal text-[#555]">Streams you built in Stream designer. Open one to pause it, see its runs and read its report.</p>
            </div>
          </div>
          <Link to="/sensorstream/designer" className={`${css.dark} flex min-h-10 items-center gap-2 rounded-md bg-black px-4 text-sm font-semibold text-white`}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14" /><path d="M5 12h14" /></svg>
            New stream
          </Link>
        </div>

        <div className="overflow-x-auto rounded-[10px] border border-[#E4E4E4] bg-white">
          <table className="w-full min-w-[640px] border-separate border-spacing-0 text-sm" style={{ overflow: 'clip' }}>
            <thead>
              <tr>
                <th scope="col" className={th} style={{ width: '38%' }}>Stack</th>
                <th scope="col" className={th} style={{ width: '20%' }}>Status</th>
                <th scope="col" className={th} style={{ width: '20%' }}>Revision</th>
                <th scope="col" className={th} style={{ width: '22%' }}>Updated</th>
              </tr>
            </thead>
            <tbody>
              {stacks.map((k) => (
                <tr key={k.id} className={css.row}>
                  <td className={td}>
                    <Link to={`/sensorstream/stacks/${k.id}`} className={`${css.link} font-semibold text-[#111]`}>{k.name}</Link>
                    <div className="mt-0.5 text-xs text-[#666]">sensorstream-{k.slug}</div>
                  </td>
                  <td className={td}><StatusBadge status={k.status} /></td>
                  <td className={td}>{revText(k)}</td>
                  <td className={td}>{when(k.updatedAt)}</td>
                </tr>
              ))}
              {!stacksQ.isLoading && stacks.length === 0 && !stacksQ.isError && (
                <tr><td colSpan={4} className="px-4 py-6 text-[#555]">No stacks yet. Press New stream to build your first one.</td></tr>
              )}
              {stacksQ.isLoading && <tr><td colSpan={4} className="px-4 py-6 text-[#555]">Loading…</td></tr>}
              {stacksQ.isError && <tr><td colSpan={4} className="px-4 py-6 text-[#B42318]">Could not load your stacks: {apiError(stacksQ.error).message}</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="m-0 text-xs text-[#666]">Deleted stacks leave this list. Their name can be used again.</p>
      </div>
    </div>
  );
}
