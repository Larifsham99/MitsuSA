import { db, newId, type MitsuDB } from '@/core/db/db';
import type { ActivityRecord, FollowUpRecord, FollowUpType, ID } from '@/core/db/types';
import { formatDate } from '@/core/format';
import { FOLLOW_UP_TYPE_LABELS } from './labels';

export interface FollowUpInput {
  customerId: ID;
  type: FollowUpType;
  dueAt: number;
  note?: string;
}

export function createFollowUpRepo(database: MitsuDB = db) {
  const tables = [database.followUps, database.customers, database.activities];
  const activity = (customerId: ID, type: ActivityRecord['type'], summary: string, at: number): ActivityRecord => ({ id: newId(), customerId, type, at, summary });

  /** Keeps customers.nextFollowUpAt = earliest pending follow-up (used by lists & sorting). */
  async function syncCustomer(customerId: ID) {
    const pending = await database.followUps.where('[customerId+status]').equals([customerId, 'pending']).toArray();
    const next = pending.length ? Math.min(...pending.map((f) => f.dueAt)) : undefined;
    const c = await database.customers.get(customerId);
    if (c && c.nextFollowUpAt !== next) await database.customers.update(customerId, { nextFollowUpAt: next });
  }

  async function create(input: FollowUpInput): Promise<ID> {
    if (!Number.isFinite(input.dueAt)) throw new Error('Tarikh follow-up tidak sah');
    if (!(await database.customers.get(input.customerId))) throw new Error('Pelanggan tidak dijumpai');
    const now = Date.now();
    const note = input.note?.trim() || undefined;
    const rec: FollowUpRecord = { id: newId(), customerId: input.customerId, type: input.type, status: 'pending', dueAt: input.dueAt, ...(note ? { note } : {}), createdAt: now, updatedAt: now };
    const act = activity(input.customerId, 'follow_up_set', `Follow-up ${FOLLOW_UP_TYPE_LABELS[input.type].toLowerCase()} dijadualkan: ${formatDate(input.dueAt)}${note ? ` – ${note}` : ''}`, now);
    await database.transaction('rw', tables, async () => {
      await database.followUps.add(rec);
      await database.activities.add(act);
      await syncCustomer(input.customerId);
    });
    return rec.id;
  }

  async function requireFollowUp(id: ID) {
    const f = await database.followUps.get(id);
    if (!f) throw new Error('Follow-up tidak dijumpai');
    return f;
  }

  return {
    create,
    syncCustomer,

    /** Marks done with an optional outcome, and optionally schedules the next one. */
    async complete(id: ID, opts: { outcome?: string; next?: Omit<FollowUpInput, 'customerId'> } = {}): Promise<void> {
      const f = await requireFollowUp(id);
      if (f.status !== 'pending') throw new Error('Follow-up ini sudah ditutup');
      const now = Date.now();
      const outcome = opts.outcome?.trim() || undefined;
      const act = activity(f.customerId, 'follow_up_done', `Follow-up ${FOLLOW_UP_TYPE_LABELS[f.type].toLowerCase()} selesai${outcome ? `: ${outcome}` : ''}`, now);
      await database.transaction('rw', tables, async () => {
        await database.followUps.update(id, { status: 'done', completedAt: now, updatedAt: now, outcome });
        await database.activities.add(act);
        await database.customers.update(f.customerId, { updatedAt: now });
        await syncCustomer(f.customerId);
      });
      if (opts.next) await create({ ...opts.next, customerId: f.customerId });
    },

    async skip(id: ID): Promise<void> {
      const f = await requireFollowUp(id);
      const now = Date.now();
      await database.transaction('rw', tables, async () => {
        await database.followUps.update(id, { status: 'skipped', completedAt: now, updatedAt: now });
        await syncCustomer(f.customerId);
      });
    },

    async reschedule(id: ID, dueAt: number): Promise<void> {
      if (!Number.isFinite(dueAt)) throw new Error('Tarikh tidak sah');
      const f = await requireFollowUp(id);
      if (f.status !== 'pending') throw new Error('Follow-up ini sudah ditutup');
      await database.transaction('rw', tables, async () => {
        await database.followUps.update(id, { dueAt, updatedAt: Date.now() });
        await syncCustomer(f.customerId);
      });
    },

    async remove(id: ID): Promise<void> {
      const f = await database.followUps.get(id);
      if (!f) return;
      await database.transaction('rw', tables, async () => {
        await database.followUps.delete(id);
        await syncCustomer(f.customerId);
      });
    },
  };
}

export const followUpRepo = createFollowUpRepo();
