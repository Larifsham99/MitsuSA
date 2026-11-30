import { ChevronRight, FileSignature, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db/db';
import { formatDate } from '@/core/format';
import { formatRM } from '@/core/money';
import { Card, CardHeader, EmptyState, LinkButton } from '@/components/ui';
import { computeTotals } from './salesOrder';

export function SalesOrdersCard({ customerId }: { customerId: string }) {
  const orders = useLiveQuery(
    () => db.salesOrders.where('[customerId+createdAt]').between([customerId, -Infinity], [customerId, Infinity]).reverse().toArray(),
    [customerId],
  );
  return (
    <Card>
      <CardHeader
        title="Sales Order (VSO & PDPA)"
        subtitle="Isi sekali, cetak borang VSO & PDPA pengedar"
        action={<LinkButton to={`/customers/${customerId}/vso`} size="sm" variant="secondary" icon={<Plus className="size-4" />}>Buat VSO</LinkButton>}
      />
      {orders && orders.length === 0 ? (
        <EmptyState icon={FileSignature} title="Belum ada sales order" className="py-6" />
      ) : (
        <ul className="divide-y divide-slate-100 border-t border-slate-100">
          {orders?.map((o) => (
            <li key={o.id}>
              <Link to={`/customers/${customerId}/vso/${o.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-charcoal-900">{o.vehicle.makeModel || 'Kenderaan belum dipilih'}</p>
                  <p className="text-xs text-slate-500">
                    {o.orderNo ? `No. ${o.orderNo} · ` : ''}{formatDate(o.date)} · OTR {formatRM(computeTotals(o.amounts).netInvoice)}
                  </p>
                </div>
                <ChevronRight className="size-4 text-slate-400" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
