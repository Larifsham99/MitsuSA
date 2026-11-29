import { ChevronRight, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { LoanApplication } from '@/core/db/types';
import { formatRM } from '@/core/money';
import { Badge, cn } from '@/components/ui';
import { daysWaiting } from './applicationRepo';
import { APPLICATION_STATUS_LABELS, APPLICATION_STATUS_TONE, OPEN_APPLICATION_STATUSES } from './labels';

export function ApplicationStatusBadge({ status }: { status: LoanApplication['status'] }) {
  return <Badge tone={APPLICATION_STATUS_TONE[status]}>{APPLICATION_STATUS_LABELS[status]}</Badge>;
}

/** Waiting > 7 days on an open application is flagged so the SA chases the bank. */
export function WaitingChip({ app }: { app: LoanApplication }) {
  if (app.status === 'draft') return null;
  const days = daysWaiting(app);
  const open = OPEN_APPLICATION_STATUSES.includes(app.status);
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs', open && days > 7 ? 'font-semibold text-brand-700' : 'text-slate-500')}>
      <Clock className="size-3.5" /> {open ? `${days} hari menunggu` : `${days} hari`}
    </span>
  );
}

export function ApplicationRow({ app, customerName }: { app: LoanApplication; customerName?: string }) {
  return (
    <Link to={`/applications/${app.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50" data-testid="application-row">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate font-semibold text-navy-900">{customerName ?? app.bankName}</p>
          <ApplicationStatusBadge status={app.status} />
        </div>
        <p className="text-sm text-slate-500">
          {customerName ? `${app.bankName} · ` : ''}{formatRM(app.approvedAmountSen ?? app.appliedAmountSen, { decimals: false })} · {(app.approvedTenureMonths ?? app.tenureMonths) / 12} thn
          {app.refNo && ` · ${app.refNo}`}
        </p>
        <WaitingChip app={app} />
      </div>
      <ChevronRight className="size-5 shrink-0 text-slate-300" />
    </Link>
  );
}
