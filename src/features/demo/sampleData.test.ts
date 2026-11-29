import { beforeEach, describe, expect, it } from 'vitest';
import { generateDataKey } from '@/core/crypto/crypto';
import { MitsuDB } from '@/core/db/db';
import { createCustomerRepo } from '@/features/customers/customerRepo';
import { currentPrice } from '@/features/vehicles/vehicleRepo';
import { DEMO_CUSTOMER_NAME, SAMPLE_CATALOG, createDemoCustomer, loadSampleCatalog } from './sampleData';

let database: MitsuDB;
beforeEach(async () => {
  database = new MitsuDB(`test-demo-${Math.random()}`);
  await database.open();
});

describe('sample data', () => {
  it('loads Xforce, Xpander and Triton with all listed variants and peninsular prices', async () => {
    const r = await loadSampleCatalog(database);
    const total = SAMPLE_CATALOG.reduce((s, m) => s + m.variants.length, 0);
    expect(r).toEqual({ modelsAdded: 3, variantsAdded: total, pricesAdded: total, variantsUpdated: 0 });
    const premium = (await database.vehicleVariants.toArray()).find((v) => v.name === 'Premium AT')!;
    expect(premium.colors).toEqual(['White Diamond', 'Graphite Gray']);
    expect(premium.engine).toContain('184PS / 430Nm');
    const models = await database.vehicleModels.toArray();
    expect(models.map((m) => m.name).sort()).toEqual(['Triton', 'Xforce', 'Xpander']);
    const athlete = (await database.vehicleVariants.toArray()).find((v) => v.name === 'Athlete AT')!;
    expect(currentPrice(await database.vehiclePrices.where('variantId').equals(athlete.id).toArray(), 'peninsular')?.otrPriceSen).toBe(15_998_000);
  });

  it('is idempotent and never overwrites user data', async () => {
    await database.vehicleModels.add({ id: 'mine', name: 'xpander', segment: 'MPV', active: true, sortOrder: 1, createdAt: 1, updatedAt: 1 });
    await database.vehicleVariants.add({ id: 'v', modelId: 'mine', name: 'Plus', colors: ['Putih'], active: true, createdAt: 1, updatedAt: 1 });
    const r1 = await loadSampleCatalog(database);
    expect(r1.modelsAdded).toBe(2); // Xpander already existed
    const xpVariants = await database.vehicleVariants.where('modelId').equals('mine').toArray();
    expect(xpVariants.map((v) => v.name).sort()).toEqual(['Plus', 'Standard']);
    const plus = xpVariants.find((v) => v.name === 'Plus')!;
    expect(plus.colors).toEqual(['Putih']); // user's colours untouched
    expect(plus.specs).toContain('360'); // but empty specs filled in
    expect(await loadSampleCatalog(database)).toEqual({ modelsAdded: 0, variantsAdded: 0, pricesAdded: 0, variantsUpdated: 0 });
  });

  it('upgrades a catalog loaded by the earlier sample version (fills blanks, keeps edits)', async () => {
    await database.vehicleModels.add({ id: 'xp', name: 'Xpander', segment: 'MPV', active: true, sortOrder: 1, createdAt: 1, updatedAt: 1 });
    await database.vehicleVariants.add({ id: 'b', modelId: 'xp', name: 'Base', engine: '1.5L', transmission: '4AT', colors: [], active: true, createdAt: 1, updatedAt: 1 });
    const r = await loadSampleCatalog(database);
    expect(r.variantsUpdated).toBe(1);
    const base = (await database.vehicleVariants.get('b'))!;
    expect(base.name).toBe('Base'); // name kept
    expect(base.colors).toHaveLength(4);
    expect(base.engine).toBe('1.5L MIVEC · 105PS / 141Nm');
  });

  it('creates an encrypted, tagged demo customer with follow-up and an engine-computed scenario', async () => {
    const key = await generateDataKey();
    const id = await createDemoCustomer(key, database);
    const c = await createCustomerRepo(database).get(key, id);
    expect(c).toMatchObject({ name: DEMO_CUSTOMER_NAME, tags: ['demo'], status: 'prospect' });
    expect(JSON.stringify(await database.customers.get(id))).not.toContain('Demo');
    expect(await database.followUps.where('customerId').equals(id).count()).toBe(1);
    const s = (await database.loanScenarios.where('customerId').equals(id).toArray())[0]!;
    // 109,980 − 10% = 98,982 × 2.6% × 9 = 23,161.79 → 122,143.79 / 108 = 1,130.96
    expect(s.result.loanSen).toBe(9_898_200);
    expect(s.result.monthlySen).toBe(113_096);
  });
});
