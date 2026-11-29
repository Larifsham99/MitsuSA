import { describe, expect, it } from 'vitest';
import { downpaymentSen, initialLoanForm, toLoanInput } from './loanForm';

const base = { ...initialLoanForm({ region: 'peninsular', rateType: 'flat', tenureMonths: 108, dpPct: 10 }), priceSen: 10_500_000, discountSen: 500_000, ratePct: 2.88 };

describe('loan form', () => {
  it('computes % downpayment on price after discount', () => {
    expect(downpaymentSen(base)).toBe(1_000_000);
    expect(downpaymentSen({ ...base, dpMode: 'amount', dpSen: 123_400 })).toBe(123_400);
  });
  it('builds an engine input', () => {
    expect(toLoanInput(base).input).toEqual({ priceSen: 10_500_000, discountSen: 500_000, downpaymentSen: 1_000_000, ratePct: 2.88, rateType: 'flat', tenureMonths: 108 });
  });
  it('reports missing and invalid fields', () => {
    const r = toLoanInput({ ...base, priceSen: undefined, ratePct: undefined });
    expect(r.input).toBeUndefined();
    expect(r.errors.priceSen).toBeDefined();
    expect(r.errors.ratePct).toBeDefined();
    expect(toLoanInput({ ...base, dpPct: 100 }).errors.downpaymentSen).toBeDefined();
    expect(toLoanInput({ ...base, dpMode: 'amount', dpSen: 20_000_000 }).errors.downpaymentSen).toBeDefined();
  });
});
