import { useEffect, useState, type FormEvent } from 'react';
import { FOLLOW_UP_TYPES, type FollowUp, type FollowUpType } from '@/core/db/types';
import { fromDateInput, toDateInput } from '@/core/format';
import { Button, Dialog, SelectField, TextAreaField, TextField, cn, useToast } from '@/components/ui';
import { useCustomers } from '@/features/customers/hooks';
import { useKey } from '@/features/security/VaultProvider';
import { QUICK_PICKS, quickDate } from './dates';
import { followUpRepo } from './followUpRepo';
import { FOLLOW_UP_TYPE_LABELS } from './labels';

function DatePicker({ value, onChange, label }: { value: number | undefined; onChange: (t: number | undefined) => void; label: string }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${label} – pilihan pantas`}>
        {QUICK_PICKS.map((q) => {
          const t = quickDate(q.days);
          const active = value !== undefined && toDateInput(value) === toDateInput(t);
          return (
            <button key={q.label} type="button" onClick={() => onChange(t)} aria-pressed={active}
              className={cn('rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset', active ? 'bg-navy-900 text-white ring-navy-900' : 'bg-white text-slate-600 ring-slate-200')}>
              {q.label}
            </button>
          );
        })}
      </div>
      <TextField label={label} type="date" value={toDateInput(value)} onChange={(e) => {
        const t = fromDateInput(e.target.value);
        if (t === undefined) return onChange(undefined);
        const d = new Date(t); d.setHours(9, 0, 0, 0); onChange(d.getTime());
      }} />
    </div>
  );
}

export function NewFollowUpDialog({ open, onClose, customerId }: { open: boolean; onClose: () => void; customerId?: string }) {
  const key = useKey();
  const toast = useToast();
  const { data: customers } = useCustomers();
  const [cid, setCid] = useState('');
  const [type, setType] = useState<FollowUpType>('call');
  const [dueAt, setDueAt] = useState<number | undefined>();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) { setCid(customerId ?? ''); setType('call'); setDueAt(quickDate(1)); setNote(''); setError(undefined); }
  }, [open, customerId]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!cid) return setError('Pilih pelanggan');
    if (dueAt === undefined) return setError('Pilih tarikh');
    setSaving(true);
    try {
      await followUpRepo.create(key, { customerId: cid, type, dueAt, note });
      toast.success('Follow-up dijadualkan');
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} dismissable={!saving} title="Follow-up baharu"
      footer={<><Button variant="secondary" onClick={onClose}>Batal</Button><Button type="submit" form="fu-form" loading={saving}>Jadualkan</Button></>}>
      <form id="fu-form" onSubmit={submit} className="space-y-4" noValidate>
        {!customerId && (
          <SelectField label="Pelanggan" value={cid} onChange={(e) => { setCid(e.target.value); setError(undefined); }}>
            <option value="">— Pilih pelanggan —</option>
            {customers?.slice().sort((a, b) => a.name.localeCompare(b.name, 'ms')).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </SelectField>
        )}
        <SelectField label="Jenis" value={type} onChange={(e) => setType(e.target.value as FollowUpType)}>
          {FOLLOW_UP_TYPES.map((t) => <option key={t} value={t}>{FOLLOW_UP_TYPE_LABELS[t]}</option>)}
        </SelectField>
        <DatePicker label="Tarikh" value={dueAt} onChange={(t) => { setDueAt(t); setError(undefined); }} />
        <TextAreaField label="Nota" value={note} onChange={(e) => setNote(e.target.value)} placeholder="cth: Tanya keputusan selepas bincang dengan isteri" />
        {error && <p className="text-sm font-medium text-brand-700" role="alert">{error}</p>}
      </form>
    </Dialog>
  );
}

export function CompleteFollowUpDialog({ followUp, onClose }: { followUp: FollowUp | undefined; onClose: () => void }) {
  const key = useKey();
  const toast = useToast();
  const [outcome, setOutcome] = useState('');
  const [scheduleNext, setScheduleNext] = useState(false);
  const [nextType, setNextType] = useState<FollowUpType>('call');
  const [nextDue, setNextDue] = useState<number | undefined>();
  const [nextNote, setNextNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (followUp) { setOutcome(''); setScheduleNext(false); setNextType(followUp.type); setNextDue(quickDate(3)); setNextNote(''); }
  }, [followUp]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!followUp) return;
    setSaving(true);
    try {
      await followUpRepo.complete(key, followUp.id, {
        outcome,
        next: scheduleNext && nextDue !== undefined ? { type: nextType, dueAt: nextDue, note: nextNote } : undefined,
      });
      toast.success(scheduleNext ? 'Selesai – follow-up seterusnya dijadualkan' : 'Follow-up selesai');
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!followUp} onClose={onClose} dismissable={!saving} title="Tandakan selesai"
      footer={<><Button variant="secondary" onClick={onClose}>Batal</Button><Button type="submit" form="fu-done-form" loading={saving}>Selesai</Button></>}>
      <form id="fu-done-form" onSubmit={submit} className="space-y-4" noValidate>
        {followUp?.note && <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{followUp.note}</p>}
        <TextAreaField label="Hasil / catatan" value={outcome} onChange={(e) => setOutcome(e.target.value)} placeholder="cth: Setuju test drive Sabtu ini" />
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <input type="checkbox" className="size-4 accent-navy-900" checked={scheduleNext} onChange={(e) => setScheduleNext(e.target.checked)} />
          Jadualkan follow-up seterusnya
        </label>
        {scheduleNext && (
          <div className="space-y-4 rounded-xl bg-slate-50 p-3">
            <SelectField label="Jenis" value={nextType} onChange={(e) => setNextType(e.target.value as FollowUpType)}>
              {FOLLOW_UP_TYPES.map((t) => <option key={t} value={t}>{FOLLOW_UP_TYPE_LABELS[t]}</option>)}
            </SelectField>
            <DatePicker label="Tarikh seterusnya" value={nextDue} onChange={setNextDue} />
            <TextField label="Nota" value={nextNote} onChange={(e) => setNextNote(e.target.value)} />
          </div>
        )}
      </form>
    </Dialog>
  );
}
