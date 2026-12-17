import { useEffect, useState } from 'react';

/** เวลาปัจจุบัน อัปเดตเป็นระยะ — ให้ป้าย "Class now" และเวลาที่เหลือเดินเองโดยไม่ต้อง reload */
export function useNow(intervalMs = 15_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
