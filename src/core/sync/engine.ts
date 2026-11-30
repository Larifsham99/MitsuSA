/**
 * Multi-device sync through a dumb remote store (Google Drive appDataFolder in production).
 *
 * Remote layout:
 *   state file  = "MITSYNC1" | u32 headerLen | header JSON (plaintext: format, syncId, schemaVersion, recovery wrap)
 *                 | AES-GCM(DEK, gzip(JSON of all synced tables, document rows WITHOUT bytes))
 *   doc-<id>    = the document's bytes exactly as stored locally (already AES-GCM encrypted)
 * Google only ever sees ciphertext. All devices share the same data key (set up via recovery code).
 */
import Dexie from 'dexie';
import { decryptBytes, encryptBytes } from '../crypto/crypto';
import { DB_NAME, SCHEMA_VERSIONS, db, newId, type MitsuDB } from '../db/db';
import type { DocumentRecord } from '../db/types';
import { gunzipIfNeeded, gzip } from '../backup/backup';
import { LOCKOUT_META_KEY, VAULT_META_KEY, buildVaultRecord, getVault, unwrapRecoveryWrap, type VaultRecord } from '../security/vault';
import { baseOf, mergeTable, type BaseTable, type Row } from './merge';
import { SYNC_MARK, SYNC_TABLES, primaryKeyOf, type SyncTable } from './stamp';

const MAGIC = 'MITSYNC1';
export const SYNC_BASE_KEY = 'syncBase';
export const LAST_SYNC_KEY = 'lastSyncAt';
/** Device-local: whether this device syncs. */
export const SYNC_ENABLED_KEY = 'syncEnabled';
const QUOTE_SEQ_KEY = 'quoteSeq';

export interface SyncTransport {
  getState(): Promise<{ bytes: ArrayBuffer; version: string } | null>;
  /** Must throw SyncConflictError if the remote changed since `expectedVersion` (null = must not exist). */
  putState(bytes: ArrayBuffer, expectedVersion: string | null): Promise<void>;
  listDocs(): Promise<Set<string>>;
  getDoc(id: string): Promise<ArrayBuffer | null>;
  putDoc(id: string, data: ArrayBuffer): Promise<void>;
  deleteDoc(id: string): Promise<void>;
  /** Removes every MitsuSA file from the remote (used to replace Drive data with this device's data). */
  deleteAll(): Promise<void>;
}

export class SyncConflictError extends Error { constructor() { super('Data jauh berubah semasa sync'); } }
export class SyncKeyMismatchError extends Error {
  constructor() { super('Data di Google Drive menggunakan kunci berbeza. Sediakan peranti ini daripada Google Drive (dengan kod pemulihan) terlebih dahulu.'); }
}
export class SyncVersionError extends Error { constructor() { super('Data di Google Drive daripada versi MitsuSA yang lebih baharu. Kemas kini app dahulu.'); } }

interface SyncHeader {
  format: 'mitsusa-sync';
  version: 1;
  syncId: string;
  schemaVersion: number;
  updatedAt: number;
  recovery: Pick<VaultRecord, 'iterations' | 'recoverySalt' | 'recoveryWrapped'>;
}
interface SyncPayload { tables: Partial<Record<SyncTable, Row[]>>; quoteSeq?: { year: number; seq: number } }
interface StoredBase { syncId: string; tables: Partial<Record<SyncTable, BaseTable>> }

export interface SyncReport {
  pulled: number;
  pushed: boolean;
  deletedLocally: number;
  docsUp: number;
  docsDown: number;
  skippedBusy: number;
  at: number;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

function u32(n: number) { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n, true); return b; }

export async function encodeState(key: CryptoKey, header: SyncHeader, payload: SyncPayload): Promise<ArrayBuffer> {
  const h = enc.encode(JSON.stringify(header));
  const body = new Uint8Array(await encryptBytes(key, await gzip(enc.encode(JSON.stringify(payload)))));
  const out = new Uint8Array(8 + 4 + h.length + body.length);
  out.set(enc.encode(MAGIC), 0);
  out.set(u32(h.length), 8);
  out.set(h, 12);
  out.set(body, 12 + h.length);
  return out.buffer;
}

