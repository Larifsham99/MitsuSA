import { CalendarCheck2, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { FollowUp } from '@/core/db/types';
import { Button, Card, EmptyState, ErrorState, ListSkeleton, PageHeader, cn } from '@/components/ui';
import { useCustomers } from '@/features/customers/hooks';
import { WhatsAppComposer } from '@/features/whatsapp/WhatsAppComposer';
import { bucketOf } from './dates';
import { CompleteFollowUpDialog, NewFollowUpDialog } from './FollowUpDialogs';
import { FollowUpItem } from './FollowUpItem';
import { useFollowUps } from './hooks';

type Tab = 'today' | 'upcoming' | 'done';

export function FollowUpsPage() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'upcoming' ? 'upcoming' : params.get('tab') === 'done' ? 'done' : 'today';
  const { data, error } = useFollowUps();
  const { data: customers } = useCustomers();
  const byId = useMemo(() => new Map((customers ?? []).map((c) => [c.id, c])), [customers]);
  const [adding, setAdding] = useState(false);
  const [completing, setCompleting] = useState<FollowUp>();
  const [wa, setWa] = useState<FollowUp>();

  const groups = useMemo(() => {
    const pending = (data ?? []).filter((f) => f.status === 'pending').sort((a, b) => a.dueAt - b.dueAt);
    return {
      overdue: pending.filter((f) => bucketOf(f.dueAt) === 'overdue'),
      today: pending.filter((f) => bucketOf(f.dueAt) === 'today'),
      upcoming: pending.filter((f) => bucketOf(f.dueAt) === 'upcoming'),
      done: (data ?? []).filter((f) => f.status !== 'pending'),
    };
  }, [data]);

  const tabs: { value: Tab; label: string; count: number }[] = [
    { value: 'today', label: 'Perlu tindakan', count: groups.overdue.length + groups.today.length },
    { value: 'upcoming', label: 'Akan datang', count: groups.upcoming.length },
    { value: 'done', label: 'Selesai', count: groups.done.length },
  ];

  const item = (f: FollowUp) => <FollowUpItem key={f.id} followUp={f} customer={byId.get(f.customerId)} onComplete={setCompleting} onWhatsApp={setWa} />;
  const section = (title: string, list: FollowUp[], tone: string) =>
    list.length > 0 && (
      <Card className="overflow-hidden">
        <h2 className={cn('px-4 pt-3 pb-1 text-xs font-semibold tracking-wide uppercase', tone)}>{title} · {list.length}</h2>
        <ul className="divide-y divide-slate-100">{list.map(item)}</ul>
      </Card>
    );

  return (
    <div className="space-y-4">
      <PageHeader title="Follow-up" subtitle="Jangan biar lead jadi sejuk" actions={<Button icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Follow-up</Button>} />
      <div role="tablist" aria-label="Penapis follow-up" className="grid grid-cols-3 rounded-2xl bg-white p-1 shadow-card ring-1 ring-slate-200/70">
        {tabs.map((t) => (
          <button key={t.value} role="tab" type="button" aria-selected={tab === t.value}
            onClick={() => setParams(t.value === 'today' ? {} : { tab: t.value }, { replace: true })}
            className={cn('rounded-xl py-2 text-xs font-semibold transition-colors sm:text-sm', tab === t.value ? 'bg-navy-900 text-white' : 'text-slate-500')}>
            {t.label} <span className="opacity-60">{t.count}</span>
          </button>
        ))}
      </div>

      {error ? <ErrorState message={error} /> : !data ? <ListSkeleton /> : (
        <>
          {tab === 'today' && (groups.overdue.length + groups.today.length === 0
            ? <Card><EmptyState icon={CalendarCheck2} title="Semua beres!" description="Tiada follow-up tertunggak atau untuk hari ini." action={<Button variant="secondary" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Jadualkan follow-up</Button>} /></Card>
            : <>{section('Tertunggak', groups.overdue, 'text-brand-700')}{section('Hari ini', groups.today, 'text-amber-700')}</>)}
          {tab === 'upcoming' && (groups.upcoming.length === 0
            ? <Card><EmptyState icon={CalendarCheck2} title="Tiada follow-up akan datang" /></Card>
            : section('Akan datang', groups.upcoming, 'text-slate-500'))}
          {tab === 'done' && (groups.done.length === 0
            ? <Card><EmptyState icon={CalendarCheck2} title="Belum ada follow-up selesai" /></Card>
            : section('50 terkini', groups.done, 'text-slate-500'))}
        </>
      )}

      <NewFollowUpDialog open={adding} onClose={() => setAdding(false)} />
      <CompleteFollowUpDialog followUp={completing} onClose={() => setCompleting(undefined)} />
      <WhatsAppComposer open={!!wa} onClose={() => setWa(undefined)} customer={wa ? byId.get(wa.customerId) : undefined} followUp={wa} />
    </div>
  );
}
