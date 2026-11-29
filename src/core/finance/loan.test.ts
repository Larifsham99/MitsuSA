import { describe, expect, it } from 'vitest';
import {
  amortizationSchedule,
  annuityPayment,
  calculateLoan,
  earlySettlement,
  eirToFlat,
  flatToEir,
  parsePercent,
  reverseCalculate,
  ruleOf78Interest,
  solveReducingRate,
  validateLoanInput,
  type LoanInput,
} from './loan';

const base: LoanInput = { priceSen: 11_000_000, discountSen: 0, downpaymentSen: 1_000_000, ratePct: 3, rateType: 'flat', tenureMonths: 60 };

describe('reference values (independent: textbook + Python bisection)', () => {
  it('annuity payments match well-known amortisation figures', () => {
    expect(annuityPayment(100_000, 5, 60).toFixed(2)).toBe('1887.12');
    expect(annuityPayment(200_000, 6, 360).toFixed(2)).toBe('1199.10');
  });
  it.each([
    [2.5, 9, 4.636228],
    [3.0, 5, 5.641768],
    [2.88, 7, 5.362275],
    [3.5, 9, 6.342693],
  ])('flat %s%% over %s years → EIR %s%%', (flat, years, eir) => {
    expect(flatToEir(flat, years * 12)).toBeCloseTo(eir, 5);
  });
  it('EIR ↔ flat round-trips', () => {
    for (const [flat, n] of [[2.5, 108], [3.2, 60], [4.1, 84]] as const) {
      expect(eirToFlat(flatToEir(flat, n), n)).toBeCloseTo(flat, 8);
    }
  });
  it('solver returns 0 for zero-interest and throws on bad input', () => {
    expect(solveReducingRate(1000, 100, 10)).toBe(0);
    expect(() => solveReducingRate(0, 1, 1)).toThrow();
  });
});

describe('calculateLoan – flat (hire purchase)', () => {
  it('RM100k loan, 3% flat, 5 years', () => {
    const r = calculateLoan(base);
    expect(r.loanSen).toBe(10_000_000);
    expect(r.totalInterestSen).toBe(1_500_000); // 100k × 3% × 5
    expect(r.totalPayableSen).toBe(11_500_000);
    expect(r.monthlySen).toBe(191_667); // 1916.67 (nearest)
    expect(r.lastMonthlySen).toBe(11_500_000 - 191_667 * 59); // absorbs rounding
    expect(r.eirPct).toBeCloseTo(5.641768, 5);
    expect(r.marginPct).toBeCloseTo(90.909, 2);
  });
  it('rounding "up" never under-collects', () => {
    const r = calculateLoan({ ...base, tenureMonths: 84, ratePct: 2.88 }, { rounding: 'up' });
    expect(r.monthlySen * 83 + r.lastMonthlySen).toBe(r.totalPayableSen);
    expect(r.lastMonthlySen).toBeLessThanOrEqual(r.monthlySen);
  });
  it('applies discount before downpayment', () => {
    const r = calculateLoan({ ...base, discountSen: 500_000 });
    expect(r.loanSen).toBe(9_500_000);
    expect(r.marginPct).toBeCloseTo((95_000 / 105_000) * 100, 6);
  });
});

describe('calculateLoan – reducing balance', () => {
  it('RM100k, 5% reducing, 60 months = RM1,887.12', () => {
    const r = calculateLoan({ ...base, rateType: 'reducing', ratePct: 5 });
    expect(r.monthlySen).toBe(188_712);
    expect(r.eirPct).toBe(5);
    // Schedule pays off exactly
    const s = amortizationSchedule({ ...base, rateType: 'reducing', ratePct: 5 });
    expect(s).toHaveLength(60);
    expect(s.at(-1)!.balanceSen).toBe(0);
    expect(s.reduce((a, x) => a + x.paymentSen, 0)).toBe(r.totalPayableSen);
    expect(Math.abs(r.lastMonthlySen - r.monthlySen)).toBeLessThan(100);
  });
  it('same instalment as flat when using the flat EIR', () => {
    const flat = calculateLoan(base);
    const red = calculateLoan({ ...base, rateType: 'reducing', ratePct: flat.eirPct });
    expect(Math.abs(red.monthlySen - flat.monthlySen)).toBeLessThanOrEqual(1);
  });
});

