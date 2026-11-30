// @vitest-environment node
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { MitsuDB, SCHEMA_VERSIONS } from '../db/db';
import { makeLegacyBackup, makeLegacyDevice } from '../legacy/legacyFixtures';
import { createCustomerRepo } from '@/features/customers/customerRepo';
import { createDocumentRepo } from '@/features/documents/documentRepo';
import { createSettingsRepo } from '@/features/settings/settingsRepo';
import { WrongRecoveryCodeError, createBackup, readBackupHeader, restoreBackup } from './backup';

const bytes = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;

async function seed() {
  const d = new MitsuDB(`bk-src-${Math.random()}`);
  await d.open();
  const cid = await createCustomerRepo(d).create({ name: 'Ahmad bin Ali', phone: '60123456789', icNumber: '900101145678', status: 'delivered', source: 'Walk-in', tags: ['vip'] });
  await createCustomerRepo(d).addNote(cid, 'call', 'Berminat Triton merah');
  const docId = await createDocumentRepo(d).add({ customerId: cid, typeId: 'mykad', typeLabel: 'MyKad', fileName: 'IC_Ahmad.pdf', mime: 'application/pdf', bytes: bytes('%PDF 900101145678') });
  await createSettingsRepo(d).set('profile', { name: 'Hafiz', phone: '0123456789', dealer: 'D', branch: 'B' });
  await d.meta.bulkPut([{ key: 'pinLock', value: { x: 1 } }, { key: 'syncEnabled', value: true }]);
  return { d, cid, docId };
}

describe('backup & restore', () => {
  it('round-trips all data and documents without any password', async () => {
    const { d, cid, docId } = await seed();
    const { blob, header } = await createBackup(d, 'test');
    expect(header.counts).toMatchObject({ customers: 1, documents: 1 });
    expect((await readBackupHeader(blob)).needsRecoveryCode).toBe(false);

    const target = `bk-dst-${Math.random()}`;
    await restoreBackup(blob, {}, target);
    const r = new MitsuDB(target);
    await r.open();
    expect(await createCustomerRepo(r).get(cid)).toMatchObject({ name: 'Ahmad bin Ali', icNumber: '900101145678', tags: ['vip'] });
    expect(await r.activities.where('customerId').equals(cid).count()).toBe(2);
    expect(await (await createDocumentRepo(r).open(docId)).text()).toBe('%PDF 900101145678');
    expect((await createSettingsRepo(r).getAll()).profile.name).toBe('Hafiz');
    expect(await r.commissions.count()).toBe(1);
    // Device-specific settings (PIN lock, sync) do not travel.
    expect(await r.meta.get('pinLock')).toBeUndefined();
    expect(await r.meta.get('syncEnabled')).toBeUndefined();
  });

  it('restores an OLD encrypted backup with its recovery code, converting everything to plain', async () => {
    const { d, key, recoveryCode } = await makeLegacyDevice();
    const blob = await makeLegacyBackup(d, key);
    expect((await readBackupHeader(blob)).needsRecoveryCode).toBe(true);
    const target = `bk-legacy-${Math.random()}`;
    await expect(restoreBackup(blob, {}, target)).rejects.toBeInstanceOf(WrongRecoveryCodeError);
    await expect(restoreBackup(blob, { recoveryCode: 'AAAA-BBBB' }, target)).rejects.toBeInstanceOf(WrongRecoveryCodeError);
    await restoreBackup(blob, { recoveryCode: recoveryCode.toLowerCase() }, target);
    const r = new MitsuDB(target);
    await r.open();
    expect(await r.customers.get('c1')).toMatchObject({ name: 'Ahmad Lama', icNumber: '900101145678' });
    expect((await r.activities.get('a1'))?.summary).toBe('Pelanggan ditambah');
    expect(await (await createDocumentRepo(r).open('d1')).text()).toBe('%PDF rahsia');
    expect(await r.meta.get('vault')).toBeUndefined();
  });

  it('rejects tampered and non-backup files', async () => {
    const { d } = await seed();
    const { blob } = await createBackup(d);
    const buf = new Uint8Array(await blob.arrayBuffer());
    await expect(restoreBackup(new Blob([buf.slice(0, buf.length - 5)]), {}, `bk-x-${Math.random()}`)).rejects.toThrow(/rosak|lengkap/);
    await expect(readBackupHeader(new Blob(['hello world, not a backup']))).rejects.toThrow('Bukan fail backup');
  });

  it('restores a backup made at an older schema version and runs migrations', async () => {
    const { d } = await seed();
    const name = `bk-v4-${Math.random()}`;
    const v4 = new Dexie(name);
    for (const v of [1, 2, 3, 4]) v4.version(v).stores(SCHEMA_VERSIONS[v]!);
    await v4.open();
    await v4.table('customers').bulkAdd(await d.customers.toArray());
    const { blob, header } = await createBackup(v4 as unknown as MitsuDB);
    expect(header.schemaVersion).toBe(4);
    const target = `bk-v4dst-${Math.random()}`;
    await restoreBackup(blob, {}, target);
    const r = new MitsuDB(target);
    await r.open();
    expect(await r.commissions.count()).toBe(1);
  });
});
