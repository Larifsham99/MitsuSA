import { db, newId, type MitsuDB } from '@/core/db/db';
import type { ID, PriceRegion, VehicleModel, VehiclePrice, VehicleVariant } from '@/core/db/types';

export type ModelInput = Pick<VehicleModel, 'name' | 'segment' | 'description' | 'active'>;
export type VariantInput = Omit<VehicleVariant, 'id' | 'createdAt' | 'updatedAt'>;
export type PriceInput = Omit<VehiclePrice, 'id' | 'createdAt'>;

/** Picks the price in effect at `at` (latest effectiveFrom ≤ at) for a region. */
export function currentPrice(prices: VehiclePrice[], region: PriceRegion, at = Date.now()): VehiclePrice | undefined {
  let best: VehiclePrice | undefined;
  for (const p of prices) {
    if (p.region !== region || p.effectiveFrom > at) continue;
    if (!best || p.effectiveFrom > best.effectiveFrom || (p.effectiveFrom === best.effectiveFrom && p.createdAt > best.createdAt)) best = p;
  }
  return best;
}

/** Upcoming (future-dated) price for a region, if any. */
export function upcomingPrice(prices: VehiclePrice[], region: PriceRegion, at = Date.now()): VehiclePrice | undefined {
  return prices
    .filter((p) => p.region === region && p.effectiveFrom > at)
    .sort((a, b) => a.effectiveFrom - b.effectiveFrom)[0];
}

export function createVehicleRepo(database: MitsuDB = db) {
  return {
    async createModel(input: ModelInput): Promise<ID> {
      const name = input.name.trim();
      if (!name) throw new Error('Nama model diperlukan');
      const dup = await database.vehicleModels.filter((m) => m.name.toLowerCase() === name.toLowerCase()).count();
      if (dup) throw new Error(`Model "${name}" sudah wujud`);
      const now = Date.now();
      const sortOrder = (await database.vehicleModels.count()) + 1;
      const model: VehicleModel = { ...input, name, segment: input.segment.trim(), id: newId(), sortOrder, createdAt: now, updatedAt: now };
      await database.vehicleModels.add(model);
      return model.id;
    },

    async updateModel(id: ID, input: ModelInput): Promise<void> {
      const name = input.name.trim();
      if (!name) throw new Error('Nama model diperlukan');
      const dup = await database.vehicleModels.filter((m) => m.id !== id && m.name.toLowerCase() === name.toLowerCase()).count();
      if (dup) throw new Error(`Model "${name}" sudah wujud`);
      await database.vehicleModels.update(id, { ...input, name, segment: input.segment.trim(), updatedAt: Date.now() });
    },

    /** Deletes a model with its variants and prices; clears references on customers. */
    async removeModel(id: ID): Promise<void> {
      await database.transaction('rw', [database.vehicleModels, database.vehicleVariants, database.vehiclePrices, database.customers], async () => {
        const variantIds = (await database.vehicleVariants.where('modelId').equals(id).primaryKeys()) as ID[];
        await database.vehiclePrices.where('variantId').anyOf(variantIds).delete();
        await database.vehicleVariants.bulkDelete(variantIds);
        await database.customers.where('interestedModelId').equals(id).modify((c) => {
          delete c.interestedModelId;
          delete c.interestedVariantId;
        });
        await database.vehicleModels.delete(id);
      });
    },

    async createVariant(input: VariantInput): Promise<ID> {
      const name = input.name.trim();
      if (!name) throw new Error('Nama varian diperlukan');
      if (!(await database.vehicleModels.get(input.modelId))) throw new Error('Model tidak dijumpai');
      const now = Date.now();
      const v: VehicleVariant = { ...input, name, id: newId(), createdAt: now, updatedAt: now };
      await database.vehicleVariants.add(v);
      return v.id;
    },

    async updateVariant(id: ID, input: VariantInput): Promise<void> {
      const name = input.name.trim();
      if (!name) throw new Error('Nama varian diperlukan');
      await database.vehicleVariants.update(id, { ...input, name, updatedAt: Date.now() });
    },

    async removeVariant(id: ID): Promise<void> {
      await database.transaction('rw', [database.vehicleVariants, database.vehiclePrices, database.customers], async () => {
        await database.vehiclePrices.where('variantId').equals(id).delete();
        await database.customers.where('interestedVariantId').equals(id).modify((c) => {
          delete c.interestedVariantId;
        });
        await database.vehicleVariants.delete(id);
      });
    },

    async addPrice(input: PriceInput): Promise<ID> {
      if (!Number.isSafeInteger(input.otrPriceSen) || input.otrPriceSen <= 0) throw new Error('Harga mesti lebih daripada RM 0');
      if (!(await database.vehicleVariants.get(input.variantId))) throw new Error('Varian tidak dijumpai');
      const p: VehiclePrice = { ...input, id: newId(), createdAt: Date.now() };
      await database.vehiclePrices.add(p);
      return p.id;
    },

    async removePrice(id: ID): Promise<void> {
      await database.vehiclePrices.delete(id);
    },
  };
}

export const vehicleRepo = createVehicleRepo();
