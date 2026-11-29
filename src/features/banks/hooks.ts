import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db/db';
import type { Bank, BankRate, ID, LoanScenario } from '@/core/db/types';

export function useBanks(): { banks: Bank[]; rates: BankRate[]; bankById: Map<ID, Bank> } | undefined {
  return useLiveQuery(async () => {
    const [banks, rates] = await Promise.all([db.banks.orderBy('sortOrder').toArray(), db.bankRates.toArray()]);
    rates.sort((a, b) => a.label.localeCompare(b.label, 'ms') || b.effectiveFrom - a.effectiveFrom);
    return { banks, rates, bankById: new Map(banks.map((b) => [b.id, b])) };
  }, []);
}

export function useScenarios(customerId: ID | undefined): LoanScenario[] | undefined {
  return useLiveQuery(
    () => (customerId ? db.loanScenarios.where('[customerId+createdAt]').between([customerId, -Infinity], [customerId, Infinity]).reverse().toArray() : []),
    [customerId],
  );
}

export function useScenario(id: ID | null): LoanScenario | null | undefined {
  return useLiveQuery(async () => (id ? ((await db.loanScenarios.get(id)) ?? null) : null), [id]);
}
