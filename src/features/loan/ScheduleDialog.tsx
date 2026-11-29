import { useMemo, useState } from 'react';
import { amortizationSchedule, earlySettlement, type LoanInput, type LoanOptions } from '@/core/finance/loan';
import { formatRM } from '@/core/money';
import { Button, Dialog, SelectField } from '@/components/ui';
import { Segmented } from './LoanInputs';

export function ScheduleDialog({ open, onClose, input, opts }: { open: boolean; onClose: () => void; input: LoanInput; opts: LoanOptions }) {
  const [view, setView] = useState<'year' | 'month'>('year');
  const [paid, setPaid] = useState(12);
  const rows = useMemo(() => (open ? amortizationSchedule(input, opts) : []), [open, input, opts]);
  const years = useMemo(() => {
    const out: { year: number; payment: number; interest: number; principal: number; balance: number }[] = [];
    rows.forEach((r) => {
      const y = Math.ceil(r.month / 12);
      const cur = out[y - 1] ?? (out[y - 1] = { year: y, payment: 0, interest: 0, principal: 0, balance: 0 });
      cur.payment += r.paymentSen;
      cur.interest += r.interestSen;
      cur.principal += r.principalSen;
      cur.balance = r.balanceSen;
    });
    return out;
  }, [rows]);
  const paidSafe = Math.min(paid, input.tenureMonths - 1);
  const settle = useMemo(() => (open ? earlySettlement(input, paidSafe, opts) : undefined), [open, input, paidSafe, opts]);

  const th = 'px-2 py-2 text-right font-medium';
  const td = 'px-2 py-1.5 text-right tabular-nums';

  return (
    <Dialog open={open} onClose={onClose} size="lg" title="Jadual bayaran" footer={<Button variant="secondary" onClick={onClose}>Tutup</Button>}>
      <div className="space-y-4">
        <p className="text-xs text-slate-500">
          {input.rateType === 'flat'
            ? 'Faedah flat diagihkan mengikut kaedah Rule of 78 (lebih tinggi pada awal tempoh), seperti amalan sewa beli.'
            : 'Faedah dikira atas baki pinjaman setiap bulan (reducing balance).'}
        </p>
        <Segmented label="Paparan" value={view} onChange={setView} options={[{ value: 'year', label: 'Tahunan' }, { value: 'month', label: 'Bulanan' }]} />
        <div className="max-h-80 overflow-auto rounded-xl ring-1 ring-slate-200">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-slate-50 text-slate-500">
              <tr>
                <th className="px-2 py-2 text-left font-medium">{view === 'year' ? 'Tahun' : 'Bulan'}</th>
                <th className={th}>Bayaran</th><th className={th}>Faedah</th><th className={th}>Prinsipal</th><th className={th}>Baki</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {view === 'year'
                ? years.map((y) => (
                    <tr key={y.year}><td className="px-2 py-1.5">{y.year}</td><td className={td}>{formatRM(y.payment)}</td><td className={td}>{formatRM(y.interest)}</td><td className={td}>{formatRM(y.principal)}</td><td className={td}>{formatRM(y.balance)}</td></tr>
                  ))
                : rows.map((r) => (
                    <tr key={r.month}><td className="px-2 py-1.5">{r.month}</td><td className={td}>{formatRM(r.paymentSen)}</td><td className={td}>{formatRM(r.interestSen)}</td><td className={td}>{formatRM(r.principalSen)}</td><td className={td}>{formatRM(r.balanceSen)}</td></tr>
                  ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-xl bg-slate-50 p-4">
          <h3 className="mb-3 text-sm font-semibold text-navy-900">Anggaran penyelesaian awal</h3>
          <div className="max-w-xs">
            <SelectField label="Selepas bayar" value={paidSafe} onChange={(e) => setPaid(Number(e.target.value))}>
              {Array.from({ length: input.tenureMonths }, (_, i) => i).map((m) => <option key={m} value={m}>{m} bulan</option>)}
            </SelectField>
          </div>
          {settle && (
            <dl className="mt-3 space-y-1 text-sm">
              <div className="flex justify-between"><dt className="text-slate-500">Baki ansuran ({settle.remainingMonths} bulan)</dt><dd>{formatRM(settle.remainingInstalmentsSen)}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Rebat faedah</dt><dd>-{formatRM(settle.rebateSen)}</dd></div>
              <div className="flex justify-between font-semibold text-navy-900"><dt>Anggaran jumlah penyelesaian</dt><dd data-testid="settlement">{formatRM(settle.settlementSen)}</dd></div>
            </dl>
          )}
          <p className="mt-2 text-[11px] text-slate-500">Anggaran sahaja. Penyata penyelesaian rasmi bank adalah muktamad (mungkin ada caj tambahan).</p>
        </div>
      </div>
    </Dialog>
  );
}
