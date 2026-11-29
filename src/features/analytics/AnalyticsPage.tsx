import { useLiveQuery } from 'dexie-react-hooks';
import { BarChart3 } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { db } from '@/core/db/db';
import { formatPct } from '@/core/finance/loan';
import { Card, CardHeader, EmptyState, LoadingState, PageHeader } from '@/components/ui';
import { computeAnalytics } from './analytics';
import { ColumnChart, RankedBars, ViewToggle, type ColumnDatum } from './charts';

const monthShort = (p: string) => new Date(Number(p.slice(0, 4)), Number(p.slice(5)) - 1, 1).toLocaleDateString('ms-MY', { month: 'short' });
const monthLong = (p: string) => new Date(Number(p.slice(0, 4)), Number(p.slice(5)) - 1, 1).toLocaleDateString('ms-MY', { month: 'long', year: 'numeric' });
const pct = (v: number | null) => (v === null ? '—' : formatPct(v * 100, 0));

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card className="p-4">
      <p className="text-2xl font-bold tracking-tight text-navy-900" data-testid={`kpi-${label}`}>{value}</p>
      <p className="text-xs font-medium text-slate-500">{label}</p>
      {hint && <p className="mt-0.5 text-[11px] text-slate-400">{hint}</p>}
    </Card>
  );
}

function ChartCard({ title, subtitle, data, unit }: { title: string; subtitle?: string; data: ColumnDatum[]; unit: string }) {
  const [table, setTable] = useState(false);
  return (
    <Card>
      <CardHeader title={title} subtitle={subtitle} action={<ViewToggle table={table} onChange={setTable} />} />
      <div className="px-4 pb-4">
        {table ? (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-slate-500"><th className="py-1 font-medium">Bulan</th><th className="py-1 text-right font-medium">{unit}</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{data.map((d) => <tr key={d.key}><td className="py-1.5">{d.fullLabel}</td><td className="py-1.5 text-right font-semibold tabular-nums">{d.value}</td></tr>)}</tbody>
          </table>
        ) : <ColumnChart data={data} unit={unit} ariaLabel={title} />}
      </div>
    </Card>
  );
}

function TableCard({ title, subtitle, head, children }: { title: string; subtitle?: string; head: string[]; children: ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} subtitle={subtitle} />
      <div className="overflow-x-auto px-4 pb-4">
        <table className="w-full text-sm">
          <thead><tr className="text-xs text-slate-500">{head.map((h, i) => <th key={h} className={`py-1 font-medium ${i ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">{children}</tbody>
        </table>
      </div>
    </Card>
  );
}

export function AnalyticsPage() {
  const data = useLiveQuery(async () => {
    const [customers, apps, models] = await Promise.all([db.customers.toArray(), db.loanApplications.toArray(), db.vehicleModels.toArray()]);
    return { customers, apps, models };
  }, []);
  const a = useMemo(() => data && computeAnalytics(data.customers, data.apps, new Map(data.models.map((m) => [m.id, m.name]))), [data]);

  if (!a) return <LoadingState />;
  const totalApproved = a.byBank.reduce((s, b) => s + b.approved, 0);
  const totalDecided = a.byBank.reduce((s, b) => s + b.approved + b.rejected, 0);
  const toCols = (key: 'leads' | 'sold'): ColumnDatum[] => a.months.map((m) => ({ key: m.period, label: monthShort(m.period), fullLabel: monthLong(m.period), value: m[key] }));

  return (
    <div className="space-y-4">
      <PageHeader title="Analitik" subtitle="12 bulan terakhir" />
      {a.totals.leads === 0 && a.totals.sold === 0 ? (
        <Card><EmptyState icon={BarChart3} title="Belum cukup data" description="Analitik akan muncul selepas anda merekod pelanggan dan jualan." /></Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Lead baharu" value={String(a.totals.leads)} />
            <Kpi label="Unit dijual" value={String(a.totals.sold)} />
            <Kpi label="Kadar penutupan" value={pct(a.totals.closeRate)} hint="Dijual ÷ (dijual + tidak jadi)" />
            <Kpi label="Kadar lulus loan" value={pct(totalDecided ? totalApproved / totalDecided : null)} hint={`${totalApproved}/${totalDecided} keputusan`} />
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ChartCard title="Unit dijual sebulan" subtitle="Ikut bulan penyerahan" data={toCols('sold')} unit="unit" />
            <ChartCard title="Lead baharu sebulan" data={toCols('leads')} unit="lead" />
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="Jualan ikut model" />
              <div className="px-4 pb-4">
                {a.byModel.length ? <RankedBars rows={a.byModel.map((m) => ({ key: m.key, label: m.label, value: m.count }))} unit="unit" />
                  : <p className="text-sm text-slate-500">Tiada jualan dalam tempoh ini.</p>}
              </div>
            </Card>
            <TableCard title="Prestasi sumber lead" subtitle="Lead yang masuk dalam 12 bulan" head={['Sumber', 'Lead', 'Jual', 'Kadar']}>
              {a.bySource.map((s) => (
                <tr key={s.source} data-testid="source-row"><td className="py-1.5">{s.source}</td><td className="py-1.5 text-right tabular-nums">{s.leads}</td>
                  <td className="py-1.5 text-right tabular-nums">{s.sold}</td><td className="py-1.5 text-right font-semibold tabular-nums">{pct(s.conversion)}</td></tr>
              ))}
            </TableCard>
          </div>
          {a.byBank.length > 0 && (
            <TableCard title="Permohonan loan ikut bank" head={['Bank', 'Hantar', 'Lulus', 'Tolak', 'Kadar lulus', 'Purata hari']}>
              {a.byBank.map((b) => (
                <tr key={b.bank} data-testid="bank-row"><td className="py-1.5">{b.bank}</td><td className="py-1.5 text-right tabular-nums">{b.submitted}</td>
                  <td className="py-1.5 text-right tabular-nums">{b.approved}</td><td className="py-1.5 text-right tabular-nums">{b.rejected}</td>
                  <td className="py-1.5 text-right font-semibold tabular-nums">{pct(b.approvalRate)}</td>
                  <td className="py-1.5 text-right tabular-nums">{b.avgDays === null ? '—' : b.avgDays.toFixed(1)}</td></tr>
              ))}
            </TableCard>
          )}
        </>
      )}
    </div>
  );
}
