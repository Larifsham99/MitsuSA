import { FileCheck2, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button, Card, EmptyState, ErrorState, ListSkeleton, PageHeader, cn } from '@/components/ui';
import { useCustomers } from '@/features/customers/hooks';
import { ApplicationDialog } from './ApplicationDialogs';
import { ApplicationRow } from './components';
import { useApplications } from './hooks';
import { OPEN_APPLICATION_STATUSES } from './labels';
import { daysWaiting } from './applicationRepo';

type Tab = 'open' | 'approved' | 'closed';

export function ApplicationsPage() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'approved' ? 'approved' : params.get('tab') === 'closed' ? 'closed' : 'open';
  const { data, error } = useApplications();
  const { data: customers } = useCustomers();
  const names = useMemo(() => new Map((customers ?? []).map((c) => [c.id, c.name])), [customers]);
  const [adding, setAdding] = useState(false);

  const groups = useMemo(() => {
    const all = data ?? [];
    return {
      // Longest-waiting first: those are the ones to chase.
      open: all.filter((a) => OPEN_APPLICATION_STATUSES.includes(a.status)).sort((a, b) => daysWaiting(b) - daysWaiting(a)),
      approved: all.filter((a) => a.status === 'approved'),
      closed: all.filter((a) => a.status === 'rejected' || a.status === 'cancelled'),
    };
  }, [data]);

  const tabs: { value: Tab; label: string }[] = [
    { value: 'open', label: 'Dalam proses' },
    { value: 'approved', label: 'Lulus' },
    { value: 'closed', label: 'Ditolak / batal' },
  ];
  const list = groups[tab];

  return (
    <div className="space-y-4">
      <PageHeader title="Loan Tracker" subtitle="Status permohonan loan pelanggan" actions={<Button icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Permohonan</Button>} />
      <div role="tablist" aria-label="Penapis permohonan" className="grid grid-cols-3 rounded-2xl bg-white p-1 shadow-card ring-1 ring-slate-200/70">
        {tabs.map((t) => (
          <button key={t.value} role="tab" type="button" aria-selected={tab === t.value}
            onClick={() => setParams(t.value === 'open' ? {} : { tab: t.value }, { replace: true })}
            className={cn('rounded-xl py-2 text-xs font-semibold sm:text-sm', tab === t.value ? 'bg-navy-900 text-white' : 'text-slate-500')}>
            {t.label} <span className="opacity-60">{groups[t.value].length}</span>
          </button>
        ))}
      </div>
      {error ? <ErrorState message={error} /> : !data ? <ListSkeleton /> : list.length === 0 ? (
        <Card><EmptyState icon={FileCheck2} title={tab === 'open' ? 'Tiada permohonan dalam proses' : 'Tiada rekod'}
          description={tab === 'open' ? 'Rekod permohonan loan untuk menjejak status dan dokumen.' : undefined}
          action={tab === 'open' ? <Button icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Permohonan baharu</Button> : undefined} /></Card>
      ) : (
        <Card className="divide-y divide-slate-100 overflow-hidden">
          {list.map((a) => <ApplicationRow key={a.id} app={a} customerName={names.get(a.customerId)} />)}
        </Card>
      )}
      <ApplicationDialog open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}
