// @vitest-environment node
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { MitsuDB } from '../db/db';
import { initializeVault, unlockWithPin } from '../security/vault';
import { createCustomerRepo, type CustomerInput } from '@/features/customers/customerRepo';
import { createDocumentRepo } from '@/features/documents/documentRepo';
import { createFollowUpRepo } from '@/features/followups/followUpRepo';
import { createSettingsRepo } from '@/features/settings/settingsRepo';
import { nextQuoteNumber } from '@/features/quotations/quotationService';
import { MemoryTransport, SyncKeyMismatchError, replaceRemoteWithLocal, setupFromSync, syncOnce, syncWithRetry } from './engine';
import { SYNC_TABLES } from './stamp';

const ITER = 1000;
const cust = (name: string, phone = '60123456789'): CustomerInput => ({ name, phone, status: 'lead', source: 'Walk-in', tags: [] });

async function snapshot(d: MitsuDB) {
  const out: Record<string, string[]> = {};
  for (const t of SYNC_TABLES) {
    out[t] = ((await d.table(t).toArray()) as Record<string, unknown>[])
      .map((r) => `${String(r.id ?? r.key)}@${String(r._m)}`).sort();
  }
  return out;
}

let drive: MemoryTransport;
let A: MitsuDB;
let keyA: CryptoKey;
let recovery: string;

async function newDeviceB(): Promise<{ B: MitsuDB; keyB: CryptoKey }> {
  const name = `sync-B-${Math.random()}`;
  await setupFromSync(drive, recovery, '222222', name);
  const B = new MitsuDB(name);
  await B.open();
  return { B, keyB: await unlockWithPin('222222', B) };
}

beforeEach(async () => {
  drive = new MemoryTransport();
  A = new MitsuDB(`sync-A-${Math.random()}`);
  await A.open();
  const v = await initializeVault('111111', { iterations: ITER, database: A });
  keyA = v.key;
  recovery = v.recoveryCode;
});

