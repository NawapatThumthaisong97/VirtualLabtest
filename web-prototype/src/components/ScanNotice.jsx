import React from 'react';

// ผลลัพธ์จำลอง — รูปแบบเดียวกับ scan_summary.reasons ของ backend
export const OUTCOMES = {
  passed: { label: 'Passes' },
  failed: {
    label: 'Fails the scan',
    heading: 'This image did not pass the scan',
    reasons: ['3 fixable CRITICAL+ vulnerabilities', '1 embedded secrets (e.g. private-key)'],
    next: 'Fix these in your image, then upload it again.',
  },
  error: {
    label: 'Scan breaks',
    heading: 'We could not finish the scan',
    reasons: ['scan did not complete'],
    next: 'This is a problem on our side, not in your image. Upload it again, and contact support if it keeps happening.',
  },
};

const HINTS = {
  uploading: 'Keep this page open until the upload finishes.',
  queued: 'You can leave this page. Your scan keeps its place in the queue.',
  scanning: 'Large images can take a while. You can leave this page and come back to see the result.',
};

export default function ScanNotice({ phase, outcome, onOutcome }) {
  const bad = phase === 'failed' || phase === 'error' ? OUTCOMES[phase] : null;
  return (
    <div style={{ width: '100%', maxWidth: 880, display: 'flex', flexDirection: 'column', gap: 12 }}>
      {HINTS[phase] ? <p style={{ margin: 0, fontSize: 15, color: '#555' }}>{HINTS[phase]}</p> : null}
      {bad ? (
        <div role="alert" style={{ border: '1px solid #E3B4B4', borderRadius: 6, background: '#FEF6F5', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 8, fontSize: 15, lineHeight: 1.5 }}>
          <strong style={{ fontSize: 16, color: '#8F1D14' }}>{bad.heading}</strong>
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            {bad.reasons.map((r) => <li key={r}>{r}</li>)}
          </ul>
          <span>{bad.next}</span>
        </div>
      ) : null}
      {phase === 'idle' ? (
        // เฉพาะหน้าจำลอง ไม่ต้องย้ายเข้าเว็บจริง
        <fieldset style={{ margin: 0, border: '1px dashed #BDBDBD', borderRadius: 6, padding: '8px 14px 12px', display: 'flex', flexWrap: 'wrap', gap: '8px 20px', fontSize: 14 }}>
          <legend style={{ padding: '0 6px', color: '#555' }}>Prototype only: how should this scan end?</legend>
          {Object.entries(OUTCOMES).map(([key, o]) => (
            <label key={key} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input type="radio" name="scan-outcome" checked={outcome === key} onChange={() => onOutcome(key)} />
              {o.label}
            </label>
          ))}
        </fieldset>
      ) : null}
    </div>
  );
}
