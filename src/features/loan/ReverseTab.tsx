import { useMemo, useState } from 'react';
import { formatPct, reverseCalculate, type LoanOptions, type RateType } from '@/core/finance/loan';
import { formatRM, type Sen } from '@/core/money';
import { Button, Card, MoneyField, PercentField, SelectField } from '@/components/ui';
import { RATE_TYPE_LABELS } from '@/features/banks/labels';
import { Segmented, TENURE_OPTIONS } from './LoanInputs';
import type { LoanFormState } from './loanForm';

/** Budget → maximum loan & required deposit. Shares rate/tenure/price with the calculator. */
export function ReverseTab({ state: s, update, opts, onUse }: { state: LoanFormState; update: (p: Partial<LoanFormState>) => void; opts: LoanOptions; onUse: () => void }) {
  const [budget, setBudget] = useState<Sen | undefined>();
  const net = s.priceSen !== undefined ? s.priceSen - (s.discountSen ?? 0) : undefined;

  const res = useMemo(() => {
    if (!budget || s.ratePct === undefined) return undefined;
    try {
      return { ok: reverseCalculate({ targetMonthlySen: budget, ratePct: s.ratePct, rateType: s.rateType, tenureMonths: s.tenureMonths, netPriceSen: net }, opts) };
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Ralat' };
    }
  }, [budget, s.ratePct, s.rateType, s.tenureMonths, net, opts]);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card className="space-y-4 p-4 sm:p-5">
        <MoneyField label="Bajet ansuran bulanan (RM)" name="budget" required value={budget} onChange={setBudget} />
        <MoneyField label="Harga OTR (pilihan, RM)" value={s.priceSen} onChange={(v) => update({ priceSen: v })} hint="Untuk kira deposit yang diperlukan" />
        <MoneyField label="Diskaun (RM)" value={s.discountSen} onChange={(v) => update({ discountSen: v })} />
        <SelectField label="Tempoh" value={s.tenureMonths} onChange={(e) => update({ tenureMonths: Number(e.target.value) })}>
          {TENURE_OPTIONS.map((m) => <option key={m} value={m}>{m / 12} tahun ({m} bulan)</option>)}
        </SelectField>
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium text-slate-700">Kaedah faedah</span>
          <Segmented<RateType> label="Kaedah faedah" value={s.rateType} onChange={(rateType) => update({ rateType })} options={[{ value: 'flat', label: RATE_TYPE_LABELS.flat }, { value: 'reducing', label: 'Reducing' }]} />
        </div>
        <PercentField label="Kadar (% setahun)" required value={s.ratePct} onChange={(v) => update({ ratePct: v, bankRateId: '' })} />
      </Card>

      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-navy-900 to-navy-700 p-5 text-white">
          <p className="text-xs font-medium tracking-wide text-white/70 uppercase">Pinjaman maksimum</p>
          <p className="mt-1 text-3xl font-bold tracking-tight" data-testid="max-loan">{res?.ok ? formatRM(res.ok.maxLoanSen) : '—'}</p>
          {res?.ok && <p className="mt-1 text-xs text-white/70">Ansuran sebenar {formatRM(res.ok.monthlySen)} / bulan</p>}
        </div>
        <div className="space-y-2 p-4 text-sm">
          {!budget || s.ratePct === undefined ? (
            <p className="text-slate-500">Masukkan bajet ansuran dan kadar untuk mengira.</p>
          ) : res?.error ? (
            <p className="text-brand-700" role="alert">{res.error}</p>
          ) : res?.ok?.requiredDownpaymentSen !== undefined ? (
            <>
              <div className="flex justify-between"><span className="text-slate-500">Harga selepas diskaun</span><span className="font-medium">{formatRM(net!)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Deposit diperlukan</span><span className="font-bold text-navy-900" data-testid="required-dp">{formatRM(res.ok.requiredDownpaymentSen)} ({formatPct(res.ok.requiredDownpaymentPct!, 1)})</span></div>
              <Button
                className="mt-3"
                variant="navy"
                block
                onClick={() => {
                  update({ dpMode: 'amount', dpSen: res.ok!.requiredDownpaymentSen });
                  onUse();
                }}
              >
                Guna dalam kalkulator
              </Button>
            </>
          ) : (
            <p className="text-slate-500">Masukkan harga untuk melihat deposit yang diperlukan.</p>
          )}
        </div>
      </Card>
    </div>
  );
}
