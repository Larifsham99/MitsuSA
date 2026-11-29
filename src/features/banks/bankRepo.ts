import { db, newId, type MitsuDB } from '@/core/db/db';
import type { Bank, BankRate, ID } from '@/core/db/types';
import { MAX_RATE_PCT, MAX_TENURE_MONTHS } from '@/core/finance/loan';

export type BankInput = Pick<Bank, 'name' | 'active' | 'maxTenureMonths' | 'maxMarginPct' | 'notes'>;
export type BankRateInput = Omit<BankRate, 'id' | 'createdAt'>;

export function validateBank(b: BankInput): string | undefined {
  if (!b.name.trim()) return 'Nama bank diperlukan';
  if (!Number.isInteger(b.maxTenureMonths) || b.maxTenureMonths < 12 || b.maxTenureMonths > MAX_TENURE_MONTHS) return `Tempoh maksimum 12–${MAX_TENURE_MONTHS} bulan`;
  if (!(b.maxMarginPct > 0 && b.maxMarginPct <= 100)) return 'Margin maksimum 1–100%';
  return undefined;
}

export function validateRate(r: BankRateInput): string | undefined {
  if (!r.label.trim()) return 'Label kadar diperlukan';
  if (!(r.ratePct > 0 && r.ratePct <= MAX_RATE_PCT)) return `Kadar mesti antara 0 dan ${MAX_RATE_PCT}%`;
  if (!Number.isInteger(r.tenureMinMonths) || !Number.isInteger(r.tenureMaxMonths) || r.tenureMinMonths < 1 || r.tenureMaxMonths > MAX_TENURE_MONTHS || r.tenureMinMonths > r.tenureMaxMonths)
    return 'Julat tempoh tidak sah';
  if (r.minLoanSen !== undefined && r.maxLoanSen !== undefined && r.minLoanSen > r.maxLoanSen) return 'Julat jumlah pinjaman tidak sah';
  return undefined;
}

export function createBankRepo(database: MitsuDB = db) {
  return {
    async createBank(input: BankInput): Promise<ID> {
      const err = validateBank(input);
      if (err) throw new Error(err);
      const name = input.name.trim();
      if (await database.banks.filter((b) => b.name.toLowerCase() === name.toLowerCase()).count()) throw new Error(`Bank "${name}" sudah wujud`);
      const now = Date.now();
      const bank: Bank = { ...input, name, id: newId(), sortOrder: (await database.banks.count()) + 1, createdAt: now, updatedAt: now };
      await database.banks.add(bank);
      return bank.id;
    },
    async updateBank(id: ID, input: BankInput) {
      const err = validateBank(input);
      if (err) throw new Error(err);
      const name = input.name.trim();
      if (await database.banks.filter((b) => b.id !== id && b.name.toLowerCase() === name.toLowerCase()).count()) throw new Error(`Bank "${name}" sudah wujud`);
      await database.banks.update(id, { ...input, name, updatedAt: Date.now() });
    },
    /** Deletes bank + its rates. Saved scenarios keep their snapshot but lose the bank link. */
    async removeBank(id: ID) {
      await database.transaction('rw', [database.banks, database.bankRates, database.loanScenarios], async () => {
        await database.bankRates.where('bankId').equals(id).delete();
        await database.loanScenarios.filter((s) => s.bankId === id).modify((s) => { delete s.bankId; });
        await database.banks.delete(id);
      });
    },
    async addRate(input: BankRateInput): Promise<ID> {
      const err = validateRate(input);
      if (err) throw new Error(err);
      if (!(await database.banks.get(input.bankId))) throw new Error('Bank tidak dijumpai');
      const rate: BankRate = { ...input, label: input.label.trim(), id: newId(), createdAt: Date.now() };
      await database.bankRates.add(rate);
      return rate.id;
    },
    async updateRate(id: ID, input: BankRateInput) {
      const err = validateRate(input);
      if (err) throw new Error(err);
      await database.bankRates.update(id, { ...input, label: input.label.trim() });
    },
    async removeRate(id: ID) {
      await database.bankRates.delete(id);
    },
  };
}

export const bankRepo = createBankRepo();
