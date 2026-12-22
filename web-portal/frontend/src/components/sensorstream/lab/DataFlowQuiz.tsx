/**
 * Data flow quiz (ตาม data-flow-quiz.zip: react/DataFlowQuiz.jsx)
 * ลากการ์ดไปวางช่อง ???? หรือคลิกการ์ดแล้วคลิกช่อง (ใช้คีย์บอร์ดได้) คลิกช่องที่มีการ์ด = เอาการ์ดกลับ
 * Validate บอก ✓/✗ ทีละช่อง ผ่านแล้วกด Next → ไป step ถัดไป จบ step 3 เรียก onFinish
 */
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { QUIZ_STEPS, type Head, type QuizStep } from './quizSteps';

const ARROW: Record<Head, (p: [number, number]) => string> = {
  right: ([x, y]) => `M${x - 8} ${y - 5}L${x} ${y}L${x - 8} ${y + 5}Z`,
  left: ([x, y]) => `M${x + 8} ${y - 5}L${x} ${y}L${x + 8} ${y + 5}Z`,
  down: ([x, y]) => `M${x - 5} ${y - 8}L${x} ${y}L${x + 5} ${y - 8}Z`,
};

type Placed = Record<string, string | null>;
const emptyFor = (step: QuizStep): Placed => Object.fromEntries(step.slots.map((s) => [s.id, null]));