describe('flat amortisation (Rule of 78)', () => {
  it('sum-of-digits allocation: 12 months, interest 780', () => {
    expect(ruleOf78Interest(780, 12, 1)).toBe(120);
    expect(ruleOf78Interest(780, 12, 12)).toBe(10);
  });
  it('schedule totals are exact and balance ends at zero', () => {
    const r = calculateLoan(base);
    const s = amortizationSchedule(base);
    expect(s.reduce((a, x) => a + x.interestSen, 0)).toBe(r.totalInterestSen);
    expect(s.reduce((a, x) => a + x.principalSen, 0)).toBe(r.loanSen);
    expect(s.at(-1)!.balanceSen).toBe(0);
    expect(s[0]!.interestSen).toBeGreaterThan(s.at(-1)!.interestSen); // front-loaded
  });
});

describe('earlySettlement', () => {
  it('flat: Rule-of-78 rebate', () => {
    const r = calculateLoan(base);
    const e = earlySettlement(base, 24); // 36 months remaining of 60
    expect(e.remainingMonths).toBe(36);
    expect(e.rebateSen).toBe(Math.floor((r.totalInterestSen * 36 * 37) / (60 * 61)));
    expect(e.settlementSen).toBe(e.remainingInstalmentsSen - e.rebateSen);
  });
  it('flat: settling at month 0 rebates all interest', () => {
    const e = earlySettlement(base, 0);
    expect(e.settlementSen).toBe(calculateLoan(base).loanSen);
  });
  it('reducing: settlement = outstanding principal', () => {
    const i = { ...base, rateType: 'reducing' as const, ratePct: 5 };
    const s = amortizationSchedule(i);
    expect(earlySettlement(i, 12).settlementSen).toBe(s[11]!.balanceSen);
    expect(() => earlySettlement(i, 60)).toThrow();
  });
});

describe('reverseCalculate', () => {
  it('flat: budget → max loan whose instalment fits', () => {
    const r = reverseCalculate({ targetMonthlySen: 191_667, ratePct: 3, rateType: 'flat', tenureMonths: 60, netPriceSen: 11_000_000 });
    expect(r.maxLoanSen).toBe(10_000_000);
    expect(r.monthlySen).toBeLessThanOrEqual(191_667);
    expect(r.requiredDownpaymentSen).toBe(1_000_000);
    expect(r.requiredDownpaymentPct).toBeCloseTo(9.0909, 3);
  });
  it('reducing: inverse of annuity', () => {
    const r = reverseCalculate({ targetMonthlySen: 188_712, ratePct: 5, rateType: 'reducing', tenureMonths: 60 });
    expect(r.maxLoanSen).toBe(10_000_000);
    expect(r.requiredDownpaymentSen).toBeUndefined();
  });
  it('never returns a loan whose instalment exceeds the budget', () => {
    for (const target of [50_000, 123_457, 99_999, 250_001]) {
      const r = reverseCalculate({ targetMonthlySen: target, ratePct: 2.73, rateType: 'flat', tenureMonths: 108 }, { rounding: 'up' });
      expect(r.monthlySen).toBeLessThanOrEqual(target);
    }
  });
  it('downpayment is zero when budget covers the price', () => {
    const r = reverseCalculate({ targetMonthlySen: 500_000, ratePct: 3, rateType: 'flat', tenureMonths: 60, netPriceSen: 5_000_000 });
    expect(r.requiredDownpaymentSen).toBe(0);
  });
});

describe('validation & parsing', () => {
  it('flags invalid inputs', () => {
    expect(validateLoanInput({ ...base, downpaymentSen: 11_000_000 }).downpaymentSen).toBeDefined();
    expect(validateLoanInput({ ...base, ratePct: 0 }).ratePct).toBeDefined();
    expect(validateLoanInput({ ...base, tenureMonths: 121 }).tenureMonths).toBeDefined();
    expect(validateLoanInput({ ...base, discountSen: 11_000_000 }).discountSen).toBeDefined();
    expect(() => calculateLoan({ ...base, priceSen: 0 })).toThrow();
  });
  it('parses percentages', () => {
    expect(parsePercent('2.88')).toBe(2.88);
    expect(parsePercent('2,5%')).toBe(2.5);
    expect(parsePercent('2.12345')).toBeNull();
    expect(parsePercent('abc')).toBeNull();
  });
});
