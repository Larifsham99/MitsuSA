import { beforeEach, describe, expect, it } from 'vitest';
import { MitsuDB } from '@/core/db/db';
import { generateDataKey } from '@/core/crypto/crypto';
import { createCustomerRepo } from '@/features/customers/customerRepo';
import { createScenarioRepo } from './scenarioRepo';

let database: MitsuDB;
beforeEach(async () => {
  database = new MitsuDB(`test-scn-${Math.random()}`);
  await database.open();
});

describe('scenarioRepo', () => {
  it('stores an engine-computed snapshot and is removed with its customer', async () => {
    const key = await generateDataKey();
    const customers = createCustomerRepo(database);
    const repo = createScenarioRepo(database);
    const cid = await customers.create(key, { name: 'A', phone: '60123456789', status: 'lead', source: '', tags: [] });
    const input = { priceSen: 11_000_000, discountSen: 0, downpaymentSen: 1_000_000, ratePct: 3, rateType: 'flat' as const, tenureMonths: 60 };
    const id = await repo.save({ customerId: cid, label: ' ', input }, { rounding: 'nearest' });
    const s = await database.loanScenarios.get(id);
    expect(s?.label).toBe('Senario');
    expect(s?.result.monthlySen).toBe(191_667);
    await expect(repo.save({ customerId: 'nope', label: 'x', input }, { rounding: 'nearest' })).rejects.toThrow();
    await customers.remove(cid);
    expect(await database.loanScenarios.count()).toBe(0);
  });
});
