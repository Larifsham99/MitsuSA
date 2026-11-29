/**
 * Sales analytics — pure functions over plaintext (non-sensitive) fields only, so no decryption is needed.
 */
import type { CustomerMeta, LoanApplicationRecord } from '@/core/db/types';
import { periodOf } from '@/core/db/db';

export interface MonthPoint { period: string; leads: number; sold: number }
export interface NamedCount { key: string; label: string; count: number }
export interface SourceRow { source: string; leads: number; sold: number; lost: number; conversion: number | null }
export interface BankRow { bank: string; submitted: number; approved: number; rejected: number; approvalRate: number | null; avgDays: number | null }

export interface Analytics {
  months: MonthPoint[];
  totals: { leads: number; sold: number; lost: number; open: number; closeRate: number | null };
  byModel: NamedCount[];
  bySource: SourceRow[];
  byBank: BankRow[];
}

export function lastMonths(n: number, now = Date.now()): string[] {
  const d = new Date(now);
  return Array.from({ length: n }, (_, i) => periodOf(new Date(d.getFullYear(), d.getMonth() - (n - 1 - i), 1).getTime()));
}

export function computeAnalytics(
  customers: Pick<CustomerMeta, 'status' | 'source' | 'createdAt' | 'statusChangedAt' | 'interestedModelId'>[],
  applications: Pick<LoanApplicationRecord, 'bankName' | 'status' | 'submittedAt' | 'decisionAt'>[],
  modelNames: Map<string, string>,
  opts: { months?: number; now?: number } = {},
): Analytics {
  const periods = lastMonths(opts.months ?? 12, opts.now);
  const inRange = new Set(periods);
  const months = new Map(periods.map((p) => [p, { period: p, leads: 0, sold: 0 }]));

  // Customers created in the window form the cohort for totals & conversion.
  const cohort = customers.filter((c) => inRange.has(periodOf(c.createdAt)));
  for (const c of customers) {
    const m = months.get(periodOf(c.createdAt));
    if (m) m.leads++;
    if (c.status === 'delivered') {
      const s = months.get(periodOf(c.statusChangedAt));
      if (s) s.sold++;
    }
  }

  const sold = customers.filter((c) => c.status === 'delivered' && inRange.has(periodOf(c.statusChangedAt)));
  const lost = cohort.filter((c) => c.status === 'lost').length;
  const cohortSold = cohort.filter((c) => c.status === 'delivered').length;

  const modelCounts = new Map<string, number>();
  for (const c of sold) {
    const k = c.interestedModelId && modelNames.has(c.interestedModelId) ? c.interestedModelId : '__none__';
    modelCounts.set(k, (modelCounts.get(k) ?? 0) + 1);
  }
  const byModel = [...modelCounts.entries()]
    .map(([key, count]) => ({ key, label: key === '__none__' ? 'Tidak dinyatakan' : modelNames.get(key)!, count }))
    .sort((a, b) => b.count - a.count);

  const src = new Map<string, SourceRow>();
  for (const c of cohort) {
    const k = c.source || 'Tidak dinyatakan';
    const r = src.get(k) ?? { source: k, leads: 0, sold: 0, lost: 0, conversion: null };
    r.leads++;
    if (c.status === 'delivered') r.sold++;
    if (c.status === 'lost') r.lost++;
    src.set(k, r);
  }
  const bySource = [...src.values()]
    .map((r) => ({ ...r, conversion: r.leads ? r.sold / r.leads : null }))
    .sort((a, b) => b.sold - a.sold || b.leads - a.leads);

  const banks = new Map<string, { bank: string; submitted: number; approved: number; rejected: number; days: number[] }>();
  for (const a of applications) {
    if (!a.submittedAt || !inRange.has(periodOf(a.submittedAt))) continue;
    const r = banks.get(a.bankName) ?? { bank: a.bankName, submitted: 0, approved: 0, rejected: 0, days: [] };
    r.submitted++;
    if (a.status === 'approved') r.approved++;
    if (a.status === 'rejected') r.rejected++;
    if ((a.status === 'approved' || a.status === 'rejected') && a.decisionAt) r.days.push((a.decisionAt - a.submittedAt) / 86_400_000);
    banks.set(a.bankName, r);
  }
  const byBank = [...banks.values()]
    .map(({ days, ...r }) => ({
      ...r,
      approvalRate: r.approved + r.rejected ? r.approved / (r.approved + r.rejected) : null,
      avgDays: days.length ? days.reduce((s, d) => s + d, 0) / days.length : null,
    }))
    .sort((a, b) => b.submitted - a.submitted);

  return {
    months: [...months.values()],
    totals: {
      leads: cohort.length,
      sold: sold.length,
      lost,
      open: cohort.filter((c) => c.status !== 'delivered' && c.status !== 'lost').length,
      closeRate: cohortSold + lost ? cohortSold / (cohortSold + lost) : null,
    },
    byModel,
    bySource,
    byBank,
  };
}
