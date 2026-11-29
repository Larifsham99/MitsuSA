import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronDown, GraduationCap, Lightbulb } from 'lucide-react';
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { db } from '@/core/db/db';
import { Card, LinkButton, PageHeader, cn } from '@/components/ui';
import { DemoCustomerButton } from '@/features/demo/SampleDataButtons';
import { GUIDE_CHAPTERS, GUIDE_PROGRESS_KEY } from './chapters';

/** Renders **bold** segments only (content is our own static text). */
function Rich({ text }: { text: string }): ReactNode {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') ? <b key={i} className="text-navy-900">{part.slice(2, -2)}</b> : <Fragment key={i}>{part}</Fragment>,
  );
}

export function useGuideProgress(): string[] | undefined {
  return useLiveQuery(async () => ((await db.meta.get(GUIDE_PROGRESS_KEY))?.value as string[] | undefined) ?? [], []);
}

async function toggleDone(id: string, done: boolean) {
  await db.transaction('rw', db.meta, async () => {
    const cur = ((await db.meta.get(GUIDE_PROGRESS_KEY))?.value as string[] | undefined) ?? [];
    const next = done ? [...new Set([...cur, id])] : cur.filter((x) => x !== id);
    await db.meta.put({ key: GUIDE_PROGRESS_KEY, value: next });
  });
}

export function GuidePage() {
  const saved = useGuideProgress();
  // Optimistic copy so the checkbox responds instantly.
  const [done, setDone] = useState<string[]>([]);
  useEffect(() => { if (saved) setDone(saved); }, [saved]);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    if (saved && open === null) setOpen(GUIDE_CHAPTERS.find((c) => !saved.includes(c.id))?.id ?? '');
  }, [saved, open]);
  const pct = Math.round((done.filter((d) => GUIDE_CHAPTERS.some((c) => c.id === d)).length / GUIDE_CHAPTERS.length) * 100);

  return (
    <div className="space-y-4">
      <PageHeader title="Panduan" subtitle="Dari dapat lead hingga selepas jualan" back="/more" />

      <Card className="p-4">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-navy-900 text-white"><GraduationCap className="size-5" /></div>
          <div className="flex-1">
            <p className="text-sm font-semibold text-navy-900">Kemajuan anda: <span data-testid="guide-progress">{pct}%</span></p>
            <div className="mt-1.5 h-2 rounded-full bg-slate-100" aria-hidden>
              <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${pct}%` }} />
            </div>
          </div>
        </div>
        <p className="mt-3 text-sm text-slate-600">
          Ikuti bab mengikut turutan. Cara paling cepat belajar: cipta pelanggan demo dan cuba setiap langkah padanya – boleh dipadam selepas itu.
        </p>
        <div className="mt-3"><DemoCustomerButton /></div>
      </Card>

      <div className="space-y-2">
        {GUIDE_CHAPTERS.map((c) => {
          const Icon = c.icon;
          const isOpen = open === c.id;
          const isDone = done.includes(c.id);
          return (
            <Card key={c.id} className="overflow-hidden" data-testid="guide-chapter">
              <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? '' : c.id)}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-slate-50">
                <div className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl', isDone ? 'bg-emerald-50 text-emerald-600' : 'bg-navy-50 text-navy-700')}>
                  <Icon className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-navy-900">{c.title}</p>
                  <p className="truncate text-xs text-slate-500">{isDone ? '✓ Faham' : c.when}</p>
                </div>
                <ChevronDown className={cn('size-5 shrink-0 text-slate-400 transition-transform', isOpen && 'rotate-180')} />
              </button>
              {isOpen && (
                <div className="border-t border-slate-100 px-4 pt-3 pb-4">
                  <p className="mb-3 text-xs font-medium text-slate-500">Bila: {c.when}</p>
                  <ol className="space-y-2.5">
                    {c.steps.map((s, i) => (
                      <li key={i} className="flex gap-3 text-sm leading-relaxed text-slate-700">
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-navy-900 text-xs font-bold text-white">{i + 1}</span>
                        <span><Rich text={s} /></span>
                      </li>
                    ))}
                  </ol>
                  {c.tip && (
                    <p className="mt-3 flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                      <Lightbulb className="mt-0.5 size-4 shrink-0" /> <span>{c.tip}</span>
                    </p>
                  )}
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {c.actions.map((a) => <LinkButton key={a.to + a.label} to={a.to} size="sm" variant="navy">{a.label}</LinkButton>)}
                    <label className="ml-auto flex items-center gap-2 text-sm font-medium text-slate-700">
                      <input type="checkbox" className="size-5 accent-emerald-600" checked={isDone}
                        onChange={(e) => {
                          const v = e.target.checked;
                          setDone((d) => (v ? [...d, c.id] : d.filter((x) => x !== c.id)));
                          toggleDone(c.id, v).catch(() => undefined);
                          if (v) setOpen(GUIDE_CHAPTERS[GUIDE_CHAPTERS.indexOf(c) + 1]?.id ?? '');
                        }} />
                      Saya faham
                    </label>
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
