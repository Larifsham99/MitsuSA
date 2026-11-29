import { db, newId, periodOf, type MitsuDB } from '@/core/db/db';
import type { Commission, ID } from '@/core/db/types';

/**
 * Creates an "expected" commission for a delivered customer if none exists yet.
 * Must run inside a transaction that includes `commissions` and `settings` (Dexie-only work, no crypto).
 */
export async function ensureCommission(database: MitsuDB, customerId: ID, deliveredAt: number): Promise<void> {
  if (await database.commissions.where('customerId').equals(customerId).count()) return;
  const setting = (await database.settings.get('commission'))?.value as { defaultAmountSen?: number } | undefined;
  const now = Date.now();
  await database.commissions.add({
    id: newId(), customerId, amountSen: setting?.defaultAmountSen ?? 0, status: 'expected',
    period: periodOf(deliveredAt), createdAt: now, updatedAt: now,
  });
}

export function createCommissionRepo(database: MitsuDB = db) {
  return {
    async setAmount(id: ID, amountSen: number) {
      if (!Number.isSafeInteger(amountSen) || amountSen < 0) throw new Error('Jumlah komisen tidak sah');
      await database.commissions.update(id, { amountSen, updatedAt: Date.now() });
    },
    async markReceived(id: ID, received: boolean) {
      const now = Date.now();
      await database.commissions.update(id, received ? { status: 'received', receivedAt: now, updatedAt: now } : { status: 'expected', receivedAt: undefined, updatedAt: now });
    },
    async remove(id: ID) {
      await database.commissions.delete(id);
    },
  };
}

export const commissionRepo = createCommissionRepo();

export interface CommissionTotals {
  units: number;
  totalSen: number;
  receivedSen: number;
  pendingSen: number;
}

export function commissionTotals(rows: Commission[]): CommissionTotals {
  const totalSen = rows.reduce((s, r) => s + r.amountSen, 0);
  const receivedSen = rows.filter((r) => r.status === 'received').reduce((s, r) => s + r.amountSen, 0);
  return { units: rows.length, totalSen, receivedSen, pendingSen: totalSen - receivedSen };
}
