// @vitest-environment node
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { MitsuDB } from '../db/db';
import { convertDatabaseToPlain } from '../legacy/convert';
import { LEGACY_PIN, makeLegacyDevice, makeLegacyRemote } from '../legacy/legacyFixtures';
import { unlockForConversion } from '../security/vault';
import { createCustomerRepo, type CustomerInput } from '@/features/customers/customerRepo';
import { createDocumentRepo } from '@/features/documents/documentRepo';
import { createFollowUpRepo } from '@/features/followups/followUpRepo';
import { createSettingsRepo } from '@/features/settings/settingsRepo';
import { nextQuoteNumber } from '@/features/quotations/quotationService';
import { MemoryTransport, SyncKeyMismatchError, remoteNeedsRecoveryCode, replaceRemoteWithLocal, setupFromSync, syncOnce, syncWithRetry } from './engine';
import { SYNC_TABLES } from './stamp';

const cust = (name: string, phone = '60123456789'): CustomerInput => ({ name, phone, status: 'lead', source: 'Walk-in', tags: [] });
const names = async (d: MitsuDB) => (await d.customers.toArray()).map((c) => c.name).sort();

async function snapshot(d: MitsuDB) {
  const out: Record<string, string[]> = {};
  for (const t of SYNC_TABLES) out[t] = ((await d.table(t).toArray()) as Record<string, unknown>[]).map((r) => `${String(r.id ?? r.key)}@${String(r._m)}`).sort();
  return out;
}

let drive: MemoryTransport;
let A: MitsuDB;

async function newDeviceB(): Promise<MitsuDB> {
  const name = `sync-B-${Math.random()}`;
  await setupFromSync(drive, {}, name);
  const B = new MitsuDB(name);
  await B.open();
  return B;
}

beforeEach(async () => {
  drive = new MemoryTransport();
  A = new MitsuDB(`sync-A-${Math.random()}`);
  await A.open();
});

