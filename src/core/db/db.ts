import Dexie, { type EntityTable, type Transaction } from 'dexie';
import { stampMiddleware } from '../sync/stamp';
import type {
  ActivityRecord,
  Commission,
  SalesOrder,
  Bank,
  BankRate,
  LoanScenario,
  CustomerRecord,
  DocumentRecord,
  FollowUpRecord,
  LoanApplicationRecord,
  MessageTemplate,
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
  // v2 (Fasa 2): banks, rates, saved loan scenarios. Additive only — no data transform needed.
  2: {
    banks: 'id, name, active, sortOrder',
    bankRates: 'id, bankId, active, effectiveFrom',
    loanScenarios: 'id, customerId, createdAt, [customerId+createdAt]',
  },
  // v3 (Fasa 3): follow-ups as first-class records, WhatsApp templates.
  3: {
    followUps: 'id, customerId, status, dueAt, [status+dueAt], [customerId+status]',
    messageTemplates: 'id, category, sortOrder',
  },
  // v4 (Fasa 4A): loan applications tracker, encrypted documents.
  4: {
    loanApplications: 'id, customerId, bankId, status, updatedAt, [customerId+createdAt]',
    documents: 'id, customerId, applicationId, typeId, createdAt',
  },
  // v5 (Fasa 4B): simple commission tracker.
  5: {
    commissions: 'id, &customerId, period, status',
  },
  // v6: vehicle sales orders (VSO + PDPA forms). Additive only.
  6: {
    salesOrders: 'id, customerId, createdAt, [customerId+createdAt]',
  },
};

export function periodOf(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** v4 → v5: customers already delivered get an expected commission (default amount from settings, else 0). */
export async function migrateV5(tx: Transaction): Promise<void> {
  const setting = (await tx.table<SettingRecord>('settings').get('commission'))?.value as { defaultAmountSen?: number } | undefined;
  const amountSen = setting?.defaultAmountSen ?? 0;
  const now = Date.now();
  const rows: Commission[] = [];
  await tx.table<CustomerRecord>('customers').each((c) => {
    if (c.status !== 'delivered') return;
    rows.push({ id: newId(), customerId: c.id, amountSen, status: 'expected', period: periodOf(c.statusChangedAt), createdAt: now, updatedAt: now });
  });
  if (rows.length) await tx.table<Commission>('commissions').bulkAdd(rows);
}

/** v2 → v3: each customer's single `nextFollowUpAt` becomes a pending follow-up row. */
export async function migrateV3(tx: Transaction): Promise<void> {
  const now = Date.now();
  const rows: FollowUpRecord[] = [];
  await tx.table<CustomerRecord>('customers').each((c) => {
    if (c.nextFollowUpAt === undefined) return;
    rows.push({ id: newId(), customerId: c.id, type: 'other', status: 'pending', dueAt: c.nextFollowUpAt, createdAt: now, updatedAt: now });
  });
  if (rows.length) await tx.table<FollowUpRecord>('followUps').bulkAdd(rows);
}

export const CURRENT_SCHEMA_VERSION = Math.max(...Object.keys(SCHEMA_VERSIONS).map(Number));

export class MitsuDB extends Dexie {
  customers!: EntityTable<CustomerRecord, 'id'>;
  activities!: EntityTable<ActivityRecord, 'id'>;
  vehicleModels!: EntityTable<VehicleModel, 'id'>;
  vehicleVariants!: EntityTable<VehicleVariant, 'id'>;
  vehiclePrices!: EntityTable<VehiclePrice, 'id'>;
  settings!: EntityTable<SettingRecord, 'key'>;
  meta!: EntityTable<MetaRecord, 'key'>;
  banks!: EntityTable<Bank, 'id'>;
  bankRates!: EntityTable<BankRate, 'id'>;
  loanScenarios!: EntityTable<LoanScenario, 'id'>;
  followUps!: EntityTable<FollowUpRecord, 'id'>;
  messageTemplates!: EntityTable<MessageTemplate, 'id'>;
  loanApplications!: EntityTable<LoanApplicationRecord, 'id'>;
  documents!: EntityTable<DocumentRecord, 'id'>;
  commissions!: EntityTable<Commission, 'id'>;
  salesOrders!: EntityTable<SalesOrder, 'id'>;

  constructor(name = DB_NAME) {
    super(name);
    this.use(stampMiddleware);
    this.version(1).stores(SCHEMA_VERSIONS[1]!);
    this.version(2).stores(SCHEMA_VERSIONS[2]!);
    this.version(3).stores(SCHEMA_VERSIONS[3]!).upgrade(migrateV3);
    this.version(4).stores(SCHEMA_VERSIONS[4]!);
    this.version(5).stores(SCHEMA_VERSIONS[5]!).upgrade(migrateV5);
    this.version(6).stores(SCHEMA_VERSIONS[6]!);
  }
}

export const db = new MitsuDB();

export function newId(): string {
  return globalThis.crypto.randomUUID();
}