export function decodeHeader(bytes: ArrayBuffer): { header: SyncHeader; bodyStart: number } {
  const b = new Uint8Array(bytes);
  if (b.length < 12 || dec.decode(b.slice(0, 8)) !== MAGIC) throw new Error('Fail sync rosak');
  const len = new DataView(bytes).getUint32(8, true);
  const header = JSON.parse(dec.decode(b.slice(12, 12 + len))) as SyncHeader;
  if (header.format !== 'mitsusa-sync' || header.version !== 1) throw new Error('Format sync tidak disokong');
  return { header, bodyStart: 12 + len };
}

async function decodePayload(key: CryptoKey, bytes: ArrayBuffer, bodyStart: number): Promise<SyncPayload> {
  let plain: ArrayBuffer;
  try {
    plain = await decryptBytes(key, new Uint8Array(bytes).slice(bodyStart).buffer);
  } catch {
    throw new SyncKeyMismatchError();
  }
  return JSON.parse(dec.decode(await gunzipIfNeeded(new Uint8Array(plain))));
}

const keyOf = (table: string, row: Row) => String(row[primaryKeyOf(table)]);

async function readLocal(database: MitsuDB): Promise<Record<SyncTable, Map<string, Row>>> {
  const out = {} as Record<SyncTable, Map<string, Row>>;
  for (const t of SYNC_TABLES) {
    const rows = (await database.table(t).toArray()) as Row[];
    out[t] = new Map(rows.map((r) => {
      if (t === 'documents') { const { data: _d, ...rest } = r as Row & { data?: unknown }; void _d; return [keyOf(t, r), rest]; }
      return [keyOf(t, r), r];
    }));
  }
  return out;
}

