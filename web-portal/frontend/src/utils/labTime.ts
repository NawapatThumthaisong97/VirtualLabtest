/**
 * เวลาที่แสดงในหน้านักศึกษา — เวลาไทยเสมอ ไม่ขึ้นกับ timezone ของเครื่องที่เปิด
 */
import type { LabClassTime } from '../services/lab';

const ZONE = 'Asia/Bangkok';
const DAY = new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, weekday: 'short', day: 'numeric', month: 'short' });
const CLOCK = new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, hour: '2-digit', minute: '2-digit' });
const FULL_DAY = new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

/** backend ส่งเวลา UTC แบบไม่มี offset ได้ (datetime.utcnow) ถ้าไม่เติม Z เบราว์เซอร์จะนับเป็นเวลาท้องถิ่น */
export function parseUtc(value: string): Date {
  return new Date(/(Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : `${value}Z`);
}

// en-GB คั่นวันด้วย "," ("Thu, 17 Dec") ตัดออกให้เหมือนดีไซน์
const day = (value: string) => DAY.format(parseUtc(value)).replace(',', '');
const clock = (value: string) => CLOCK.format(parseUtc(value));

export function isClassNow(slot: LabClassTime | null | undefined, now = Date.now()): boolean {
  return !!slot && parseUtc(slot.startsAt).getTime() <= now && now < parseUtc(slot.endsAt).getTime();
}

/** "Thu 17 Dec, 13:00–15:00 · LC-123" */
export function classWhen(slot: LabClassTime | null | undefined): string {
  if (!slot) return 'No class scheduled';
  const where = slot.online ? 'Online' : slot.room;
  return `${day(slot.startsAt)}, ${clock(slot.startsAt)}–${clock(slot.endsAt)}${where ? ` · ${where}` : ''}`;
}

/** "Thu 17 Dec 2026, 13:00–15:00" */
export function classDate(slot: LabClassTime): string {
  return `${fullDay(slot.startsAt)}, ${clock(slot.startsAt)}–${clock(slot.endsAt)}`;
}

export const fullDay = (value: string) => FULL_DAY.format(parseUtc(value)).replace(',', '');

export function classStatus(slot: LabClassTime | null | undefined, now = Date.now()): string {
  if (!slot) return 'No class yet';
  return isClassNow(slot, now) ? 'Class now' : `Class ${day(slot.startsAt)}`;
}

/** ข้อความใต้เวลาคาบในหน้า lab */
export function startNote(slot: LabClassTime | null | undefined, now = Date.now()): string {
  if (isClassNow(slot, now)) return `Class is on until ${clock(slot!.endsAt)}`;
  return slot ? 'You can start before or after class, too' : 'You can start any time';
}

/** "1 h 05 min (stops at 15:05)" */
export function timeLeft(expiresAt: string | null, now = Date.now()): string {
  if (!expiresAt) return 'Not reported';
  const minutes = Math.ceil((parseUtc(expiresAt).getTime() - now) / 60_000);
  if (minutes <= 0) return 'Time is up';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const left = hours ? `${hours} h ${String(rest).padStart(2, '0')} min` : `${rest} min`;
  return `${left} (stops at ${clock(expiresAt)})`;
}

/** "0:01", "2:05" — เวลาที่รอเปิดเครื่องมาแล้ว */
export function elapsed(since: number | null, now = Date.now()): string {
  const seconds = since === null ? 0 : Math.max(0, Math.floor((now - since) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
