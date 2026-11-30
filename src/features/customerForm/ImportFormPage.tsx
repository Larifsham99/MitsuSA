import { FileInput, UserCheck, UserPlus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { Customer } from '@/core/db/types';
import { formatMyKad, formatMyPhone } from '@/core/validation';
import { formatRM } from '@/core/money';
import { Button, Card, EmptyState, LinkButton, LoadingState, PageHeader, cn, useToast } from '@/components/ui';
import { decodeSubmission, type FormSubmission } from './formLink';
import { applySubmission, findMatch } from './importForm';

/** The SA opens the link from the customer's WhatsApp message: review, then save in one tap. */
export function ImportFormPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const parsed = useMemo((): { sub?: FormSubmission; error?: string } => {
    try { return { sub: decodeSubmission(params.get('d') ?? '') }; } catch (e) { return { error: e instanceof Error ? e.message : 'Pautan rosak' }; }
  }, [params]);
  const [match, setMatch] = useState<{ customer?: Customer; by?: 'ref' | 'phone' }>();
  const [mode, setMode] = useState<'update' | 'new'>('new');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!parsed.sub) return;
    findMatch(parsed.sub).then((m) => { setMatch(m); setMode(m.customer ? 'update' : 'new'); }, () => setMatch({}));
  }, [parsed.sub]);

  if (parsed.error) {
    return <Card><EmptyState icon={FileInput} title="Borang tidak dapat dibaca" description={parsed.error} action={<LinkButton to="/customers" variant="secondary">Ke senarai pelanggan</LinkButton>} /></Card>;
  }
  if (!match) return <LoadingState />;
  const s = parsed.sub!;
  const rows: [string, string | undefined][] = [
    ['Nama', `${s.salutation ? `${s.salutation} ` : ''}${s.name}`],
    ['Telefon', formatMyPhone(s.phone)],
    ['MyKad', s.icNumber && formatMyKad(s.icNumber)],
    ['E-mel', s.email],
    ['Pekerjaan', s.occupation],
    ['Majikan', s.employer],
    ['Pendapatan', s.monthlyIncomeSen !== undefined ? formatRM(s.monthlyIncomeSen) : undefined],
    ['Alamat', s.address],
    ['Model diminati', s.model],
    ['Catatan', s.notes],
  ];

  const save = async () => {
    setSaving(true);
    try {
      const id = await applySubmission(s, { updateId: mode === 'update' ? match.customer?.id : undefined });
      toast.success(mode === 'update' ? 'Maklumat pelanggan dikemas kini' : 'Pelanggan baharu disimpan');
      navigate(`/customers/${id}`, { replace: true });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Gagal menyimpan');
      setSaving(false);
    }
  };

  const option = (m: 'update' | 'new', title: string, desc: string, Icon: typeof UserPlus) => (
    <button type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)}
      className={cn('flex w-full items-start gap-3 rounded-xl p-3 text-left ring-1', mode === m ? 'bg-navy-50 ring-2 ring-navy-700' : 'ring-slate-200')}>
      <Icon className="mt-0.5 size-5 shrink-0 text-navy-700" />
      <span><b className="block text-sm text-navy-900">{title}</b><span className="text-xs text-slate-600">{desc}</span></span>
    </button>
  );

  return (
    <div className="space-y-4">
      <PageHeader title="Borang pelanggan diterima" subtitle="Semak, kemudian simpan" back="/customers" />
      <Card className="p-4">
        <dl className="divide-y divide-slate-100 text-sm" data-testid="form-summary">
          {rows.filter(([, val]) => val).map(([k, val]) => (
            <div key={k} className="flex justify-between gap-4 py-2"><dt className="text-slate-500">{k}</dt><dd className="text-right font-medium whitespace-pre-line">{val}</dd></div>
          ))}
        </dl>
      </Card>
      {match.customer && (
        <div role="radiogroup" aria-label="Simpan sebagai" className="space-y-2">
          {option('update', `Kemas kini ${match.customer.name}`, match.by === 'ref' ? 'Borang ini dihantar untuk pelanggan ini.' : 'No. telefon sama dengan pelanggan sedia ada.', UserCheck)}
          {option('new', 'Simpan sebagai pelanggan baharu', 'Rekod berasingan.', UserPlus)}
        </div>
      )}
      <Button size="lg" block loading={saving} onClick={save}>{mode === 'update' ? 'Kemas kini pelanggan' : 'Simpan pelanggan baharu'}</Button>
      <p className="text-center text-xs text-slate-500">Maklumat yang tidak diisi dalam borang tidak akan memadam maklumat sedia ada.</p>
    </div>
  );
}
