import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db/db';
import type { VehicleModel, VehiclePrice, VehicleVariant } from '@/core/db/types';

export interface Catalog {
  models: VehicleModel[];
  variants: VehicleVariant[];
  prices: VehiclePrice[];
  modelById: Map<string, VehicleModel>;
  variantById: Map<string, VehicleVariant>;
  pricesByVariant: Map<string, VehiclePrice[]>;
}

export function useCatalog(): Catalog | undefined {
  return useLiveQuery(async () => {
    const [models, variants, prices] = await Promise.all([
      db.vehicleModels.orderBy('sortOrder').toArray(),
      db.vehicleVariants.toArray(),
      db.vehiclePrices.toArray(),
    ]);
    variants.sort((a, b) => a.name.localeCompare(b.name, 'ms'));
    const pricesByVariant = new Map<string, VehiclePrice[]>();
    for (const p of prices) {
      const list = pricesByVariant.get(p.variantId) ?? [];
      list.push(p);
      pricesByVariant.set(p.variantId, list);
    }
    return {
      models,
      variants,
      prices,
      modelById: new Map(models.map((m) => [m.id, m])),
      variantById: new Map(variants.map((v) => [v.id, v])),
      pricesByVariant,
    };
  }, []);
}
