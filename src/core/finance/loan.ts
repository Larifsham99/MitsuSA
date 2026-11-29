/**
 * MitsuSA loan calculation engine — the ONLY place loan maths lives.
 * Calculator, bank comparison, quotations and messages must all call these functions.
 *
 * Conventions:
 * - Money in integer sen. Rates in percent per annum (e.g. 2.88 = 2.88% p.a.).
 * - "flat"     : hire-purchase add-on interest. Interest = P × r × years (Hire Purchase Act style).
 * - "reducing" : annuity on reducing balance, monthly compounding (rate/12).
 * - EIR        : the reducing-balance nominal annual rate that gives the same instalment (BNM-style disclosure).
 */
import type { Sen } from '../money';

export type RateType = 'flat' | 'reducing';
export type RoundingMode = 'nearest' | 'up';

export interface LoanInput {
  priceSen: Sen;
  discountSen: Sen;
  downpaymentSen: Sen;
  ratePct: number;
  rateType: RateType;
  tenureMonths: number;
}

export interface LoanOptions {
  rounding: RoundingMode;
}

export const DEFAULT_LOAN_OPTIONS: LoanOptions = { rounding: 'nearest' };

export interface LoanResult {
  loanSen: Sen;
  /** Regular monthly instalment. */
  monthlySen: Sen;
  /** Final instalment (absorbs rounding so totals are exact). */
  lastMonthlySen: Sen;
  totalInterestSen: Sen;
  totalPayableSen: Sen;
  /** Reducing-balance nominal annual rate (EIR), percent. */
  eirPct: number;
  /** Flat-rate equivalent, percent. */
  flatEquivalentPct: number;
  /** Annual effective rate with monthly compounding ((1+i)^12 − 1), percent. */
  effectiveAnnualPct: number;
  /** Loan ÷ (price − discount), percent. */
  marginPct: number;
}

export interface ScheduleRow {
  month: number;
  paymentSen: Sen;
  interestSen: Sen;
  principalSen: Sen;
  balanceSen: Sen;
}

export type LoanInputErrors = Partial<Record<keyof LoanInput, string>>;

export const MAX_TENURE_MONTHS = 120;
export const MAX_RATE_PCT = 30;

function roundSen(v: number, mode: RoundingMode): Sen {
  // Guard tiny float noise (e.g. 1916.6666666667 * 3 → 5750.0000000001) before ceiling.
  const cleaned = Math.round(v * 1e6) / 1e6;
  return mode === 'up' ? Math.ceil(cleaned) : Math.round(cleaned);
}

export function validateLoanInput(i: LoanInput): LoanInputErrors {
  const e: LoanInputErrors = {};
  if (!Number.isSafeInteger(i.priceSen) || i.priceSen <= 0) e.priceSen = 'Harga mesti lebih daripada RM 0';
  if (!Number.isSafeInteger(i.discountSen) || i.discountSen < 0) e.discountSen = 'Diskaun tidak sah';
  else if (i.discountSen >= i.priceSen) e.discountSen = 'Diskaun melebihi harga';
  if (!Number.isSafeInteger(i.downpaymentSen) || i.downpaymentSen < 0) e.downpaymentSen = 'Deposit tidak sah';
  else if (!e.priceSen && !e.discountSen && i.downpaymentSen >= i.priceSen - i.discountSen) e.downpaymentSen = 'Deposit melebihi harga selepas diskaun';
  if (!Number.isFinite(i.ratePct) || i.ratePct <= 0 || i.ratePct > MAX_RATE_PCT) e.ratePct = `Kadar mesti antara 0 dan ${MAX_RATE_PCT}%`;
  if (!Number.isInteger(i.tenureMonths) || i.tenureMonths < 1 || i.tenureMonths > MAX_TENURE_MONTHS) e.tenureMonths = `Tempoh 1–${MAX_TENURE_MONTHS} bulan`;
  return e;
}

