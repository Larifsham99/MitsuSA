/**
 * Backup / restore.
 *
 * Current format ("MITSUSA2"): "MITSUSA2" | u32 headerLen | header JSON | u32 payloadLen | gzip(JSON of all tables,
 * document rows without bytes) | document bytes back to back. No password needed to restore.
 *
 * Old format ("MITSUSA1", before data was stored plainly) is still restorable: it needs the old recovery
 * code, and every row is converted to the plain format during restore.
 */
import Dexie from 'dexie';
import { decryptBytes } from '../crypto/crypto';
import { CURRENT_SCHEMA_VERSION, DB_NAME, SCHEMA_VERSIONS, db, type MitsuDB } from '../db/db';
import type { DocumentRecord } from '../db/types';
import { DATA_FORMAT_KEY, PLAIN_FORMAT, legacyRowToPlain } from '../legacy/convert';
import { unwrapRecoveryWrap, type VaultRecord } from '../security/vault';

const MAGIC_V2 = 'MITSUSA2';
const MAGIC_V1 = 'MITSUSA1';
export const LAST_BACKUP_KEY = 'lastBackupAt';

export interface BackupHeader {
  format: 'mitsusa-backup';
  version: number;
  createdAt: number;
  schemaVersion: number;
  app: string;
  counts: Record<string, number>;
  /** Only in old (v1) encrypted backups. */
  recovery?: Pick<VaultRecord, 'iterations' | 'recoverySalt' | 'recoveryWrapped'>;
}

type DocRef = Omit<DocumentRecord, 'data'> & { dataOffset: number; dataLength: number };
interface Payload { tables: Record<string, unknown[]>; documents: DocRef[] }

/** Device-specific meta that never travels in a backup. */
const LOCAL_META = new Set(['vault', 'lockout', 'pinLock', 'pinLockout', 'syncBase', 'syncEnabled', 'lastSyncAt', 'legacyKey', DATA_FORMAT_KEY, LAST_BACKUP_KEY]);

function u32(n: number): Uint8Array<ArrayBuffer> {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n, true);
  return b;
}

