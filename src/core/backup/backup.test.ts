// @vitest-environment node
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { MitsuDB, SCHEMA_VERSIONS } from '../db/db';
import { initializeVault, unlockWithPin, VAULT_META_KEY } from '../security/vault';
import { createCustomerRepo } from '@/features/customers/customerRepo';
import { createDocumentRepo } from '@/features/documents/documentRepo';
import { createSettingsRepo } from '@/features/settings/settingsRepo';
import { WrongRecoveryCodeError, createBackup, readBackupHeader, restoreBackup } from './backup';

const ITER = 1000;
const bytes = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;

async function seed() {
  const name = `bk-src-${Math.random()}`;
  const d = new MitsuDB(name);
  await d.open();
  const { key, recoveryCode } = await initializeVault('123456', { iterations: ITER, database: d });
  const customers = createCustomerRepo(d);
  const cid = await customers.create(key, { name: 'Ahmad bin Ali', phone: '60123456789', icNumber: '900101145678', status: 'delivered', source: 'Walk-in', tags: ['vip'] });
  await customers.addNote(key, cid, 'call', 'Berminat Triton merah');
  const docId = await createDocumentRepo(d).add(key, { customerId: cid, typeId: 'mykad', typeLabel: 'MyKad', fileName: 'IC_Ahmad.pdf', mime: 'application/pdf', bytes: bytes('%PDF SULIT 900101145678') });
  await createSettingsRepo(d).set('profile', { name: 'Hafiz', phone: '0123456789', dealer: 'D', branch: 'B' });
  await d.vehicleModels.add({ id: 'm1', name: 'Triton', segment: 'Pickup', active: true, sortOrder: 1, createdAt: 1, updatedAt: 1 });
  return { d, key, recoveryCode, cid, docId };
}

describe('backup & restore', () => {
  it('round-trips all data and documents to a fresh database with a new PIN', async () => {
    const { d, key, recoveryCode, cid, docId } = await seed();
    const { blob, header } = await createBackup(key, d, 'test');
    expect(header.counts).toMatchObject({ customers: 1, documents: 1, vehicleModels: 1 });
    expect(await d.meta.get('lastBackupAt')).toBeUndefined(); // only marked after the file is delivered

    const target = `bk-dst-${Math.random()}`;
    await restoreBackup(blob, recoveryCode.toLowerCase(), '654321', target);
    const r = new MitsuDB(target);
    await r.open();
    const k2 = await unlockWithPin('654321', r);
    expect(await createCustomerRepo(r).get(k2, cid)).toMatchObject({ name: 'Ahmad bin Ali', icNumber: '900101145678', tags: ['vip'] });
    expect(await r.activities.where('customerId').equals(cid).count()).toBe(2);
    expect(await (await createDocumentRepo(r).open(k2, docId)).text()).toBe('%PDF SULIT 900101145678');
    expect((await createSettingsRepo(r).getAll()).profile.name).toBe('Hafiz');
    expect(await r.vehicleModels.count()).toBe(1);
    expect(await r.commissions.count()).toBe(1);
    // Recovery code still works after restore; old PIN does not.
    await expect(unlockWithPin('123456', r)).rejects.toThrow();
  });

  it('contains no readable customer data and no PIN-wrapped key', async () => {
    const { d, key } = await seed();
    const { blob } = await createBackup(key, d);
    const text = new TextDecoder('latin1').decode(await blob.arrayBuffer());
    for (const s of ['Ahmad', '60123456789', '900101145678', 'Triton', 'Hafiz', 'IC_Ahmad', 'pinWrapped', 'pinSalt']) expect(text).not.toContain(s);
    expect(text.startsWith('MITSUSA1')).toBe(true);
  });

  it('wrong recovery code fails without touching the existing database', async () => {
    const { d, key } = await seed();
    const { blob } = await createBackup(key, d);
    const other = await seed();
    await expect(restoreBackup(blob, other.recoveryCode, '111111', other.d.name)).rejects.toBeInstanceOf(WrongRecoveryCodeError);
    expect(await other.d.customers.count()).toBe(1);
    expect(await other.d.meta.get(VAULT_META_KEY)).toBeDefined();
  });

  it('rejects tampered and non-backup files', async () => {
    const { d, key, recoveryCode } = await seed();
    const { blob } = await createBackup(key, d);
    const buf = new Uint8Array(await blob.arrayBuffer());
    buf[buf.length - 5]! ^= 0xff; // flip a byte inside the document blob
    await expect(restoreBackup(new Blob([buf]), recoveryCode, '111111', `bk-x-${Math.random()}`)).rejects.toThrow(/rosak/);
    await expect(readBackupHeader(new Blob(['hello world, not a backup']))).rejects.toThrow('Bukan fail backup');
    await expect(readBackupHeader(new Blob([buf.slice(0, 20)]))).rejects.toThrow();
  });

  it('restores a backup made at an older schema version and runs migrations', async () => {
    const { d, key, recoveryCode } = await seed();
    // Simulate a v4 database (before commissions existed).
    const name = `bk-v4-${Math.random()}`;
    const v4 = new Dexie(name);
    for (const v of [1, 2, 3, 4]) v4.version(v).stores(SCHEMA_VERSIONS[v]!);
    await v4.open();
    await v4.table('customers').bulkAdd(await d.customers.toArray());
    await v4.table('meta').bulkAdd(await d.meta.toArray());
    const { blob, header } = await createBackup(key, v4 as unknown as MitsuDB);
    expect(header.schemaVersion).toBe(4);
    const target = `bk-v4dst-${Math.random()}`;
    await restoreBackup(blob, recoveryCode, '222222', target);
    const r = new MitsuDB(target);
    await r.open();
    expect(await r.commissions.count()).toBe(1); // migrateV5 ran on the delivered customer
  });
});
