import { beforeEach, describe, expect, it } from 'vitest';
import { MitsuDB } from '@/core/db/db';
import { createBankRepo, type BankRateInput } from './bankRepo';

let database: MitsuDB;
let repo: ReturnType<typeof createBankRepo>;
beforeEach(async () => {
  database = new MitsuDB(`test-bank-${Math.random()}`);
  await database.open();
  repo = createBankRepo(database);
});
const bankInput = { name: 'Bank Contoh', active: true, maxTenureMonths: 108, maxMarginPct: 90 };
const rateInput = (bankId: string): BankRateInput => ({ bankId, label: 'Standard', rateType: 'flat', ratePct: 2.88, condition: 'new', tenureMinMonths: 12, tenureMaxMonths: 108, effectiveFrom: 0, active: true });

describe('bankRepo', () => {
  it('validates banks and rejects duplicates', async () => {
    await repo.createBank(bankInput);
    await expect(repo.createBank({ ...bankInput, name: 'bank contoh' })).rejects.toThrow('sudah wujud');
    await expect(repo.createBank({ ...bankInput, name: 'X', maxMarginPct: 120 })).rejects.toThrow();
    await expect(repo.createBank({ ...bankInput, name: 'Y', maxTenureMonths: 200 })).rejects.toThrow();
  });
  it('validates rates', async () => {
    const id = await repo.createBank(bankInput);
    await expect(repo.addRate({ ...rateInput(id), ratePct: 0 })).rejects.toThrow();
    await expect(repo.addRate({ ...rateInput(id), tenureMinMonths: 60, tenureMaxMonths: 12 })).rejects.toThrow();
    await expect(repo.addRate({ ...rateInput(id), label: ' ' })).rejects.toThrow();
    await expect(repo.addRate(rateInput('missing'))).rejects.toThrow();
    await repo.addRate(rateInput(id));
    expect(await database.bankRates.count()).toBe(1);
  });
  it('removing a bank deletes its rates and unlinks scenarios', async () => {
    const id = await repo.createBank(bankInput);
    await repo.addRate(rateInput(id));
    await database.loanScenarios.add({ id: 's1', customerId: 'c', label: 'x', bankId: id, input: {} as never, result: {} as never, rounding: 'nearest', createdAt: 1 });
    await repo.removeBank(id);
    expect(await database.bankRates.count()).toBe(0);
    expect((await database.loanScenarios.get('s1'))?.bankId).toBeUndefined();
  });
});
