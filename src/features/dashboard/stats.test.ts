import { describe, expect, it } from 'vitest';
import type { Customer, FollowUp } from '@/core/db/types';
import { computeDashboardStats } from './stats';

const now = new Date(2026, 10, 15, 12).getTime();
const day = 86_400_000;
let n = 0;
const fu = (dueAt: number, status: FollowUp['status'] = 'pending'): FollowUp => ({ id: String(++n), customerId: 'x', type: 'call', status, dueAt, createdAt: 0, updatedAt: 0 });
const c = (o: Partial<Customer>): Customer => ({ id: String(++n), name: 'X', phone: '60', status: 'lead', source: '', tags: [], createdAt: now - 60 * day, updatedAt: now, statusChangedAt: now - 60 * day, ...o });

describe('computeDashboardStats', () => {
  const list = [
    c({ createdAt: now - day }), // new this month
    c({ status: 'booking' }),
    c({ status: 'approved' }),
    c({ status: 'prospect' }),
    c({ status: 'delivered', statusChangedAt: now - 2 * day }),
    c({ status: 'delivered', statusChangedAt: now - 40 * day }),
    c({ status: 'lost' }),
  ];
  const fus = [fu(now - 2 * day), fu(now + 1000), fu(now + 3 * day), fu(now + 30 * day), fu(now - 9 * day, 'done'), fu(now - 9 * day, 'skipped')];
  const s = computeDashboardStats(list, fus, now);
  it('counts KPIs', () => {
    expect(s.activeCount).toBe(4);
    expect(s.newThisMonth).toBe(1);
    expect(s.inProgress).toBe(2);
    expect(s.deliveredThisMonth).toBe(1);
  });
  it('buckets pending follow-ups and ignores closed ones', () => {
    expect(s.overdue).toHaveLength(1);
    expect(s.dueToday).toHaveLength(1);
    expect(s.upcomingWeek).toBe(1);
  });
  it('computes pipeline and conversion', () => {
    expect(s.pipeline.find((p) => p.status === 'delivered')?.count).toBe(2);
    expect(s.conversionRate).toBeCloseTo(2 / 3);
    expect(computeDashboardStats([], [], now).conversionRate).toBeNull();
  });
});
