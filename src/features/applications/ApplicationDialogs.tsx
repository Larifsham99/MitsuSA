import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ApplicationStatus, LoanApplication } from '@/core/db/types';
import { type RateType } from '@/core/finance/loan';
import { formatRM } from '@/core/money';
import { Button, Dialog, MoneyField, PercentField, SelectField, TextAreaField, TextField, useToast } from '@/components/ui';
import { useBanks, useScenarios } from '@/features/banks/hooks';
import { useCustomers } from '@/features/customers/hooks';
import { TENURE_OPTIONS } from '@/features/loan/LoanInputs';
import { useKey } from '@/features/security/VaultProvider';
import { useSettings } from '@/features/settings/useSettings';
import { applicationRepo } from './applicationRepo';
import { APPLICATION_STATUS_LABELS } from './labels';

const OTHER = '__other__';

export function ApplicationDialog({ open, onClose, customerId, application }: { open: boolean; onClose: () => void; customerId?: string; application?: LoanApplication }) {
  const key = useKey();
  const toast = useToast();
  const navigate = useNavigate();
  const settings = useSettings();
  const banks = useBanks();
  const { data: customers } = useCustomers();
  const [cid, setCid] = useState('');
  const scenarios = useScenarios(cid || undefined);
  const [bankSel, setBankSel] = useState('');
  const [bankOther, setBankOther] = useState('');
  const [scenarioId, setScenarioId] = useState('');
  const [amount, setAmount] = useState<number | undefined>();
  const [tenure, setTenure] = useState(settings.finance.defaultTenureMonths);
  const [refNo, setRefNo] = useState('');
  const [checklistId, setChecklistId] = useState('');
  const [officerName, setOfficerName] = useState('');
  const [officerPhone, setOfficerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [initial, setInitial] = useState<ApplicationStatus>('submitted');
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const a = application;
    setCid(a?.customerId ?? customerId ?? '');
    setBankSel(a ? (a.bankId && banks?.bankById.has(a.bankId) ? a.bankId : OTHER) : '');
    setBankOther(a && !(a.bankId && banks?.bankById.has(a.bankId)) ? a.bankName : '');
    setScenarioId(a?.scenarioId ?? '');
    setAmount(a?.appliedAmountSen);
    setTenure(a?.tenureMonths ?? settings.finance.defaultTenureMonths);
    setRefNo(a?.refNo ?? '');
    setChecklistId(a?.checklistId ?? settings.documentChecklists[0]?.id ?? '');
    setOfficerName(a?.officerName ?? '');
    setOfficerPhone(a?.officerPhone ?? '');
    setNotes(a?.notes ?? '');
    setInitial('submitted');
    setError(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, application, customerId]);

  const activeBanks = useMemo(() => (banks?.banks ?? []).filter((b) => b.active || b.id === application?.bankId), [banks, application]);

  const useScenario = (id: string) => {
    setScenarioId(id);
    const s = scenarios?.find((x) => x.id === id);
    if (!s) return;
    setAmount(s.result.loanSen);
    setTenure(s.input.tenureMonths);
    if (s.bankId && banks?.bankById.has(s.bankId)) setBankSel(s.bankId);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!cid) return setError('Pilih pelanggan');
    const bankName = bankSel === OTHER ? bankOther : banks?.bankById.get(bankSel)?.name ?? '';
    if (!bankName.trim()) return setError('Pilih bank');
    if (!amount) return setError('Masukkan jumlah pinjaman');
    const input = {
      customerId: cid, bankId: bankSel && bankSel !== OTHER ? bankSel : undefined, bankName,
      scenarioId: scenarioId || undefined, checklistId: checklistId || undefined, refNo,
      appliedAmountSen: amount, tenureMonths: tenure, officerName, officerPhone, notes,
    };
    setSaving(true);
    try {
      if (application) {
        await applicationRepo.update(key, application.id, input);
        toast.success('Permohonan dikemas kini');
        onClose();
      } else {
        const id = await applicationRepo.create(key, input, initial);
        toast.success('Permohonan direkod');
        onClose();
        navigate(`/applications/${id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} dismissable={!saving} size="lg" title={application ? 'Edit Permohonan' : 'Permohonan Loan Baharu'}
      footer={<><Button variant="secondary" onClick={onClose}>Batal</Button><Button type="submit" form="app-form" loading={saving}>Simpan</Button></>}>
      <form id="app-form" onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
        {!customerId && !application && (
          <div className="sm:col-span-2">
            <SelectField label="Pelanggan" value={cid} onChange={(e) => { setCid(e.target.value); setScenarioId(''); setError(undefined); }}>
              <option value="">— Pilih pelanggan —</option>
              {customers?.slice().sort((a, b) => a.name.localeCompare(b.name, 'ms')).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </SelectField>
          </div>
        )}
        {scenarios && scenarios.length > 0 && (
          <div className="sm:col-span-2">
            <SelectField label="Isi daripada senario loan" value={scenarioId} onChange={(e) => useScenario(e.target.value)}>
              <option value="">— Tiada —</option>
              {scenarios.map((s) => <option key={s.id} value={s.id}>{s.label} · {formatRM(s.result.loanSen, { decimals: false })}</option>)}
            </SelectField>
          </div>
        )}
        <SelectField label="Bank" value={bankSel} onChange={(e) => { setBankSel(e.target.value); setError(undefined); }}>
          <option value="">— Pilih bank —</option>
          {activeBanks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          <option value={OTHER}>Lain (taip nama)</option>
        </SelectField>
        {bankSel === OTHER ? (
          <TextField label="Nama bank" value={bankOther} onChange={(e) => setBankOther(e.target.value)} />
        ) : <div className="hidden sm:block" />}
        <MoneyField label="Jumlah pinjaman dipohon (RM)" required value={amount} onChange={setAmount} />
        <SelectField label="Tempoh" value={tenure} onChange={(e) => setTenure(Number(e.target.value))}>
          {TENURE_OPTIONS.map((m) => <option key={m} value={m}>{m / 12} tahun</option>)}
        </SelectField>
        <TextField label="No. rujukan bank" value={refNo} onChange={(e) => setRefNo(e.target.value)} />
        <SelectField label="Senarai semak dokumen" value={checklistId} onChange={(e) => setChecklistId(e.target.value)}>
          <option value="">— Tiada —</option>
          {settings.documentChecklists.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </SelectField>
        <TextField label="Pegawai bank" value={officerName} onChange={(e) => setOfficerName(e.target.value)} />
        <TextField label="Telefon pegawai" type="tel" value={officerPhone} onChange={(e) => setOfficerPhone(e.target.value)} />
        <div className="sm:col-span-2"><TextAreaField label="Catatan" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
        {!application && (
          <SelectField label="Status awal" value={initial} onChange={(e) => setInitial(e.target.value as ApplicationStatus)}>
            <option value="draft">{APPLICATION_STATUS_LABELS.draft} (belum hantar)</option>
            <option value="submitted">{APPLICATION_STATUS_LABELS.submitted}</option>
          </SelectField>
        )}
        {error && <p className="text-sm font-medium text-brand-700 sm:col-span-2" role="alert">{error}</p>}
      </form>
    </Dialog>
  );
}

export function StatusDialog({ application, target, onClose }: { application: LoanApplication | undefined; target: ApplicationStatus | undefined; onClose: () => void }) {
  const key = useKey();
  const toast = useToast();
  const [amount, setAmount] = useState<number | undefined>();
  const [rate, setRate] = useState<number | undefined>();
  const [rateType, setRateType] = useState<RateType>('flat');
  const [tenure, setTenure] = useState(108);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const open = !!application && !!target;

  useEffect(() => {
    if (!open) return;
    setAmount(application!.appliedAmountSen);
    setRate(undefined);
    setRateType('flat');
    setTenure(application!.tenureMonths);
    setNote('');
    setError(undefined);
  }, [open, application]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!application || !target) return;
    if (target === 'approved' && (!amount || !rate)) return setError('Masukkan jumlah dan kadar yang diluluskan');
    setSaving(true);
    try {
      await applicationRepo.changeStatus(key, application.id, {
        status: target, note,
        approved: target === 'approved' ? { amountSen: amount!, ratePct: rate!, rateType, tenureMonths: tenure } : undefined,
      });
      toast.success(`Status: ${APPLICATION_STATUS_LABELS[target]}`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} dismissable={!saving} title={target ? `Tukar status: ${APPLICATION_STATUS_LABELS[target]}` : ''}
      footer={<><Button variant="secondary" onClick={onClose}>Batal</Button><Button type="submit" form="status-form" loading={saving}>Sahkan</Button></>}>
      <form id="status-form" onSubmit={submit} className="space-y-4" noValidate>
        {target === 'approved' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <MoneyField label="Jumlah diluluskan (RM)" required value={amount} onChange={setAmount} />
            <PercentField label="Kadar diluluskan (%)" required value={rate} onChange={setRate} />
            <SelectField label="Kaedah" value={rateType} onChange={(e) => setRateType(e.target.value as RateType)}>
              <option value="flat">Flat (HP)</option><option value="reducing">Reducing</option>
            </SelectField>
            <SelectField label="Tempoh" value={tenure} onChange={(e) => setTenure(Number(e.target.value))}>
              {TENURE_OPTIONS.map((m) => <option key={m} value={m}>{m / 12} tahun</option>)}
            </SelectField>
          </div>
        )}
        <TextAreaField label="Catatan (pilihan)" value={note} onChange={(e) => setNote(e.target.value)}
          placeholder={target === 'rejected' ? 'cth: DSR tinggi, CCRIS' : target === 'pending_docs' ? 'cth: Perlu penyata bank 6 bulan' : ''} />
        {error && <p className="text-sm font-medium text-brand-700" role="alert">{error}</p>}
      </form>
    </Dialog>
  );
}
