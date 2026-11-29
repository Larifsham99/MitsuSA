import { describe, expect, it } from 'vitest';
import type { Bank, BankRate } from '@/core/db/types';
import { calculateLoan } from '@/core/finance/loan';
import { compareBanks, type CompareInput } from './compare';

const bank = (id: string, o: Partial<Bank> = {}): Bank => ({ id, name: id, active: true, maxTenureMonths: 108, maxMarginPct: 90, sortOrder: 1, createdAt: 0, updatedAt: 0, ...o });
const rate = (bankId: string, ratePct: number, o: Partial<BankRate> = {}): BankRate => ({
  id: `${bankId}-${ratePct}-${Math.random()}`, bankId, label: 'Standard', rateType: 'flat', ratePct, condition: 'any',
  tenureMinMonths: 12, tenureMaxMonths: 108, effectiveFrom: 0, active: true, createdAt: 0, ...o,
});
const input: CompareInput = { priceSen: 10_000_000, discountSen: 0, downpaymentSen: 1_000_000, tenureMonths: 84, condition: 'new' };
const opts = { rounding: 'nearest' as const };

describe('compareBanks', () => {
  it('ranks eligible banks by monthly instalment using the shared engine', () => {
    const rows = compareBanks(input, [bank('A'), bank('B')], [rate('A', 3.1), rate('B', 2.8)], opts, 10);
    expect(rows.map((r) => r.bank.id)).toEqual(['B', 'A']);
    expect(rows[0]!.result!.monthlySen).toBe(calculateLoan({ ...input, ratePct: 2.8, rateType: 'flat' }, opts).monthlySen);
  });
  it('uses the latest effective rate per label and ignores future/inactive rates', () => {
    const rows = compareBanks(input, [bank('A')], [
      rate('A', 3.5, { effectiveFrom: 1 }),
      rate('A', 3.0, { effectiveFrom: 5 }),
      rate('A', 2.0, { effectiveFrom: 100 }), // future
      rate('A', 1.0, { active: false }),
    ], opts, 10);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.rate.ratePct).toBe(3.0);
  });
  it('filters by vehicle condition and tenure band', () => {
    const rows = compareBanks(input, [bank('A')], [
      rate('A', 3, { condition: 'used' }),
      rate('A', 2.9, { label: 'Pendek', tenureMaxMonths: 60 }),
      rate('A', 3.2, { condition: 'new', label: 'Baru' }),
    ], opts, 10);
    expect(rows.map((r) => r.rate.ratePct)).toEqual([3.2]);
  });
  it('keeps ineligible options but flags them and sorts them last', () => {
    const rows = compareBanks({ ...input, downpaymentSen: 500_000 }, [bank('A', { maxMarginPct: 90 }), bank('B', { maxMarginPct: 100 })], [rate('A', 2.5), rate('B', 3.5)], opts, 10);
    expect(rows[0]!.bank.id).toBe('B');
    expect(rows[1]!.issues[0]).toMatch(/Margin 95.0% melebihi 90%/);
  });
  it('ignores inactive banks', () => {
    expect(compareBanks(input, [bank('A', { active: false })], [rate('A', 3)], opts, 10)).toHaveLength(0);
  });
});