export function loanAmount(i: Pick<LoanInput, 'priceSen' | 'discountSen' | 'downpaymentSen'>): Sen {
  return i.priceSen - i.discountSen - i.downpaymentSen;
}

/** Exact (unrounded) reducing-balance instalment. */
export function annuityPayment(principal: number, annualPct: number, months: number): number {
  const i = annualPct / 100 / 12;
  if (i === 0) return principal / months;
  return (principal * i) / (1 - (1 + i) ** -months);
}

/** Present value of an annuity — inverse of annuityPayment. */
export function annuityPrincipal(payment: number, annualPct: number, months: number): number {
  const i = annualPct / 100 / 12;
  if (i === 0) return payment * months;
  return (payment * (1 - (1 + i) ** -months)) / i;
}

/** Flat total interest (exact). */
export function flatInterest(principal: number, annualPct: number, months: number): number {
  return (principal * annualPct * months) / 100 / 12;
}

/**
 * Solves the reducing-balance annual rate (%) for which the annuity of `payment` over `months` equals `principal`.
 * Newton–Raphson with bisection fallback; accurate to ~1e-10.
 */
export function solveReducingRate(principal: number, payment: number, months: number): number {
  if (principal <= 0 || payment <= 0 || months <= 0) throw new Error('Input tidak sah untuk pengiraan EIR');
  if (payment * months <= principal + 1e-9) return 0;
  const f = (i: number) => payment * (1 - (1 + i) ** -months) / i - principal;
  // Bracket: f decreases in i. f(lo) > 0, f(hi) < 0.
  let lo = 1e-12;
  let hi = 1;
  while (f(hi) > 0) hi *= 2;
  let i = (payment * months / principal - 1) / months; // rough start
  if (!(i > lo && i < hi)) i = (lo + hi) / 2;
  for (let k = 0; k < 100; k++) {
    const fi = f(i);
    if (Math.abs(fi) < 1e-9) break;
    if (fi > 0) lo = i;
    else hi = i;
    const h = Math.max(i * 1e-6, 1e-12);
    const d = (f(i + h) - fi) / h;
    let next = i - fi / d;
    if (!Number.isFinite(next) || next <= lo || next >= hi) next = (lo + hi) / 2;
    if (Math.abs(next - i) < 1e-15) { i = next; break; }
    i = next;
  }
  return i * 12 * 100;
}

/** Flat rate (%) → equivalent EIR (%). */
export function flatToEir(flatPct: number, months: number): number {
  const P = 1_000_000;
  const payment = (P + flatInterest(P, flatPct, months)) / months;
  return solveReducingRate(P, payment, months);
}

/** EIR (%) → equivalent flat rate (%). */
export function eirToFlat(eirPct: number, months: number): number {
  const P = 1_000_000;
  const total = annuityPayment(P, eirPct, months) * months;
  return ((total - P) / P / (months / 12)) * 100;
}

export function calculateLoan(input: LoanInput, opts: LoanOptions = DEFAULT_LOAN_OPTIONS): LoanResult {
  const errors = validateLoanInput(input);
  const first = Object.values(errors)[0];
  if (first) throw new Error(first);
  const n = input.tenureMonths;
  const loanSen = loanAmount(input);
  const netPrice = input.priceSen - input.discountSen;

  let monthlySen: Sen;
  let totalPayableSen: Sen;
  let eirPct: number;
  let flatEquivalentPct: number;

  if (input.rateType === 'flat') {
    const interest = roundSen(flatInterest(loanSen, input.ratePct, n), 'nearest');
    totalPayableSen = loanSen + interest;
    monthlySen = roundSen(totalPayableSen / n, opts.rounding);
    eirPct = solveReducingRate(loanSen, totalPayableSen / n, n);
    flatEquivalentPct = input.ratePct;
  } else {
    monthlySen = roundSen(annuityPayment(loanSen, input.ratePct, n), opts.rounding);
    // Total follows the actual schedule (last payment settles the balance exactly).
    const sched = reducingSchedule(loanSen, input.ratePct, n, monthlySen);
    totalPayableSen = sched.reduce((s, r) => s + r.paymentSen, 0);
    eirPct = input.ratePct;
    flatEquivalentPct = ((totalPayableSen - loanSen) / loanSen / (n / 12)) * 100;
  }

  const lastMonthlySen = totalPayableSen - monthlySen * (n - 1);
  const i = eirPct / 100 / 12;
  return {
    loanSen,
    monthlySen,
    lastMonthlySen,
    totalInterestSen: totalPayableSen - loanSen,
    totalPayableSen,
    eirPct,
    flatEquivalentPct,
    effectiveAnnualPct: ((1 + i) ** 12 - 1) * 100,
    marginPct: (loanSen / netPrice) * 100,
  };
}