export default function DataFlowQuiz({ onFinish }: { onFinish?: () => void }) {
  const [stepIndex, setStepIndex] = useState(0);
  const step = QUIZ_STEPS[stepIndex];
  const [placed, setPlaced] = useState<Placed[]>(() => QUIZ_STEPS.map(emptyFor));
  const [checked, setChecked] = useState(false);
  const [warn, setWarn] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [ghost, setGhost] = useState<{ card: string; x: number; y: number } | null>(null);
  const justDragged = useRef(false);

  const q = placed[stepIndex];
  const used = Object.values(q);
  const pool = Object.keys(step.cards).filter((c) => !used.includes(c));
  const allFilled = used.every(Boolean);
  const passed = checked && Object.entries(step.answer).every(([slot, card]) => q[slot] === card);

  const reset = () => { setChecked(false); setWarn(false); setPicked(null); };
  useEffect(reset, [stepIndex]);

  const put = (slot: string, card: string) => {
    setPlaced((all) => all.map((p, i) => {
      if (i !== stepIndex) return p;
      const next = { ...p };
      Object.keys(next).forEach((k) => { if (next[k] === card) next[k] = null; });
      next[slot] = card;
      return next;
    }));
    setPicked(null); setChecked(false); setWarn(false);
  };
  const clearSlot = (slot: string) => {
    setPlaced((all) => all.map((p, i) => (i === stepIndex ? { ...p, [slot]: null } : p)));
    setChecked(false);
  };

  const startDrag = (e: ReactPointerEvent, card: string) => {
    if (e.button !== 0) return;
    const start = { x: e.clientX, y: e.clientY };
    let moved = false;
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 5) return;
      moved = true;
      setGhost({ card, x: ev.clientX - 40, y: ev.clientY - 14 });
    };
    const end = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      if (!moved) return;
      justDragged.current = true;
      window.setTimeout(() => { justDragged.current = false; }, 0);
      setGhost(null);
      if (ev.type !== 'pointerup') return;
      const hit = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-slot]');
      const slot = hit?.getAttribute('data-slot');
      if (slot) put(slot, card);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  const validate = () => {
    if (!allFilled) { setWarn(true); setChecked(false); return; }
    setChecked(true); setWarn(false);
  };

  let message = '';
  let messageColor = '#444';
  if (checked) { message = passed ? step.messages.right : step.messages.wrong; messageColor = passed ? '#067647' : '#B42318'; }
  else if (picked) message = 'Now click an empty ???? box.';
  else if (warn && !allFilled) { message = step.messages.empty; messageColor = '#B42318'; }

  const isLast = stepIndex === QUIZ_STEPS.length - 1;
  const box = (g: { x: number; y: number; w: number; h: number }): CSSProperties => ({ position: 'absolute', left: g.x, top: g.y, width: g.w, height: g.h, boxSizing: 'border-box', border: '1px solid #333', background: '#fff' });

  return (
    <section aria-label="Data flow" style={{ background: '#F4F4F4', padding: '36px 44px 40px', display: 'flex', flexDirection: 'column', gap: 28, maxWidth: 900, boxSizing: 'border-box', fontFamily: "'Noto Sans', system-ui, sans-serif", color: '#111' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#555' }}>{step.label}</span>
        {stepIndex > 0 && (
          <button type="button" onClick={() => setStepIndex(stepIndex - 1)} style={ghostBtn}>← Step {stepIndex}</button>
        )}
      </div>

      <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, color: '#222' }}>{step.prompt}</p>

      <div style={{ position: 'relative', width: step.size.w, maxWidth: '100%', height: step.size.h, alignSelf: 'center' }}>
        {step.groups.map((g) => (
          <div key={g.title} style={box(g)}>
            <span style={{ display: 'block', padding: '4px 10px', borderBottom: '1px solid #333', fontSize: 14 }}>{g.title}</span>
            {g.body && <span style={{ position: 'absolute', inset: '28px 0 0', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17 }}>{g.body}</span>}
          </div>
        ))}
        {step.groups.map((g) => g.inner && (
          <span key={g.inner.text} style={{ ...box(g.inner), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: 600 }}>{g.inner.text}</span>
        ))}
        {step.slots.map((s, i) => {
          const card = q[s.id];
          const ok = card === step.answer[s.id];
          const show = checked && !!card;
          return (
            <button
              key={s.id}
              type="button"
              data-slot={s.id}
              aria-label={`Box ${i + 1}: ${card ? `${step.cards[card].name} (click to remove)` : 'empty'}`}
              onClick={() => { if (justDragged.current) return; if (picked) put(s.id, picked); else if (card) clearSlot(s.id); }}
              style={{
                position: 'absolute', left: s.x, top: s.y, width: s.w, height: s.h, boxSizing: 'border-box',
                border: show ? `2px solid ${ok ? '#17B26A' : '#D92D20'}` : picked && !card ? '1.5px dashed #0A6CC2' : '1px solid #333',
                background: show ? (ok ? '#ECFDF3' : '#FEF3F2') : '#fff',
                font: 'inherit', fontSize: 15, fontWeight: 600, color: '#111', cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              }}
            >
              {show && <span style={{ color: ok ? '#067647' : '#B42318' }}>{ok ? '✓' : '✗'}</span>}
              {card ? step.cards[card].name : '????'}
            </button>
          );
        })}
        <svg width={step.size.w} height={step.size.h} aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          {step.lines.map((l, i) => (
            <g key={i}>
              <path d={l.d} stroke={l.color.stroke} strokeWidth={l.color.stroke === '#333333' ? 1.2 : 2} fill="none" />
              <path d={ARROW[l.head](l.at)} fill={l.color.stroke} />
            </g>
          ))}
        </svg>
        {step.chips.map((c, i) => (
          <span key={i} style={{ position: 'absolute', left: c.x, top: c.y, height: 26, boxSizing: 'border-box', padding: '0 12px', display: 'flex', alignItems: 'center', fontSize: 13, fontWeight: 600, border: `1px solid ${c.color.stroke}`, background: c.color.bg, color: c.color.fg }}>{c.text}</span>
        ))}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, justifyContent: 'center', minHeight: 96 }}>
        {pool.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={picked === c}
            onPointerDown={(e) => startDrag(e, c)}
            onClick={() => { if (!justDragged.current) setPicked(picked === c ? null : c); }}
            style={{
              width: 196, boxSizing: 'border-box', border: picked === c ? '2px solid #0A6CC2' : '1px solid #333', background: '#fff',
              padding: 0, font: 'inherit', color: '#111', textAlign: 'left', cursor: 'grab', touchAction: 'none',
              opacity: ghost?.card === c ? 0.35 : 1, display: 'flex', flexDirection: 'column',
            }}
          >
            <span style={{ padding: '4px 8px', borderBottom: '1px solid #333', fontSize: 14, fontWeight: 600 }}>{step.cards[c].name}</span>
            <span style={{ padding: '6px 8px 8px', fontSize: 11, lineHeight: 1.45, color: '#222' }}>{step.cards[c].desc}</span>
          </button>
        ))}
        {pool.length === 0 && <span style={{ alignSelf: 'center', fontSize: 13, color: '#666' }}>All cards placed. Press Validate to check.</span>}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
        <button type="button" onClick={validate} style={darkBtn}>Validate</button>
        <button type="button" onClick={() => { setPlaced((all) => all.map((p, i) => (i === stepIndex ? emptyFor(step) : p))); reset(); }} style={ghostBtn}>Reset</button>
        <span role="status" style={{ fontSize: 14, fontWeight: 600, color: messageColor }}>{message}</span>
        {passed && (
          <button type="button" onClick={() => (isLast ? onFinish?.() : setStepIndex(stepIndex + 1))} style={{ ...darkBtn, marginLeft: 'auto' }}>
            {isLast ? 'Continue to scratch pad →' : 'Next →'}
          </button>
        )}
      </div>

      {ghost && (
        <div aria-hidden="true" style={{ position: 'fixed', left: ghost.x, top: ghost.y, width: 196, boxSizing: 'border-box', border: '1px solid #333', background: '#fff', pointerEvents: 'none', zIndex: 50, boxShadow: '0 10px 24px rgba(0,0,0,.18)', transform: 'rotate(-2deg)', padding: '4px 8px', fontSize: 14, fontWeight: 600 }}>
          {step.cards[ghost.card].name}
        </div>
      )}
    </section>
  );
}

const darkBtn: CSSProperties = { minHeight: 42, padding: '0 24px', border: 0, borderRadius: 6, background: '#000', color: '#fff', font: 'inherit', fontSize: 15, fontWeight: 600, cursor: 'pointer' };
const ghostBtn: CSSProperties = { minHeight: 36, padding: '0 14px', border: '1px solid #C8C8C8', borderRadius: 6, background: '#fff', font: 'inherit', fontSize: 14, fontWeight: 600, cursor: 'pointer' };
