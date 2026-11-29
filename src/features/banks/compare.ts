import type { Bank, BankRate, VehicleCondition } from '@/core/db/types';
import { calculateLoan, loanAmount, type LoanOptions, type LoanResult } from '@/core/finance/loan';
import type { Sen } from '@/core/money';

export interface CompareInput {
  priceSen: Sen;
  discountSen: Sen;
  downpaymentSen: Sen;
  tenureMonths: number;
  condition: VehicleCondition;
}

export interface CompareRow {
  bank: Bank;
  rate: BankRate;
  result?: LoanResult;
  /** Why this option is not eligible (still shown, greyed out). */
  issues: string[];
}

/**
 * Picks the applicable rates for each active bank and runs every one through the shared engine.
 * For each bank+label the latest effective rate wins. Eligible rows are sorted by monthly instalment.
 */
export function compareBanks(input: CompareInput, banks: Bank[], rates: BankRate[], opts: LoanOptions, at = Date.now()): CompareRow[] {
  const loan = loanAmount(input);
  const netPrice = input.priceSen - input.discountSen;
  const margin = (loan / netPrice) * 100;
  const rows: CompareRow[] = [];

  for (const bank of banks.filter((b) => b.active)) {
    const latest = new Map<string, BankRate>();
    for (const r of rates) {
      if (r.bankId !== bank.id || !r.active || r.effectiveFrom > at) continue;
      if (r.condition !== 'any' && r.condition !== input.condition) continue;
      const k = `${r.label.toLowerCase()}|${r.tenureMinMonths}-${r.tenureMaxMonths}`;
      const cur = latest.get(k);
      if (!cur || r.effectiveFrom > cur.effectiveFrom || (r.effectiveFrom === cur.effectiveFrom && r.createdAt > cur.createdAt)) latest.set(k, r);
    }
    for (const rate of latest.values()) {
      if (input.tenureMonths < rate.tenureMinMonths || input.tenureMonths > rate.tenureMaxMonths) continue; // not applicable at all
      const issues: string[] = [];
      if (input.tenureMonths > bank.maxTenureMonths) issues.push(`Tempoh melebihi maksimum ${bank.maxTenureMonths} bulan`);
      if (margin > bank.maxMarginPct + 1e-9) issues.push(`Margin ${margin.toFixed(1)}% melebihi ${bank.maxMarginPct}%`);
      if (rate.minLoanSen !== undefined && loan < rate.minLoanSen) issues.push('Pinjaman di bawah minimum kadar ini');
      if (rate.maxLoanSen !== undefined && loan > rate.maxLoanSen) issues.push('Pinjaman melebihi maksimum kadar ini');
      let result: LoanResult | undefined;
      try {
        result = calculateLoan({ ...input, ratePct: rate.ratePct, rateType: rate.rateType }, opts);
      } catch (e) {
        issues.push(e instanceof Error ? e.message : 'Ralat pengiraan');
      }
      rows.push({ bank, rate, result, issues });
    }
  }

  return rows.sort((a, b) => {
    const ea = a.issues.length === 0 && a.result ? 0 : 1;
    const eb = b.issues.length === 0 && b.result ? 0 : 1;
    if (ea !== eb) return ea - eb;
    return (a.result?.monthlySen ?? Infinity) - (b.result?.monthlySen ?? Infinity);
  });
}