describe('multi-device sync', () => {
  it('sets up a second device from Drive (Google sign-in only) with data, documents and settings', async () => {
    const id = await createCustomerRepo(A).create(cust('Ahmad bin Ali'));
    await createDocumentRepo(A).add({ customerId: id, typeId: 'mykad', typeLabel: 'MyKad', fileName: 'ic.pdf', mime: 'application/pdf', bytes: new TextEncoder().encode('%PDF data').buffer as ArrayBuffer });
    await createSettingsRepo(A).set('profile', { name: 'Hafiz', phone: '', dealer: '', branch: '' });
    const r = await syncOnce(drive, A);
    expect(r.pushed).toBe(true);
    expect(r.docsUp).toBe(1);
    expect(await remoteNeedsRecoveryCode(drive)).toBe(false);

    const B = await newDeviceB();
    expect((await B.customers.get(id))?.name).toBe('Ahmad bin Ali');
    const docId = (await B.documents.toArray())[0]!.id;
    expect(await (await createDocumentRepo(B).open(docId)).text()).toBe('%PDF data');
    expect((await createSettingsRepo(B).getAll()).profile.name).toBe('Hafiz');
    expect(await snapshot(B)).toEqual(await snapshot(A));
  });

  it('converges after independent adds, edits and deletes on both devices', async () => {
    const keep = await createCustomerRepo(A).create(cust('Kekal'));
    const gone = await createCustomerRepo(A).create(cust('Akan dipadam'));
    await syncOnce(drive, A);
    const B = await newDeviceB();
    const fromB = await createCustomerRepo(B).create(cust('Dari tablet', '60198887777'));
    await createCustomerRepo(B).setStatus(keep, 'prospect');
    await createCustomerRepo(A).remove(gone);
    await createCustomerRepo(A).create(cust('Dari telefon', '60177776666'));

    await syncOnce(drive, B);
    await syncOnce(drive, A);
    await syncOnce(drive, B);

    expect(await snapshot(A)).toEqual(await snapshot(B));
    expect(await names(A)).toEqual(['Dari tablet', 'Dari telefon', 'Kekal']);
    expect((await A.customers.get(keep))?.status).toBe('prospect');
    expect(await A.customers.get(gone)).toBeUndefined();
    expect(await A.activities.where('customerId').equals(fromB).count()).toBe(1);
  });

  it('same record edited on two devices: the later edit wins', async () => {
    const id = await createCustomerRepo(A).create(cust('Asal'));
    await syncOnce(drive, A);
    const B = await newDeviceB();
    await createCustomerRepo(A).update(id, cust('Edit telefon'));
    await new Promise((r) => setTimeout(r, 5));
    await createCustomerRepo(B).update(id, cust('Edit tablet (terkini)'));
    await syncOnce(drive, A);
    await syncOnce(drive, B);
    await syncOnce(drive, A);
    expect((await A.customers.get(id))?.name).toBe('Edit tablet (terkini)');
    expect((await B.customers.get(id))?.name).toBe('Edit tablet (terkini)');
  });

  it('an edit on one device beats a delete on the other (no lost work)', async () => {
    const id = await createCustomerRepo(A).create(cust('Penting'));
    await syncOnce(drive, A);
    const B = await newDeviceB();
    await createCustomerRepo(A).remove(id);
    await createCustomerRepo(B).setStatus(id, 'booking');
    await syncOnce(drive, A);
    await syncOnce(drive, B);
    await syncOnce(drive, A);
    expect((await A.customers.get(id))?.status).toBe('booking');
  });

  it('propagates documents and follow-ups (with the derived next follow-up date)', async () => {
    const id = await createCustomerRepo(A).create(cust('Siti'));
    await syncOnce(drive, A);
    const B = await newDeviceB();
    await createFollowUpRepo(B).create({ customerId: id, type: 'call', dueAt: 5_000, note: 'Telefon petang' });
    await createDocumentRepo(B).add({ customerId: id, typeId: 'payslip', typeLabel: 'Slip gaji', fileName: 'slip.png', mime: 'image/png', bytes: new Uint8Array([1, 2, 3]).buffer });
    expect((await syncOnce(drive, B)).docsUp).toBe(1);
    expect((await syncOnce(drive, A)).docsDown).toBe(1);
    expect((await A.customers.get(id))?.nextFollowUpAt).toBe(5_000);
    const doc = (await A.documents.toArray())[0]!;
    expect(new Uint8Array(await (await createDocumentRepo(A).open(doc.id)).arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    await createDocumentRepo(A).remove(doc.id);
    await syncOnce(drive, A);
    await syncOnce(drive, B);
    expect(await B.documents.count()).toBe(0);
    expect(drive.docs.size).toBe(0);
  });

  it('quotation numbers never repeat across devices', async () => {
    await createCustomerRepo(A).create(cust('X'));
    await syncOnce(drive, A);
    const B = await newDeviceB();
    expect(await nextQuoteNumber(A)).toMatch(/-0001$/);
    expect(await nextQuoteNumber(A)).toMatch(/-0002$/);
    await syncOnce(drive, A);
    await syncOnce(drive, B);
    expect(await nextQuoteNumber(B)).toMatch(/-0003$/);
  });

  it('retries automatically when another device uploads at the same moment', async () => {
    await createCustomerRepo(A).create(cust('Satu'));
    await syncOnce(drive, A);
    const B = await newDeviceB();
    await createCustomerRepo(A).create(cust('Dua', '60111111111'));
    await createCustomerRepo(B).create(cust('Tiga', '60122222222'));
    drive.beforePut = async () => { await syncOnce(drive, B); };
    await syncWithRetry(drive, A);
    await syncOnce(drive, B);
    expect(await A.customers.count()).toBe(3);
    expect(await snapshot(A)).toEqual(await snapshot(B));
  });

  it('never deletes local data if the Drive copy disappears; it re-uploads instead', async () => {
    await createCustomerRepo(A).create(cust('Selamat'));
    await syncOnce(drive, A);
    drive.state = null;
    const r = await syncOnce(drive, A);
    expect(r.deletedLocally).toBe(0);
    expect(r.pushed).toBe(true);
    expect(await A.customers.count()).toBe(1);
  });

  it('a second sync with no changes uploads nothing', async () => {
    await createCustomerRepo(A).create(cust('A'));
    await syncOnce(drive, A);
    const v = drive.state!.version;
    expect((await syncOnce(drive, A)).pushed).toBe(false);
    expect(drive.state!.version).toBe(v);
  });
});

describe('old encrypted sync files in Drive', () => {
  it('a converted device reads the old file and upgrades Drive (data + documents) to the new format', async () => {
    const { d, key } = await makeLegacyDevice();
    drive = await makeLegacyRemote(d, key);
    await convertDatabaseToPlain(await unlockForConversion(LEGACY_PIN, d), d);
    await createCustomerRepo(d).create(cust('Selepas kemas kini', '60100000001'));
    const r = await syncOnce(drive, d);
    expect(r.pushed).toBe(true);
    expect(r.docsUp).toBe(1); // old encrypted document file replaced
    expect(await remoteNeedsRecoveryCode(drive)).toBe(false);
    // A brand-new device now needs only Google sign-in.
    const B = await newDeviceB();
    expect(await names(B)).toEqual(['Ahmad Lama', 'Selepas kemas kini']);
    expect(await (await createDocumentRepo(B).open('d1')).text()).toBe('%PDF rahsia');
  });

  it('a device that cannot read the old file gets a clear choice; both outcomes work', async () => {
    const { d, key, recoveryCode } = await makeLegacyDevice();
    drive = await makeLegacyRemote(d, key);
    expect(await remoteNeedsRecoveryCode(drive)).toBe(true);
    await createCustomerRepo(A).create(cust('Data peranti baharu'));
    await expect(syncOnce(drive, A)).rejects.toBeInstanceOf(SyncKeyMismatchError);

    // "Use Drive data" needs the old recovery code.
    await expect(setupFromSync(drive, {}, `x-${Math.random()}`)).rejects.toThrow('kod pemulihan');
    const name = `legacy-setup-${Math.random()}`;
    await setupFromSync(drive, { recoveryCode }, name);
    const C = new MitsuDB(name);
    await C.open();
    expect(await C.customers.get('c1')).toMatchObject({ name: 'Ahmad Lama', icNumber: '900101145678' });
    expect(await (await createDocumentRepo(C).open('d1')).text()).toBe('%PDF rahsia');
    await syncOnce(drive, C); // upgrades Drive with the kept old key
    expect(await remoteNeedsRecoveryCode(drive)).toBe(false);

    // "Use this device's data" replaces Drive.
    await replaceRemoteWithLocal(drive, A);
    expect(await names(await newDeviceB())).toEqual(['Data peranti baharu']);
  });
});
