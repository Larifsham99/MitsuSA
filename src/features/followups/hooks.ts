import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db/db';
import type { FollowUp, FollowUpRecord, ID, MessageTemplate } from '@/core/db/types';
import { decryptFollowUpCached, useDecrypted, type AsyncData } from '@/features/customers/hooks';
import { useKey } from '@/features/security/VaultProvider';

/** All pending follow-ups (oldest due first) plus recently closed ones. */
export function useFollowUps(opts: { customerId?: ID; closedLimit?: number } = {}): AsyncData<FollowUp[]> {
  const key = useKey();
  const { customerId, closedLimit = 50 } = opts;
  const rows = useLiveQuery(async () => {
    const pending = customerId
      ? await db.followUps.where('[customerId+status]').equals([customerId, 'pending']).sortBy('dueAt')
      : await db.followUps.where('[status+dueAt]').between(['pending', -Infinity], ['pending', Infinity]).toArray();
    const closed = (customerId
      ? await db.followUps.where('customerId').equals(customerId).filter((f) => f.status !== 'pending').toArray()
      : await db.followUps.where('status').anyOf('done', 'skipped').toArray()
    ).sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0)).slice(0, closedLimit);
    return [...pending, ...closed];
  }, [customerId, closedLimit]);
  return useDecrypted<FollowUpRecord, FollowUp>(rows, (r) => decryptFollowUpCached(r, key));
}

export function useTemplates(): MessageTemplate[] | undefined {
  return useLiveQuery(() => db.messageTemplates.orderBy('sortOrder').toArray(), []);
}