export async function gzip(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  if (typeof CompressionStream === 'undefined') return bytes;
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function gunzipIfNeeded(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function createBackup(database: MitsuDB = db, appVersion = 'dev'): Promise<{ blob: Blob; header: BackupHeader }> {
  const tables: Record<string, unknown[]> = {};
  const counts: Record<string, number> = {};
  const blobs: ArrayBuffer[] = [];
  const documents: DocRef[] = [];
  let offset = 0;

  await database.transaction('r', database.tables, async () => {
    for (const t of database.tables) {
      if (t.name === 'documents') {
        await t.each((d: DocumentRecord) => {
          const { data, ...rest } = d;
          documents.push({ ...rest, dataOffset: offset, dataLength: data.byteLength });
          blobs.push(data);
          offset += data.byteLength;
        });
        counts.documents = documents.length;
      } else {
        let rows = await t.toArray();
        if (t.name === 'meta') rows = rows.filter((r: { key: string }) => !LOCAL_META.has(r.key));
        tables[t.name] = rows;
        counts[t.name] = rows.length;
      }
    }
  });

  const payload = await gzip(new TextEncoder().encode(JSON.stringify({ tables, documents } satisfies Payload)));
  const header: BackupHeader = { format: 'mitsusa-backup', version: 2, createdAt: Date.now(), schemaVersion: database.verno, app: appVersion, counts };
  const headerBytes = new TextEncoder().encode(JSON.stringify(header));
  const blob = new Blob([new TextEncoder().encode(MAGIC_V2), u32(headerBytes.length), headerBytes, u32(payload.length), payload, ...blobs], { type: 'application/octet-stream' });
  return { blob, header };
}

/** Record a backup only after the file was actually saved/shared (not when the user cancelled). */
export async function markBackupDone(at: number, database: MitsuDB = db): Promise<void> {
  await database.meta.put({ key: LAST_BACKUP_KEY, value: at });
}

async function readSlice(file: Blob, start: number, end: number): Promise<Uint8Array<ArrayBuffer>> {
  if (end > file.size) throw new Error('Fail backup tidak lengkap atau rosak');
  return new Uint8Array(await file.slice(start, end).arrayBuffer());
}

/** Reads and validates the header. `needsRecoveryCode` is true only for old encrypted backups. */
export async function readBackupHeader(file: Blob): Promise<{ header: BackupHeader; payloadStart: number; needsRecoveryCode: boolean }> {
  const magic = new TextDecoder().decode(await readSlice(file, 0, 8));
  if (magic !== MAGIC_V2 && magic !== MAGIC_V1) throw new Error('Bukan fail backup MitsuSA');
  const hLen = new DataView((await readSlice(file, 8, 12)).buffer).getUint32(0, true);
  if (hLen > 1_000_000) throw new Error('Fail backup rosak');
  let header: BackupHeader;
  try { header = JSON.parse(new TextDecoder().decode(await readSlice(file, 12, 12 + hLen))); } catch { throw new Error('Fail backup rosak'); }
  if (header.format !== 'mitsusa-backup' || ![1, 2].includes(header.version)) throw new Error('Format backup tidak disokong');
  if (!(header.schemaVersion >= 1) || header.schemaVersion > CURRENT_SCHEMA_VERSION) throw new Error('Backup ini daripada versi MitsuSA yang lebih baharu. Kemas kini app dahulu.');
  return { header, payloadStart: 12 + hLen, needsRecoveryCode: magic === MAGIC_V1 };
}

export class WrongRecoveryCodeError extends Error {
  constructor() { super('Kod pemulihan tidak sepadan dengan backup ini'); }
}

/** Restores a backup, REPLACING all data on this device. Old encrypted backups need their recovery code. */
export async function restoreBackup(file: Blob, opts: { recoveryCode?: string } = {}, dbName = DB_NAME): Promise<BackupHeader> {
  const { header, payloadStart, needsRecoveryCode } = await readBackupHeader(file);
  let legacyKey: CryptoKey | null = null;
  if (needsRecoveryCode) {
    if (!opts.recoveryCode?.trim() || !header.recovery) throw new WrongRecoveryCodeError();
    try { legacyKey = await unwrapRecoveryWrap(header.recovery, opts.recoveryCode); } catch { throw new WrongRecoveryCodeError(); }
  }
  const pLen = new DataView((await readSlice(file, payloadStart, payloadStart + 4)).buffer).getUint32(0, true);
  let raw = await readSlice(file, payloadStart + 4, payloadStart + 4 + pLen);
  let payload: Payload;
  try {
    if (legacyKey) raw = new Uint8Array(await decryptBytes(legacyKey, raw.buffer));
    payload = JSON.parse(new TextDecoder().decode(await gunzipIfNeeded(raw)));
  } catch {
    throw new Error('Fail backup rosak atau telah diubah');
  }
  const blobStart = payloadStart + 4 + pLen;

  // Read & convert everything BEFORE touching the existing database.
  const docs: DocumentRecord[] = [];
  for (const { dataOffset, dataLength, ...rest } of payload.documents) {
    const bytes = await readSlice(file, blobStart + dataOffset, blobStart + dataOffset + dataLength);
    let row = { ...rest, data: bytes.buffer } as unknown as Record<string, unknown>;
    if (legacyKey) {
      try { row = await legacyRowToPlain('documents', row, legacyKey); } catch { throw new Error('Dokumen dalam backup rosak'); }
    }
    docs.push(row as unknown as DocumentRecord);
  }
  const tables: Record<string, unknown[]> = {};
  for (const [name, rows] of Object.entries(payload.tables)) {
    if (name === 'meta') {
      tables[name] = (rows as { key: string }[]).filter((r) => !LOCAL_META.has(r.key));
      continue;
    }
    tables[name] = legacyKey ? await Promise.all((rows as Record<string, unknown>[]).map((r) => legacyRowToPlain(name, r, legacyKey!))) : rows;
  }

  if (dbName === DB_NAME) db.close();
  await Dexie.delete(dbName);
  const target = new Dexie(dbName); // raw Dexie: keeps sync stamps (_m) exactly as backed up
  for (let v = 1; v <= header.schemaVersion; v++) target.version(v).stores(SCHEMA_VERSIONS[v]!);
  await target.open();
  try {
    await target.transaction('rw', target.tables, async () => {
      for (const [name, rows] of Object.entries(tables)) {
        if (!target.tables.some((t) => t.name === name)) continue;
        await target.table(name).bulkPut(rows);
      }
      if (docs.length) await target.table('documents').bulkPut(docs);
      await target.table('meta').bulkPut([{ key: DATA_FORMAT_KEY, value: PLAIN_FORMAT }, { key: LAST_BACKUP_KEY, value: header.createdAt }]);
    });
  } finally {
    target.close();
  }
  return header;
}

export function backupFileName(createdAt: number): string {
  const d = new Date(createdAt);
  const p = (n: number) => String(n).padStart(2, '0');
  return `MitsuSA-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.mitsusa`;
}
