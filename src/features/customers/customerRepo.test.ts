import { beforeEach, describe, expect, it } from 'vitest';
import { MitsuDB } from '@/core/db/db';
import type { Customer } from '@/core/db/types';
import { createCustomerRepo, type CustomerInput } from './customerRepo';
import { filterCustomers } from './customerSearch';

let database: MitsuDB;
let repo: ReturnType<typeof createCustomerRepo>;

const base: CustomerInput = { name: 'Ahmad bin Ali', phone: '60123456789', icNumber: '900101145678', status: 'lead', source: 'Walk-in', tags: ['triton'] };

beforeEach(async () => {
  database = new MitsuDB(`test-crm-${Math.random()}`);
  await database.open();
  repo = createCustomerRepo(database);
});

describe('customerRepo', () => {
  it('stores and reads customers as normal records', async () => {
    const id = await repo.create(base);
    expect(await database.customers.get(id)).toMatchObject({ name: 'Ahmad bin Ali', phone: '60123456789', icNumber: '900101145678', status: 'lead' });
    expect(await repo.get(id)).toMatchObject({ name: 'Ahmad bin Ali' });
  });

  it('validates required fields', async () => {
    await expect(repo.create({ ...base, name: '  ' })).rejects.toThrow('Nama');
    await expect(repo.create({ ...base, phone: '' })).rejects.toThrow('telefon');
  });

  it('logs created, status change and update activities', async () => {
    const id = await repo.create(base);
    await repo.update(id, { ...base, status: 'prospect' });
    await repo.setStatus(id, 'booking');
    const acts = await database.activities.where('customerId').equals(id).sortBy('at');
    expect(acts.map((a) => a.type)).toEqual(expect.arrayContaining(['created', 'status_changed', 'updated']));
    expect(acts.some((a) => a.summary === 'Status: Prospek → Booking')).toBe(true);
    expect((await repo.get(id))?.status).toBe('booking');
  });

  it('removes optional fields on update when cleared, and keeps the derived follow-up date', async () => {
    const id = await repo.create({ ...base, email: 'a@b.my' });
    await database.customers.update(id, { nextFollowUpAt: 123 });
    await repo.update(id, { ...base, email: '' });
    const c = await repo.get(id);
    expect(c?.email).toBeUndefined();
    expect(c?.nextFollowUpAt).toBe(123);
  });

  it('adds notes and deletes customer with its activities', async () => {
    const id = await repo.create(base);
    await repo.addNote(id, 'call', 'Berminat Triton Athlete');
    await expect(repo.addNote(id, 'note', '   ')).rejects.toThrow();
    expect(await database.activities.where('customerId').equals(id).count()).toBe(2);
    await repo.remove(id);
    expect(await database.customers.count()).toBe(0);
    expect(await database.activities.count()).toBe(0);
  });

  it('persists across a new DB connection (simulated reload)', async () => {
    const id = await repo.create(base);
    database.close();
    const reopened = new MitsuDB(database.name);
    await reopened.open();
    expect(await createCustomerRepo(reopened).get(id)).toMatchObject({ name: 'Ahmad bin Ali' });
  });
});

describe('filterCustomers', () => {
  const mk = (o: Partial<Customer>) =>
    ({ id: Math.random().toString(), status: 'lead', source: 'Walk-in', tags: [], createdAt: 1, updatedAt: 1, statusChangedAt: 1, name: 'X', phone: '60111111111', ...o }) as Customer;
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
