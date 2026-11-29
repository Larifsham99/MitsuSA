import { CUSTOMER_STATUSES, type Customer, type CustomerStatus, type FollowUp } from '@/core/db/types';
import { endOfDay, startOfDay, startOfMonth } from '@/core/format';

export interface DashboardStats {
  activeCount: number;
  newThisMonth: number;
  inProgress: number; // booking → approved
  deliveredThisMonth: number;
  overdue: FollowUp[];
  dueToday: FollowUp[];
  upcomingWeek: number;
  pipeline: { status: CustomerStatus; count: number }[];
  conversionRate: number | null; // delivered / (delivered + lost)
}

/** Pure, testable dashboard metrics from the shared customer & follow-up data. */
export function computeDashboardStats(customers: Customer[], followUps: FollowUp[], now = Date.now()): DashboardStats {
  const som = startOfMonth(now);
  const sod = startOfDay(now);
  const eod = endOfDay(now);
  const week = sod + 8 * 86_400_000;
  const closed = new Set<CustomerStatus>(['delivered', 'lost']);
  const progress = new Set<CustomerStatus>(['booking', 'loan_submitted', 'approved']);

  const counts = new Map<CustomerStatus, number>();
  let delivered = 0;
  let lost = 0;
  const overdue: FollowUp[] = [];
  const dueToday: FollowUp[] = [];
  let upcomingWeek = 0;

  for (const c of customers) {
    counts.set(c.status, (counts.get(c.status) ?? 0) + 1);
    if (c.status === 'delivered') delivered++;
    if (c.status === 'lost') lost++;
  }
  // All pending follow-ups count (incl. after-sales calls for delivered customers).
  for (const f of followUps) {
    if (f.status !== 'pending') continue;
    if (f.dueAt < sod) overdue.push(f);
    else if (f.dueAt <= eod) dueToday.push(f);
    else if (f.dueAt < week) upcomingWeek++;
  }
  overdue.sort((a, b) => a.dueAt - b.dueAt);
  dueToday.sort((a, b) => a.dueAt - b.dueAt);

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