describe('multi-device sync', () => {
  it('sets up a second device from Drive with all data, documents and settings', async () => {
    const id = await createCustomerRepo(A).create(keyA, cust('Ahmad bin Ali'));
    await createDocumentRepo(A).add(keyA, { customerId: id, typeId: 'mykad', typeLabel: 'MyKad', fileName: 'ic.pdf', mime: 'application/pdf', bytes: new TextEncoder().encode('%PDF rahsia').buffer as ArrayBuffer });
    await createSettingsRepo(A).set('profile', { name: 'Hafiz', phone: '', dealer: '', branch: '' });
    const r = await syncOnce(keyA, drive, A);
    expect(r.pushed).toBe(true);
    expect(r.docsUp).toBe(1);
    expect(new TextDecoder('latin1').decode(drive.state!.bytes)).not.toContain('Ahmad');

    const { B, keyB } = await newDeviceB();
    expect((await createCustomerRepo(B).get(keyB, id))?.name).toBe('Ahmad bin Ali');
    const docId = (await B.documents.toArray())[0]!.id;
    expect(await (await createDocumentRepo(B).open(keyB, docId)).text()).toBe('%PDF rahsia');
    expect((await createSettingsRepo(B).getAll()).profile.name).toBe('Hafiz');
    expect(await snapshot(B)).toEqual(await snapshot(A));
  });

  it('converges after independent adds, edits and deletes on both devices', async () => {
    const cA = createCustomerRepo(A);
    const keep = await cA.create(keyA, cust('Kekal'));
    const gone = await cA.create(keyA, cust('Akan dipadam'));
    await syncOnce(keyA, drive, A);
    const { B, keyB } = await newDeviceB();
    const cB = createCustomerRepo(B);

    const fromB = await cB.create(keyB, cust('Dari tablet', '60198887777'));
    await cB.setStatus(keyB, keep, 'prospect');
    await cA.remove(gone);
    await cA.create(keyA, cust('Dari telefon', '60177776666'));

    await syncOnce(keyB, drive, B);
    await syncOnce(keyA, drive, A);
    await syncOnce(keyB, drive, B);

    expect(await snapshot(A)).toEqual(await snapshot(B));
    const names = async (d: MitsuDB, k: CryptoKey) => (await Promise.all((await d.customers.toArray()).map((c) => createCustomerRepo(d).get(k, c.id)))).map((c) => c!.name).sort();
    expect(await names(A, keyA)).toEqual(['Dari tablet', 'Dari telefon', 'Kekal']);
    expect((await cA.get(keyA, keep))?.status).toBe('prospect');
    expect(await A.customers.get(gone)).toBeUndefined();
    expect(await B.customers.get(gone)).toBeUndefined();
    expect(await A.activities.where('customerId').equals(fromB).count()).toBe(1);
  });

  it('same record edited on two devices: the later edit wins', async () => {
    const id = await createCustomerRepo(A).create(keyA, cust('Asal'));
    await syncOnce(keyA, drive, A);
    const { B, keyB } = await newDeviceB();
    await createCustomerRepo(A).update(keyA, id, { ...cust('Edit telefon'), status: 'lead' });
    await new Promise((r) => setTimeout(r, 5));
    await createCustomerRepo(B).update(keyB, id, { ...cust('Edit tablet (terkini)'), status: 'lead' });
    await syncOnce(keyA, drive, A);
    await syncOnce(keyB, drive, B);
    await syncOnce(keyA, drive, A);
    expect((await createCustomerRepo(A).get(keyA, id))?.name).toBe('Edit tablet (terkini)');
    expect((await createCustomerRepo(B).get(keyB, id))?.name).toBe('Edit tablet (terkini)');
  });

  it('an edit on one device beats a delete on the other (no lost work)', async () => {
    const id = await createCustomerRepo(A).create(keyA, cust('Penting'));
    await syncOnce(keyA, drive, A);
    const { B, keyB } = await newDeviceB();
    await createCustomerRepo(A).remove(id);
    await createCustomerRepo(B).setStatus(keyB, id, 'booking');
    await syncOnce(keyA, drive, A);
    await syncOnce(keyB, drive, B);
    await syncOnce(keyA, drive, A);
    expect((await createCustomerRepo(A).get(keyA, id))?.status).toBe('booking');
  });

  it('propagates documents and follow-ups (with the derived next follow-up date)', async () => {
    const id = await createCustomerRepo(A).create(keyA, cust('Siti'));
    await syncOnce(keyA, drive, A);
    const { B, keyB } = await newDeviceB();
    await createFollowUpRepo(B).create(keyB, { customerId: id, type: 'call', dueAt: 5_000, note: 'Telefon petang' });
    await createDocumentRepo(B).add(keyB, { customerId: id, typeId: 'payslip', typeLabel: 'Slip gaji', fileName: 'slip.png', mime: 'image/png', bytes: new Uint8Array([1, 2, 3]).buffer });
    const rb = await syncOnce(keyB, drive, B);
    expect(rb.docsUp).toBe(1);
    const ra = await syncOnce(keyA, drive, A);
    expect(ra.docsDown).toBe(1);
    expect((await A.customers.get(id))?.nextFollowUpAt).toBe(5_000);
    const doc = (await A.documents.toArray())[0]!;
    expect(new Uint8Array(await (await createDocumentRepo(A).open(keyA, doc.id)).arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    // Deleting the document on A removes it everywhere, including the Drive file.
    await createDocumentRepo(A).remove(doc.id);
    await syncOnce(keyA, drive, A);
    await syncOnce(keyB, drive, B);
    expect(await B.documents.count()).toBe(0);
    expect(drive.docs.size).toBe(0);
  });

  it('quotation numbers never repeat across devices', async () => {
    await createCustomerRepo(A).create(keyA, cust('X'));
    await syncOnce(keyA, drive, A);
    const { B, keyB } = await newDeviceB();
    expect(await nextQuoteNumber(A)).toMatch(/-0001$/);
    expect(await nextQuoteNumber(A)).toMatch(/-0002$/);
    await syncOnce(keyA, drive, A);
    await syncOnce(keyB, drive, B);
    expect(await nextQuoteNumber(B)).toMatch(/-0003$/);
  });

  it('retries automatically when another device uploads at the same moment', async () => {
    await createCustomerRepo(A).create(keyA, cust('Satu'));
    await syncOnce(keyA, drive, A);
    const { B, keyB } = await newDeviceB();
    await createCustomerRepo(A).create(keyA, cust('Dua', '60111111111'));
    await createCustomerRepo(B).create(keyB, cust('Tiga', '60122222222'));
    drive.beforePut = async () => { await syncOnce(keyB, drive, B); }; // B uploads just before A
    await syncWithRetry(keyA, drive, A);
    await syncOnce(keyB, drive, B);
    expect(await A.customers.count()).toBe(3);
    expect(await snapshot(A)).toEqual(await snapshot(B));
  });

  it('refuses to mix data encrypted with a different key', async () => {
    await createCustomerRepo(A).create(keyA, cust('A'));
    await syncOnce(keyA, drive, A);
    const other = new MitsuDB(`sync-other-${Math.random()}`);
    await other.open();
    const { key } = await initializeVault('333333', { iterations: ITER, database: other });
    await expect(syncOnce(key, drive, other)).rejects.toBeInstanceOf(SyncKeyMismatchError);
    await expect(setupFromSync(drive, 'AAAA-BBBB', '444444', `x-${Math.random()}`)).rejects.toThrow('Kod pemulihan');
  });

  it('resolving a key mismatch: replace Drive data with this device, or replace this device with Drive data', async () => {
    const id = await createCustomerRepo(A).create(keyA, cust('Data peranti A'));
    await syncOnce(keyA, drive, A);

    // Device X was set up on its own (own PIN → own key) and has its own data.
    const X = new MitsuDB(`sync-X-${Math.random()}`);
    await X.open();
    const vx = await initializeVault('555555', { iterations: ITER, database: X });
    await createCustomerRepo(X).create(vx.key, cust('Data peranti X', '60199990000'));
    await expect(syncOnce(vx.key, drive, X)).rejects.toBeInstanceOf(SyncKeyMismatchError);

    // Option "use this device's data": Drive now holds X's data; A must be set up again from Drive.
    await createDocumentRepo(A).add(keyA, { customerId: id, typeId: 't', typeLabel: 'T', fileName: 'a.png', mime: 'image/png', bytes: new Uint8Array([9]).buffer });
    await syncOnce(keyA, drive, A);
    expect(drive.docs.size).toBe(1);
    const r = await replaceRemoteWithLocal(vx.key, drive, X);
    expect(r.pushed).toBe(true);
    expect(drive.docs.size).toBe(0); // A's document files are gone from Drive
    expect(await X.customers.count()).toBe(1); // local data untouched
    await expect(syncOnce(keyA, drive, A)).rejects.toBeInstanceOf(SyncKeyMismatchError);

    // Option "use Drive data" on A (with X's recovery code): A now mirrors X.
    await setupFromSync(drive, vx.recoveryCode, '666666', A.name);
    const A2 = new MitsuDB(A.name);
    await A2.open();
    const k2 = await unlockWithPin('666666', A2);
    const names = await Promise.all((await A2.customers.toArray()).map((c) => createCustomerRepo(A2).get(k2, c.id)));
    expect(names.map((c) => c!.name)).toEqual(['Data peranti X']);
    await syncOnce(k2, drive, A2); // and it syncs normally afterwards
  });

  it('never deletes local data if the Drive copy disappears; it re-uploads instead', async () => {
    await createCustomerRepo(A).create(keyA, cust('Selamat'));
    await syncOnce(keyA, drive, A);
    drive.state = null; // e.g. user removed app data from Google Drive
    const r = await syncOnce(keyA, drive, A);
    expect(r.deletedLocally).toBe(0);
    expect(r.pushed).toBe(true);
    expect(await A.customers.count()).toBe(1);
  });

  it('a second sync with no changes uploads nothing', async () => {
    await createCustomerRepo(A).create(keyA, cust('A'));
    await syncOnce(keyA, drive, A);
    const v = drive.state!.version;
    const r = await syncOnce(keyA, drive, A);
    expect(r.pushed).toBe(false);
    expect(drive.state!.version).toBe(v);
  });
});
