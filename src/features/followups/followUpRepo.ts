import { decryptJSON, encryptJSON, encryptString } from '@/core/crypto/crypto';
import { db, newId, type MitsuDB } from '@/core/db/db';
import type { ActivityRecord, FollowUpRecord, FollowUpSecure, FollowUpType, ID } from '@/core/db/types';
import { formatDate } from '@/core/format';
import { FOLLOW_UP_TYPE_LABELS } from './labels';

export interface FollowUpInput {
  customerId: ID;
  type: FollowUpType;
  dueAt: number;
  note?: string;
}

async function encSecure(key: CryptoKey, s: FollowUpSecure): Promise<string | undefined> {
  const clean: FollowUpSecure = {};
  if (s.note?.trim()) clean.note = s.note.trim();
  if (s.outcome?.trim()) clean.outcome = s.outcome.trim();
  return Object.keys(clean).length ? encryptJSON(key, clean) : undefined;
}

export function createFollowUpRepo(database: MitsuDB = db) {
  const tables = [database.followUps, database.customers, database.activities];

  /** Keeps customers.nextFollowUpAt = earliest pending follow-up (used by lists & sorting). */
  async function syncCustomer(customerId: ID) {
    const pending = await database.followUps.where('[customerId+status]').equals([customerId, 'pending']).toArray();
    const next = pending.length ? Math.min(...pending.map((f) => f.dueAt)) : undefined;
    const c = await database.customers.get(customerId);
    if (c && c.nextFollowUpAt !== next) await database.customers.update(customerId, { nextFollowUpAt: next });
  }

  async function activity(key: CryptoKey, customerId: ID, type: ActivityRecord['type'], summary: string, at: number): Promise<ActivityRecord> {
    return { id: newId(), customerId, type, at, enc: await encryptString(key, summary) };
  }

  async function create(key: CryptoKey, input: FollowUpInput): Promise<ID> {
    if (!Number.isFinite(input.dueAt)) throw new Error('Tarikh follow-up tidak sah');
    if (!(await database.customers.get(input.customerId))) throw new Error('Pelanggan tidak dijumpai');
    const now = Date.now();
    const rec: FollowUpRecord = {
      id: newId(), customerId: input.customerId, type: input.type, status: 'pending', dueAt: input.dueAt,
      enc: await encSecure(key, { note: input.note }), createdAt: now, updatedAt: now,
    };
    const act = await activity(key, input.customerId, 'follow_up_set',
      `Follow-up ${FOLLOW_UP_TYPE_LABELS[input.type].toLowerCase()} dijadualkan: ${formatDate(input.dueAt)}${input.note?.trim() ? ` – ${input.note.trim()}` : ''}`, now);
    await database.transaction('rw', tables, async () => {
      await database.followUps.add(rec);
      await database.activities.add(act);
      await syncCustomer(input.customerId);
    });
    return rec.id;
  }

  async function requirePending(id: ID) {
    const f = await database.followUps.get(id);
    if (!f) throw new Error('Follow-up tidak dijumpai');
    return f;
  }

  return {
    create,
    syncCustomer,

    /** Marks done with an optional outcome, and optionally schedules the next one. */
    async complete(key: CryptoKey, id: ID, opts: { outcome?: string; next?: Omit<FollowUpInput, 'customerId'> } = {}): Promise<void> {
      const f = await requirePending(id);
      if (f.status !== 'pending') throw new Error('Follow-up ini sudah ditutup');
      const now = Date.now();
      // Keep the existing note; store note + outcome together.
      const existing: FollowUpSecure = f.enc ? await decryptJSON<FollowUpSecure>(key, f.enc) : {};
      const enc = await encSecure(key, { ...existing, outcome: opts.outcome });
      const act = await activity(key, f.customerId, 'follow_up_done',
        `Follow-up ${FOLLOW_UP_TYPE_LABELS[f.type].toLowerCase()} selesai${opts.outcome?.trim() ? `: ${opts.outcome.trim()}` : ''}`, now);
      await database.transaction('rw', tables, async () => {
        await database.followUps.update(id, { status: 'done', completedAt: now, updatedAt: now, enc });
        await database.activities.add(act);
        await database.customers.update(f.customerId, { updatedAt: now });
        await syncCustomer(f.customerId);
      });
      if (opts.next) await create(key, { ...opts.next, customerId: f.customerId });
    },

    async skip(id: ID): Promise<void> {
      const f = await requirePending(id);
      const now = Date.now();
      await database.transaction('rw', tables, async () => {
        await database.followUps.update(id, { status: 'skipped', completedAt: now, updatedAt: now });
        await syncCustomer(f.customerId);
      });
    },

    async reschedule(id: ID, dueAt: number): Promise<void> {
      if (!Number.isFinite(dueAt)) throw new Error('Tarikh tidak sah');
      const f = await requirePending(id);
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
