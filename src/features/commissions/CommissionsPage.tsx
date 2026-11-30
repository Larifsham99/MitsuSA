import { useLiveQuery } from 'dexie-react-hooks';
import { Eye, EyeOff, Pencil, Trash2, Wallet } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { db, periodOf } from '@/core/db/db';
import type { Commission } from '@/core/db/types';
import { formatDate } from '@/core/format';
import { formatRM } from '@/core/money';
import { Button, Card, Dialog, EmptyState, LinkButton, ListSkeleton, MoneyField, PageHeader, cn, useConfirm, useToast } from '@/components/ui';
import { interestLabel } from '@/features/customers/components';
import { useCustomers } from '@/features/customers/hooks';
import { useSettings } from '@/features/settings/useSettings';
import { useCatalog } from '@/features/vehicles/hooks';
import { commissionRepo, commissionTotals } from './commissionRepo';

function AmountDialog({ row, onClose }: { row: Commission | undefined; onClose: () => void }) {
  const toast = useToast();
  const [amount, setAmount] = useState<number | undefined>();
  const [lastId, setLastId] = useState<string>();
  if (row && row.id !== lastId) { setLastId(row.id); setAmount(row.amountSen); }
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!row || amount === undefined) return;
    try { await commissionRepo.setAmount(row.id, amount); toast.success('Komisen dikemas kini'); onClose(); }
    catch (err) { toast.error(err instanceof Error ? err.message : 'Gagal'); }
  };
  return (
    <Dialog open={!!row} onClose={onClose} size="sm" title="Jumlah komisen"
      footer={<><Button variant="secondary" onClick={onClose}>Batal</Button><Button type="submit" form="com-form">Simpan</Button></>}>
      <form id="com-form" onSubmit={submit} noValidate><MoneyField label="Komisen (RM)" value={amount} onChange={setAmount} /></form>
    </Dialog>
  );
}

/** Optimistic checkbox: reflects the click instantly while the change round-trips through IndexedDB. */
function ReceivedToggle({ row, name }: { row: Commission; name: string }) {
  const toast = useToast();
  const [checked, setChecked] = useState(row.status === 'received');
  useEffect(() => setChecked(row.status === 'received'), [row.status]);
  return (
    <input type="checkbox" className="size-5 accent-emerald-600" aria-label={`Diterima: ${name}`} checked={checked}
      onChange={(e) => {
        const v = e.target.checked;
        setChecked(v);
        commissionRepo.markReceived(row.id, v).catch(() => { setChecked(!v); toast.error('Gagal menyimpan'); });
      }} />
  );
}

export const MASK = 'RM ••••';

