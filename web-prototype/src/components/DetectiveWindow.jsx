import React, { useEffect, useRef, useState } from 'react';
import './DetectiveWindow.css';

// หน้าต่างนักสืบ ใช้ทั้งขั้นอัปโหลด image และ PDF — mode บอกว่าระบบรู้อะไรอยู่ตอนนั้น
//   progress = รู้ % จริง (อัปโหลด)   → เดินตาม % แถบเต็มตาม %
//   wait     = รอคิว                 → ยืนรอ แถบว่าง
//   scan     = รู้แค่ว่ากำลังทำ        → เดินวนไปกลับ แถบเป็นไฟวิ่ง ไม่หลอกเป็น %
//   pass     = ผ่าน                  → เดินไปชนเซิร์ฟเวอร์ แถบเขียว
//   fail     = ไม่ผ่าน / error        → หยุดตรงที่อยู่ แถบแดง
const SEGMENTS = 16;
const PACE_MS = 4000; // เดินสุดทางเที่ยวละเท่านี้
const ARRIVE_MS = 700;
const FILL = {
  progress: ['#38BDF8', '#0369A1'],
  pass: ['#22C55E', '#15803D'],
  fail: ['#EF4444', '#991B1B'],
};
const EMPTY = ['transparent', '#C9C6C0'];
const PIXEL_BTN = { width: 24, height: 22, boxSizing: 'border-box', border: '2px solid #111', background: '#E5E7EB', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, lineHeight: 1, color: '#111' };

// 0 = ซ้ายสุด, 1 = ติดเซิร์ฟเวอร์
const leftAt = (p) => `calc(12px + (100% - 356px) * ${p})`;
const calmMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function DetectiveWindow({ mode, progress = 0, title, text }) {
  const walker = useRef(null);
  const [step, setStep] = useState({ left: leftAt(0), ms: 0, right: true, moving: false });
  const [arrived, setArrived] = useState(false);

  useEffect(() => {
    setArrived(false);
    if (mode === 'wait') {
      setStep({ left: leftAt(1), ms: ARRIVE_MS, right: true, moving: false });
      return undefined;
    }
    if (mode === 'scan') {
      if (calmMotion()) return undefined;
      let right = false;
      const turn = () => { setStep({ left: leftAt(right ? 1 : 0), ms: PACE_MS, right, moving: true }); right = !right; };
      turn();
      const id = setInterval(turn, PACE_MS);
      return () => clearInterval(id);
    }
    if (mode === 'pass') {
      // เปลี่ยนปลายทางกลางทางได้ CSS transition เริ่มต่อจากจุดที่ยืนอยู่เอง
      setStep({ left: leftAt(1), ms: ARRIVE_MS, right: true, moving: true });
      const id = setTimeout(() => { setArrived(true); setStep((s) => ({ ...s, moving: false })); }, ARRIVE_MS);
      return () => clearTimeout(id);
    }
    if (mode === 'fail') {
      const left = walker.current ? getComputedStyle(walker.current).left : leftAt(1);
      setStep((s) => ({ ...s, left, ms: 0, moving: false }));
    }
    return undefined;
  }, [mode]);

  useEffect(() => {
    if (mode === 'progress') setStep({ left: leftAt(progress), ms: 300, right: true, moving: true });
  }, [mode, progress]);

  const filled = mode === 'progress' ? Math.round(progress * SEGMENTS) : mode === 'pass' || mode === 'fail' ? SEGMENTS : 0;

  return (
    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', border: '3px solid #1E3A8A', borderRadius: 4, overflow: 'hidden', background: '#ECEAE6', fontFamily: "'VT323', ui-monospace, monospace" }}>
      <div style={{ height: 40, flex: 'none', background: '#1D4ED8', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 6px 0 12px' }}>
        <span style={{ color: '#FFF', fontSize: 30, letterSpacing: '0.04em' }}>{title}</span>
        <span aria-hidden="true" style={{ display: 'flex', gap: 4 }}>
          {['_', '□', '×'].map((c) => <span key={c} style={PIXEL_BTN}>{c}</span>)}
        </span>
      </div>
      <div aria-hidden="true" style={{ flex: 1, minHeight: 0, position: 'relative', overflow: 'hidden' }}>
        <div className={arrived ? 'dw-bump' : ''} style={{ position: 'absolute', right: 24, bottom: 16 }}>
          <div className="vl-srv" />
        </div>
        <div ref={walker} style={{ position: 'absolute', bottom: 12, left: step.left, transition: `left ${step.ms}ms linear` }}>
          <div className={`vl-det ${step.moving ? 'walk' : ''}`} style={{ transform: step.right ? 'none' : 'scaleX(-1)' }} />
        </div>
      </div>
      <div style={{ flex: 'none', padding: '8px 14px 12px', display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center' }}>
        <div aria-hidden="true" style={{ display: 'flex', gap: 4, width: '100%' }}>
          {Array.from({ length: SEGMENTS }, (_, k) => {
            const [bg, border] = k < filled ? FILL[mode] : EMPTY;
            return (
              <span
                key={k}
                className={mode === 'scan' ? 'dw-run' : ''}
                style={{ flex: 1, height: 18, boxSizing: 'border-box', borderRadius: 2, border: `2px solid ${border}`, background: bg, animationDelay: `${k * 100}ms` }}
              />
            );
          })}
        </div>
        <span role="status" style={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 26, letterSpacing: '0.06em', color: '#111' }}>
          {text}
        </span>
      </div>
    </div>
  );
}
