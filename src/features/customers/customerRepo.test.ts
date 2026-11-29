import { beforeEach, describe, expect, it } from 'vitest';
import { MitsuDB } from '@/core/db/db';
import { generateDataKey } from '@/core/crypto/crypto';
import { createCustomerRepo, decryptActivity, type CustomerInput } from './customerRepo';
import { filterCustomers } from './customerSearch';

let database: MitsuDB;
let key: CryptoKey;
let repo: ReturnType<typeof createCustomerRepo>;

const base: CustomerInput = {
  name: 'Ahmad bin Ali',
  phone: '60123456789',
  icNumber: '900101145678',
  status: 'lead',
  source: 'Walk-in',
  tags: ['triton'],
};

beforeEach(async () => {
  database = new MitsuDB(`test-crm-${Math.random()}`);
  await database.open();
  key = await generateDataKey();
  repo = createCustomerRepo(database);
});

describe('customerRepo', () => {
  it('stores sensitive fields encrypted at rest', async () => {
    const id = await repo.create(key, base);
    const raw = await database.customers.get(id);
    const json = JSON.stringify(raw);
    expect(json).not.toContain('Ahmad');
    expect(json).not.toContain('60123456789');
    expect(json).not.toContain('900101145678');
    expect(raw?.status).toBe('lead');
    const c = await repo.get(key, id);
    expect(c).toMatchObject({ name: 'Ahmad bin Ali', phone: '60123456789', icNumber: '900101145678' });
  });

  it('cannot decrypt with a different key', async () => {
    const id = await repo.create(key, base);
    const other = await generateDataKey();
    await expect(repo.get(other, id)).rejects.toThrow();
  });

  it('validates required fields', async () => {
    await expect(repo.create(key, { ...base, name: '  ' })).rejects.toThrow('Nama');
    await expect(repo.create(key, { ...base, phone: '' })).rejects.toThrow('telefon');
  });

  it('logs created, status change and update activities', async () => {
    const id = await repo.create(key, base);
    await repo.update(key, id, { ...base, status: 'prospect' });
    await repo.setStatus(key, id, 'booking');
    const acts = await Promise.all(
      (await database.activities.where('customerId').equals(id).sortBy('at')).map((a) => decryptActivity(a, key)),
    );
    expect(acts.map((a) => a.type)).toEqual(expect.arrayContaining(['created', 'status_changed', 'updated']));
    expect(acts.some((a) => a.summary === 'Status: Prospek → Booking')).toBe(true);
    expect((await repo.get(key, id))?.status).toBe('booking');
  });

  it('removes optional fields on update when cleared', async () => {
    const id = await repo.create(key, { ...base, email: 'a@b.my' });
    await repo.update(key, id, { ...base, email: '' });
    expect((await repo.get(key, id))?.email).toBeUndefined();
  });

  it('sets and clears follow-up date', async () => {
    const id = await repo.create(key, base);
    const at = Date.UTC(2030, 0, 1);
    await repo.setFollowUp(key, id, at);
    expect((await database.customers.get(id))?.nextFollowUpAt).toBe(at);
    await repo.setFollowUp(key, id, undefined);
    expect((await database.customers.get(id))?.nextFollowUpAt).toBeUndefined();
    expect(await database.customers.where('nextFollowUpAt').above(0).count()).toBe(0);
  });

  it('adds notes and deletes customer with its activities', async () => {
    const id = await repo.create(key, base);
    await repo.addNote(key, id, 'call', 'Berminat Triton Athlete');
    await expect(repo.addNote(key, id, 'note', '   ')).rejects.toThrow();
    expect(await database.activities.where('customerId').equals(id).count()).toBe(2);
    await repo.remove(id);
    expect(await database.customers.count()).toBe(0);
    expect(await database.activities.count()).toBe(0);
  });

  it('persists across a new DB connection (simulated reload)', async () => {
    const name = database.name;
    const id = await repo.create(key, base);
    database.close();
    const reopened = new MitsuDB(name);
    await reopened.open();
    expect(await createCustomerRepo(reopened).get(key, id)).toMatchObject({ name: 'Ahmad bin Ali' });
  });
});

describe('filterCustomers', () => {
  const mk = (o: Partial<import('@/core/db/types').Customer>) =>
    ({ id: Math.random().toString(), status: 'lead', source: 'Walk-in', tags: [], createdAt: 1, updatedAt: 1, statusChangedAt: 1, name: 'X', phone: '60111111111', ...o }) as import('@/core/db/types').Customer;
  const list = [
    mk({ name: 'Ahmad Ali', phone: '60123456789', updatedAt: 3 }),
    mk({ name: 'Siti Aminah', phone: '60198765432', icNumber: '900101145678', status: 'booking', updatedAt: 2 }),
    mk({ name: 'Raj Kumar', status: 'lost', tags: ['xpander'], updatedAt: 1 }),
  ];
  it('searches by name, phone (local format), IC and tags', () => {
    expect(filterCustomers(list, { query: 'ahmad', status: 'all', sort: 'updated' })).toHaveLength(1);
    expect(filterCustomers(list, { query: '012-345', status: 'all', sort: 'updated' })[0]?.name).toBe('Ahmad Ali');
    expect(filterCustomers(list, { query: '900101', status: 'all', sort: 'updated' })[0]?.name).toBe('Siti Aminah');
    expect(filterCustomers(list, { query: 'xpander', status: 'all', sort: 'updated' })[0]?.name).toBe('Raj Kumar');
  });
  it('filters by status and active pipeline, and sorts', () => {
    expect(filterCustomers(list, { query: '', status: 'active', sort: 'updated' })).toHaveLength(2);
    expect(filterCustomers(list, { query: '', status: 'booking', sort: 'updated' })).toHaveLength(1);
    expect(filterCustomers(list, { query: '', status: 'all', sort: 'name' }).map((c) => c.name)).toEqual(['Ahmad Ali', 'Raj Kumar', 'Siti Aminah']);
  });
});