function reducingSchedule(loanSen: Sen, ratePct: number, n: number, monthlySen: Sen): ScheduleRow[] {
  const i = ratePct / 100 / 12;
  const rows: ScheduleRow[] = [];
  let balance = loanSen;
  for (let m = 1; m <= n; m++) {
    const interest = Math.round(balance * i);
    let payment = monthlySen;
    if (m === n || payment > balance + interest) payment = balance + interest;
    const principal = payment - interest;
    balance -= principal;
    rows.push({ month: m, paymentSen: payment, interestSen: interest, principalSen: principal, balanceSen: balance });
    if (balance <= 0) break;
  }
  return rows;
}

/**
 * Sum-of-digits (Rule of 78) share of total interest earned in month m (1-based) of n.
 * Used to allocate flat-rate interest across the schedule.
 */
export function ruleOf78Interest(totalInterestSen: Sen, n: number, m: number): number {
  return (totalInterestSen * (n - m + 1)) / ((n * (n + 1)) / 2);
}

export function amortizationSchedule(input: LoanInput, opts: LoanOptions = DEFAULT_LOAN_OPTIONS): ScheduleRow[] {
  const r = calculateLoan(input, opts);
  const n = input.tenureMonths;
  if (input.rateType === 'reducing') return reducingSchedule(r.loanSen, input.ratePct, n, r.monthlySen);

  const rows: ScheduleRow[] = [];
  let balance = r.loanSen;
  let interestAllocated = 0;
  for (let m = 1; m <= n; m++) {
    const payment = m === n ? r.lastMonthlySen : r.monthlySen;
    // Cumulative rounding keeps total interest exact.
    const cumulative = m === n ? r.totalInterestSen : Math.round(sumRuleOf78(r.totalInterestSen, n, m));
    const interest = cumulative - interestAllocated;
    interestAllocated = cumulative;
    const principal = payment - interest;
    balance -= principal;
    rows.push({ month: m, paymentSen: payment, interestSen: interest, principalSen: principal, balanceSen: balance });
  }
  return rows;
}

function sumRuleOf78(total: number, n: number, m: number): number {
  // Σ_{k=1..m} (n−k+1) = m·n − m(m−1)/2
  return (total * (m * n - (m * (m - 1)) / 2)) / ((n * (n + 1)) / 2);
}

export interface SettlementResult {
  paidMonths: number;
  remainingMonths: number;
  /** Instalments still due (gross). */
  remainingInstalmentsSen: Sen;
  /** Interest rebate on early settlement. */
  rebateSen: Sen;
  /** Estimated settlement amount = remaining instalments − rebate. */
  settlementSen: Sen;
}

/**
 * Early settlement estimate after `paidMonths` instalments.
 * - flat: Rule of 78 rebate = totalInterest × r(r+1) / n(n+1), r = remaining months (HP Act formula).
 * - reducing: outstanding principal balance.
 * Estimate only — the bank's own statement is authoritative.
 */
