import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db/db';
import type { DocumentInfo, ID, LoanApplication } from '@/core/db/types';
import type { AsyncData } from '@/features/customers/hooks';

const wrap = <T,>(data: T | undefined): AsyncData<T> => ({ data, error: undefined, loading: data === undefined });

export function useApplications(customerId?: ID): AsyncData<LoanApplication[]> {
  return wrap(useLiveQuery(
    () => (customerId
      ? db.loanApplications.where('[customerId+createdAt]').between([customerId, -Infinity], [customerId, Infinity]).reverse().toArray()
      : db.loanApplications.orderBy('updatedAt').reverse().toArray()),
    [customerId],
  ));
}

export function useApplication(id: ID | undefined): AsyncData<LoanApplication | null> {
  return wrap(useLiveQuery(async () => (id ? ((await db.loanApplications.get(id)) ?? null) : null), [id]));
}

/** Document metadata only — file bytes are loaded on demand when opened. */
export function useDocuments(customerId: ID | undefined): AsyncData<DocumentInfo[]> {
  return wrap(useLiveQuery(
    async () => (customerId ? (await db.documents.where('customerId').equals(customerId).sortBy('createdAt')).map(({ data: _d, ...r }) => { void _d; return r; }) : []),
    [customerId],
  ));
}
