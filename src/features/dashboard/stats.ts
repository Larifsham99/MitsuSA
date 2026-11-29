import { CUSTOMER_STATUSES, type Customer, type CustomerStatus } from '@/core/db/types';
import { endOfDay, startOfDay, startOfMonth } from '@/core/format';

export interface DashboardStats {
  activeCount: number;
  newThisMonth: number;
  inProgress: number; // booking → approved
  deliveredThisMonth: number;
  overdue: Customer[];
  dueToday: Customer[];
  upcomingWeek: number;
  pipeline: { status: CustomerStatus; count: number }[];
  conversionRate: number | null; // delivered / (delivered + lost)
}

/** Pure, testable dashboard metrics from the shared customer data. */
export function computeDashboardStats(customers: Customer[], now = Date.now()): DashboardStats {
  const som = startOfMonth(now);
  const sod = startOfDay(now);
  const eod = endOfDay(now);
  const week = sod + 8 * 86_400_000;
  const closed = new Set<CustomerStatus>(['delivered', 'lost']);
  const progress = new Set<CustomerStatus>(['booking', 'loan_submitted', 'approved']);

  const counts = new Map<CustomerStatus, number>();
  let delivered = 0;
  let lost = 0;
  const overdue: Customer[] = [];
  const dueToday: Customer[] = [];
  let upcomingWeek = 0;

  for (const c of customers) {
    counts.set(c.status, (counts.get(c.status) ?? 0) + 1);
    if (c.status === 'delivered') delivered++;
    if (c.status === 'lost') lost++;
    if (c.nextFollowUpAt !== undefined && !closed.has(c.status)) {
      if (c.nextFollowUpAt < sod) overdue.push(c);
      else if (c.nextFollowUpAt <= eod) dueToday.push(c);
      else if (c.nextFollowUpAt < week) upcomingWeek++;
    }
  }
  overdue.sort((a, b) => a.nextFollowUpAt! - b.nextFollowUpAt!);

  return {
    activeCount: customers.filter((c) => !closed.has(c.status)).length,
    newThisMonth: customers.filter((c) => c.createdAt >= som).length,
    inProgress: customers.filter((c) => progress.has(c.status)).length,
    deliveredThisMonth: customers.filter((c) => c.status === 'delivered' && c.statusChangedAt >= som).length,
    overdue,
    dueToday,
    upcomingWeek,
    pipeline: CUSTOMER_STATUSES.map((status) => ({ status, count: counts.get(status) ?? 0 })),
    conversionRate: delivered + lost > 0 ? delivered / (delivered + lost) : null,
  };
}
