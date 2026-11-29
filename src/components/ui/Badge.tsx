import type { ReactNode } from 'react';
import { cn } from './cn';

export type Tone = 'slate' | 'blue' | 'amber' | 'violet' | 'green' | 'navy' | 'red';

const tones: Record<Tone, string> = {
  slate: 'bg-slate-100 text-slate-700',
  blue: 'bg-sky-50 text-sky-700',
  amber: 'bg-amber-50 text-amber-800',
  violet: 'bg-violet-50 text-violet-700',
  green: 'bg-emerald-50 text-emerald-700',
  navy: 'bg-navy-100 text-navy-800',
  red: 'bg-brand-50 text-brand-700',
};

export function Badge({ tone = 'slate', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', tones[tone], className)}>{children}</span>;
}
