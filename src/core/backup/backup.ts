/**
 * Encrypted backup / restore.
 *
 * File layout (binary, little-endian):
 *   "MITSUSA1" (8 bytes)
 *   u32 headerLength, header JSON (UTF-8, plaintext — contains NO customer data):
 *        { format, version, createdAt, schemaVersion, app, counts, recovery: {iterations, recoverySalt, recoveryWrapped} }
 *   u32 payloadLength, payload = AES-GCM(DEK, JSON of all tables except document bytes)
 *   document blobs, back to back — each is already AES-GCM(DEK) encrypted as stored in IndexedDB.
 *
 * Only the RECOVERY-CODE wrap of the data key is included (160-bit secret). The 6-digit PIN wrap is
 * deliberately excluded: a short PIN could be brute-forced offline if the file leaks.
 */
import Dexie from 'dexie';
import { decryptBytes, encryptBytes } from '../crypto/crypto';
import { CURRENT_SCHEMA_VERSION, DB_NAME, SCHEMA_VERSIONS, db, type MitsuDB } from '../db/db';
import type { DocumentRecord } from '../db/types';
import { LOCKOUT_META_KEY, VAULT_META_KEY, buildVaultRecord, getVault, unwrapRecoveryWrap, type VaultRecord } from '../security/vault';

const MAGIC = 'MITSUSA1';
export const BACKUP_FORMAT = 'mitsusa-backup';
export const BACKUP_VERSION = 1;
export const LAST_BACKUP_KEY = 'lastBackupAt';

export interface BackupHeader {
  format: typeof BACKUP_FORMAT;
  version: number;
  createdAt: number;
  schemaVersion: number;
  app: string;
  counts: Record<string, number>;
  recovery: Pick<VaultRecord, 'iterations' | 'recoverySalt' | 'recoveryWrapped'>;
}

type DocRef = Omit<DocumentRecord, 'data'> & { dataOffset: number; dataLength: number };
interface Payload {
  tables: Record<string, unknown[]>;
  documents: DocRef[];
}

/** Meta keys that are device-specific and never travel in a backup. */
const LOCAL_META = new Set([VAULT_META_KEY, LOCKOUT_META_KEY]);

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
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes; // not gzip (written without CompressionStream)
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Creates the backup Blob. Requires the unlocked session key. */
export async function createBackup(key: CryptoKey, database: MitsuDB = db, appVersion = 'dev'): Promise<{ blob: Blob; header: BackupHeader }> {
  const vault = await getVault(database);
  if (!vault) throw new Error('Vault belum disediakan');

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

  const payloadJson = new TextEncoder().encode(JSON.stringify({ tables, documents } satisfies Payload));
  const payload = new Uint8Array(await encryptBytes(key, await gzip(payloadJson)));
  const header: BackupHeader = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: Date.now(),
    schemaVersion: database.verno,
    app: appVersion,
    counts,
    recovery: { iterations: vault.iterations, recoverySalt: vault.recoverySalt, recoveryWrapped: vault.recoveryWrapped },
  };
  const headerBytes = new TextEncoder().encode(JSON.stringify(header));
  const blob = new Blob([new TextEncoder().encode(MAGIC), u32(headerBytes.length), headerBytes, u32(payload.length), payload, ...blobs], {
    type: 'application/octet-stream',
  });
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

/** Reads and validates the plaintext header (no secrets needed). */
export async function readBackupHeader(file: Blob): Promise<{ header: BackupHeader; payloadStart: number }> {
  const magic = new TextDecoder().decode(await readSlice(file, 0, 8));
  if (magic !== MAGIC) throw new Error('Bukan fail backup MitsuSA');
  const hLen = new DataView((await readSlice(file, 8, 12)).buffer).getUint32(0, true);
  if (hLen > 1_000_000) throw new Error('Fail backup rosak');
  let header: BackupHeader;
  try {
    header = JSON.parse(new TextDecoder().decode(await readSlice(file, 12, 12 + hLen)));
  } catch {
    throw new Error('Fail backup rosak');
  }
  if (header.format !== BACKUP_FORMAT || header.version !== BACKUP_VERSION) throw new Error('Format backup tidak disokong');
  if (!(header.schemaVersion >= 1) || header.schemaVersion > CURRENT_SCHEMA_VERSION)
    throw new Error('Backup ini daripada versi MitsuSA yang lebih baharu. Kemas kini app dahulu.');
  return { header, payloadStart: 12 + hLen };
}

export class WrongRecoveryCodeError extends Error {
  constructor() { super('Kod pemulihan tidak sepadan dengan backup ini'); }
}

/**
 * Restores a backup, REPLACING all data on this device.
 * Data is written at the backup's own schema version, then the normal migrations upgrade it.
 * Returns nothing; caller should reload the app afterwards.
 */
export async function restoreBackup(file: Blob, recoveryCode: string, newPin: string, dbName = DB_NAME): Promise<BackupHeader> {
  const { header, payloadStart } = await readBackupHeader(file);
  let dek: CryptoKey;
  try {
    dek = await unwrapRecoveryWrap(header.recovery, recoveryCode);
  } catch {
    throw new WrongRecoveryCodeError();
  }
  const pLen = new DataView((await readSlice(file, payloadStart, payloadStart + 4)).buffer).getUint32(0, true);
  const encPayload = await readSlice(file, payloadStart + 4, payloadStart + 4 + pLen);
  let payload: Payload;
  try {
    payload = JSON.parse(new TextDecoder().decode(await gunzipIfNeeded(new Uint8Array(await decryptBytes(dek, encPayload.buffer)))));
  } catch {
    throw new Error('Fail backup rosak atau telah diubah');
  }
  const blobStart = payloadStart + 4 + pLen;
  const vault = await buildVaultRecord(dek, header.recovery, newPin);

  // Read every document blob BEFORE touching the existing database, so a corrupt file can't leave us half-restored.
  const docs: DocumentRecord[] = [];
  for (const { dataOffset, dataLength, ...rest } of payload.documents) {
    const bytes = await readSlice(file, blobStart + dataOffset, blobStart + dataOffset + dataLength);
    try {
      await decryptBytes(dek, bytes.buffer); // authenticate (AES-GCM) before trusting it
    } catch {
      throw new Error('Dokumen dalam backup rosak');
    }
    docs.push({ ...rest, data: bytes.buffer });
  }

  // Replace the database: write at the backup's schema version; MitsuDB migrations run on next open.
  if (dbName === DB_NAME) db.close();
  await Dexie.delete(dbName);
  const target = new Dexie(dbName);
  for (let v = 1; v <= header.schemaVersion; v++) target.version(v).stores(SCHEMA_VERSIONS[v]!);
  await target.open();
  try {
    await target.transaction('rw', target.tables, async () => {
      for (const [name, rows] of Object.entries(payload.tables)) {
        if (!target.tables.some((t) => t.name === name)) continue;
        await target.table(name).bulkPut(rows);
      }
      if (docs.length) await target.table('documents').bulkPut(docs);
      await target.table('meta').put({ key: VAULT_META_KEY, value: vault });
      await target.table('meta').put({ key: LAST_BACKUP_KEY, value: header.createdAt });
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
