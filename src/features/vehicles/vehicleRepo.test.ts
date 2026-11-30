import { beforeEach, describe, expect, it } from 'vitest';
import { MitsuDB } from '@/core/db/db';
import type { VehiclePrice } from '@/core/db/types';
import { createVehicleRepo, currentPrice, upcomingPrice } from './vehicleRepo';

let database: MitsuDB;
let repo: ReturnType<typeof createVehicleRepo>;

beforeEach(async () => {
  database = new MitsuDB(`test-veh-${Math.random()}`);
  await database.open();
  repo = createVehicleRepo(database);
});

const variant = (modelId: string) => ({ modelId, name: '2.4 Athlete AT', colors: ['Putih'], active: true });

describe('vehicleRepo', () => {
  it('creates models and rejects duplicate names (case-insensitive)', async () => {
    await repo.createModel({ name: 'Triton', segment: 'Pickup', active: true });
    await expect(repo.createModel({ name: 'triton', segment: 'Pickup', active: true })).rejects.toThrow('sudah wujud');
    await expect(repo.createModel({ name: ' ', segment: 'Pickup', active: true })).rejects.toThrow();
  });

  it('cascades model deletion to variants, prices and customer references', async () => {
    const mId = await repo.createModel({ name: 'Xpander', segment: 'MPV', active: true });
    const vId = await repo.createVariant(variant(mId));
    await repo.addPrice({ variantId: vId, region: 'peninsular', otrPriceSen: 10_000_000, effectiveFrom: 1 });
    await database.customers.add({ id: 'c1', name: 'C', phone: '60123456789', status: 'lead', source: 'x', tags: [], createdAt: 1, updatedAt: 1, statusChangedAt: 1, interestedModelId: mId, interestedVariantId: vId });
    await repo.removeModel(mId);
    expect(await database.vehicleVariants.count()).toBe(0);
    expect(await database.vehiclePrices.count()).toBe(0);
    const c = await database.customers.get('c1');
    expect(c?.interestedModelId).toBeUndefined();
    expect(c?.interestedVariantId).toBeUndefined();
  });

  it('validates prices', async () => {
    const mId = await repo.createModel({ name: 'ASX', segment: 'SUV', active: true });
    const vId = await repo.createVariant(variant(mId));
    await expect(repo.addPrice({ variantId: vId, region: 'sabah', otrPriceSen: 0, effectiveFrom: 1 })).rejects.toThrow();
    await expect(repo.addPrice({ variantId: vId, region: 'sabah', otrPriceSen: 1.5, effectiveFrom: 1 })).rejects.toThrow();
    await expect(repo.addPrice({ variantId: 'nope', region: 'sabah', otrPriceSen: 100, effectiveFrom: 1 })).rejects.toThrow();
  });
});

describe('currentPrice', () => {
  const p = (o: Partial<VehiclePrice>): VehiclePrice => ({ id: Math.random().toString(), variantId: 'v', region: 'peninsular', otrPriceSen: 100, effectiveFrom: 0, createdAt: 0, ...o });
  const prices = [
    p({ otrPriceSen: 100, effectiveFrom: 10 }),
    p({ otrPriceSen: 200, effectiveFrom: 20 }),
    p({ otrPriceSen: 300, effectiveFrom: 30 }),
    p({ otrPriceSen: 999, effectiveFrom: 20, region: 'sabah' }),
  ];
  it('returns latest price effective at the given time per region', () => {
    expect(currentPrice(prices, 'peninsular', 25)?.otrPriceSen).toBe(200);
    expect(currentPrice(prices, 'peninsular', 30)?.otrPriceSen).toBe(300);
    expect(currentPrice(prices, 'peninsular', 5)).toBeUndefined();
    expect(currentPrice(prices, 'sabah', 25)?.otrPriceSen).toBe(999);
    expect(currentPrice(prices, 'sarawak', 25)).toBeUndefined();
  });
  it('prefers the most recently entered row on same effective date', () => {
    const list = [p({ otrPriceSen: 1, effectiveFrom: 10, createdAt: 1 }), p({ otrPriceSen: 2, effectiveFrom: 10, createdAt: 2 })];
    expect(currentPrice(list, 'peninsular', 10)?.otrPriceSen).toBe(2);
  });
  it('finds the next upcoming price', () => {
    expect(upcomingPrice(prices, 'peninsular', 15)?.otrPriceSen).toBe(200);
    expect(upcomingPrice(prices, 'peninsular', 30)).toBeUndefined();
  });
});
