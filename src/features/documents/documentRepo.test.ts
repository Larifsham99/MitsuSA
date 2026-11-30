import { beforeEach, describe, expect, it } from 'vitest';
import { MitsuDB } from '@/core/db/db';
import { createCustomerRepo } from '@/features/customers/customerRepo';
import { createApplicationRepo } from '@/features/applications/applicationRepo';
import { MAX_DOCUMENT_BYTES, checklistProgress, createDocumentRepo, validateUpload } from './documentRepo';

let database: MitsuDB;
let repo: ReturnType<typeof createDocumentRepo>;
let cid: string;
const bytes = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;

beforeEach(async () => {
  database = new MitsuDB(`test-doc-${Math.random()}`);
  await database.open();
  repo = createDocumentRepo(database);
  cid = await createCustomerRepo(database).create({ name: 'Z', phone: '60123456789', status: 'lead', source: '', tags: [] });
});

describe('documentRepo', () => {
  it('stores the file and opens it back with its name and type', async () => {
    const id = await repo.add({ customerId: cid, typeId: 'mykad', typeLabel: 'MyKad', fileName: 'IC_Ahmad_bin_Ali.pdf', mime: 'application/pdf', bytes: bytes('%PDF-1.4 SULIT 900101145678') });
    const file = await repo.open(id);
    expect(file.name).toBe('IC_Ahmad_bin_Ali.pdf');
    expect(file.type).toBe('application/pdf');
    expect(await file.text()).toBe('%PDF-1.4 SULIT 900101145678');
  });

  it('validates type and size', () => {
    expect(validateUpload({ mime: 'application/zip', bytes: bytes('x'), fileName: 'a.zip' })).toMatch(/tidak disokong/);
    expect(validateUpload({ mime: 'image/png', bytes: new ArrayBuffer(0), fileName: 'a.png' })).toMatch(/kosong/);
    expect(validateUpload({ mime: 'image/png', bytes: new ArrayBuffer(MAX_DOCUMENT_BYTES + 1), fileName: 'a.png' })).toMatch(/terlalu besar/);
    expect(validateUpload({ mime: 'image/png', bytes: bytes('x'), fileName: 'a.png' })).toBeUndefined();
  });

  it('checklist progress', () => {
    expect(checklistProgress(['mykad', 'payslip', 'ea_be'], [{ typeId: 'mykad' }, { typeId: 'other' }])).toEqual({ done: ['mykad'], missing: ['payslip', 'ea_be'] });
  });

  it('unlinks documents when an application is deleted, deletes them with the customer', async () => {
    const appId = await createApplicationRepo(database).create({ customerId: cid, bankName: 'B', appliedAmountSen: 100, tenureMonths: 12 });
    const id = await repo.add({ customerId: cid, applicationId: appId, typeId: 'mykad', typeLabel: 'MyKad', fileName: 'a.png', mime: 'image/png', bytes: bytes('x') });
    await createApplicationRepo(database).remove(appId);
    expect((await database.documents.get(id))?.applicationId).toBeUndefined();
    // Encrypted bytes must survive the unlink and a type change (regression: Dexie modify() corrupts ArrayBuffers).
    await repo.setType(id, 'other', 'Lain-lain');
    expect(await (await repo.open(id)).text()).toBe('x');
    expect((await database.documents.get(id))?.typeLabel).toBe('Lain-lain');
    expect(await repo.totalBytes(cid)).toBeGreaterThan(0);
    await createCustomerRepo(database).remove(cid);
    expect(await database.documents.count()).toBe(0);
  });
});
