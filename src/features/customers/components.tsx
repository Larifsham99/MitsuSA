import { CalendarClock, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Customer, CustomerStatus } from '@/core/db/types';
import { initials, relativeDay, startOfDay } from '@/core/format';
import { formatMyPhone } from '@/core/validation';
import { Badge, cn } from '@/components/ui';
import type { Catalog } from '@/features/vehicles/hooks';
import { CUSTOMER_STATUS_LABELS, CUSTOMER_STATUS_TONE } from './customerLabels';

export function StatusBadge({ status }: { status: CustomerStatus }) {
  return <Badge tone={CUSTOMER_STATUS_TONE[status]}>{CUSTOMER_STATUS_LABELS[status]}</Badge>;
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <div className={cn('flex size-11 shrink-0 items-center justify-center rounded-full bg-navy-100 text-sm font-semibold text-navy-800', className)} aria-hidden>
      {initials(name)}
    </div>
  );
}

export function interestLabel(c: Pick<Customer, 'interestedModelId' | 'interestedVariantId'>, catalog: Catalog | undefined): string | undefined {
  if (!catalog || !c.interestedModelId) return undefined;
  const m = catalog.modelById.get(c.interestedModelId);
  if (!m) return undefined;
  const v = c.interestedVariantId ? catalog.variantById.get(c.interestedVariantId) : undefined;
  return v ? `${m.name} ${v.name}` : m.name;
}

export function FollowUpChip({ at }: { at: number }) {
  const overdue = at < startOfDay();
  const today = !overdue && at < startOfDay() + 86_400_000;
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs font-medium', overdue ? 'text-brand-700' : today ? 'text-amber-700' : 'text-slate-500')}>
      <CalendarClock className="size-3.5" />
      {overdue ? `Tertunggak · ${relativeDay(at)}` : relativeDay(at)}
    </span>
  );
}

export function CustomerRow({ customer: c, catalog }: { customer: Customer; catalog: Catalog | undefined }) {
  const interest = interestLabel(c, catalog);
  return (
    <Link to={`/customers/${c.id}`} className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50" data-testid="customer-row">
      <Avatar name={c.name} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate font-semibold text-navy-900">{c.name}</p>
          <StatusBadge status={c.status} />
        </div>
        <p className="mt-0.5 truncate text-sm text-slate-500">
          {formatMyPhone(c.phone)}
          {interest && <> · {interest}</>}
        </p>
        {c.nextFollowUpAt && <div className="mt-1"><FollowUpChip at={c.nextFollowUpAt} /></div>}
      </div>
      <ChevronRight className="size-5 shrink-0 text-slate-300" />
    </Link>
  );
}
