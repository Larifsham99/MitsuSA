import { describe, expect, it } from 'vitest';
import { baseOf, mergeTable, type Row } from './merge';

const map = (...rows: (Row & { id: string })[]) => new Map(rows.map((r) => [r.id, r]));
const r = (id: string, _m: number, v = '') => ({ id, _m, v });

describe('mergeTable (three-way)', () => {
  it('first sync is a union of both sides', () => {
    const res = mergeTable(map(r('a', 1)), map(r('b', 2)), undefined);
    expect([...res.merged.keys()].sort()).toEqual(['a', 'b']);
    expect(res.toPut.map((x) => x.id)).toEqual(['b']);
    expect(res.toDelete).toEqual([]);
    expect(res.remoteChanged).toBe(true);
  });

  it('newer edit wins on either side; equal rows change nothing', () => {
    const res = mergeTable(map(r('a', 5, 'local'), r('b', 3, 'same')), map(r('a', 9, 'remote'), r('b', 3, 'same')), { a: 1, b: 3 });
    expect(res.merged.get('a')!.v).toBe('remote');
    expect(res.toPut.map((x) => x.id)).toEqual(['a']);
    expect(res.remoteChanged).toBe(false);
    const res2 = mergeTable(map(r('a', 9, 'local')), map(r('a', 5, 'remote')), { a: 1 });
    expect(res2.merged.get('a')!.v).toBe('local');
    expect(res2.remoteChanged).toBe(true);
    expect(res2.toPut).toEqual([]);
  });

  it('propagates deletions in both directions', () => {
    // deleted on the other device
    const a = mergeTable(map(r('x', 3)), new Map(), { x: 3 });
    expect(a.toDelete).toEqual(['x']);
    expect(a.merged.size).toBe(0);
    // deleted on this device
    const b = mergeTable(new Map(), map(r('x', 3)), { x: 3 });
    expect(b.merged.size).toBe(0);
    expect(b.toPut).toEqual([]);
    expect(b.remoteChanged).toBe(true);
  });

  it('an edit beats a concurrent delete (no lost work)', () => {
    const editedHere = mergeTable(map(r('x', 7)), new Map(), { x: 3 });
    expect(editedHere.toDelete).toEqual([]);
    expect(editedHere.merged.has('x')).toBe(true);
    const editedThere = mergeTable(new Map(), map(r('x', 7)), { x: 3 });
    expect(editedThere.toPut.map((x) => x.id)).toEqual(['x']);
  });

  it('rows without _m (created before sync existed) are treated as oldest', () => {
    const res = mergeTable(map({ id: 'a', v: 'old' }), map(r('a', 1, 'stamped')), undefined);
    expect(res.merged.get('a')!.v).toBe('stamped');
  });

  it('base records the merged _m of every row', () => {
    expect(baseOf(map(r('a', 4), { id: 'b' }))).toEqual({ a: 4, b: 0 });
  });
});
