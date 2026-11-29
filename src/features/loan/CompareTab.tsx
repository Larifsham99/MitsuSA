import { Building2, Crown } from 'lucide-react';
import { useMemo } from 'react';
import { formatPct, type LoanOptions } from '@/core/finance/loan';
import { formatRM } from '@/core/money';
import { Badge, Button, Card, EmptyState, LinkButton, LoadingState, cn } from '@/components/ui';
import { compareBanks } from '@/features/banks/compare';
import { useBanks } from '@/features/banks/hooks';
import type { Catalog } from '@/features/vehicles/hooks';
import { LoanInputs } from './LoanInputs';
import { downpaymentSen, toLoanInput, type LoanFormState } from './loanForm';

export function CompareTab({ state: s, update, catalog, opts, onUse }: { state: LoanFormState; update: (p: Partial<LoanFormState>) => void; catalog: Catalog | undefined; opts: LoanOptions; onUse: () => void }) {
  const banks = useBanks();
  const { errors } = toLoanInput({ ...s, ratePct: s.ratePct ?? 1 }); // rate not needed here
  const dp = downpaymentSen(s);
  const ready = s.priceSen !== undefined && dp !== undefined && !errors.priceSen && !errors.downpaymentSen && !errors.discountSen;

  const rows = useMemo(() => {
    if (!banks || !ready) return [];
    return compareBanks({ priceSen: s.priceSen!, discountSen: s.discountSen ?? 0, downpaymentSen: dp!, tenureMonths: s.tenureMonths, condition: s.condition }, banks.banks, banks.rates, opts);
  }, [banks, ready, s.priceSen, s.discountSen, dp, s.tenureMonths, s.condition, opts]);

  const best = rows.find((r) => r.issues.length === 0 && r.result);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <LoanInputs state={s} update={update} catalog={catalog} errors={ready ? {} : errors} showRate={false} showCondition />
      <div>
        {!banks ? (
          <LoadingState />
        ) : banks.banks.length === 0 || banks.rates.length === 0 ? (
          <Card>
            <EmptyState icon={Building2} title="Belum ada kadar bank" description="Tambah bank dan kadar faedah semasa untuk membandingkan." action={<LinkButton to="/banks">Urus bank & kadar</LinkButton>} />
          </Card>
        ) : !ready ? (
          <Card className="p-6 text-center text-sm text-slate-500">Masukkan harga dan deposit untuk membandingkan bank.</Card>
        ) : rows.length === 0 ? (
          <Card><EmptyState icon={Building2} title="Tiada kadar sepadan" description="Tiada kadar bank untuk tempoh dan keadaan kenderaan ini." action={<LinkButton to="/banks" variant="secondary">Urus bank & kadar</LinkButton>} /></Card>
        ) : (
          <div className="space-y-2" data-testid="compare-list">
            {rows.map((row) => {
              const eligible = row.issues.length === 0 && !!row.result;
              const isBest = row === best;
              return (
                <Card key={row.rate.id} className={cn('p-4', !eligible && 'opacity-60', isBest && 'ring-2 ring-brand-600')}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-semibold text-navy-900">{row.bank.name}</p>
                        {isBest && <Badge tone="red"><Crown className="mr-1 size-3" />Terbaik</Badge>}
                      </div>
                      <p className="text-xs text-slate-500">{row.rate.label} · {formatPct(row.rate.ratePct)} {row.rate.rateType === 'flat' ? 'flat' : 'reducing'}{row.result && ` · EIR ${formatPct(row.result.eirPct)}`}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold text-navy-900">{row.result ? formatRM(row.result.monthlySen) : '—'}</p>
                      <p className="text-[11px] text-slate-500">sebulan</p>
                    </div>
                  </div>
                  {row.result && (
                    <p className="mt-2 text-xs text-slate-500">
                      Faedah {formatRM(row.result.totalInterestSen)} · Jumlah {formatRM(row.result.totalPayableSen)}
                      {best?.result && !isBest && eligible && <> · <span className="text-brand-700">+{formatRM(row.result.monthlySen - best.result.monthlySen)}/bln</span></>}
                    </p>
                  )}
                  {row.issues.map((i) => <p key={i} className="mt-1 text-xs font-medium text-amber-700">⚠ {i}</p>)}
                  {eligible && (
                    <Button size="sm" variant="secondary" className="mt-3" onClick={() => { update({ ratePct: row.rate.ratePct, rateType: row.rate.rateType, bankRateId: row.rate.id }); onUse(); }}>
                      Guna kadar ini
                    </Button>
                  )}
                </Card>
              );
            })}
            <p className="pt-1 text-center text-xs text-slate-500"><LinkButton to="/banks" variant="ghost" size="sm">Urus bank & kadar</LinkButton></p>
          </div>
        )}
      </div>
    </div>
  );
}
