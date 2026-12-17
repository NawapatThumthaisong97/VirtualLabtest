import { cn } from '../../lib/utils';
import { focusRing } from '../student/ui';

export const fieldLabel = 'flex flex-col gap-1.5 text-[13px] font-semibold';
export const fieldInput = cn(
  'h-9 w-full min-w-0 rounded border border-[#C8C8C8] bg-white px-2.5 text-sm font-normal text-[#111] disabled:bg-[#F4F4F5] disabled:text-[#555]',
  focusRing,
);
export const secondaryButton = cn(
  'inline-flex min-h-11 items-center justify-center rounded-md border border-[#C8C8C8] bg-white px-6 text-[17px] font-semibold text-[#111] no-underline hover:bg-[#F1F1F1]',
  focusRing,
);
export const nextButton = 'min-h-11 px-7 text-[17px]';
