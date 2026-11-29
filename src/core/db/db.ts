import Dexie, { type EntityTable } from 'dexie';
import type {
  ActivityRecord,
  CustomerRecord,
  MetaRecord,
  SettingRecord,
  VehicleModel,
  VehiclePrice,
  VehicleVariant,
} from './types';

export const DB_NAME = 'mitsusa';

/**
 * Schema migrations.
 * RULE: never edit a released version — always add a new `version(n)` with an `upgrade()` when needed.
 * Only indexed fields are listed; other fields are stored but not indexed.
 */
export const SCHEMA_VERSIONS: Record<number, Record<string, string>> = {
  1: {
    customers: 'id, status, source, updatedAt, createdAt, nextFollowUpAt, interestedModelId, interestedVariantId, *tags',
    activities: 'id, customerId, at, [customerId+at]',
    vehicleModels: 'id, name, active, sortOrder',
    vehicleVariants: 'id, modelId, active',
    vehiclePrices: 'id, variantId, [variantId+region+effectiveFrom]',
    settings: 'key',
    meta: 'key',
  },
};

export const CURRENT_SCHEMA_VERSION = Math.max(...Object.keys(SCHEMA_VERSIONS).map(Number));

export class MitsuDB extends Dexie {
  customers!: EntityTable<CustomerRecord, 'id'>;
  activities!: EntityTable<ActivityRecord, 'id'>;
  vehicleModels!: EntityTable<VehicleModel, 'id'>;
  vehicleVariants!: EntityTable<VehicleVariant, 'id'>;
  vehiclePrices!: EntityTable<VehiclePrice, 'id'>;
  settings!: EntityTable<SettingRecord, 'key'>;
  meta!: EntityTable<MetaRecord, 'key'>;

  constructor(name = DB_NAME) {
    super(name);
    this.version(1).stores(SCHEMA_VERSIONS[1]!);
    // Future example:
    // this.version(2).stores({ ...newTables }).upgrade(async (tx) => { ... });
  }
}

export const db = new MitsuDB();

export function newId(): string {
  return globalThis.crypto.randomUUID();
}
