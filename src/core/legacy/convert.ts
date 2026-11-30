/**
 * One-time conversion from the old encrypted format (≤ v1 data format) to plain records.
 * Used for: this device's database (after the user enters the PIN/recovery code one last time),
 * old encrypted sync files in Google Drive, and old encrypted backup files.
 */
import { decryptBytes, decryptJSON, decryptString } from '../crypto/crypto';
import { base64ToBytes, bytesToBase64 } from '../crypto/encoding';
import { db, type MitsuDB } from '../db/db';
import { VAULT_META_KEY, LOCKOUT_META_KEY } from '../security/vault';

export const DATA_FORMAT_KEY = 'dataFormat';
export const PLAIN_FORMAT = 2;
/** The old data key, kept (raw) only to read old encrypted Drive/backup files. Data itself is plain now. */
export const LEGACY_KEY_META = 'legacyKey';

type Row = Record<string, unknown>;
export const LEGACY_TABLES = ['customers', 'activities', 'followUps', 'loanApplications', 'documents'] as const;

/** Realm-safe ArrayBuffer check (IndexedDB can hand back buffers from another realm). */
function isArrayBuffer(v: unknown): v is ArrayBuffer {
  return Object.prototype.toString.call(v) === '[object ArrayBuffer]';
}

export function isLegacyRow(row: Row): boolean {
  return typeof row.enc === 'string' || typeof row.metaEnc === 'string';
}

/** Converts one row (any table) to the plain format. Rows that are already plain are returned unchanged. */
export async function legacyRowToPlain(table: string, row: Row, key: CryptoKey, opts: { documentBytes?: boolean } = { documentBytes: true }): Promise<Row> {
  if (!isLegacyRow(row)) return row;
  const { enc, metaEnc, ...rest } = row as Row & { enc?: string; metaEnc?: string };
  switch (table) {
    case 'customers':
    case 'followUps':
    case 'loanApplications':
      return enc ? { ...rest, ...(await decryptJSON<Row>(key, enc)) } : rest;
    case 'activities':
      return { ...rest, summary: enc ? await decryptString(key, enc) : '' };
    case 'documents': {
      const meta = metaEnc ? await decryptJSON<{ fileName: string; note?: string }>(key, metaEnc) : { fileName: 'dokumen' };
      const out: Row = { ...rest, fileName: meta.fileName, ...(meta.note ? { note: meta.note } : {}) };
      if (opts.documentBytes) {
        // Never silently keep encrypted bytes as if they were the file.
        if (!isArrayBuffer(rest.data)) throw new Error(`Data dokumen ${String(rest.id)} tidak dikenali`);
        out.data = await decryptBytes(key, rest.data);
      }
      return out;
    }
    default:
      return rest;
  }
}

export async function isPlainFormat(database: MitsuDB = db): Promise<boolean> {
  return (await database.meta.get(DATA_FORMAT_KEY))?.value === PLAIN_FORMAT;
}

/** True when this device still holds old encrypted data that must be converted (needs PIN/recovery code once). */
export async function needsConversion(database: MitsuDB = db): Promise<boolean> {
  if (await isPlainFormat(database)) return false;
  return !!(await database.meta.get(VAULT_META_KEY));
}

/** Marks a fresh install as plain format (nothing to convert). */
export async function markPlain(database: MitsuDB = db): Promise<void> {
  await database.meta.put({ key: DATA_FORMAT_KEY, value: PLAIN_FORMAT });
}

export async function storeLegacyKey(key: CryptoKey, database: MitsuDB = db): Promise<void> {
  if (!key.extractable) return;
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', key));
  await database.meta.put({ key: LEGACY_KEY_META, value: bytesToBase64(raw) });
}

export async function getLegacyKey(database: MitsuDB = db): Promise<CryptoKey | null> {
  const raw = (await database.meta.get(LEGACY_KEY_META))?.value as string | undefined;
  if (!raw) return null;
  return crypto.subtle.importKey('raw', base64ToBytes(raw), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/**
 * Converts every encrypted row on this device to plain. Resumable: already-converted rows are skipped,
 * and the old vault is removed only after everything succeeded. Crypto runs outside DB transactions.
 */
export async function convertDatabaseToPlain(key: CryptoKey, database: MitsuDB = db, onProgress?: (done: number, total: number) => void): Promise<number> {
  const work: { table: string; ids: string[] }[] = [];
  for (const t of LEGACY_TABLES) {
    const ids = ((await database.table(t).toArray()) as Row[]).filter(isLegacyRow).map((r) => String(r.id));
    work.push({ table: t, ids });
  }
  const total = work.reduce((s, w) => s + w.ids.length, 0);
  let done = 0;
  onProgress?.(0, total);
  for (const { table, ids } of work) {
    const tbl = database.table(table);
    const chunk = table === 'documents' ? 1 : 100;
    for (let i = 0; i < ids.length; i += chunk) {
      const rows = (await tbl.bulkGet(ids.slice(i, i + chunk))).filter(Boolean) as Row[];
      const plain = await Promise.all(rows.map((r) => legacyRowToPlain(table, r, key)));
      if (plain.length) await tbl.bulkPut(plain);
      done += rows.length;
      onProgress?.(done, total);
    }
  }
  await storeLegacyKey(key, database);
  await database.meta.bulkDelete([VAULT_META_KEY, LOCKOUT_META_KEY]);
  await markPlain(database);
  return total;
}
