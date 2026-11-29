import { beforeEach, describe, expect, it } from 'vitest';
import { generateDataKey } from '@/core/crypto/crypto';
import { MitsuDB } from '@/core/db/db';
import { createCustomerRepo } from '@/features/customers/customerRepo';
import { decryptActivityCached, decryptFollowUpCached } from '@/features/customers/hooks';
import { createFollowUpRepo } from './followUpRepo';

let database: MitsuDB;
let key: CryptoKey;
let repo: ReturnType<typeof createFollowUpRepo>;
let cid: string;

beforeEach(async () => {
  database = new MitsuDB(`test-fu-${Math.random()}`);
  await database.open();
  key = await generateDataKey();
  repo = createFollowUpRepo(database);
  cid = await createCustomerRepo(database).create(key, { name: 'Aminah', phone: '60123456789', status: 'lead', source: '', tags: [] });
});

const next = async () => (await database.customers.get(cid))?.nextFollowUpAt;

describe('followUpRepo', () => {
  it('creates encrypted follow-ups and keeps customer.nextFollowUpAt = earliest pending', async () => {
    const a = await repo.create(key, { customerId: cid, type: 'call', dueAt: 5000, note: 'Tanya pasal Triton merah' });
    await repo.create(key, { customerId: cid, type: 'meeting', dueAt: 3000 });
    expect(await next()).toBe(3000);
    const raw = await database.followUps.get(a);
    expect(JSON.stringify(raw)).not.toContain('Triton');
    expect((await decryptFollowUpCached(raw!, key)).note).toBe('Tanya pasal Triton merah');
  });

  it('complete keeps note, stores outcome, logs activity and schedules the next one', async () => {
    const a = await repo.create(key, { customerId: cid, type: 'call', dueAt: 1000, note: 'Nota asal' });
    await repo.complete(key, a, { outcome: 'Setuju test drive', next: { type: 'test_drive', dueAt: 9000 } });
    const done = await decryptFollowUpCached((await database.followUps.get(a))!, key);
    expect(done).toMatchObject({ status: 'done', note: 'Nota asal', outcome: 'Setuju test drive' });
    expect(done.completedAt).toBeDefined();
    expect(await next()).toBe(9000);
    const acts = await Promise.all((await database.activities.where('customerId').equals(cid).toArray()).map((x) => decryptActivityCached(x, key)));
    expect(acts.some((x) => x.type === 'follow_up_done' && x.summary.includes('Setuju test drive'))).toBe(true);
    await expect(repo.complete(key, a)).rejects.toThrow('sudah ditutup');
  });

  it('skip, reschedule and remove update the customer next date', async () => {
    const a = await repo.create(key, { customerId: cid, type: 'call', dueAt: 1000 });
    const b = await repo.create(key, { customerId: cid, type: 'call', dueAt: 2000 });
    await repo.reschedule(a, 4000);
    expect(await next()).toBe(2000);
    await repo.skip(b);
    expect(await next()).toBe(4000);
    await repo.remove(a);
    expect(await next()).toBeUndefined();
  });

  it('handles migrated rows without encrypted payload', async () => {
    await database.followUps.add({ id: 'm', customerId: cid, type: 'other', status: 'pending', dueAt: 1, createdAt: 1, updatedAt: 1 });
    await repo.complete(key, 'm', { outcome: 'ok' });
    expect((await decryptFollowUpCached((await database.followUps.get('m'))!, key)).outcome).toBe('ok');
  });

  it('rejects unknown customer and is deleted with the customer', async () => {
    await expect(repo.create(key, { customerId: 'nope', type: 'call', dueAt: 1 })).rejects.toThrow();
    await repo.create(key, { customerId: cid, type: 'call', dueAt: 1 });
    await createCustomerRepo(database).remove(cid);
    expect(await database.followUps.count()).toBe(0);
  });
});
