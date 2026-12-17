/** กล่องสองฝั่งของขั้นอัปโหลด: ซ้าย = ฟอร์ม, ขวา = ที่วางไฟล์ / หน้าต่างนักสืบ */
import { useId, useState, type ReactNode } from 'react';
import { cn } from '../../lib/utils';

export function Panel({ title, side, children }: { title: string; side: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col overflow-hidden rounded-md bg-[#D4D4D4] shadow-[0_1px_2px_rgba(0,0,0,0.08)] md:min-h-[400px] md:flex-row">
      <div className="flex flex-none flex-col md:w-[290px]">
        <h3 className="m-0 truncate bg-black px-3.5 py-3 text-center text-[17px] leading-6 font-bold text-white">{title}</h3>
        <div className="flex flex-1 p-3.5">
          <div className="flex flex-1 flex-col gap-3 rounded bg-white p-4">{side}</div>
        </div>
      </div>
      <div className="flex min-w-0 flex-1 p-3.5 pt-0 md:pt-3.5">
        <div className="flex min-w-0 flex-1 rounded bg-white p-4">{children}</div>
      </div>
    </div>
  );
}

interface FileDropProps {
  accept: string;
  /** เช่น "image", "PDF" */
  what: string;
  hint: string;
  file: File | null;
  error: string;
  disabled?: boolean;
  onFile: (file: File) => void;
}

export function FileDrop({ accept, what, hint, file, error, disabled, onFile }: FileDropProps) {
  const [dragging, setDragging] = useState(false);
  const errorId = useId();
  return (
    <label
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (!disabled && e.dataTransfer.files[0]) onFile(e.dataTransfer.files[0]);
      }}
      className={cn(
        'relative flex min-h-[220px] min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-2.5 rounded-lg border-2 border-dashed p-6 text-center focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#0A6CC2]',
        dragging ? 'border-[#111] bg-[#F4F4F5]' : error ? 'border-[#B42318]' : file ? 'border-[#15803D]' : 'border-[#A3A3A3]',
      )}
    >
      <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 16V5" />
        <path d="M7.5 9.5L12 5l4.5 4.5" />
        <path d="M4 16v2.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V16" />
      </svg>
      <span className="max-w-full font-semibold [overflow-wrap:anywhere]">{file ? file.name : `Drag and drop your ${what} here`}</span>
      <span className="text-sm text-[#555]">{file ? 'Ready to upload. Click to choose another file.' : 'or click to browse your files'}</span>
      <span className="text-[13px] text-[#555]">{hint}</span>
      {error && (
        <span id={errorId} role="alert" className="text-[13px] font-semibold text-[#B42318]">
          {error}
        </span>
      )}
      <input
        type="file"
        accept={accept}
        disabled={disabled}
        aria-label={`Choose your ${what} file`}
        aria-describedby={error ? errorId : undefined}
        onChange={(e) => {
          if (e.target.files?.[0]) onFile(e.target.files[0]);
          e.target.value = '';
        }}
        className="absolute size-px overflow-hidden opacity-0"
      />
    </label>
  );
}
