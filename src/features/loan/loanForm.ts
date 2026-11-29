import type { LoanScenario, PriceRegion, VehicleCondition } from '@/core/db/types';
import { validateLoanInput, type LoanInput, type LoanInputErrors, type RateType } from '@/core/finance/loan';
import type { Sen } from '@/core/money';

export interface LoanFormState {
  customerId: string;
  modelId: string;
  variantId: string;
  region: PriceRegion;
  condition: VehicleCondition;
  priceSen: Sen | undefined;
  discountSen: Sen | undefined;
  dpMode: 'amount' | 'pct';
  dpSen: Sen | undefined;
  dpPct: number | undefined;
  rateType: RateType;
  ratePct: number | undefined;
  tenureMonths: number;
  bankRateId: string;
}

export function initialLoanForm(d: { region: PriceRegion; rateType: RateType; tenureMonths: number; dpPct: number }): LoanFormState {
  return {
    customerId: '', modelId: '', variantId: '', region: d.region, condition: 'new',
    priceSen: undefined, discountSen: undefined, dpMode: 'pct', dpSen: undefined, dpPct: d.dpPct,
    rateType: d.rateType, ratePct: undefined, tenureMonths: d.tenureMonths, bankRateId: '',
  };
}

export function formFromScenario(base: LoanFormState, s: LoanScenario): LoanFormState {
  return {
    ...base,
    customerId: s.customerId,
    modelId: s.modelId ?? '',
    variantId: s.variantId ?? '',
    priceSen: s.input.priceSen,
    discountSen: s.input.discountSen || undefined,
    dpMode: 'amount',
    dpSen: s.input.downpaymentSen,
    rateType: s.input.rateType,
    ratePct: s.input.ratePct,
    tenureMonths: s.input.tenureMonths,
    bankRateId: '',
  };
}

export function downpaymentSen(s: LoanFormState): Sen | undefined {
  if (s.dpMode === 'amount') return s.dpSen;
  if (s.priceSen === undefined || s.dpPct === undefined) return undefined;
  return Math.round(((s.priceSen - (s.discountSen ?? 0)) * s.dpPct) / 100);
}

/** Converts form state to an engine input; returns field errors when incomplete/invalid. */
export function toLoanInput(s: LoanFormState): { input?: LoanInput; errors: LoanInputErrors } {
  const errors: LoanInputErrors = {};
  if (s.priceSen === undefined) errors.priceSen = 'Masukkan harga kenderaan';
  if (s.ratePct === undefined) errors.ratePct = 'Masukkan kadar faedah';
  const dp = downpaymentSen(s);
  if (dp === undefined) errors.downpaymentSen = 'Masukkan deposit';
  if (s.dpMode === 'pct' && s.dpPct !== undefined && (s.dpPct < 0 || s.dpPct >= 100)) errors.downpaymentSen = 'Deposit mesti 0–99%';
  if (Object.keys(errors).length) return { errors };
  const input: LoanInput = {
    priceSen: s.priceSen!,
    discountSen: s.discountSen ?? 0,
    downpaymentSen: dp!,
    ratePct: s.ratePct!,
    rateType: s.rateType,
    tenureMonths: s.tenureMonths,
  };
  const v = validateLoanInput(input);
  return Object.keys(v).length ? { errors: v } : { input, errors: {} };
}
