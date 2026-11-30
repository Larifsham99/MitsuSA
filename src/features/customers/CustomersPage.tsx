import { FileInput, Plus, Search, SearchX, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CUSTOMER_STATUSES, type CustomerStatus } from '@/core/db/types';
import { Card, EmptyState, ErrorState, LinkButton, ListSkeleton, PageHeader, cn } from '@/components/ui';
import { useCatalog } from '@/features/vehicles/hooks';
import { DemoCustomerButton } from '@/features/demo/SampleDataButtons';
import { FormToolsDialog } from '@/features/customerForm/FormToolsDialog';
import { Button } from '@/components/ui';
import { CUSTOMER_STATUS_LABELS } from './customerLabels';
import { filterCustomers, type CustomerFilter } from './customerSearch';
import { CustomerRow } from './components';
import { useCustomers } from './hooks';

type StatusFilter = CustomerFilter['status'];
const FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'active', label: 'Aktif' },
  ...CUSTOMER_STATUSES.map((s) => ({ value: s as StatusFilter, label: CUSTOMER_STATUS_LABELS[s] })),
  { value: 'all', label: 'Semua' },
];

function isStatusFilter(v: string | null): v is StatusFilter {
  return v === 'all' || v === 'active' || (CUSTOMER_STATUSES as readonly string[]).includes(v ?? '');
}

export function CustomersPage() {
  const [params, setParams] = useSearchParams();
  const statusParam = params.get('status');
  const status: StatusFilter = isStatusFilter(statusParam) ? statusParam : 'active';
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<CustomerFilter['sort']>('updated');
  const { data, error, loading } = useCustomers();
  const catalog = useCatalog();
  const [formTools, setFormTools] = useState(false);

  const filtered = useMemo(() => (data ? filterCustomers(data, { query, status, sort }) : []), [data, query, status, sort]);
  const counts = useMemo(() => {
    const m = new Map<StatusFilter, number>();
    for (const c of data ?? []) m.set(c.status as CustomerStatus, (m.get(c.status) ?? 0) + 1);
    m.set('all', data?.length ?? 0);
    m.set('active', (data ?? []).filter((c) => c.status !== 'delivered' && c.status !== 'lost').length);
    return m;
  }, [data]);

  return (
    <div>
      <PageHeader
        title="Pelanggan"
        subtitle={data ? `${data.length} rekod` : undefined}
        actions={<>
          <Button variant="secondary" icon={<FileInput className="size-4" />} onClick={() => setFormTools(true)}>Borang</Button>
          <LinkButton to="/customers/new" icon={<Plus className="size-4" />}>Tambah</LinkButton>
        </>}
      />

      <div className="sticky top-14 z-20 -mx-4 space-y-3 bg-slate-100/95 px-4 pt-1 pb-3 backdrop-blur lg:top-0 lg:mx-0 lg:px-0">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama, telefon, IC, tag…"
            aria-label="Cari pelanggan"
            className="block h-11 w-full rounded-xl border-0 bg-white pr-3 pl-10 text-[15px] shadow-card ring-1 ring-slate-200 placeholder:text-slate-400 focus:ring-2 focus:ring-navy-500 focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-2">
          <div className="-mx-4 flex flex-1 gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:px-0" role="tablist" aria-label="Tapis status">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                role="tab"
                aria-selected={status === f.value}
                onClick={() => setParams(f.value === 'active' ? {} : { status: f.value }, { replace: true })}
                className={cn(
                  'shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset transition-colors',
                  status === f.value ? 'bg-navy-900 text-white ring-navy-900' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50',
                )}
              >
                {f.label} <span className="opacity-60">{counts.get(f.value) ?? 0}</span>
              </button>
            ))}
          </div>
          <select
            aria-label="Susun"
            value={sort}
            onChange={(e) => setSort(e.target.value as CustomerFilter['sort'])}
            className="h-8 shrink-0 rounded-lg border-0 bg-white px-2 text-xs font-medium text-slate-600 ring-1 ring-slate-200"
          >
            <option value="updated">Terkini</option>
            <option value="followup">Follow-up</option>
            <option value="name">Nama A–Z</option>
            <option value="created">Baru ditambah</option>
          </select>
        </div>
      </div>

      {error ? (
        <ErrorState message={error} />
      ) : loading ? (
        <ListSkeleton />
      ) : data!.length === 0 ? (
        <Card>
          <EmptyState
            icon={Users}
            title="Belum ada pelanggan"
            description="Tambah lead pertama anda. Data disimpan dalam peranti ini."
            action={<div className="flex flex-col items-center gap-2"><LinkButton to="/customers/new" icon={<Plus className="size-4" />}>Tambah pelanggan</LinkButton><DemoCustomerButton /></div>}
          />
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState icon={SearchX} title="Tiada padanan" description="Cuba kata carian lain atau tukar penapis status." />
        </Card>
      ) : (
        <Card className="divide-y divide-slate-100 overflow-hidden">
          {filtered.map((c) => <CustomerRow key={c.id} customer={c} catalog={catalog} />)}
        </Card>
      )}
      <FormToolsDialog open={formTools} onClose={() => setFormTools(false)} />
    </div>
  );
}
