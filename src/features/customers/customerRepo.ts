import { db, newId, type MitsuDB } from '@/core/db/db';
import type { ActivityRecord, ActivityType, Customer, CustomerMeta, CustomerRecord, CustomerSecure, CustomerStatus, ID } from '@/core/db/types';
import { CUSTOMER_STATUS_LABELS } from './customerLabels';
import { ensureCommission } from '@/features/commissions/commissionRepo';

export type CustomerInput = Omit<CustomerMeta, 'id' | 'createdAt' | 'updatedAt' | 'statusChangedAt'> & CustomerSecure;

const KEPT_FIELDS = ['buyerType', 'companyName', 'companyRegNo', 'pdpaPurposes', 'pdpaConsentAt'] as const;

/** Drops empty optional values so cleared fields are really removed. */
function clean(input: CustomerInput): CustomerInput {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) if (v !== undefined && v !== '') out[k] = v;
  return { ...(out as unknown as CustomerInput), tags: input.tags ?? [] };
}

export function createCustomerRepo(database: MitsuDB = db) {
  const activity = (customerId: ID, type: ActivityType, summary: string, at = Date.now()): ActivityRecord => ({ id: newId(), customerId, type, at, summary });
  const writeTables = [database.customers, database.activities, database.commissions, database.settings];

  async function logActivity(customerId: ID, type: ActivityType, summary: string, at = Date.now()) {
    const rec = activity(customerId, type, summary, at);
    await database.activities.add(rec);
    return rec;
  }

  return {
    logActivity,

    async create(input: CustomerInput): Promise<ID> {
      if (!input.name?.trim()) throw new Error('Nama pelanggan diperlukan');
      if (!input.phone) throw new Error('No. telefon diperlukan');
      const now = Date.now();
      const record: CustomerRecord = { ...clean({ ...input, name: input.name.trim() }), id: newId(), createdAt: now, updatedAt: now, statusChangedAt: now };
      await database.transaction('rw', writeTables, async () => {
        await database.customers.add(record);
        await database.activities.add(activity(record.id, 'created', 'Pelanggan ditambah', now));
        if (record.status === 'delivered') await ensureCommission(database, record.id, now);
      });
      return record.id;
    },

    async get(id: ID): Promise<Customer | undefined> {
      return database.customers.get(id);
    },

    async update(id: ID, input: CustomerInput): Promise<void> {
      const existing = await database.customers.get(id);
      if (!existing) throw new Error('Pelanggan tidak dijumpai');
      if (!input.name?.trim()) throw new Error('Nama pelanggan diperlukan');
      const now = Date.now();
      const statusChanged = existing.status !== input.status;
      // Fields the customer form doesn't edit (set by the online form / sales order) are kept.
      const kept = Object.fromEntries(KEPT_FIELDS.filter((k) => !(k in input) && existing[k] !== undefined).map((k) => [k, existing[k]]));
      const record: CustomerRecord = {
        ...kept,
        ...clean({ ...input, name: input.name.trim() }),
        id,
        createdAt: existing.createdAt,
        updatedAt: now,
        statusChangedAt: statusChanged ? now : existing.statusChangedAt,
        // Derived from follow-ups; keep it (the form doesn't edit it).
        ...(existing.nextFollowUpAt !== undefined ? { nextFollowUpAt: existing.nextFollowUpAt } : {}),
      };
      const acts: ActivityRecord[] = [];
      if (statusChanged) acts.push(activity(id, 'status_changed', `Status: ${CUSTOMER_STATUS_LABELS[existing.status]} → ${CUSTOMER_STATUS_LABELS[record.status]}`, now));
      acts.push(activity(id, 'updated', 'Maklumat dikemas kini', now));
      await database.transaction('rw', writeTables, async () => {
        await database.customers.put(record);
        await database.activities.bulkAdd(acts);
        if (record.status === 'delivered' && existing.status !== 'delivered') await ensureCommission(database, id, now);
      });
    },

    async setStatus(id: ID, status: CustomerStatus): Promise<void> {
      const existing = await database.customers.get(id);
      if (!existing) throw new Error('Pelanggan tidak dijumpai');
      if (existing.status === status) return;
      const now = Date.now();
      await database.transaction('rw', writeTables, async () => {
        await database.customers.update(id, { status, updatedAt: now, statusChangedAt: now });
        await database.activities.add(activity(id, 'status_changed', `Status: ${CUSTOMER_STATUS_LABELS[existing.status]} → ${CUSTOMER_STATUS_LABELS[status]}`, now));
        if (status === 'delivered') await ensureCommission(database, id, now);
      });
    },

    async addNote(id: ID, type: Extract<ActivityType, 'note' | 'call' | 'meeting'>, text: string) {
      if (!text.trim()) throw new Error('Catatan kosong');
      const now = Date.now();
      await logActivity(id, type, text.trim(), now);
      await database.customers.update(id, { updatedAt: now });
    },

    async deleteActivity(activityId: ID) {
      await database.activities.delete(activityId);
    },

    /** Deletes the customer and all related records. */
    async remove(id: ID): Promise<void> {
      await database.transaction('rw', [database.customers, database.activities, database.loanScenarios, database.followUps, database.loanApplications, database.documents, database.commissions, database.salesOrders], async () => {
        await database.activities.where('customerId').equals(id).delete();
        await database.commissions.where('customerId').equals(id).delete();
        await database.salesOrders.where('customerId').equals(id).delete();
        await database.loanApplications.where('customerId').equals(id).delete();
        await database.documents.where('customerId').equals(id).delete();
        await database.loanScenarios.where('customerId').equals(id).delete();
        await database.followUps.where('customerId').equals(id).delete();
        await database.customers.delete(id);
      });
    },
  };
}

export const customerRepo = createCustomerRepo();