/** One sync round. Throws SyncConflictError if another device uploaded meanwhile (caller retries). */
export async function syncOnce(key: CryptoKey, transport: SyncTransport, database: MitsuDB = db): Promise<SyncReport> {
  const vault = await getVault(database);
  if (!vault) throw new Error('Vault belum disediakan');
  const remoteRaw = await transport.getState();
  let remote: { header: SyncHeader; payload: SyncPayload; version: string } | null = null;
  if (remoteRaw) {
    const { header, bodyStart } = decodeHeader(remoteRaw.bytes);
    if (header.schemaVersion > database.verno) throw new SyncVersionError();
    remote = { header, payload: await decodePayload(key, remoteRaw.bytes, bodyStart), version: remoteRaw.version };
  }

  const stored = (await database.meta.get(SYNC_BASE_KEY))?.value as StoredBase | undefined;
  // Only trust the base if it belongs to the same remote lineage; otherwise do a safe union (never delete).
  const base = remote && stored && stored.syncId === remote.header.syncId ? stored.tables : undefined;
  const syncId = remote?.header.syncId ?? newId();

  const local = await readLocal(database);
  const merges = {} as Record<SyncTable, ReturnType<typeof mergeTable>>;
  let remoteChanged = !remote;
  for (const t of SYNC_TABLES) {
    const remoteRows = new Map((remote?.payload.tables[t] ?? []).map((r) => [keyOf(t, r), r]));
    merges[t] = mergeTable(local[t], remoteRows, base?.[t]);
    if (merges[t].remoteChanged) remoteChanged = true;
  }

  // Quote numbers: keep the highest sequence for the current year so devices never reuse a number.
  const localSeq = (await database.meta.get(QUOTE_SEQ_KEY))?.value as { year: number; seq: number } | undefined;
  const remoteSeq = remote?.payload.quoteSeq;
  const pickSeq = (a?: { year: number; seq: number }, b?: { year: number; seq: number }) =>
    !a ? b : !b ? a : a.year !== b.year ? (a.year > b.year ? a : b) : a.seq >= b.seq ? a : b;
  const quoteSeq = pickSeq(localSeq, remoteSeq);
  if (JSON.stringify(quoteSeq) !== JSON.stringify(remoteSeq)) remoteChanged = true;

  // Documents: download bytes for new remote docs BEFORE touching the database.
  const remoteDocs = await transport.listDocs();
  const downloads = new Map<string, ArrayBuffer>();
  const unavailable = new Set<string>();
  for (const r of merges.documents.toPut) {
    const id = keyOf('documents', r);
    if (local.documents.has(id)) continue;
    const bytes = remoteDocs.has(id) ? await transport.getDoc(id) : null;
    if (bytes) downloads.set(id, bytes); else unavailable.add(id); // other device hasn't uploaded it yet
  }

  // Apply locally in one transaction; skip rows the user changed while we were syncing.
  let pulled = 0;
  let deletedLocally = 0;
  let skippedBusy = 0;
  const skipped: Record<string, Set<string>> = {};
  const touchedCustomers = new Set<string>();
  await database.transaction('rw', [...SYNC_TABLES.map((t) => database.table(t)), database.meta], async () => {
    for (const t of SYNC_TABLES) {
      const m = merges[t];
      const tbl = database.table(t);
      skipped[t] = new Set();
      for (const k of m.toDelete) {
        const cur = (await tbl.get(k)) as Row | undefined;
        if (cur && cur._m !== local[t].get(k)?._m) { skipped[t].add(k); skippedBusy++; continue; }
        await tbl.delete(k);
        deletedLocally++;
        if (t === 'followUps' && cur) touchedCustomers.add(String(cur.customerId));
      }
      const puts: Row[] = [];
      for (const r of m.toPut) {
        const k = keyOf(t, r);
        const cur = (await tbl.get(k)) as Row | undefined;
        if ((cur?._m ?? undefined) !== local[t].get(k)?._m) { skipped[t].add(k); skippedBusy++; continue; }
        if (t === 'documents') {
          if (unavailable.has(k)) { skipped[t].add(k); continue; }
          const data = (cur as Row & { data?: ArrayBuffer } | undefined)?.data ?? downloads.get(k);
          if (!data) { skipped[t].add(k); continue; }
          puts.push({ ...r, data, [SYNC_MARK]: true });
        } else {
          puts.push({ ...r, [SYNC_MARK]: true });
        }
        if (t === 'followUps') touchedCustomers.add(String(r.customerId));
      }
      if (puts.length) await tbl.bulkPut(puts);
      pulled += puts.length;
    }
    if (quoteSeq) await database.meta.put({ key: QUOTE_SEQ_KEY, value: quoteSeq });
  });

  // Keep the derived "next follow-up" on customers consistent with the merged follow-ups.
  if (touchedCustomers.size) {
    const { createFollowUpRepo } = await import('@/features/followups/followUpRepo');
    const repo = createFollowUpRepo(database);
    for (const cid of touchedCustomers) await repo.syncCustomer(cid);
  }

  // Upload document bytes first, so other devices can always fetch what the state references.
  let docsUp = 0;
  for (const [id] of merges.documents.merged) {
    if (remoteDocs.has(id)) continue;
    const row = await database.documents.get(id);
    if (row) { await transport.putDoc(id, row.data); docsUp++; }
  }

  if (remoteChanged) {
    const tables: SyncPayload['tables'] = {};
    for (const t of SYNC_TABLES) tables[t] = [...merges[t].merged.values()];
    const header: SyncHeader = {
      format: 'mitsusa-sync', version: 1, syncId, schemaVersion: database.verno, updatedAt: Date.now(),
      recovery: { iterations: vault.iterations, recoverySalt: vault.recoverySalt, recoveryWrapped: vault.recoveryWrapped },
    };
    await transport.putState(await encodeState(key, header, { tables, quoteSeq }), remote?.version ?? null);
  }

  // Remove document files nobody references any more (after the state no longer points at them).
  for (const id of remoteDocs) if (!merges.documents.merged.has(id)) await transport.deleteDoc(id);

  // New base: merged _m, except rows we could not apply (keep their previous base so nothing is lost).
  const newBase: StoredBase = { syncId, tables: {} };
  for (const t of SYNC_TABLES) {
    const b = baseOf(merges[t].merged);
    for (const k of skipped[t] ?? []) { if (base?.[t]?.[k] !== undefined) b[k] = base[t]![k]!; else delete b[k]; }
    newBase.tables[t] = b;
  }
  const at = Date.now();
  await database.meta.bulkPut([{ key: SYNC_BASE_KEY, value: newBase }, { key: LAST_SYNC_KEY, value: at }]);
  return { pulled, pushed: remoteChanged, deletedLocally, docsUp, docsDown: downloads.size, skippedBusy, at };
}

/**
 * "Use this device's data": wipes the MitsuSA data in Drive (only ours — the app folder) and uploads this
 * device's data as the new truth. Other devices must then be set up again from Drive with THIS device's
 * recovery code. Local data is never touched.
 */
export async function replaceRemoteWithLocal(key: CryptoKey, transport: SyncTransport, database: MitsuDB = db): Promise<SyncReport> {
  await transport.deleteAll();
  await database.meta.delete(SYNC_BASE_KEY);
  return syncOnce(key, transport, database);
}

