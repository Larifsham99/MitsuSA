import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ID } from '@/core/db/types';
import type { LoanInput, LoanOptions } from '@/core/finance/loan';
import { Button, Dialog, SelectField, TextField, useToast } from '@/components/ui';
import { useCustomers } from '@/features/customers/hooks';
import { scenarioRepo } from './scenarioRepo';

interface Props {
  open: boolean;
  onClose: () => void;
  input: LoanInput;
  opts: LoanOptions;
  defaultCustomerId: string;
  defaultLabel: string;
  modelId?: ID;
  variantId?: ID;
  bankId?: ID;
}

export function SaveScenarioDialog({ open, onClose, input, opts, defaultCustomerId, defaultLabel, modelId, variantId, bankId }: Props) {
  const { data: customers } = useCustomers();
  const toast = useToast();
  const navigate = useNavigate();
  const [customerId, setCustomerId] = useState(defaultCustomerId);
  const [label, setLabel] = useState(defaultLabel);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) { setCustomerId(defaultCustomerId); setLabel(defaultLabel); setError(undefined); }
  }, [open, defaultCustomerId, defaultLabel]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!customerId) return setError('Pilih pelanggan');
    setSaving(true);
    try {
      await scenarioRepo.save({ customerId, label, input, modelId: modelId || undefined, variantId: variantId || undefined, bankId: bankId || undefined }, opts);
      toast.show({ kind: 'success', message: 'Senario disimpan', action: { label: 'Lihat', onClick: () => navigate(`/customers/${customerId}`) } });
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} dismissable={!saving} title="Simpan senario ke pelanggan" size="sm"
      footer={<><Button variant="secondary" onClick={onClose}>Batal</Button><Button type="submit" form="scn-form" loading={saving}>Simpan</Button></>}>
      <form id="scn-form" onSubmit={submit} className="space-y-4" noValidate>
        <SelectField label="Pelanggan" value={customerId} onChange={(e) => { setCustomerId(e.target.value); setError(undefined); }} error={error}
          hint={customers && customers.length === 0 ? 'Tiada pelanggan – tambah di modul Pelanggan dahulu' : undefined}>
          <option value="">— Pilih pelanggan —</option>
          {customers?.slice().sort((a, b) => a.name.localeCompare(b.name, 'ms')).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </SelectField>
        <TextField label="Label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="cth: Triton 9 thn deposit 10%" />
        <p className="text-xs text-slate-500">Angka disimpan sebagai snapshot – perubahan kadar kemudian tidak akan mengubah senario ini.</p>
      </form>
    </Dialog>
  );
}
