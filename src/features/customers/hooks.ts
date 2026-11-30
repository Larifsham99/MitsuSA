import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db/db';
import type { Activity, Customer, ID } from '@/core/db/types';

export interface AsyncData<T> {
  data: T | undefined;
  error: string | undefined;
  loading: boolean;
}

const wrap = <T,>(data: T | undefined): AsyncData<T> => ({ data, error: undefined, loading: data === undefined });

export function useCustomers(): AsyncData<Customer[]> {
  return wrap(useLiveQuery(() => db.customers.orderBy('updatedAt').reverse().toArray(), []));
}

export function useCustomer(id: ID | undefined): AsyncData<Customer | null> {
  return wrap(useLiveQuery(async () => (id ? ((await db.customers.get(id)) ?? null) : null), [id]));
}

export function useActivities(customerId?: ID, limit = 50): AsyncData<Activity[]> {
  return wrap(useLiveQuery(
    () =>
      customerId
        ? db.activities.where('[customerId+at]').between([customerId, -Infinity], [customerId, Infinity]).reverse().limit(limit).toArray()
        : db.activities.orderBy('at').reverse().limit(limit).toArray(),
    [customerId, limit],
  ));
}
