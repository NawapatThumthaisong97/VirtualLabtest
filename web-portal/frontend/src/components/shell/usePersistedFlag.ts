import { useEffect, useState } from 'react';

/** boolean ที่จำไว้ในเบราว์เซอร์ — RootLayout ถูกสร้างใหม่ตอนข้ามกลุ่ม route สถานะพับ / กางจึงต้องเก็บไว้นอก component */
export function usePersistedFlag(key: string, initial: boolean) {
  const [value, setValue] = useState(() => {
    try {
      const saved = localStorage.getItem(key);
      return saved === null ? initial : saved === '1';
    } catch {
      return initial;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, value ? '1' : '0');
    } catch {
      // เบราว์เซอร์ปิด storage ไว้ — ใช้ได้ปกติ แค่ไม่จำข้ามหน้า
    }
  }, [key, value]);

  return [value, setValue] as const;
}
