import { db, newId, type MitsuDB } from '@/core/db/db';
import type { ID, SalesOrder } from '@/core/db/types';
import { digitsOnly } from '@/core/validation';
import type { SalesOrderDraft } from './salesOrder';

/** The order's buyer details flow back into the customer record, so nothing is typed twice. */
function customerPatch(d: SalesOrderDraft) {
  const b = d.buyer;
  const ic = digitsOnly(b.icNumber);
  return {
    buyerType: b.buyerType,
    ...(b.name.trim() ? { name: b.name.trim() } : {}),
    ...(ic.length === 12 ? { icNumber: ic } : {}),
    ...(b.address.trim() ? { address: b.address.trim() } : {}),
    companyName: b.companyName.trim() || undefined,
    companyRegNo: b.companyRegNo.trim() || undefined,
    pdpaPurposes: [...d.pdpaPurposes].sort((x, y) => x - y),
  };
}

export function createSalesOrderRepo(database: MitsuDB = db) {
  return {
    async save(customerId: ID, draft: SalesOrderDraft, id?: ID): Promise<ID> {
      const now = Date.now();
      const existing = id ? await database.salesOrders.get(id) : undefined;
      const rec: SalesOrder = { ...draft, id: existing?.id ?? newId(), customerId, createdAt: existing?.createdAt ?? now, updatedAt: now };
      await database.transaction('rw', [database.salesOrders, database.customers, database.activities], async () => {
        const customer = await database.customers.get(customerId);
        if (!customer) throw new Error('Pelanggan tidak dijumpai');
        await database.salesOrders.put(rec);
        await database.customers.put({ ...customer, ...customerPatch(draft), updatedAt: now });
        if (!existing) {
          await database.activities.add({ id: newId(), customerId, type: 'note', at: now, summary: `Sales order (VSO)${draft.orderNo.trim() ? ` ${draft.orderNo.trim()}` : ''} disediakan` });
        }
      });
      return rec.id;
    },
    async get(id: ID) {
      return database.salesOrders.get(id);
    },
    async listForCustomer(customerId: ID) {
      return database.salesOrders.where('[customerId+createdAt]').between([customerId, -Infinity], [customerId, Infinity]).reverse().toArray();
    },
    async remove(id: ID) {
      await database.salesOrders.delete(id);
    },
  };
}

export const salesOrderRepo = createSalesOrderRepo();
