/** คาบในหนึ่งวันที่จองได้ + ดูว่าช่วงไหนว่าง */
import type { CalendarEventItem } from '../../services/adminDashboard';

export const SLOTS = [
  ['08:00', '10:00'],
  ['10:00', '12:00'],
  ['13:00', '15:00'],
  ['15:00', '17:00'],
] as const;
export const SLOT_MINUTES = 120;

/** ปฏิทินของแต่ละวิชามีทุกคาบ แต่วิชาอื่นบอกแค่ไม่ว่าง รวมกันโดยเก็บตัวที่รู้รายละเอียดไว้ */
export function mergeCalendars(calendars: CalendarEventItem[][]): CalendarEventItem[] {
  const byId = new Map<string, CalendarEventItem>();
  for (const event of calendars.flat()) {
    const key = `${event.id}|${event.date}`;
    if (!byId.has(key) || event.mine !== false) byId.set(key, event);
  }
  return [...byId.values()].sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
}

/** วันที่ + เวลาตอนนี้ตามเวลาไทย */
export function bangkokNow(now = Date.now()) {
  const [date, time] = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bangkok', dateStyle: 'short', timeStyle: 'short' }).format(now).split(' ');
  return { date, time };
}

interface Want {
  courseId: string;
  /** null = คาบ online ไม่ใช้ห้อง */
  room: string | null;
}

/** backend ไม่ให้ชนทั้งห้องเดียวกันและวิชาเดียวกัน (booking_service._conflicts) */
export const blocks = (event: CalendarEventItem, want: Want) =>
  event.courseId === want.courseId || (want.room !== null && event.room === want.room);

export type SlotState = { free: true } | { free: false; by: CalendarEventItem | null };

/** สถานะของทั้ง 4 ช่วงในวันนั้น — by null = เลยเวลาไปแล้ว */
export function daySlots(date: string, events: CalendarEventItem[], want: Want, now = bangkokNow()): SlotState[] {
  const taken = events.filter((e) => e.date === date && blocks(e, want));
  return SLOTS.map(([start, end]) => {
    const by = taken.find((e) => e.start < end && e.end > start);
    if (by) return { free: false, by };
    if (date < now.date || (date === now.date && start <= now.time)) return { free: false, by: null };
    return { free: true };
  });
}

export const monthKey = (date: string) => date.slice(0, 7);

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  const index = y * 12 + (m - 1) + by;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}
