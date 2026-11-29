import { useLiveQuery } from 'dexie-react-hooks';
import { decryptJSON } from '@/core/crypto/crypto';
import { db } from '@/core/db/db';
import { cachedDecrypt } from '@/core/db/decryptCache';
import type { ApplicationSecure, DocumentInfo, DocumentRecord, DocumentSecure, ID, LoanApplication, LoanApplicationRecord } from '@/core/db/types';
import { useDecrypted, type AsyncData } from '@/features/customers/hooks';
import { useKey } from '@/features/security/VaultProvider';

function decryptApp(r: LoanApplicationRecord, key: CryptoKey): Promise<LoanApplication> {
  const { enc, ...meta } = r;
  if (!enc) return Promise.resolve(meta);
  return cachedDecrypt(enc, () => decryptJSON<ApplicationSecure>(key, enc)).then((s) => ({ ...meta, ...s }));
}

export function useApplications(customerId?: ID): AsyncData<LoanApplication[]> {
  const key = useKey();
  const rows = useLiveQuery(
    () => (customerId
      ? db.loanApplications.where('[customerId+createdAt]').between([customerId, -Infinity], [customerId, Infinity]).reverse().toArray()
      : db.loanApplications.orderBy('updatedAt').reverse().toArray()),
    [customerId],
  );
  return useDecrypted<LoanApplicationRecord, LoanApplication>(rows, (r) => decryptApp(r, key));
}

export function useApplication(id: ID | undefined): AsyncData<LoanApplication | null> {
  const key = useKey();
  const rows = useLiveQuery(async () => {
    const r = id ? await db.loanApplications.get(id) : undefined;
    return r ? [r] : [];
  }, [id]);
  const res = useDecrypted<LoanApplicationRecord, LoanApplication>(rows, (r) => decryptApp(r, key));
  return { ...res, data: res.data ? (res.data[0] ?? null) : undefined };
}

/** Document metadata only (file bytes are decrypted on demand when opened). */
export function useDocuments(customerId: ID | undefined): AsyncData<DocumentInfo[]> {
  const key = useKey();
  const rows = useLiveQuery(
    // Don't keep encrypted file bytes in React state — strip them in the query.
    async () => (customerId ? (await db.documents.where('customerId').equals(customerId).sortBy('createdAt')).map(({ data: _d, ...r }) => { void _d; return r; }) : []),
    [customerId],
  );
  return useDecrypted<Omit<DocumentRecord, 'data'>, DocumentInfo>(rows, (r) => {
    const { metaEnc, ...meta } = r;
    return cachedDecrypt(metaEnc, () => decryptJSON<DocumentSecure>(key, metaEnc)).then((s) => ({ ...meta, ...s }));
  });
}
