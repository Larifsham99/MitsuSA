import { db, newId, type MitsuDB } from '@/core/db/db';
import type { ID, LoanScenario } from '@/core/db/types';
import { calculateLoan, type LoanInput, type LoanOptions } from '@/core/finance/loan';

export interface ScenarioInput {
  customerId: ID;
  label: string;
  modelId?: ID;
  variantId?: ID;
  bankId?: ID;
  input: LoanInput;
}

export function createScenarioRepo(database: MitsuDB = db) {
  return {
    /** Recalculates with the engine (never trusts UI numbers) and stores a snapshot. */
    async save(s: ScenarioInput, opts: LoanOptions): Promise<ID> {
      if (!(await database.customers.get(s.customerId))) throw new Error('Pelanggan tidak dijumpai');
      const result = calculateLoan(s.input, opts);
      const now = Date.now();
      const scenario: LoanScenario = { ...s, label: s.label.trim() || 'Senario', id: newId(), result, rounding: opts.rounding, createdAt: now };
      await database.transaction('rw', database.loanScenarios, database.customers, async () => {
        await database.loanScenarios.add(scenario);
        await database.customers.update(s.customerId, { updatedAt: now });
      });
      return scenario.id;
    },
    async remove(id: ID) {
      await database.loanScenarios.delete(id);
    },
    async removeForCustomer(customerId: ID) {
      await database.loanScenarios.where('customerId').equals(customerId).delete();
    },
  };
}

export const scenarioRepo = createScenarioRepo();
