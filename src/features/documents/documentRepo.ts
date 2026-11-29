import { decryptBytes, decryptJSON, encryptBytes, encryptJSON } from '@/core/crypto/crypto';
import { db, newId, type MitsuDB } from '@/core/db/db';
import type { DocumentRecord, DocumentSecure, ID } from '@/core/db/types';

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'];

export interface DocumentUpload {
  customerId: ID;
  applicationId?: ID;
  typeId: string;
  typeLabel: string;
  fileName: string;
  mime: string;
  bytes: ArrayBuffer;
  note?: string;
}

export function validateUpload(u: Pick<DocumentUpload, 'mime' | 'bytes' | 'fileName'>): string | undefined {
  if (!ACCEPTED_MIME.includes(u.mime)) return `Jenis fail tidak disokong (${u.mime || 'tidak diketahui'}). Gunakan gambar atau PDF.`;
  if (u.bytes.byteLength === 0) return 'Fail kosong';
  if (u.bytes.byteLength > MAX_DOCUMENT_BYTES) return `Fail terlalu besar (maks ${MAX_DOCUMENT_BYTES / 1024 / 1024} MB)`;
  if (!u.fileName.trim()) return 'Nama fail diperlukan';
  return undefined;
}

/**
 * IMPORTANT: never use Dexie `modify()`/`update()` on documents — Dexie's clone step turns the
 * encrypted ArrayBuffer into a plain object. Always read the row and `put` it back.
 */
export async function patchDocuments(database: MitsuDB, rows: DocumentRecord[], patch: (d: DocumentRecord) => DocumentRecord): Promise<void> {
  if (rows.length) await database.documents.bulkPut(rows.map(patch));
}

export function createDocumentRepo(database: MitsuDB = db) {
  return {
    async add(key: CryptoKey, u: DocumentUpload): Promise<ID> {
      const err = validateUpload(u);
      if (err) throw new Error(err);
      if (!(await database.customers.get(u.customerId))) throw new Error('Pelanggan tidak dijumpai');
      const rec: DocumentRecord = {
        id: newId(),
        customerId: u.customerId,
        applicationId: u.applicationId,
        typeId: u.typeId,
        typeLabel: u.typeLabel,
        mime: u.mime,
        size: u.bytes.byteLength,
        metaEnc: await encryptJSON<DocumentSecure>(key, { fileName: u.fileName.trim(), note: u.note?.trim() || undefined }),
        data: await encryptBytes(key, u.bytes),
        createdAt: Date.now(),
      };
      await database.documents.add(rec);
      return rec.id;
    },

    /** Decrypts the file into a File object (for viewing, downloading or sharing). */
    async open(key: CryptoKey, id: ID): Promise<File> {
      const rec = await database.documents.get(id);
      if (!rec) throw new Error('Dokumen tidak dijumpai');
      const [meta, bytes] = await Promise.all([decryptJSON<DocumentSecure>(key, rec.metaEnc), decryptBytes(key, rec.data)]);
      return new File([bytes], meta.fileName, { type: rec.mime });
    },

    async setType(id: ID, typeId: string, typeLabel: string) {
      const rec = await database.documents.get(id);
      if (!rec) throw new Error('Dokumen tidak dijumpai');
      await patchDocuments(database, [rec], (d) => ({ ...d, typeId, typeLabel }));
    },

    async remove(id: ID) {
      await database.documents.delete(id);
    },

    async totalBytes(customerId?: ID): Promise<number> {
      const rows = customerId ? await database.documents.where('customerId').equals(customerId).toArray() : await database.documents.toArray();
      return rows.reduce((s, d) => s + d.data.byteLength, 0);
    },
  };
}

export const documentRepo = createDocumentRepo();

/** Which checklist types are satisfied by the given documents. */
export function checklistProgress(typeIds: string[], docs: { typeId: string }[]): { done: string[]; missing: string[] } {
  const have = new Set(docs.map((d) => d.typeId));
  return { done: typeIds.filter((t) => have.has(t)), missing: typeIds.filter((t) => !have.has(t)) };
}
