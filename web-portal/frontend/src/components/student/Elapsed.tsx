import { elapsed } from '../../utils/labTime';
import { useNow } from '../../utils/useNow';

/** เวลาที่รอมาแล้ว เดินทุกวินาที — แยกออกมาให้ re-render แค่ตัวเลข ไม่ใช่ทั้งหน้ารวม PDF */
export default function Elapsed({ since }: { since: number | null }) {
  return <>{elapsed(since, useNow(1000))}</>;
}
