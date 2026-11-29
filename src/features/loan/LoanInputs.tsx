import { useMemo } from 'react';
import { PRICE_REGIONS, VEHICLE_CONDITIONS, type PriceRegion, type VehicleCondition } from '@/core/db/types';
import { MAX_TENURE_MONTHS, formatPct, type LoanInputErrors, type RateType } from '@/core/finance/loan';
import { formatRM } from '@/core/money';
import { Card, MoneyField, PercentField, SelectField, cn } from '@/components/ui';
import { CONDITION_LABELS, RATE_TYPE_LABELS } from '@/features/banks/labels';
import { useBanks } from '@/features/banks/hooks';
import type { Catalog } from '@/features/vehicles/hooks';
import { REGION_LABELS } from '@/features/vehicles/vehicleLabels';
import { currentPrice } from '@/features/vehicles/vehicleRepo';
import { downpaymentSen, type LoanFormState } from './loanForm';

export const TENURE_OPTIONS = Array.from({ length: MAX_TENURE_MONTHS / 12 }, (_, i) => (i + 1) * 12);

interface Props {
  state: LoanFormState;
  update: (patch: Partial<LoanFormState>) => void;
  catalog: Catalog | undefined;
  errors: LoanInputErrors;
  showRate?: boolean;
  showDownpayment?: boolean;
  showCondition?: boolean;
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-xl bg-slate-100 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn('rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors', value === o.value ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-500')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function LoanInputs({ state: s, update, catalog, errors, showRate = true, showDownpayment = true, showCondition = false }: Props) {
  const banks = useBanks();
  const variants = useMemo(() => (catalog && s.modelId ? catalog.variants.filter((v) => v.modelId === s.modelId) : []), [catalog, s.modelId]);

  const priceFor = (variantId: string, region: PriceRegion) =>
    catalog ? currentPrice(catalog.pricesByVariant.get(variantId) ?? [], region)?.otrPriceSen : undefined;

  const pickVariant = (variantId: string, region = s.region) => {
    const p = variantId ? priceFor(variantId, region) : undefined;
    update({ variantId, region, ...(p !== undefined ? { priceSen: p } : {}) });
  };

  const bankRateOptions = useMemo(() => {
    if (!banks) return [];
    const now = Date.now();
    return banks.rates
      .filter((r) => r.active && r.effectiveFrom <= now && banks.bankById.get(r.bankId)?.active && s.tenureMonths >= r.tenureMinMonths && s.tenureMonths <= r.tenureMaxMonths && (r.condition === 'any' || r.condition === s.condition))
      .map((r) => ({ r, bank: banks.bankById.get(r.bankId)! }));
  }, [banks, s.tenureMonths, s.condition]);

  const dp = downpaymentSen(s);
  const net = s.priceSen !== undefined ? s.priceSen - (s.discountSen ?? 0) : undefined;

  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SelectField label="Model" value={s.modelId} onChange={(e) => update({ modelId: e.target.value, variantId: '' })}>
          <option value="">— Manual —</option>
          {catalog?.models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </SelectField>
        <SelectField label="Varian" value={s.variantId} disabled={!s.modelId} onChange={(e) => pickVariant(e.target.value)}>
          <option value="">— Pilih varian —</option>
          {variants.map((v) => {
            const p = priceFor(v.id, s.region);
            return <option key={v.id} value={v.id}>{v.name}{p !== undefined ? ` · ${formatRM(p, { decimals: false })}` : ''}</option>;
          })}
        </SelectField>
        <SelectField label="Wilayah" value={s.region} onChange={(e) => (s.variantId ? pickVariant(s.variantId, e.target.value as PriceRegion) : update({ region: e.target.value as PriceRegion }))}>
          {PRICE_REGIONS.map((r) => <option key={r} value={r}>{REGION_LABELS[r]}</option>)}
        </SelectField>
      </div>
      {s.variantId && priceFor(s.variantId, s.region) === undefined && (
        <p className="text-xs text-amber-700">Varian ini belum ada harga untuk {REGION_LABELS[s.region]}. Masukkan harga secara manual.</p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <MoneyField label="Harga OTR (RM)" name="price" required value={s.priceSen} onChange={(v) => update({ priceSen: v })} error={errors.priceSen} />
        <MoneyField label="Diskaun / rebat (RM)" name="discount" value={s.discountSen} onChange={(v) => update({ discountSen: v })} error={errors.discountSen} />
      </div>

      {showDownpayment && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-slate-700">Deposit</span>
            <Segmented
              label="Jenis deposit"
              value={s.dpMode}
              onChange={(m) => update(m === 'amount' ? { dpMode: m, dpSen: dp } : { dpMode: m, dpPct: net && dp !== undefined ? Math.round((dp / net) * 10000) / 100 : s.dpPct })}
              options={[{ value: 'pct', label: '%' }, { value: 'amount', label: 'RM' }]}
            />
          </div>
          {s.dpMode === 'pct' ? (
            <PercentField label="Deposit (%)" name="dpPct" value={s.dpPct} onChange={(v) => update({ dpPct: v })} error={errors.downpaymentSen} hint={dp !== undefined ? `= ${formatRM(dp)}` : undefined} />
          ) : (
            <MoneyField label="Deposit (RM)" name="dpSen" value={s.dpSen} onChange={(v) => update({ dpSen: v })} error={errors.downpaymentSen} hint={net && dp !== undefined ? `= ${formatPct((dp / net) * 100, 1)} daripada harga` : undefined} />
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SelectField label="Tempoh" name="tenure" value={s.tenureMonths} onChange={(e) => update({ tenureMonths: Number(e.target.value) })} error={errors.tenureMonths}>
          {TENURE_OPTIONS.map((m) => <option key={m} value={m}>{m / 12} tahun ({m} bulan)</option>)}
        </SelectField>
        {showCondition && (
          <SelectField label="Keadaan kenderaan" value={s.condition} onChange={(e) => update({ condition: e.target.value as VehicleCondition })}>
            {VEHICLE_CONDITIONS.map((c) => <option key={c} value={c}>{CONDITION_LABELS[c]}</option>)}
          </SelectField>
        )}
      </div>

      {showRate && (
        <div className="space-y-3 border-t border-slate-100 pt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-slate-700">Kaedah faedah</span>
            <Segmented<RateType>
              label="Kaedah faedah"
              value={s.rateType}
              onChange={(rateType) => update({ rateType, bankRateId: '' })}
              options={[{ value: 'flat', label: RATE_TYPE_LABELS.flat }, { value: 'reducing', label: 'Reducing' }]}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <PercentField label={`Kadar ${s.rateType === 'flat' ? 'flat' : 'reducing'} (% setahun)`} name="rate" required value={s.ratePct} onChange={(v) => update({ ratePct: v, bankRateId: '' })} error={errors.ratePct} />
            {bankRateOptions.length > 0 && (
              <SelectField
                label="Atau pilih kadar bank"
                value={s.bankRateId}
                onChange={(e) => {
                  const opt = bankRateOptions.find((o) => o.r.id === e.target.value);
                  if (opt) update({ ratePct: opt.r.ratePct, rateType: opt.r.rateType, bankRateId: opt.r.id });
                }}
              >
                <option value="">— Pilih —</option>
                {bankRateOptions.map(({ r, bank }) => (
                  <option key={r.id} value={r.id}>{bank.name} · {r.label} · {formatPct(r.ratePct)} {r.rateType === 'flat' ? 'flat' : 'reducing'}</option>
                ))}
              </SelectField>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
