import { beforeEach, describe, expect, it } from 'vitest';
import { MitsuDB } from '../db/db';
import { SYNC_MARK } from './stamp';

let d: MitsuDB;
beforeEach(async () => {
  d = new MitsuDB(`test-stamp-${Math.random()}`);
  await d.open();
});
const m = async (id: string) => ((await d.vehicleModels.get(id)) as unknown as { _m?: number })._m;
const model = { name: 'X', segment: 'SUV', active: true, sortOrder: 1, createdAt: 1, updatedAt: 1 };

describe('sync stamp middleware', () => {
  it('stamps add, put, update, modify and bulkPut with an increasing _m', async () => {
    await d.vehicleModels.add({ ...model, id: 'a' });
    const s1 = (await m('a'))!;
    expect(s1).toBeGreaterThan(0);
    await d.vehicleModels.update('a', { name: 'Y' });
    const s2 = (await m('a'))!;
    expect(s2).toBeGreaterThan(s1);
    await d.vehicleModels.where('id').equals('a').modify((x) => { x.segment = 'MPV'; });
    const s3 = (await m('a'))!;
    expect(s3).toBeGreaterThan(s2);
    await d.vehicleModels.bulkPut([{ ...model, id: 'b' }]);
    expect(await m('b')).toBeGreaterThan(s3);
    await d.vehicleModels.put({ ...(await d.vehicleModels.get('a'))!, name: 'Z' });
    expect(await m('a')).toBeGreaterThan(s3);
  });

  it('keeps the remote _m for rows written by the sync engine', async () => {
    await d.vehicleModels.put({ ...model, id: 'r', _m: 42, [SYNC_MARK]: true } as never);
    const row = (await d.vehicleModels.get('r')) as unknown as Record<string, unknown>;
    expect(row._m).toBe(42);
    expect(row[SYNC_MARK]).toBeUndefined();
  });

  it('does not stamp device-local meta, and keeps document ArrayBuffers intact', async () => {
    await d.meta.put({ key: 'x', value: 1 });
    expect((await d.meta.get('x')) as unknown as Record<string, unknown>).not.toHaveProperty('_m');
    const data = new Uint8Array([1, 2, 3]).buffer;
    await d.documents.add({ id: 'doc', customerId: 'c', typeId: 't', typeLabel: 'T', mime: 'image/png', size: 3, metaEnc: 'v1.a.b', data, createdAt: 1 });
    const doc = (await d.documents.get('doc'))!;
    expect(doc.data.byteLength).toBe(3);
    expect((doc as unknown as { _m: number })._m).toBeGreaterThan(0);
  });
});
