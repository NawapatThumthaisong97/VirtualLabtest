import React, { useState } from 'react';

// ค่าที่ต้องใช้เปิด lab จริง — เติมให้ตามประเภทวิชา อาจารย์แก้เฉพาะตอนที่ไม่พอ
// field ตรงกับฟอร์ม image ของเว็บจริง (LabImageForm) lifespan = อายุเครื่องนับจากกด Start
const BASE = { cpu: '2', memory: '4', disk: '20', lifespan: '120', entrypoint: '', workdir: '', env: '' };
export const LAB_DEFAULTS = [
  { ...BASE, ports: '8080' },
  { ...BASE, ports: '5050' },
  { ...BASE, ports: '8888' },
];

const FIELDS = [
  ['cpu', 'CPU (cores)', 'number'],
  ['memory', 'Memory (GB)', 'number'],
  ['disk', 'Disk (GB)', 'number'],
  ['lifespan', 'Time limit (min)', 'number'],
  ['ports', 'Ports', 'text', 'e.g. 8080, 8443'],
  ['workdir', 'Working directory', 'text', 'From the image'],
  ['entrypoint', 'Entrypoint', 'text', 'From the image'],
];
const INPUT = { width: '100%', height: 36, boxSizing: 'border-box', border: '1px solid #C8C8C8', borderRadius: 4, padding: '0 10px', font: 'inherit', fontSize: 14, fontWeight: 400, background: '#FFF', color: '#111' };
const LABEL = { display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 600 };

export default function AdvancedSettings({ subject, values, defaults, locked, onChange }) {
  const [open, setOpen] = useState(false);
  const changed = Object.keys(defaults).some((k) => values[k] !== defaults[k]);
  const set = (k) => (e) => onChange({ ...values, [k]: e.target.value });

  return (
    <div style={{ width: '100%', maxWidth: 880, border: '1px solid #DDD', borderRadius: 6, overflow: 'hidden', background: '#FFF' }}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="vl-copy"
        style={{ width: '100%', minHeight: 52, border: 0, padding: '10px 20px', background: '#FFF', color: '#111', display: 'flex', alignItems: 'center', gap: 16, cursor: 'pointer', font: 'inherit', textAlign: 'left' }}
      >
        <span style={{ fontSize: 16, fontWeight: 600 }}>Advanced</span>
        <span style={{ flex: 1, minWidth: 0, fontSize: 14, color: '#555' }}>
          {values.cpu} CPU, {values.memory} GB memory, {values.disk} GB disk, port {values.ports || 'from the image'}
          {changed ? ' (edited)' : ` (${subject} defaults)`}
        </span>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none', transform: open ? 'none' : 'rotate(-90deg)', transition: 'transform 250ms ease' }}>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open ? (
        <fieldset disabled={locked} style={{ margin: 0, border: 0, borderTop: '1px solid #EEE', padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 16 }}>
            {FIELDS.map(([key, label, type, placeholder]) => (
              <label key={key} style={LABEL}>
                {label}
                <input type={type} min={type === 'number' ? 1 : undefined} value={values[key]} onChange={set(key)} placeholder={placeholder} style={INPUT} />
              </label>
            ))}
          </div>
          <label style={LABEL}>
            Environment variables
            <textarea rows={3} value={values.env} onChange={set('env')} placeholder={'One per line, e.g.\nMYSQL_DATABASE=university'} style={{ ...INPUT, height: 'auto', padding: '8px 10px', resize: 'vertical', fontFamily: 'ui-monospace, Menlo, monospace' }} />
          </label>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <span style={{ fontSize: 13, color: '#555' }}>
              {locked ? 'The image is already uploaded. Go back to change these settings.' : 'The time limit counts from when a student presses Start lab.'}
            </span>
            {changed && !locked ? (
              <button type="button" className="vl-copy" onClick={() => onChange(defaults)} style={{ minHeight: 36, padding: '0 14px', border: '1px solid #C8C8C8', borderRadius: 6, background: '#FFF', color: '#111', font: 'inherit', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
                Reset to defaults
              </button>
            ) : null}
          </div>
        </fieldset>
      ) : null}
    </div>
  );
}
