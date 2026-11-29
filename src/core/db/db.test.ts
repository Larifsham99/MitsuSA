import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA_VERSION, MitsuDB, SCHEMA_VERSIONS } from './db';
import { createSettingsRepo, DEFAULT_SETTINGS } from '@/features/settings/settingsRepo';

describe('database schema', () => {
  it('opens at the current schema version with all tables', async () => {
    const d = new MitsuDB(`test-schema-${Math.random()}`);
    await d.open();
    expect(d.verno).toBe(CURRENT_SCHEMA_VERSION);
    expect(d.tables.map((t) => t.name).sort()).toEqual(
      ['activities', 'bankRates', 'banks', 'commissions', 'customers', 'documents', 'followUps', 'loanApplications', 'loanScenarios', 'messageTemplates', 'meta', 'settings', 'vehicleModels', 'vehiclePrices', 'vehicleVariants'].sort(),
    );
  });

  it('settings fall back to defaults and persist overrides', async () => {
    const d = new MitsuDB(`test-settings-${Math.random()}`);
    const s = createSettingsRepo(d);
    expect(await s.getAll()).toEqual(DEFAULT_SETTINGS);
    await s.set('security', { autoLockMinutes: 10 });
    expect((await s.getAll()).security.autoLockMinutes).toBe(10);
    expect((await s.getAll()).leadSources).toEqual(DEFAULT_SETTINGS.leadSources);
  });
});

describe('migrations', () => {
  it('upgrades a v1 database to the current version without losing data', async () => {
    const name = `test-mig-${Math.random()}`;
    const v1 = new Dexie(name);
    v1.version(1).stores(SCHEMA_VERSIONS[1]!);
    await v1.open();
    await v1.table('customers').add({ id: 'c1', status: 'lead', source: 'x', tags: [], createdAt: 1, updatedAt: 1, statusChangedAt: 1, enc: 'v1.a.b' });
    await v1.table('vehicleModels').add({ id: 'm1', name: 'Triton', segment: 'Pickup', active: true, sortOrder: 1, createdAt: 1, updatedAt: 1 });
    await v1.table('meta').put({ key: 'vault', value: { version: 1 } });
    v1.close();

    const current = new MitsuDB(name);
    await current.open();
    expect(current.verno).toBe(CURRENT_SCHEMA_VERSION);
    expect(await current.customers.get('c1')).toMatchObject({ enc: 'v1.a.b' });
    expect(await current.vehicleModels.count()).toBe(1);
    expect(await current.meta.get('vault')).toBeDefined();
    expect(await current.banks.count()).toBe(0);
  });

  it('v4 → v5 creates expected commissions for delivered customers', async () => {
    const name = `test-mig5-${Math.random()}`;
    const old = new Dexie(name);
    for (const v of [1, 2, 3, 4]) old.version(v).stores(SCHEMA_VERSIONS[v]!);
    await old.open();
    const c = { source: 'x', tags: [], createdAt: 1, updatedAt: 1, enc: 'v1.a.b' };
    await old.table('customers').bulkAdd([
      { ...c, id: 'd', status: 'delivered', statusChangedAt: new Date(2026, 9, 15).getTime() },
      { ...c, id: 'l', status: 'lead', statusChangedAt: 1 },
    ]);
    await old.table('settings').put({ key: 'commission', value: { defaultAmountSen: 50_000 } });
    old.close();
    const current = new MitsuDB(name);
    await current.open();
    const rows = await current.commissions.toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ customerId: 'd', amountSen: 50_000, status: 'expected', period: '2026-10' });
  });

  it('v2 → v3 converts each nextFollowUpAt into a pending follow-up', async () => {
    const name = `test-mig3-${Math.random()}`;
    const v2 = new Dexie(name);
    v2.version(1).stores(SCHEMA_VERSIONS[1]!);
    v2.version(2).stores(SCHEMA_VERSIONS[2]!);
    await v2.open();
    const c = { status: 'lead', source: 'x', tags: [], createdAt: 1, updatedAt: 1, statusChangedAt: 1, enc: 'v1.a.b' };
    await v2.table('customers').bulkAdd([{ ...c, id: 'a', nextFollowUpAt: 1000 }, { ...c, id: 'b' }]);
    v2.close();

    const current = new MitsuDB(name);
    await current.open();
    const fus = await current.followUps.toArray();
    expect(fus).toHaveLength(1);
    expect(fus[0]).toMatchObject({ customerId: 'a', dueAt: 1000, status: 'pending', type: 'other' });
    expect(fus[0]!.enc).toBeUndefined();
    expect((await current.customers.get('a'))?.nextFollowUpAt).toBe(1000);
  });
});
