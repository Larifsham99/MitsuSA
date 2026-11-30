/**
 * TEST FIXTURES ONLY: builds data exactly as the old encrypted versions stored it, so the conversion paths
 * (device data, old backups, old Drive sync files) are tested against realistic input. Not used by the app.
 */
import { encryptBytes, encryptJSON, encryptString } from '../crypto/crypto';
import { MitsuDB } from '../db/db';
import { gzip } from '../backup/backup';
import { getVault, initializeVault } from '../security/vault';
import { MemoryTransport } from '../sync/engine';

export const LEGACY_PIN = '111111';
const enc = new TextEncoder();

function u32(n: number) { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n, true); return b; }

/** A device database holding one customer with an activity, follow-up, loan application and document — all encrypted. */
export async function makeLegacyDevice(name = `legacy-${Math.random()}`) {
  const d = new MitsuDB(name);
  await d.open();
  const { key, recoveryCode } = await initializeVault(LEGACY_PIN, { iterations: 1000, database: d });
  const now = Date.now();
  await d.customers.add({ id: 'c1', status: 'prospect', source: 'Walk-in', tags: ['vip'], createdAt: now, updatedAt: now, statusChangedAt: now,
    enc: await encryptJSON(key, { name: 'Ahmad Lama', phone: '60123456789', icNumber: '900101145678' }) } as never);
  await d.activities.add({ id: 'a1', customerId: 'c1', type: 'created', at: now, enc: await encryptString(key, 'Pelanggan ditambah') } as never);
  await d.followUps.add({ id: 'f1', customerId: 'c1', type: 'call', status: 'pending', dueAt: now + 1000, createdAt: now, updatedAt: now,
    enc: await encryptJSON(key, { note: 'Telefon petang' }) } as never);
  await d.loanApplications.add({ id: 'l1', customerId: 'c1', bankName: 'Bank A', status: 'submitted', appliedAmountSen: 9_000_000, tenureMonths: 108,
    history: [{ status: 'submitted', at: now }], createdAt: now, updatedAt: now, enc: await encryptJSON(key, { officerName: 'Encik Rahim' }) } as never);
  await d.documents.add({ id: 'd1', customerId: 'c1', typeId: 'mykad', typeLabel: 'MyKad', mime: 'application/pdf', size: 11, createdAt: now,
    metaEnc: await encryptJSON(key, { fileName: 'IC_Ahmad.pdf' }), data: await encryptBytes(key, enc.encode('%PDF rahsia').buffer as ArrayBuffer) } as never);
  await d.vehicleModels.add({ id: 'm1', name: 'Triton', segment: 'Pickup', active: true, sortOrder: 1, createdAt: now, updatedAt: now });
  return { d, key, recoveryCode };
}

/** An old "MITSUSA1" backup file of a legacy device. */
export async function makeLegacyBackup(d: MitsuDB, key: CryptoKey): Promise<Blob> {
  const vault = (await getVault(d))!;
  const tables: Record<string, unknown[]> = {};
  const documents: unknown[] = [];
  const blobs: ArrayBuffer[] = [];
  let offset = 0;
  for (const t of d.tables) {
    const rows = (await t.toArray()) as Record<string, unknown>[];
    if (t.name === 'documents') {
      for (const { data, ...rest } of rows as (Record<string, unknown> & { data: ArrayBuffer })[]) {
        documents.push({ ...rest, dataOffset: offset, dataLength: data.byteLength });
        blobs.push(data);
        offset += data.byteLength;
      }
    } else tables[t.name] = t.name === 'meta' ? rows.filter((r) => r.key !== 'vault' && r.key !== 'lockout') : rows;
  }
  const payload = new Uint8Array(await encryptBytes(key, await gzip(enc.encode(JSON.stringify({ tables, documents })))));
  const header = enc.encode(JSON.stringify({
    format: 'mitsusa-backup', version: 1, createdAt: Date.now(), schemaVersion: d.verno, app: 'old', counts: { customers: 1, documents: 1 },
    recovery: { iterations: vault.iterations, recoverySalt: vault.recoverySalt, recoveryWrapped: vault.recoveryWrapped },
  }));
  return new Blob([enc.encode('MITSUSA1'), u32(header.length), header, u32(payload.length), payload, ...blobs]);
}

/** A Drive holding an old "MITSYNC1" (encrypted) sync file of a legacy device. */
export async function makeLegacyRemote(d: MitsuDB, key: CryptoKey): Promise<MemoryTransport> {
  const vault = (await getVault(d))!;
  const drive = new MemoryTransport();
  const tables: Record<string, unknown[]> = {};
  for (const t of ['customers', 'activities', 'followUps', 'loanApplications', 'documents', 'vehicleModels']) {
    const rows = (await d.table(t).toArray()) as Record<string, unknown>[];
    tables[t] = rows.map((r) => {
      if (t !== 'documents') return r;
      const { data, ...rest } = r as Record<string, unknown> & { data: ArrayBuffer };
      drive.docs.set(String(rest.id), data.slice(0));
      return rest;
    });
  }
  const header = enc.encode(JSON.stringify({
    format: 'mitsusa-sync', version: 1, syncId: 'legacy-sync', schemaVersion: d.verno, updatedAt: Date.now(),
    recovery: { iterations: vault.iterations, recoverySalt: vault.recoverySalt, recoveryWrapped: vault.recoveryWrapped },
  }));
  const body = new Uint8Array(await encryptBytes(key, await gzip(enc.encode(JSON.stringify({ tables })))));
  const out = new Uint8Array(12 + header.length + body.length);
  out.set(enc.encode('MITSYNC1'), 0);
  out.set(u32(header.length), 8);
  out.set(header, 12);
  out.set(body, 12 + header.length);
  drive.state = { bytes: out.buffer, version: '1' };
  return drive;
}
