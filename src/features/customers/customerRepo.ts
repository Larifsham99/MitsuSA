import { decryptJSON, decryptString, encryptJSON, encryptString } from '@/core/crypto/crypto';
import { db, newId, type MitsuDB } from '@/core/db/db';
import type {
  Activity,
  ActivityRecord,
  ActivityType,
  Customer,
  CustomerMeta,
  CustomerRecord,
  CustomerSecure,
  CustomerStatus,
  ID,
} from '@/core/db/types';
import { CUSTOMER_STATUS_LABELS } from './customerLabels';
import { ensureCommission } from '@/features/commissions/commissionRepo';

export type CustomerInput = Omit<CustomerMeta, 'id' | 'createdAt' | 'updatedAt' | 'statusChangedAt'> & CustomerSecure;

const SECURE_FIELDS = [
  'name',
  'phone',
  'icNumber',
  'email',
  'address',
  'occupation',
  'employer',
  'monthlyIncomeSen',
  'notes',
] as const satisfies readonly (keyof CustomerSecure)[];

type MetaInput = Omit<CustomerMeta, 'id' | 'createdAt' | 'updatedAt' | 'statusChangedAt'>;

function splitCustomer(input: CustomerInput): { meta: MetaInput; secure: CustomerSecure } {
  const secure: Record<string, unknown> = {};
  const meta: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if ((SECURE_FIELDS as readonly string[]).includes(k)) {
      if (v !== undefined && v !== '') secure[k] = v;
    } else meta[k] = v;
  }
  return { meta: meta as MetaInput, secure: secure as unknown as CustomerSecure };
}

export async function decryptCustomer(record: CustomerRecord, key: CryptoKey): Promise<Customer> {
  const { enc, ...meta } = record;
  const secure = await decryptJSON<CustomerSecure>(key, enc);
  return { ...meta, ...secure };
}

export async function decryptActivity(record: ActivityRecord, key: CryptoKey): Promise<Activity> {
  const { enc, ...rest } = record;
  return { ...rest, summary: await decryptString(key, enc) };
}

export function createCustomerRepo(database: MitsuDB = db) {
  async function logActivity(key: CryptoKey, customerId: ID, type: ActivityType, summary: string, at = Date.now()) {
    const rec: ActivityRecord = { id: newId(), customerId, type, at, enc: await encryptString(key, summary) };
    await database.activities.add(rec);
    return rec;
  }

  return {
    logActivity,

    async create(key: CryptoKey, input: CustomerInput): Promise<ID> {
      if (!input.name.trim()) throw new Error('Nama pelanggan diperlukan');
      if (!input.phone) throw new Error('No. telefon diperlukan');
      const { meta, secure } = splitCustomer({ ...input, name: input.name.trim() });
      const now = Date.now();
      const record: CustomerRecord = { ...meta, id: newId(), createdAt: now, updatedAt: now, statusChangedAt: now, enc: await encryptJSON(key, secure) };
      const enc = await encryptString(key, 'Pelanggan ditambah');
      await database.transaction('rw', [database.customers, database.activities, database.commissions, database.settings], async () => {
        await database.customers.add(record);
        await database.activities.add({ id: newId(), customerId: record.id, type: 'created', at: now, enc });
        if (record.status === 'delivered') await ensureCommission(database, record.id, now);
      });
      return record.id;
    },

    async get(key: CryptoKey, id: ID): Promise<Customer | undefined> {
      const rec = await database.customers.get(id);
      return rec ? decryptCustomer(rec, key) : undefined;
    },

    async update(key: CryptoKey, id: ID, input: CustomerInput): Promise<void> {
      const existing = await database.customers.get(id);
      if (!existing) throw new Error('Pelanggan tidak dijumpai');
      if (!input.name.trim()) throw new Error('Nama pelanggan diperlukan');
      const { meta, secure } = splitCustomer({ ...input, name: input.name.trim() });
      const now = Date.now();
      const record: CustomerRecord = {
        ...meta,
        id,
        createdAt: existing.createdAt,
        updatedAt: now,
        statusChangedAt: existing.status !== meta.status ? now : existing.statusChangedAt,
        enc: await encryptJSON(key, secure),
      };
      const activities: ActivityRecord[] = [];
      if (existing.status !== record.status) {
        activities.push({
          id: newId(),
          customerId: id,
          type: 'status_changed',
          at: now,
          enc: await encryptString(
            key,
            `Status: ${CUSTOMER_STATUS_LABELS[existing.status]} → ${CUSTOMER_STATUS_LABELS[record.status]}`,
          ),
        });
      }
      activities.push({ id: newId(), customerId: id, type: 'updated', at: now, enc: await encryptString(key, 'Maklumat dikemas kini') });
      await database.transaction('rw', [database.customers, database.activities, database.commissions, database.settings], async () => {
        await database.customers.put(record);
        await database.activities.bulkAdd(activities);
        if (record.status === 'delivered' && existing.status !== 'delivered') await ensureCommission(database, id, now);
      });
    },

    async setStatus(key: CryptoKey, id: ID, status: CustomerStatus): Promise<void> {
      const existing = await database.customers.get(id);
      if (!existing) throw new Error('Pelanggan tidak dijumpai');
      if (existing.status === status) return;
      const now = Date.now();
      const enc = await encryptString(key, `Status: ${CUSTOMER_STATUS_LABELS[existing.status]} → ${CUSTOMER_STATUS_LABELS[status]}`);
      await database.transaction('rw', [database.customers, database.activities, database.commissions, database.settings], async () => {
        await database.customers.update(id, { status, updatedAt: now, statusChangedAt: now });
        await database.activities.add({ id: newId(), customerId: id, type: 'status_changed', at: now, enc });
        if (status === 'delivered') await ensureCommission(database, id, now);
      });
    },

    async addNote(key: CryptoKey, id: ID, type: Extract<ActivityType, 'note' | 'call' | 'meeting'>, text: string) {
      if (!text.trim()) throw new Error('Catatan kosong');
      const now = Date.now();
      await logActivity(key, id, type, text.trim(), now);
      await database.customers.update(id, { updatedAt: now });
    },

    async deleteActivity(activityId: ID) {
      await database.activities.delete(activityId);
    },

    /** Deletes the customer and all related records. */
    async remove(id: ID): Promise<void> {
      await database.transaction('rw', [database.customers, database.activities, database.loanScenarios, database.followUps, database.loanApplications, database.documents, database.commissions], async () => {
        await database.activities.where('customerId').equals(id).delete();
        await database.commissions.where('customerId').equals(id).delete();
        await database.loanApplications.where('customerId').equals(id).delete();
        await database.documents.where('customerId').equals(id).delete();
        await database.followUps.where('customerId').equals(id).delete();
        await database.loanScenarios.where('customerId').equals(id).delete();
        await database.customers.delete(id);
      });
    },
  };
}

export const customerRepo = createCustomerRepo();
