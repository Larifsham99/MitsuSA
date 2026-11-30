/**
 * Three-way merge of one table: local rows, remote rows, and the BASE (the `_m` of every row as of the last
 * successful sync on this device). Deletions are detected as "was in base, is now missing".
 *
 * Rules (per row key):
 *   both present          → higher _m wins (tie: keep local)
 *   only local, not base  → new on this device → keep (upload)
 *   only local, in base   → deleted remotely → delete locally, UNLESS edited locally since the base (edit beats delete)
 *   only remote, not base → new on another device → add locally
 *   only remote, in base  → deleted locally → drop, UNLESS edited remotely since the base (edit beats delete)
 */
export type Row = Record<string, unknown> & { _m?: number };
export type BaseTable = Record<string, number>;

export interface TableMerge {
  /** The merged truth for this table (to upload). */
  merged: Map<string, Row>;
  /** Rows to write locally (new or newer remote versions). */
  toPut: Row[];
  /** Keys to delete locally. */
  toDelete: string[];
  /** True if the merged result differs from what the remote currently holds. */
  remoteChanged: boolean;
}

const mOf = (r: Row | undefined) => (typeof r?._m === 'number' ? r._m : 0);

export function mergeTable(local: Map<string, Row>, remote: Map<string, Row>, base: BaseTable | undefined): TableMerge {
  const b = base ?? {};
  const merged = new Map<string, Row>();
  const toPut: Row[] = [];
  const toDelete: string[] = [];
  let remoteChanged = false;
  const keys = new Set([...local.keys(), ...remote.keys()]);

  for (const k of keys) {
    const L = local.get(k);
    const R = remote.get(k);
    const B = b[k];
    if (L && R) {
      if (mOf(R) > mOf(L)) {
        merged.set(k, R);
        toPut.push(R);
      } else {
        merged.set(k, L);
        if (mOf(L) !== mOf(R)) remoteChanged = true;
      }
    } else if (L) {
      if (B !== undefined && mOf(L) <= B) {
        toDelete.push(k); // deleted on another device, untouched here
      } else {
        merged.set(k, L); // new here, or edited here after the other device deleted it
        remoteChanged = true;
      }
    } else if (R) {
      if (B !== undefined && mOf(R) <= B) {
        remoteChanged = true; // deleted here, untouched remotely → drop from remote
      } else {
        merged.set(k, R); // new remotely, or edited remotely after we deleted it
        toPut.push(R);
      }
    }
  }
  return { merged, toPut, toDelete, remoteChanged };
}

export function baseOf(merged: Map<string, Row>): BaseTable {
  const out: BaseTable = {};
  for (const [k, r] of merged) out[k] = mOf(r);
  return out;
}
