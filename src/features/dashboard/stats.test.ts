import { describe, expect, it } from 'vitest';
import type { Customer } from '@/core/db/types';
import { computeDashboardStats } from './stats';

const now = new Date(2026, 10, 15, 12).getTime();
const day = 86_400_000;
let n = 0;
const c = (o: Partial<Customer>): Customer => ({ id: String(++n), name: 'X', phone: '60', status: 'lead', source: '', tags: [], createdAt: now - 60 * day, updatedAt: now, statusChangedAt: now - 60 * day, ...o });

describe('computeDashboardStats', () => {
  const list = [
    c({ createdAt: now - day }), // new this month
    c({ status: 'booking', nextFollowUpAt: now - 2 * day }), // overdue
    c({ status: 'approved', nextFollowUpAt: now + 1000 }), // today
    c({ status: 'prospect', nextFollowUpAt: now + 3 * day }), // this week
    c({ status: 'delivered', statusChangedAt: now - 2 * day, nextFollowUpAt: now - 5 * day }), // closed → ignored for follow-up
    c({ status: 'delivered', statusChangedAt: now - 40 * day }),
    c({ status: 'lost' }),
  ];
  const s = computeDashboardStats(list, now);
  it('counts KPIs', () => {
    expect(s.activeCount).toBe(4);
    expect(s.newThisMonth).toBe(1);
    expect(s.inProgress).toBe(2);
    expect(s.deliveredThisMonth).toBe(1);
  });
  it('buckets follow-ups and ignores closed customers', () => {
    expect(s.overdue).toHaveLength(1);
    expect(s.dueToday).toHaveLength(1);
    expect(s.upcomingWeek).toBe(1);
  });
  it('computes pipeline and conversion', () => {
    expect(s.pipeline.find((p) => p.status === 'delivered')?.count).toBe(2);
    expect(s.conversionRate).toBeCloseTo(2 / 3);
    expect(computeDashboardStats([], now).conversionRate).toBeNull();
  });
});
