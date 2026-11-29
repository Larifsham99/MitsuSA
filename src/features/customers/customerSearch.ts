import type { Customer, CustomerStatus } from '@/core/db/types';
import { digitsOnly } from '@/core/validation';

export interface CustomerFilter {
  query: string;
  status: CustomerStatus | 'all' | 'active';
  sort: 'updated' | 'name' | 'created' | 'followup';
}

const ACTIVE = new Set<CustomerStatus>(['lead', 'prospect', 'booking', 'loan_submitted', 'approved']);

/** Search runs in memory over decrypted data (encrypted fields cannot be indexed). */
export function matchesQuery(c: Customer, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const qDigits = digitsOnly(q);
  const haystack = [c.name, c.email, c.occupation, c.employer, c.source, ...c.tags].filter(Boolean).join(' ').toLowerCase();
  if (q.split(/\s+/).every((part) => haystack.includes(part))) return true;
  if (qDigits.length >= 3) {
    const phoneLocal = `0${c.phone.replace(/^60/, '')}`;
    if (c.phone.includes(qDigits) || phoneLocal.includes(qDigits)) return true;
    if (c.icNumber && digitsOnly(c.icNumber).includes(qDigits)) return true;
  }
  return false;
}

export function filterCustomers(list: Customer[], f: CustomerFilter): Customer[] {
  const out = list.filter((c) => {
    if (f.status === 'active' && !ACTIVE.has(c.status)) return false;
    if (f.status !== 'all' && f.status !== 'active' && c.status !== f.status) return false;
    return matchesQuery(c, f.query);
  });
  const by: Record<CustomerFilter['sort'], (a: Customer, b: Customer) => number> = {
    updated: (a, b) => b.updatedAt - a.updatedAt,
    created: (a, b) => b.createdAt - a.createdAt,
    name: (a, b) => a.name.localeCompare(b.name, 'ms'),
    followup: (a, b) => (a.nextFollowUpAt ?? Infinity) - (b.nextFollowUpAt ?? Infinity),
  };
  return out.sort(by[f.sort]);
}