export function earlySettlement(input: LoanInput, paidMonths: number, opts: LoanOptions = DEFAULT_LOAN_OPTIONS): SettlementResult {
  const n = input.tenureMonths;
  if (!Number.isInteger(paidMonths) || paidMonths < 0 || paidMonths >= n) throw new Error(`Bulan dibayar mesti 0–${n - 1}`);
  const r = calculateLoan(input, opts);
  const remainingMonths = n - paidMonths;
  const remainingInstalmentsSen = r.monthlySen * (remainingMonths - 1) + r.lastMonthlySen;
  if (input.rateType === 'flat') {
    const rebateSen = Math.floor((r.totalInterestSen * remainingMonths * (remainingMonths + 1)) / (n * (n + 1)));
    return { paidMonths, remainingMonths, remainingInstalmentsSen, rebateSen, settlementSen: remainingInstalmentsSen - rebateSen };
  }
  const sched = amortizationSchedule(input, opts);
  const balance = paidMonths === 0 ? r.loanSen : (sched[paidMonths - 1]?.balanceSen ?? 0);
  return { paidMonths, remainingMonths, remainingInstalmentsSen, rebateSen: remainingInstalmentsSen - balance, settlementSen: balance };
}

export interface ReverseInput {
  targetMonthlySen: Sen;
  ratePct: number;
  rateType: RateType;
  tenureMonths: number;
  /** Optional: price after discount, to derive the required downpayment. */
  netPriceSen?: Sen;
}

export interface ReverseResult {
  maxLoanSen: Sen;
  /** Instalment for maxLoanSen (≤ target). */
  monthlySen: Sen;
  requiredDownpaymentSen?: Sen;
  requiredDownpaymentPct?: number;
}

/** Budget → maximum loan (rounded down to RM 1 so the instalment never exceeds the budget). */
export function reverseCalculate(r: ReverseInput, opts: LoanOptions = DEFAULT_LOAN_OPTIONS): ReverseResult {
  if (!Number.isSafeInteger(r.targetMonthlySen) || r.targetMonthlySen <= 0) throw new Error('Bajet ansuran tidak sah');
  if (!(r.ratePct > 0 && r.ratePct <= MAX_RATE_PCT)) throw new Error('Kadar tidak sah');
  if (!Number.isInteger(r.tenureMonths) || r.tenureMonths < 1 || r.tenureMonths > MAX_TENURE_MONTHS) throw new Error('Tempoh tidak sah');
  const n = r.tenureMonths;
  const exact = r.rateType === 'flat'
    ? (r.targetMonthlySen * n) / (1 + (r.ratePct / 100) * (n / 12))
    : annuityPrincipal(r.targetMonthlySen, r.ratePct, n);
  let maxLoanSen = Math.floor(exact / 100) * 100;
  // Largest whole-RM loan whose *rounded* instalment still fits the budget.
  const monthlyFor = (loan: Sen) =>
    calculateLoan({ priceSen: loan + 100, discountSen: 0, downpaymentSen: 100, ratePct: r.ratePct, rateType: r.rateType, tenureMonths: n }, opts).monthlySen;
  while (maxLoanSen > 0 && monthlyFor(maxLoanSen) > r.targetMonthlySen) maxLoanSen -= 100;
  while (maxLoanSen > 0 && monthlyFor(maxLoanSen + 100) <= r.targetMonthlySen) maxLoanSen += 100;
  if (maxLoanSen <= 0) throw new Error('Bajet terlalu rendah');
  const result: ReverseResult = { maxLoanSen, monthlySen: monthlyFor(maxLoanSen) };
  if (r.netPriceSen !== undefined && r.netPriceSen > 0) {
    const dp = Math.max(0, r.netPriceSen - maxLoanSen);
    result.requiredDownpaymentSen = dp;
    result.requiredDownpaymentPct = (dp / r.netPriceSen) * 100;
  }
  return result;
}

/** Parses "2.88", "2,88", "2.88%" → 2.88; max 4 decimals. */
export function parsePercent(s: string): number | null {
  const c = s.replace('%', '').replace(',', '.').trim();
  if (!/^\d+(\.\d{1,4})?$/.test(c)) return null;
  return Number(c);
}

export function formatPct(v: number, decimals = 2): string {
  return `${v.toLocaleString('ms-MY', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}%`;
}
