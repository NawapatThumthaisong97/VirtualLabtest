import React, { useEffect, useRef, useState } from 'react';
import DetectiveWindow from './DetectiveWindow.jsx';

// ขั้นอัปโหลดเอกสาร (PDF) ใน Building Lab — หน้าตาเดียวกับขั้นอัปโหลด image
// ไม่บังคับ: ปุ่ม Skip อยู่ที่ BuildingLabPage ไฟล์ที่อัปโหลดคือ Instruction ที่นักศึกษาเห็น
// ขีดจำกัด 50 MB ตรงกับ DOC_MAX_BYTES ของ backend
const MAX_BYTES = 50 * 1024 * 1024;
const TICKS = 16;
const FIELD = { height: 36, boxSizing: 'border-box', border: '1px solid #C8C8C8', borderRadius: 4, padding: '0 10px', font: 'inherit', fontSize: 14, background: '#F4F4F5', color: '#111', width: '100%' };

function problemWith(file) {
  if (!/\.pdf$/i.test(file.name)) return 'This file is not a PDF. Choose a .pdf file.';
  if (file.size > MAX_BYTES) return 'This file is larger than 50 MB. Choose a smaller PDF.';
  return '';
}

export default function LabSheetStep({ subject, active, status, onStatus }) {
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState(0);
  const timer = useRef(null);
  useEffect(() => () => clearInterval(timer.current), []);

  const choose = (f) => {
    setDragging(false);
    if (!f) return;
    const problem = problemWith(f);
    setError(problem);
    setFile(problem ? null : f);
    if (!problem && !title) setTitle(f.name.replace(/\.pdf$/i, ''));
  };
  const upload = () => {
    if (!file || status !== 'idle') return;
    onStatus('uploading');
    let n = 0;
    timer.current = setInterval(() => {
      n += 1;
      setProgress(n);
      if (n >= TICKS) {
        clearInterval(timer.current);
        onStatus('done');
      }
    }, 150);
  };
  const replace = () => { setFile(null); setTitle(''); setProgress(0); onStatus('idle'); };

  const idle = status === 'idle';
  const done = status === 'done';
  const canUpload = Boolean(file) && idle;
  const border = dragging ? '#111111' : error ? '#B42318' : file ? '#15803D' : '#A3A3A3';

  return (
    <div
      aria-hidden={!active}
      style={{
        position: 'absolute', top: 0, left: 0, right: 0, height: 400, zIndex: 3, display: 'flex', borderRadius: 6, overflow: 'hidden',
        boxShadow: '0 1px 2px rgba(0,0,0,0.08)', background: '#D4D4D4',
        opacity: active ? 1 : 0, transform: active ? 'none' : 'translateY(16px)',
        pointerEvents: active ? 'inherit' : 'none', visibility: active ? 'inherit' : 'hidden',
        transition: `opacity 400ms ease ${active ? '300ms' : '0ms'}, transform 520ms cubic-bezier(0.65, 0, 0.35, 1) ${active ? '300ms' : '0ms'}, visibility 0s linear ${active ? '0ms' : '400ms'}`,
      }}
    >
      <div style={{ flex: 'none', width: 'calc((100cqw - 64px) / 3)', display: 'flex', flexDirection: 'column' }}>
        <span style={{ height: 48, boxSizing: 'border-box', background: '#000', color: '#FFF', fontSize: 17, lineHeight: '24px', fontWeight: 700, padding: '12px 14px', textAlign: 'center' }}>
          {subject}
        </span>
        <div style={{ flex: 1, minHeight: 0, padding: 14 }}>
          <div style={{ height: '100%', boxSizing: 'border-box', background: '#FFF', borderRadius: 4, padding: 16, display: 'flex', flexDirection: 'column', gap: 12, overflow: 'auto' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 600 }}>
              Lab sheet title
              <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} disabled={!idle} placeholder="SQL basics: lab sheet" style={{ ...FIELD, fontWeight: 400 }} />
            </label>
            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: '#555' }}>
              Students read this on the Instruction page of the lab.
            </p>
            <button
              type="button"
              onClick={done ? replace : upload}
              disabled={!done && !canUpload}
              style={{ marginTop: 6, minHeight: 40, border: 0, borderRadius: 4, cursor: done || canUpload ? 'pointer' : 'not-allowed', background: '#111', color: '#FFF', font: 'inherit', fontSize: 15, fontWeight: 600, opacity: done || canUpload ? 1 : 0.4 }}
            >
              {done ? 'Replace PDF' : status === 'uploading' ? 'Uploading…' : 'Upload PDF'}
            </button>
          </div>
        </div>
      </div>

      <div style={{ flex: 1, minWidth: 0, boxSizing: 'border-box', padding: 14 }}>
        <div style={{ height: '100%', boxSizing: 'border-box', background: '#FFF', borderRadius: 4, display: 'flex' }}>
          {idle ? (
            <label
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); choose(e.dataTransfer.files[0]); }}
              style={{ flex: 1, minWidth: 0, position: 'relative', margin: 16, border: `2px dashed ${border}`, borderRadius: 8, background: dragging ? '#F4F4F5' : '#FFF', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24, textAlign: 'center', cursor: 'pointer' }}
            >
              <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
                <path d="M14 3v5h5" />
                <path d="M12 17v-6" />
                <path d="M9.5 13.5L12 11l2.5 2.5" />
              </svg>
              <span style={{ maxWidth: '100%', overflowWrap: 'anywhere', fontSize: 16, fontWeight: 600 }}>{file ? file.name : 'Drag and drop your PDF here'}</span>
              <span style={{ fontSize: 14, color: '#555' }}>{file ? 'Ready to upload. Click to choose another file.' : 'or click to browse your files'}</span>
              {error
                ? <span role="alert" style={{ fontSize: 13, fontWeight: 600, color: '#B42318' }}>{error}</span>
                : <span style={{ fontSize: 13, color: '#555' }}>PDF, up to 50 MB</span>}
              <input type="file" accept="application/pdf,.pdf" aria-label="Choose a PDF file" onChange={(e) => { choose(e.target.files[0]); e.target.value = ''; }} style={{ position: 'absolute', width: 1, height: 1, opacity: 0, overflow: 'hidden' }} />
            </label>
          ) : (
            <DetectiveWindow
              mode={done ? 'pass' : 'progress'}
              progress={progress / TICKS}
              title={done ? 'UPLOAD FINISHED' : `UPLOADING ${Math.round((progress / TICKS) * 100)}%`}
              text={done ? `${title || file.name} IS READY` : 'UPLOADING PDF...'}
            />
          )}
        </div>
      </div>
    </div>
  );
}
