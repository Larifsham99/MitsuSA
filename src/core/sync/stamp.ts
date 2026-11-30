/**
 * Change stamping for sync.
 * A Dexie DBCore middleware adds `_m` (a per-device monotonic modification time) to every row written to a
 * synced table — whatever API wrote it (add, put, update, modify, bulkPut, migrations). The sync engine uses
 * `_m` for last-writer-wins and a locally stored "base" snapshot to detect deletions (no tombstones needed).
 * Rows written BY the sync engine carry SYNC_MARK and keep the remote `_m` unchanged.
 */
import type { DBCore, Middleware } from 'dexie';

export const SYNC_MARK = '__fromSync';

/** Every table except `meta` (device-local: vault, lockout, backup date, guide progress…). */
export const SYNC_TABLES = [
  'customers', 'activities', 'vehicleModels', 'vehicleVariants', 'vehiclePrices', 'settings', 'banks', 'bankRates',
  'loanScenarios', 'followUps', 'messageTemplates', 'loanApplications', 'documents', 'commissions', 'salesOrders',
] as const;
export type SyncTable = (typeof SYNC_TABLES)[number];

export function primaryKeyOf(table: string): 'id' | 'key' {
  return table === 'settings' ? 'key' : 'id';
}

let last = 0;
/** Strictly increasing within this device even if two writes share a millisecond. */
export function nextStamp(now = Date.now()): number {
  last = Math.max(now, last + 1);
  return last;
}

export const stampMiddleware: Middleware<DBCore> = {
  stack: 'dbcore',
  name: 'syncStamp',
  create(down) {
    const synced = new Set<string>(SYNC_TABLES);
    return {
      ...down,
      table(name) {
        const table = down.table(name);
        if (!synced.has(name)) return table;
        return {
          ...table,
          mutate(req) {
            if (req.type !== 'add' && req.type !== 'put') return table.mutate(req);
            const values = req.values.map((v: Record<string, unknown>) => {
              if (v && v[SYNC_MARK]) {
                const { [SYNC_MARK]: _drop, ...rest } = v;
                void _drop;
                return rest;
              }
              return { ...v, _m: nextStamp() };
            });
            return table.mutate({ ...req, values });
          },
        };
      },
    };
  },
};