export function CommissionsPage() {
  // Like a banking app: amounts start hidden on every visit; tap the eye to reveal.
  const [show, setShow] = useState(false);
  const money = (sen: number, opts?: { decimals?: boolean }) => (show ? formatRM(sen, opts) : MASK);
  const rows = useLiveQuery(() => db.commissions.toArray(), []);
  const { data: customers } = useCustomers();
  const catalog = useCatalog();
  const settings = useSettings();
  const confirm = useConfirm();
  const [period, setPeriod] = useState(periodOf(Date.now()));
  const [editing, setEditing] = useState<Commission>();
  const byId = useMemo(() => new Map((customers ?? []).map((c) => [c.id, c])), [customers]);

  const list = useMemo(() => (rows ?? []).filter((r) => period === 'all' || r.period === period).sort((a, b) => b.createdAt - a.createdAt), [rows, period]);
  const totals = commissionTotals(list);
  const pendingAll = commissionTotals((rows ?? []).filter((r) => r.status === 'expected'));
  const periods = useMemo(() => [...new Set([periodOf(Date.now()), ...(rows ?? []).map((r) => r.period)])].sort().reverse(), [rows]);
  const label = (p: string) => new Date(Number(p.slice(0, 4)), Number(p.slice(5)) - 1, 1).toLocaleDateString('ms-MY', { month: 'long', year: 'numeric' });

  return (
    <div className="space-y-4">
      <PageHeader title="Komisen" subtitle="Direkod automatik bila pelanggan Diserahkan"
        actions={
          <Button variant="secondary" size="icon" onClick={() => setShow((v) => !v)} aria-pressed={show} data-testid="toggle-amounts"
            aria-label={show ? 'Sembunyikan jumlah' : 'Tunjukkan jumlah'}>
            {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
          </Button>
        } />
      {settings.commission.defaultAmountSen === 0 && (
        <Card className="flex items-center gap-3 p-4 text-sm">
          <p className="flex-1 text-slate-600">Komisen lalai per unit belum ditetapkan.</p>
          <LinkButton to="/settings" size="sm" variant="secondary">Tetapan</LinkButton>
        </Card>
      )}
      <div className="flex items-center gap-2">
        <select aria-label="Bulan" value={period} onChange={(e) => setPeriod(e.target.value)} className="h-10 rounded-xl border-0 bg-white px-3 text-sm font-medium ring-1 ring-slate-200">
          {periods.map((p) => <option key={p} value={p}>{label(p)}</option>)}
          <option value="all">Semua bulan</option>
        </select>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {[
          { l: 'Unit', v: String(totals.units) },
          { l: 'Diterima', v: money(totals.receivedSen, { decimals: false }) },
          { l: 'Belum terima', v: money(totals.pendingSen, { decimals: false }) },
        ].map((k) => (
          <Card key={k.l} className="p-3"><p className="text-lg font-bold text-navy-900" data-testid={`com-${k.l}`}>{k.v}</p><p className="text-xs text-slate-500">{k.l}</p></Card>
        ))}
      </div>
      {pendingAll.pendingSen > 0 && period !== 'all' && (
        <p className="text-xs text-slate-500">Jumlah belum terima (semua bulan): <b className="text-brand-700">{money(pendingAll.pendingSen)}</b></p>
      )}
      {!rows ? <ListSkeleton /> : list.length === 0 ? (
        <Card><EmptyState icon={Wallet} title="Tiada komisen untuk tempoh ini" description="Tandakan pelanggan sebagai Diserahkan untuk merekod komisen." /></Card>
      ) : (
        <Card className="divide-y divide-slate-100 overflow-hidden">
          {list.map((r) => {
            const c = byId.get(r.customerId);
            return (
              <div key={r.id} className="flex items-center gap-3 px-4 py-3" data-testid="commission-row">
                <ReceivedToggle row={r} name={c?.name ?? ''} />
                <div className="min-w-0 flex-1">
                  {c ? <Link to={`/customers/${c.id}`} className="font-semibold text-navy-900 hover:underline">{c.name}</Link> : <span className="text-slate-400">Pelanggan</span>}
                  <p className="text-xs text-slate-500">{(c && interestLabel(c, catalog)) || '—'} · {r.status === 'received' && r.receivedAt ? `diterima ${formatDate(r.receivedAt, 'short')}` : label(r.period)}</p>
                </div>
                <button type="button" onClick={() => setEditing(r)} className={cn('flex items-center gap-1 text-sm font-semibold', r.status === 'received' ? 'text-emerald-700' : 'text-navy-900')} aria-label={`Ubah jumlah ${c?.name ?? ''}`}>
                  {money(r.amountSen)} <Pencil className="size-3.5 text-slate-400" />
                </button>
                <button type="button" aria-label="Padam komisen" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-700"
                  onClick={async () => { if (await confirm({ title: 'Padam rekod komisen?', message: c?.name ?? '', confirmLabel: 'Padam', tone: 'danger' })) await commissionRepo.remove(r.id); }}>
                  <Trash2 className="size-4" />
                </button>
              </div>
            );
          })}
        </Card>
      )}
      <AmountDialog row={editing} onClose={() => setEditing(undefined)} />
    </div>
  );
}
