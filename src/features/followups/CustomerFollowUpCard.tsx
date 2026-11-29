import { CalendarClock, Plus } from 'lucide-react';
import { useState } from 'react';
import type { Customer, FollowUp } from '@/core/db/types';
import { Button, Card, CardHeader, EmptyState } from '@/components/ui';
import { WhatsAppComposer } from '@/features/whatsapp/WhatsAppComposer';
import { CompleteFollowUpDialog, NewFollowUpDialog } from './FollowUpDialogs';
import { FollowUpItem } from './FollowUpItem';
import { useFollowUps } from './hooks';

export function CustomerFollowUpCard({ customer }: { customer: Customer }) {
  const { data } = useFollowUps({ customerId: customer.id, closedLimit: 3 });
  const [adding, setAdding] = useState(false);
  const [completing, setCompleting] = useState<FollowUp>();
  const [wa, setWa] = useState<FollowUp>();
  const pending = (data ?? []).filter((f) => f.status === 'pending');
  const closed = (data ?? []).filter((f) => f.status !== 'pending');

  return (
    <Card>
      <CardHeader title="Follow-up" subtitle={pending.length ? `${pending.length} belum selesai` : undefined}
        action={<Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Jadualkan</Button>} />
      {data && data.length === 0 ? (
        <EmptyState icon={CalendarClock} title="Tiada follow-up" className="py-6" />
      ) : (
        <ul className="divide-y divide-slate-100 border-t border-slate-100" data-testid="customer-followups">
          {pending.map((f) => <FollowUpItem key={f.id} followUp={f} customer={customer} showCustomer={false} onComplete={setCompleting} onWhatsApp={setWa} />)}
          {closed.map((f) => <FollowUpItem key={f.id} followUp={f} customer={customer} showCustomer={false} onComplete={setCompleting} onWhatsApp={setWa} />)}
        </ul>
      )}
      <NewFollowUpDialog open={adding} onClose={() => setAdding(false)} customerId={customer.id} />
      <CompleteFollowUpDialog followUp={completing} onClose={() => setCompleting(undefined)} />
      <WhatsAppComposer open={!!wa} onClose={() => setWa(undefined)} customer={customer} followUp={wa} />
    </Card>
  );
}