/** Sync with automatic retry when another device uploaded at the same moment. */
export async function syncWithRetry(key: CryptoKey, transport: SyncTransport, database: MitsuDB = db, attempts = 3): Promise<SyncReport> {
  for (let i = 1; ; i++) {
    try {
      return await syncOnce(key, transport, database);
    } catch (e) {
      if (!(e instanceof SyncConflictError) || i >= attempts) throw e;
    }
  }
}

/**
 * Sets up THIS device from the data in Google Drive (new phone/tablet/laptop). Replaces local data.
 * Needs the recovery code (the data key is only stored wrapped by it).
 */
export async function setupFromSync(transport: SyncTransport, recoveryCode: string, newPin: string, dbName = DB_NAME, extraMeta: { key: string; value: unknown }[] = []): Promise<{ customers: number }> {
  const raw = await transport.getState();
  if (!raw) throw new Error('Tiada data MitsuSA dalam Google Drive ini');
  const { header, bodyStart } = decodeHeader(raw.bytes);
  if (header.schemaVersion > Math.max(...Object.keys(SCHEMA_VERSIONS).map(Number))) throw new SyncVersionError();
  let dek: CryptoKey;
  try { dek = await unwrapRecoveryWrap(header.recovery, recoveryCode); } catch { throw new Error('Kod pemulihan tidak sepadan dengan data di Google Drive'); }
  const payload = await decodePayload(dek, raw.bytes, bodyStart);
  const vault = await buildVaultRecord(dek, header.recovery, newPin);

  const docs: DocumentRecord[] = [];
  const remoteDocs = await transport.listDocs();
  const missingDocs = new Set<string>();
  for (const d of (payload.tables.documents ?? []) as unknown as DocumentRecord[]) {
    const bytes = remoteDocs.has(d.id) ? await transport.getDoc(d.id) : null;
    if (!bytes) { missingDocs.add(d.id); continue; }
    docs.push({ ...d, data: bytes });
  }

  if (dbName === DB_NAME) db.close();
  await Dexie.delete(dbName);
  const target = new Dexie(dbName); // raw Dexie: keeps the remote _m stamps exactly
  for (let v = 1; v <= header.schemaVersion; v++) target.version(v).stores(SCHEMA_VERSIONS[v]!);
  await target.open();
  const base: StoredBase = { syncId: header.syncId, tables: {} };
  try {
    await target.transaction('rw', target.tables, async () => {
      for (const t of SYNC_TABLES) {
        if (!target.tables.some((x) => x.name === t)) continue;
        const rows = t === 'documents' ? docs : payload.tables[t] ?? [];
        if (rows.length) await target.table(t).bulkPut(rows);
        base.tables[t] = baseOf(new Map((rows as Row[]).map((r) => [keyOf(t, r), r])));
      }
      await target.table('meta').bulkPut([
        { key: VAULT_META_KEY, value: vault },
        { key: SYNC_BASE_KEY, value: base },
        { key: LAST_SYNC_KEY, value: Date.now() },
        { key: 'templatesSeeded', value: true },
        ...(payload.quoteSeq ? [{ key: QUOTE_SEQ_KEY, value: payload.quoteSeq }] : []),
        ...extraMeta,
      ]);
      await target.table('meta').delete(LOCKOUT_META_KEY);
    });
  } finally {
    target.close();
  }
  return { customers: payload.tables.customers?.length ?? 0 };
}

/** In-memory transport (tests, and a reference for the Drive implementation's contract). */
export class MemoryTransport implements SyncTransport {
  state: { bytes: ArrayBuffer; version: string } | null = null;
  docs = new Map<string, ArrayBuffer>();
  private v = 0;
  /** Test hook: run something right before the next putState (to simulate a concurrent device). */
  beforePut?: () => Promise<void>;
  async getState() { return this.state && { bytes: this.state.bytes.slice(0), version: this.state.version }; }
  async putState(bytes: ArrayBuffer, expected: string | null) {
    const hook = this.beforePut; this.beforePut = undefined;
    if (hook) await hook();
    if ((this.state?.version ?? null) !== expected) throw new SyncConflictError();
    this.state = { bytes: bytes.slice(0), version: String(++this.v) };
  }
  async listDocs() { return new Set(this.docs.keys()); }
  async getDoc(id: string) { return this.docs.get(id)?.slice(0) ?? null; }
  async putDoc(id: string, data: ArrayBuffer) { this.docs.set(id, data.slice(0)); }
  async deleteDoc(id: string) { this.docs.delete(id); }
  async deleteAll() { this.state = null; this.docs.clear(); }
}
