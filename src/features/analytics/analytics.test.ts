import { describe, expect, it } from 'vitest';
import { computeAnalytics, lastMonths } from './analytics';

const now = new Date(2026, 10, 15).getTime();
const at = (y: number, m: number, d = 10) => new Date(y, m, d).getTime();
const c = (o: Partial<{ status: string; source: string; createdAt: number; statusChangedAt: number; interestedModelId: string }>) =>
  ({ status: 'lead', source: 'Walk-in', createdAt: at(2026, 9), statusChangedAt: at(2026, 9), ...o }) as never;

describe('computeAnalytics', () => {
  it('builds a 12-month window ending this month', () => {
    const p = lastMonths(12, now);
    expect(p).toHaveLength(12);
    expect(p[0]).toBe('2025-12');
    expect(p[11]).toBe('2026-11');
  });

  it('counts leads, sales by delivery month, models, sources and banks', () => {
    const customers = [
      c({ source: 'Facebook', status: 'delivered', createdAt: at(2026, 8), statusChangedAt: at(2026, 10), interestedModelId: 't' }),
      c({ source: 'Facebook', status: 'delivered', createdAt: at(2026, 9), statusChangedAt: at(2026, 10), interestedModelId: 't' }),
      c({ source: 'Facebook', status: 'lost', createdAt: at(2026, 9) }),
      c({ source: 'Walk-in', status: 'delivered', createdAt: at(2026, 10), statusChangedAt: at(2026, 10), interestedModelId: 'x' }),
      c({ source: 'Walk-in', status: 'prospect', createdAt: at(2026, 10) }),
      c({ source: 'Walk-in', status: 'delivered', createdAt: at(2024, 1), statusChangedAt: at(2024, 2) }), // outside window
    ];
    const apps = [
      { bankName: 'A', status: 'approved', submittedAt: at(2026, 9, 1), decisionAt: at(2026, 9, 5) },
      { bankName: 'A', status: 'rejected', submittedAt: at(2026, 9, 1), decisionAt: at(2026, 9, 3) },
      { bankName: 'B', status: 'submitted', submittedAt: at(2026, 10, 1) },
      { bankName: 'C', status: 'draft' },
    ] as never[];
    const a = computeAnalytics(customers, apps, new Map([['t', 'Triton'], ['x', 'Xpander']]), { now });
    expect(a.months.find((m) => m.period === '2026-11')).toEqual({ period: '2026-11', leads: 2, sold: 3 });
    expect(a.totals).toEqual({ leads: 5, sold: 3, lost: 1, open: 1, closeRate: 3 / 4 });
    expect(a.byModel).toEqual([{ key: 't', label: 'Triton', count: 2 }, { key: 'x', label: 'Xpander', count: 1 }]);
    expect(a.bySource[0]).toEqual({ source: 'Facebook', leads: 3, sold: 2, lost: 1, conversion: 2 / 3 });
    expect(a.byBank.find((b) => b.bank === 'A')).toEqual({ bank: 'A', submitted: 2, approved: 1, rejected: 1, approvalRate: 0.5, avgDays: 3 });
    expect(a.byBank.find((b) => b.bank === 'B')?.approvalRate).toBeNull();
    expect(a.byBank.some((b) => b.bank === 'C')).toBe(false);
  });

  it('handles empty data', () => {
    const a = computeAnalytics([], [], new Map(), { now });
    expect(a.totals.closeRate).toBeNull();
    expect(a.months.every((m) => m.leads === 0 && m.sold === 0)).toBe(true);
  });
});
