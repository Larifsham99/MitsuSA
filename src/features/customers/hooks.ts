import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db } from '@/core/db/db';
import { cachedDecrypt } from '@/core/db/decryptCache';
import { decryptJSON, decryptString } from '@/core/crypto/crypto';
import type { Activity, ActivityRecord, Customer, CustomerRecord, CustomerSecure, FollowUp, FollowUpRecord, FollowUpSecure, ID } from '@/core/db/types';
import { useKey } from '@/features/security/VaultProvider';

export interface AsyncData<T> {
  data: T | undefined;
  error: string | undefined;
  loading: boolean;
}

/** Decrypts live-query rows asynchronously (Web Crypto can't run inside a Dexie liveQuery). */
export function useDecrypted<R, T>(rows: R[] | undefined, decrypt: (r: R) => Promise<T>): AsyncData<T[]> {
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

/** Decrypts only the secure payload (cached by ciphertext) and merges it with fresh meta fields. */
export function decryptCustomerCached(r: CustomerRecord, key: CryptoKey): Promise<Customer> {
  const { enc, ...meta } = r;
  return cachedDecrypt(enc, () => decryptJSON<CustomerSecure>(key, enc)).then((secure) => ({ ...meta, ...secure }));
}

export function decryptActivityCached(r: ActivityRecord, key: CryptoKey): Promise<Activity> {
  const { enc, ...meta } = r;
  return cachedDecrypt(enc, () => decryptString(key, enc)).then((summary) => ({ ...meta, summary }));
}

export function decryptFollowUpCached(r: FollowUpRecord, key: CryptoKey): Promise<FollowUp> {
  const { enc, ...meta } = r;
  if (!enc) return Promise.resolve({ ...meta });
  return cachedDecrypt(enc, () => decryptJSON<FollowUpSecure>(key, enc)).then((secure) => ({ ...meta, ...secure }));
}

export function useCustomers(): AsyncData<Customer[]> {
  const key = useKey();
  const rows = useLiveQuery(() => db.customers.orderBy('updatedAt').reverse().toArray(), []);
  return useDecrypted<CustomerRecord, Customer>(rows, (r) => decryptCustomerCached(r, key));
}

export function useCustomer(id: ID | undefined): AsyncData<Customer | null> {
  const key = useKey();
  const rows = useLiveQuery(async () => {
    if (!id) return [];
    const r = await db.customers.get(id);
    return r ? [r] : [];
  }, [id]);
  const res = useDecrypted<CustomerRecord, Customer>(rows, (r) => decryptCustomerCached(r, key));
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
  return useDecrypted<ActivityRecord, Activity>(rows, (r) => decryptActivityCached(r, key));
}
