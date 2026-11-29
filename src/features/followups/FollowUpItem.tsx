import { CalendarClock, Check, MessageCircle, MoreVertical, Phone, SkipForward, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Customer, FollowUp } from '@/core/db/types';
import { formatDate, relativeDay, toDateInput, fromDateInput } from '@/core/format';
import { AnchorButton, Button, cn, useConfirm, useToast } from '@/components/ui';
import { QUICK_PICKS, bucketOf, quickDate } from './dates';
import { followUpRepo } from './followUpRepo';
import { FOLLOW_UP_TYPE_ICONS, FOLLOW_UP_TYPE_LABELS } from './labels';

interface Props {
  followUp: FollowUp;
  customer?: Customer;
  showCustomer?: boolean;
  onComplete: (f: FollowUp) => void;
  onWhatsApp: (f: FollowUp) => void;
}

export function FollowUpItem({ followUp: f, customer, showCustomer = true, onComplete, onWhatsApp }: Props) {
  const confirm = useConfirm();
  const toast = useToast();
  const [menu, setMenu] = useState(false);
  const Icon = FOLLOW_UP_TYPE_ICONS[f.type];
  const pending = f.status === 'pending';
  const bucket = bucketOf(f.dueAt);

  const run = async (fn: () => Promise<void>, ok: string) => {
    setMenu(false);
    try { await fn(); toast.success(ok); } catch (e) { toast.error(e instanceof Error ? e.message : 'Gagal'); }
  };

  return (
    <li className="px-4 py-3" data-testid="followup-item">
      <div className="flex items-start gap-3">
        <div className={cn('mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl',
          !pending ? 'bg-slate-100 text-slate-400' : bucket === 'overdue' ? 'bg-brand-50 text-brand-600' : bucket === 'today' ? 'bg-amber-50 text-amber-700' : 'bg-navy-50 text-navy-700')}>
          <Icon className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          {showCustomer && (customer
            ? <Link to={`/customers/${customer.id}`} className="font-semibold text-navy-900 hover:underline">{customer.name}</Link>
            : <span className="font-semibold text-slate-400">Pelanggan</span>)}
          <p className={cn('text-sm', showCustomer ? 'text-slate-600' : 'font-medium text-navy-900')}>
            {FOLLOW_UP_TYPE_LABELS[f.type]}
            <span className={cn('ml-2 text-xs font-medium', !pending ? 'text-slate-400' : bucket === 'overdue' ? 'text-brand-700' : bucket === 'today' ? 'text-amber-700' : 'text-slate-500')}>
              {pending ? (bucket === 'overdue' ? `Tertunggak · ${relativeDay(f.dueAt)}` : relativeDay(f.dueAt)) : `${f.status === 'done' ? 'Selesai' : 'Dilangkau'} · ${formatDate(f.completedAt ?? f.updatedAt, 'short')}`}
            </span>
          </p>
          {f.note && <p className="mt-0.5 text-sm break-words text-slate-500">{f.note}</p>}
          {f.outcome && <p className="mt-0.5 text-sm break-words text-emerald-700">✓ {f.outcome}</p>}
        </div>
        {pending && (
          <div className="relative">
            <button type="button" aria-label="Lagi tindakan" aria-expanded={menu} onClick={() => setMenu((m) => !m)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
              <MoreVertical className="size-4" />
            </button>
            {menu && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setMenu(false)} aria-hidden />
                <div className="absolute right-0 z-40 mt-1 w-52 rounded-xl bg-white p-1 text-sm shadow-raised ring-1 ring-slate-200" role="menu">
                  <p className="px-3 pt-2 pb-1 text-[11px] font-semibold text-slate-400 uppercase">Tunda ke</p>
                  {QUICK_PICKS.filter((q) => q.days > 0).map((q) => (
                    <button key={q.label} role="menuitem" type="button" className="flex w-full items-center gap-2 rounded-lg px-3 py-2 hover:bg-slate-50"
                      onClick={() => run(() => followUpRepo.reschedule(f.id, quickDate(q.days)), `Ditunda ke ${formatDate(quickDate(q.days), 'short')}`)}>
                      <CalendarClock className="size-4 text-slate-400" /> {q.label}
                    </button>
                  ))}
                  <label className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-slate-50">
                    <CalendarClock className="size-4 text-slate-400" />
                    <input type="date" aria-label="Tarikh baharu" defaultValue={toDateInput(f.dueAt)} className="min-w-0 flex-1 text-sm"
                      onChange={(e) => { const t = fromDateInput(e.target.value); if (t !== undefined) run(() => followUpRepo.reschedule(f.id, t + 9 * 3_600_000), 'Tarikh dikemas kini'); }} />
                  </label>
                  <div className="my-1 border-t border-slate-100" />
                  <button role="menuitem" type="button" className="flex w-full items-center gap-2 rounded-lg px-3 py-2 hover:bg-slate-50" onClick={() => run(() => followUpRepo.skip(f.id), 'Follow-up dilangkau')}>
                    <SkipForward className="size-4 text-slate-400" /> Langkau
                  </button>
                  <button role="menuitem" type="button" className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-brand-700 hover:bg-brand-50"
                    onClick={async () => { setMenu(false); if (await confirm({ title: 'Padam follow-up?', message: 'Rekod follow-up ini akan dipadam.', confirmLabel: 'Padam', tone: 'danger' })) run(() => followUpRepo.remove(f.id), 'Follow-up dipadam'); }}>
                    <Trash2 className="size-4" /> Padam
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
      {pending && (
        <div className="mt-2 flex gap-2 pl-12">
          {customer && <AnchorButton href={`tel:+${customer.phone}`} size="sm" variant="secondary" icon={<Phone className="size-3.5" />} aria-label={`Telefon ${customer.name}`}>Call</AnchorButton>}
          {customer && <Button size="sm" variant="secondary" icon={<MessageCircle className="size-3.5 text-emerald-600" />} onClick={() => onWhatsApp(f)}>WhatsApp</Button>}
          <Button size="sm" variant="navy" icon={<Check className="size-3.5" />} onClick={() => onComplete(f)}>Selesai</Button>
        </div>
      )}
    </li>
  );
}
