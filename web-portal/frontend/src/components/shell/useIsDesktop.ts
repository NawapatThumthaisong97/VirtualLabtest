import { useSyncExternalStore } from 'react';

// ตรงกับ breakpoint lg ของ Tailwind
const QUERY = '(min-width: 1024px)';

function subscribe(onChange: () => void) {
  const media = window.matchMedia?.(QUERY);
  media?.addEventListener('change', onChange);
  return () => media?.removeEventListener('change', onChange);
}

/** จอกว้างพอให้ sidebar อยู่ข้างเนื้อหาไหม (ไม่มี matchMedia เช่นใน jsdom = ถือว่ากว้าง) */
export function useIsDesktop() {
  return useSyncExternalStore(subscribe, () => window.matchMedia?.(QUERY).matches ?? true);
}
