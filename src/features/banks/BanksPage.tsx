import { Building2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { VEHICLE_CONDITIONS, type Bank, type BankRate, type VehicleCondition } from '@/core/db/types';
import { formatDate, fromDateInput, startOfDay, toDateInput } from '@/core/format';
import { formatPct, type RateType } from '@/core/finance/loan';
import { formatRM } from '@/core/money';
import { Badge, Button, Card, Dialog, EmptyState, LoadingState, MoneyField, PageHeader, PercentField, SelectField, TextAreaField, TextField, useConfirm, useToast } from '@/components/ui';
import { TENURE_OPTIONS } from '@/features/loan/LoanInputs';
import { bankRepo } from './bankRepo';
import { useBanks } from './hooks';
import { CONDITION_LABELS, RATE_TYPE_LABELS } from './labels';

function useSave(onDone: () => void) {
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  return {
    saving,
    run: async (fn: () => Promise<unknown>, ok: string) => {
      setSaving(true);
      try { await fn(); toast.success(ok); onDone(); }
      catch (e) { toast.error(e instanceof Error ? e.message : 'Gagal menyimpan'); }
      finally { setSaving(false); }
    },
  };
}

function BankDialog({ open, onClose, bank }: { open: boolean; onClose: () => void; bank?: Bank }) {
  const [name, setName] = useState('');
  const [maxTenure, setMaxTenure] = useState(108);
  const [maxMargin, setMaxMargin] = useState<number | undefined>(90);
  const [notes, setNotes] = useState('');
  const [active, setActive] = useState(true);
  const { saving, run } = useSave(onClose);
  useEffect(() => {
    if (!open) return;
    setName(bank?.name ?? ''); setMaxTenure(bank?.maxTenureMonths ?? 108); setMaxMargin(bank?.maxMarginPct ?? 90); setNotes(bank?.notes ?? ''); setActive(bank?.active ?? true);
  }, [open, bank]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const input = { name, maxTenureMonths: maxTenure, maxMarginPct: maxMargin ?? 0, notes: notes.trim() || undefined, active };
    run(() => (bank ? bankRepo.updateBank(bank.id, input) : bankRepo.createBank(input)), bank ? 'Bank dikemas kini' : 'Bank ditambah');
  };
  return (
    <Dialog open={open} onClose={onClose} dismissable={!saving} title={bank ? 'Edit Bank' : 'Bank Baharu'}
      footer={<><Button variant="secondary" onClick={onClose}>Batal</Button><Button type="submit" form="bank-form" loading={saving}>Simpan</Button></>}>
      <form id="bank-form" onSubmit={submit} className="space-y-4" noValidate>
        <TextField label="Nama bank" required value={name} onChange={(e) => setName(e.target.value)} placeholder="cth: Bank A" />
        <div className="grid grid-cols-2 gap-4">
          <SelectField label="Tempoh maksimum" value={maxTenure} onChange={(e) => setMaxTenure(Number(e.target.value))}>
            {TENURE_OPTIONS.map((m) => <option key={m} value={m}>{m / 12} tahun</option>)}
          </SelectField>
          <PercentField label="Margin maksimum (%)" value={maxMargin} onChange={setMaxMargin} />
        </div>
        <TextAreaField label="Nota" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="cth: syarat umur, pegawai bank, no. telefon" />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-navy-900" checked={active} onChange={(e) => setActive(e.target.checked)} /> Aktif</label>
      </form>
    </Dialog>
  );
}

function RateDialog({ open, onClose, bankId, rate }: { open: boolean; onClose: () => void; bankId: string; rate?: BankRate }) {
  const [label, setLabel] = useState('Standard');
  const [rateType, setRateType] = useState<RateType>('flat');
  const [ratePct, setRatePct] = useState<number | undefined>();
  const [condition, setCondition] = useState<VehicleCondition | 'any'>('new');
  const [tMin, setTMin] = useState(12);
  const [tMax, setTMax] = useState(108);
  const [minLoan, setMinLoan] = useState<number | undefined>();
  const [maxLoan, setMaxLoan] = useState<number | undefined>();
  const [date, setDate] = useState(toDateInput(startOfDay()));
  const [active, setActive] = useState(true);
  const [error, setError] = useState<string>();
  const { saving, run } = useSave(onClose);
  useEffect(() => {
    if (!open) return;
    setLabel(rate?.label ?? 'Standard'); setRateType(rate?.rateType ?? 'flat'); setRatePct(rate?.ratePct); setCondition(rate?.condition ?? 'new');
    setTMin(rate?.tenureMinMonths ?? 12); setTMax(rate?.tenureMaxMonths ?? 108); setMinLoan(rate?.minLoanSen); setMaxLoan(rate?.maxLoanSen);
    setDate(toDateInput(rate?.effectiveFrom ?? startOfDay())); setActive(rate?.active ?? true); setError(undefined);
  }, [open, rate]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ratePct === undefined) return setError('Masukkan kadar');
    const effectiveFrom = fromDateInput(date);
    if (effectiveFrom === undefined) return setError('Tarikh tidak sah');
    const input = { bankId, label, rateType, ratePct, condition, tenureMinMonths: tMin, tenureMaxMonths: tMax, minLoanSen: minLoan, maxLoanSen: maxLoan, effectiveFrom, active };
    run(() => (rate ? bankRepo.updateRate(rate.id, input) : bankRepo.addRate(input)), 'Kadar disimpan');
  };
  return (
    <Dialog open={open} onClose={onClose} dismissable={!saving} size="lg" title={rate ? 'Edit Kadar' : 'Kadar Baharu'}
      footer={<><Button variant="secondary" onClick={onClose}>Batal</Button><Button type="submit" form="rate-form" loading={saving}>Simpan</Button></>}>
      <form id="rate-form" onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
        <TextField label="Label" required value={label} onChange={(e) => setLabel(e.target.value)} placeholder="cth: Standard, Kakitangan Kerajaan" />
        <SelectField label="Kaedah" value={rateType} onChange={(e) => setRateType(e.target.value as RateType)}>
          <option value="flat">{RATE_TYPE_LABELS.flat}</option><option value="reducing">{RATE_TYPE_LABELS.reducing}</option>
        </SelectField>
        <PercentField label="Kadar (% setahun)" required value={ratePct} onChange={(v) => { setRatePct(v); setError(undefined); }} error={error} />
        <SelectField label="Keadaan kenderaan" value={condition} onChange={(e) => setCondition(e.target.value as VehicleCondition | 'any')}>
          {[...VEHICLE_CONDITIONS, 'any' as const].map((c) => <option key={c} value={c}>{CONDITION_LABELS[c]}</option>)}
        </SelectField>
        <SelectField label="Tempoh dari" value={tMin} onChange={(e) => setTMin(Number(e.target.value))}>
          {TENURE_OPTIONS.map((m) => <option key={m} value={m}>{m / 12} tahun</option>)}
        </SelectField>
        <SelectField label="Tempoh hingga" value={tMax} onChange={(e) => setTMax(Number(e.target.value))}>
          {TENURE_OPTIONS.map((m) => <option key={m} value={m}>{m / 12} tahun</option>)}
        </SelectField>
        <MoneyField label="Pinjaman minimum (pilihan)" value={minLoan} onChange={setMinLoan} />
        <MoneyField label="Pinjaman maksimum (pilihan)" value={maxLoan} onChange={setMaxLoan} />
        <TextField label="Berkuat kuasa mulai" type="date" value={date} onChange={(e) => setDate(e.target.value)} hint="Kadar baharu dengan label sama menggantikan yang lama mulai tarikh ini." />
        <label className="flex items-center gap-2 self-end pb-3 text-sm"><input type="checkbox" className="size-4 accent-navy-900" checked={active} onChange={(e) => setActive(e.target.checked)} /> Aktif</label>
      </form>
    </Dialog>
  );
}

