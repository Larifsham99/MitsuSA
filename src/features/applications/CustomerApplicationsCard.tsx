import { FileCheck2, Plus } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, CardHeader, EmptyState } from '@/components/ui';
import { ApplicationDialog } from './ApplicationDialogs';
import { ApplicationRow } from './components';
import { useApplications } from './hooks';

export function CustomerApplicationsCard({ customerId }: { customerId: string }) {
  const { data } = useApplications(customerId);
  const [adding, setAdding] = useState(false);
  return (
    <Card>
      <CardHeader title="Permohonan loan" action={<Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Mohon loan</Button>} />
      {data && data.length === 0 ? (
        <EmptyState icon={FileCheck2} title="Tiada permohonan" className="py-6" />
      ) : (
        <div className="divide-y divide-slate-100 border-t border-slate-100">{data?.map((a) => <ApplicationRow key={a.id} app={a} />)}</div>
      )}
      <ApplicationDialog open={adding} onClose={() => setAdding(false)} customerId={customerId} />
    </Card>
  );
}
