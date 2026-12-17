import { useState } from 'react';
import { cn } from '../../lib/utils';
import { Chevron, focusRing } from '../student/ui';
import { fieldInput, fieldLabel } from './styles';
import { LAB_DEFAULTS, type LabSettings } from './settings';

const FIELDS: [keyof LabSettings, string, string?][] = [
  ['cpu', 'CPU (cores)'],
  ['memory', 'Memory (GB)'],
  ['disk', 'Disk (GB)'],
  ['lifespan', 'Time limit (min)'],
  ['ports', 'Ports', 'From the image'],
  ['workdir', 'Working directory', 'From the image'],
  ['entrypoint', 'Entrypoint', 'From the image'],
];
const NUMERIC = new Set<keyof LabSettings>(['cpu', 'memory', 'disk', 'lifespan']);

export default function AdvancedSettings({ values, disabled, onChange }: { values: LabSettings; disabled: boolean; onChange: (v: LabSettings) => void }) {
  const [open, setOpen] = useState(false);
  const changed = (Object.keys(LAB_DEFAULTS) as (keyof LabSettings)[]).some((k) => values[k] !== LAB_DEFAULTS[k]);
  const set = (key: keyof LabSettings, value: string) => onChange({ ...values, [key]: value });

  return (
    <div className="overflow-hidden rounded-md border border-[#DDD] bg-white">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className={cn('flex min-h-[52px] w-full items-center gap-4 px-5 py-2.5 text-left hover:bg-[#F4F4F5]', focusRing)}
      >
        <span className="font-semibold">Advanced</span>
        <span className="min-w-0 flex-1 text-sm text-[#555]">
          {values.cpu} CPU, {values.memory} GB memory, {values.disk} GB disk, stops after {values.lifespan} min
          {!disabled && (changed ? ' (edited)' : ' (defaults)')}
        </span>
        <Chevron className={cn('transition-transform', open && 'rotate-90')} />
      </button>
      {open && (
        <fieldset disabled={disabled} className="m-0 flex flex-col gap-4 border-0 border-t border-[#EEE] p-5">
          <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-4">
            {FIELDS.map(([key, label, placeholder]) => (
              <label key={key} className={fieldLabel}>
                {label}
                <input
                  type={NUMERIC.has(key) ? 'number' : 'text'}
                  min={NUMERIC.has(key) ? 1 : undefined}
                  value={values[key]}
                  placeholder={placeholder}
                  onChange={(e) => set(key, e.target.value)}
                  className={fieldInput}
                />
              </label>
            ))}
          </div>
          <label className={fieldLabel}>
            Environment variables (students can see these, so no passwords)
            <textarea
              rows={3}
              value={values.env}
              placeholder={'One per line, e.g.\nMYSQL_DATABASE=university'}
              onChange={(e) => set('env', e.target.value)}
              className={cn(fieldInput, 'h-auto resize-y py-2 font-mono')}
            />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[13px] text-[#555]">The time limit counts from when a student presses Start lab.</span>
            {changed && (
              <button
                type="button"
                onClick={() => onChange(LAB_DEFAULTS)}
                className={cn('min-h-9 rounded-md border border-[#C8C8C8] bg-white px-3.5 text-sm font-semibold hover:bg-[#F1F1F1]', focusRing)}
              >
                Reset to defaults
              </button>
            )}
          </div>
        </fieldset>
      )}
    </div>
  );
}
