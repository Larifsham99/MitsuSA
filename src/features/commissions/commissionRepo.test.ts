import { beforeEach, describe, expect, it } from 'vitest';
import { generateDataKey } from '@/core/crypto/crypto';
import { MitsuDB } from '@/core/db/db';
import { createCustomerRepo, type CustomerInput } from '@/features/customers/customerRepo';
import { createSettingsRepo } from '@/features/settings/settingsRepo';
import { commissionTotals, createCommissionRepo } from './commissionRepo';

let database: MitsuDB;
let key: CryptoKey;
const base: CustomerInput = { name: 'A', phone: '60123456789', status: 'approved', source: '', tags: [] };

beforeEach(async () => {
  database = new MitsuDB(`test-com-${Math.random()}`);
  await database.open();
  key = await generateDataKey();
  await createSettingsRepo(database).set('commission', { defaultAmountSen: 60_000 });
});

describe('commissions', () => {
  it('auto-creates one expected commission when a customer is delivered (any path)', async () => {
    const customers = createCustomerRepo(database);
    const a = await customers.create(key, base);
    expect(await database.commissions.count()).toBe(0);
    await customers.setStatus(key, a, 'delivered');
    await customers.setStatus(key, a, 'approved');
    await customers.setStatus(key, a, 'delivered'); // no duplicate
    const b = await customers.create(key, { ...base, status: 'delivered' });
    const c = await customers.create(key, base);
    await customers.update(key, c, { ...base, status: 'delivered' });
    const rows = await database.commissions.toArray();
    expect(rows.map((r) => r.customerId).sort()).toEqual([a, b, c].sort());
    expect(rows.every((r) => r.amountSen === 60_000 && r.status === 'expected')).toBe(true);
  });

  it('edits amount, marks received, totals, and is removed with the customer', async () => {
    const customers = createCustomerRepo(database);
    const repo = createCommissionRepo(database);
    const a = await customers.create(key, { ...base, status: 'delivered' });
    const b = await customers.create(key, { ...base, status: 'delivered' });
    const [ra, rb] = await database.commissions.toArray();
    await repo.setAmount(ra!.id, 80_000);
    await expect(repo.setAmount(ra!.id, -1)).rejects.toThrow();
    await repo.markReceived(rb!.id, true);
    expect(commissionTotals(await database.commissions.toArray())).toEqual({ units: 2, totalSen: 140_000, receivedSen: 60_000, pendingSen: 80_000 });
    await repo.markReceived(rb!.id, false);
    expect((await database.commissions.get(rb!.id))?.receivedAt).toBeUndefined();
    await customers.remove(a);
    await customers.remove(b);
    expect(await database.commissions.count()).toBe(0);
  });
});