export function BanksPage() {
  const data = useBanks();
  const confirm = useConfirm();
  const toast = useToast();
  const [bankDlg, setBankDlg] = useState<{ open: boolean; bank?: Bank }>({ open: false });
  const [rateDlg, setRateDlg] = useState<{ open: boolean; bankId: string; rate?: BankRate }>({ open: false, bankId: '' });

  const del = async (title: string, message: string, fn: () => Promise<void>, ok: string) => {
    if (!(await confirm({ title, message, confirmLabel: 'Padam', tone: 'danger' }))) return;
    try { await fn(); toast.success(ok); } catch (e) { toast.error(e instanceof Error ? e.message : 'Gagal memadam'); }
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Bank & Kadar" subtitle="Kadar faedah semasa – kemas kini mengikut pekeliling bank" back="/loan?tab=compare"
        actions={<Button icon={<Plus className="size-4" />} onClick={() => setBankDlg({ open: true })}>Bank</Button>} />
      {!data ? (
        <LoadingState />
      ) : data.banks.length === 0 ? (
        <Card><EmptyState icon={Building2} title="Belum ada bank" description="Tambah bank dan kadar faedah supaya boleh dibandingkan dalam kalkulator." action={<Button icon={<Plus className="size-4" />} onClick={() => setBankDlg({ open: true })}>Tambah bank</Button>} /></Card>
      ) : (
        data.banks.map((b) => {
          const rates = data.rates.filter((r) => r.bankId === b.id);
          const now = Date.now();
          return (
            <Card key={b.id} className="p-4" data-testid="bank-card">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2"><h2 className="font-semibold text-navy-900">{b.name}</h2>{!b.active && <Badge>Tidak aktif</Badge>}</div>
                  <p className="text-xs text-slate-500">Maks {b.maxTenureMonths / 12} tahun · margin maks {formatPct(b.maxMarginPct, 0)}</p>
                  {b.notes && <p className="mt-1 text-xs whitespace-pre-line text-slate-500">{b.notes}</p>}
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button variant="ghost" size="icon" aria-label={`Edit ${b.name}`} onClick={() => setBankDlg({ open: true, bank: b })}><Pencil className="size-4" /></Button>
                  <Button variant="ghost" size="icon" aria-label={`Padam ${b.name}`} onClick={() => del(`Padam ${b.name}?`, 'Bank dan semua kadarnya akan dipadam. Senario yang disimpan kekal.', () => bankRepo.removeBank(b.id), 'Bank dipadam')}><Trash2 className="size-4" /></Button>
                </div>
              </div>
              {rates.length === 0 ? (
                <p className="mt-3 text-sm text-slate-400">Tiada kadar.</p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100 rounded-xl ring-1 ring-slate-100">
                  {rates.map((r) => (
                    <li key={r.id} className="flex items-center gap-3 px-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-navy-900">{formatPct(r.ratePct)}</span>
                          <span className="text-xs text-slate-500">{r.rateType === 'flat' ? 'flat' : 'reducing'}</span>
                          <Badge>{r.label}</Badge>
                          {!r.active && <Badge tone="slate">Tidak aktif</Badge>}
                          {r.effectiveFrom > now && <Badge tone="amber">Mulai {formatDate(r.effectiveFrom, 'short')}</Badge>}
                        </div>
                        <p className="text-xs text-slate-500">
                          {CONDITION_LABELS[r.condition]} · {r.tenureMinMonths / 12}–{r.tenureMaxMonths / 12} thn
                          {r.minLoanSen !== undefined && ` · min ${formatRM(r.minLoanSen, { decimals: false })}`}
                          {r.maxLoanSen !== undefined && ` · maks ${formatRM(r.maxLoanSen, { decimals: false })}`}
                          {r.effectiveFrom <= now && ` · sejak ${formatDate(r.effectiveFrom, 'short')}`}
                        </p>
                      </div>
                      <Button variant="ghost" size="icon" aria-label="Edit kadar" onClick={() => setRateDlg({ open: true, bankId: b.id, rate: r })}><Pencil className="size-4" /></Button>
                      <Button variant="ghost" size="icon" aria-label="Padam kadar" onClick={() => del('Padam kadar?', `${formatPct(r.ratePct)} (${r.label}) akan dipadam.`, () => bankRepo.removeRate(r.id), 'Kadar dipadam')}><Trash2 className="size-4" /></Button>
                    </li>
                  ))}
                </ul>
              )}
              <Button size="sm" variant="navy" className="mt-3" icon={<Plus className="size-4" />} onClick={() => setRateDlg({ open: true, bankId: b.id })}>Tambah kadar</Button>
            </Card>
          );
        })
      )}
      <BankDialog open={bankDlg.open} bank={bankDlg.bank} onClose={() => setBankDlg({ open: false })} />
      <RateDialog open={rateDlg.open} bankId={rateDlg.bankId} rate={rateDlg.rate} onClose={() => setRateDlg({ open: false, bankId: '' })} />
    </div>
  );
}
