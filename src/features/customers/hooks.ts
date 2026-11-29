import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db } from '@/core/db/db';
import { cacheKey, cachedDecrypt } from '@/core/db/decryptCache';
import type { Activity, ActivityRecord, Customer, CustomerRecord, ID } from '@/core/db/types';
import { useKey } from '@/features/security/VaultProvider';
import { decryptActivity, decryptCustomer } from './customerRepo';

export interface AsyncData<T> {
  data: T | undefined;
  error: string | undefined;
  loading: boolean;
}

/** Decrypts live-query rows asynchronously (Web Crypto can't run inside a Dexie liveQuery). */
function useDecrypted<R, T>(rows: R[] | undefined, decrypt: (r: R) => Promise<T>): AsyncData<T[]> {
  const [state, setState] = useState<AsyncData<T[]>>({ data: undefined, error: undefined, loading: true });
  useEffect(() => {
    if (!rows) return;
    let cancelled = false;
    Promise.all(rows.map(decrypt)).then(
      (data) => !cancelled && setState({ data, error: undefined, loading: false }),
      (e: unknown) => !cancelled && setState({ data: undefined, error: e instanceof Error ? e.message : 'Gagal menyahsulit data', loading: false }),
    );
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);
  return state;
}

export function useCustomers(): AsyncData<Customer[]> {
  const key = useKey();
  const rows = useLiveQuery(() => db.customers.orderBy('updatedAt').reverse().toArray(), []);
  return useDecrypted<CustomerRecord, Customer>(rows, (r) => cachedDecrypt(cacheKey('c', r.id, r.updatedAt), () => decryptCustomer(r, key)));
}

export function useCustomer(id: ID | undefined): AsyncData<Customer | null> {
  const key = useKey();
  const rows = useLiveQuery(async () => {
    if (!id) return [];
    const r = await db.customers.get(id);
    return r ? [r] : [];
  }, [id]);
  const res = useDecrypted<CustomerRecord, Customer>(rows, (r) => cachedDecrypt(cacheKey('c', r.id, r.updatedAt), () => decryptCustomer(r, key)));
  return { ...res, data: res.data ? (res.data[0] ?? null) : undefined };
}

export function useActivities(customerId?: ID, limit = 50): AsyncData<Activity[]> {
  const key = useKey();
  const rows = useLiveQuery(
    () =>
      customerId
        ? db.activities.where('[customerId+at]').between([customerId, -Infinity], [customerId, Infinity]).reverse().limit(limit).toArray()
        : db.activities.orderBy('at').reverse().limit(limit).toArray(),
    [customerId, limit],
  );
  return useDecrypted<ActivityRecord, Activity>(rows, (r) => cachedDecrypt(cacheKey('a', r.id, r.at), () => decryptActivity(r, key)));
}
