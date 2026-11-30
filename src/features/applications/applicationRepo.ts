import { db, newId, type MitsuDB } from '@/core/db/db';
import {
  CUSTOMER_STATUSES,
  type ActivityRecord,
  type ApplicationSecure,
  type ApplicationStatus,
  type CustomerStatus,
  type ID,
  type LoanApplicationRecord,
} from '@/core/db/types';
import { MAX_TENURE_MONTHS, type RateType } from '@/core/finance/loan';
import { formatRM } from '@/core/money';
import { CUSTOMER_STATUS_LABELS } from '@/features/customers/customerLabels';
import { patchDocuments } from '@/features/documents/documentRepo';
import { APPLICATION_STATUS_LABELS } from './labels';

export interface ApplicationInput extends ApplicationSecure {
  customerId: ID;
  bankId?: ID;
  bankName: string;
  scenarioId?: ID;
  checklistId?: string;
  refNo?: string;
  appliedAmountSen: number;
  tenureMonths: number;
}

export interface StatusChange {
  status: ApplicationStatus;
  /** Required details when approving. */
  approved?: { amountSen: number; ratePct: number; rateType: RateType; tenureMonths: number };
  note?: string;
}

export function validateApplication(i: ApplicationInput): string | undefined {
  if (!i.bankName.trim()) return 'Pilih atau namakan bank';
  if (!Number.isSafeInteger(i.appliedAmountSen) || i.appliedAmountSen <= 0) return 'Jumlah pinjaman mesti lebih daripada RM 0';
  if (!Number.isInteger(i.tenureMonths) || i.tenureMonths < 1 || i.tenureMonths > MAX_TENURE_MONTHS) return 'Tempoh tidak sah';
  return undefined;
}

/** Customer pipeline only ever moves forward automatically, never into/out of delivered/lost. */
export function advancedCustomerStatus(current: CustomerStatus, target: CustomerStatus): CustomerStatus | undefined {
  if (current === 'delivered' || current === 'lost') return undefined;
  return CUSTOMER_STATUSES.indexOf(target) > CUSTOMER_STATUSES.indexOf(current) ? target : undefined;
}

const CUSTOMER_TARGET: Partial<Record<ApplicationStatus, CustomerStatus>> = {
  submitted: 'loan_submitted',
  pending_docs: 'loan_submitted',
  approved: 'approved',
};

function cleanSecure(s: ApplicationSecure): ApplicationSecure {
  const out: ApplicationSecure = {};
  for (const k of ['officerName', 'officerPhone', 'notes'] as const) if (s[k]?.trim()) out[k] = s[k]!.trim();
  return out;
}

export function createApplicationRepo(database: MitsuDB = db) {
  const tables = [database.loanApplications, database.customers, database.activities];

  function act(customerId: ID, summary: string, at: number, type: ActivityRecord['type'] = 'status_changed'): ActivityRecord {
    return { id: newId(), customerId, type, at, summary };
  }

  /** Plans moving the customer forward in the pipeline when an application reaches a milestone. */
  async function planAdvance(customerId: ID, appStatus: ApplicationStatus, now: number) {
    const target = CUSTOMER_TARGET[appStatus];
    if (!target) return undefined;
    const c = await database.customers.get(customerId);
    if (!c) return undefined;
    const next = advancedCustomerStatus(c.status, target);
    if (!next) return undefined;
    const activity = act(customerId, `Status: ${CUSTOMER_STATUS_LABELS[c.status]} → ${CUSTOMER_STATUS_LABELS[next]} (automatik)`, now);
    return { from: c.status, next, activity };
  }

  async function applyAdvance(customerId: ID, plan: Awaited<ReturnType<typeof planAdvance>>, now: number) {
    if (!plan) return;
    const c = await database.customers.get(customerId);
    if (!c || c.status !== plan.from) return; // changed meanwhile — leave it alone
    await database.customers.update(customerId, { status: plan.next, statusChangedAt: now, updatedAt: now });
    await database.activities.add(plan.activity);
  }

  return {
    async create(input: ApplicationInput, status: ApplicationStatus = 'draft'): Promise<ID> {
      const err = validateApplication(input);
      if (err) throw new Error(err);
      if (!(await database.customers.get(input.customerId))) throw new Error('Pelanggan tidak dijumpai');
      const now = Date.now();
      const { officerName, officerPhone, notes, ...meta } = input;
      const rec: LoanApplicationRecord = {
        ...meta,
        bankName: input.bankName.trim(),
        refNo: input.refNo?.trim() || undefined,
        id: newId(),
        status,
        submittedAt: status === 'draft' ? undefined : now,
        history: [{ status, at: now }],
        ...cleanSecure({ officerName, officerPhone, notes }),
        createdAt: now,
        updatedAt: now,
      };
      const a = act(input.customerId, `Permohonan loan ${rec.bankName} (${formatRM(rec.appliedAmountSen, { decimals: false })}): ${APPLICATION_STATUS_LABELS[status]}`, now, 'note');
      const plan = await planAdvance(input.customerId, status, now);
      await database.transaction('rw', tables, async () => {
        await database.loanApplications.add(rec);
        await database.activities.add(a);
        await applyAdvance(input.customerId, plan, now);
      });
      return rec.id;
    },

    async update(id: ID, input: ApplicationInput): Promise<void> {
      const err = validateApplication(input);
      if (err) throw new Error(err);
      const { officerName, officerPhone, notes, customerId: _c, ...meta } = input;
      void _c;
      const secure = cleanSecure({ officerName, officerPhone, notes });
      await database.loanApplications.update(id, {
        ...meta,
        bankName: input.bankName.trim(),
        refNo: input.refNo?.trim() || undefined,
        officerName: secure.officerName,
        officerPhone: secure.officerPhone,
        notes: secure.notes,
        updatedAt: Date.now(),
      });
    },

    async changeStatus(id: ID, change: StatusChange): Promise<void> {
      const app = await database.loanApplications.get(id);
      if (!app) throw new Error('Permohonan tidak dijumpai');
      if (app.status === change.status) return;
      if (change.status === 'approved') {
        const a = change.approved;
        if (!a || !(a.amountSen > 0) || !(a.ratePct > 0) || !(a.tenureMonths > 0)) throw new Error('Lengkapkan butiran kelulusan');
      }
      const now = Date.now();
      const patch: Partial<LoanApplicationRecord> = {
        status: change.status,
        updatedAt: now,
        history: [...app.history, { status: change.status, at: now }],
      };
      if (change.status !== 'draft' && !app.submittedAt) patch.submittedAt = now;
      if (['approved', 'rejected', 'cancelled'].includes(change.status)) patch.decisionAt = now;
      if (change.approved) {
        patch.approvedAmountSen = change.approved.amountSen;
        patch.approvedRatePct = change.approved.ratePct;
        patch.approvedRateType = change.approved.rateType;
        patch.approvedTenureMonths = change.approved.tenureMonths;
      }
      const summary = `Loan ${app.bankName}: ${APPLICATION_STATUS_LABELS[app.status]} → ${APPLICATION_STATUS_LABELS[change.status]}${
        change.approved ? ` (${formatRM(change.approved.amountSen, { decimals: false })} @ ${change.approved.ratePct}%)` : ''}${change.note?.trim() ? ` – ${change.note.trim()}` : ''}`;
      const a = act(app.customerId, summary, now);
      const plan = await planAdvance(app.customerId, change.status, now);
      await database.transaction('rw', tables, async () => {
        await database.loanApplications.update(id, patch);
        await database.activities.add(a);
        await database.customers.update(app.customerId, { updatedAt: now });
        await applyAdvance(app.customerId, plan, now);
      });
    },

    /** Deletes the application; its documents stay with the customer (unlinked). */
    async remove(id: ID): Promise<void> {
      await database.transaction('rw', database.loanApplications, database.documents, async () => {
        const docs = await database.documents.where('applicationId').equals(id).toArray();
        await patchDocuments(database, docs, ({ applicationId: _a, ...rest }) => { void _a; return rest; });
        await database.loanApplications.delete(id);
      });
    },
  };
}

export const applicationRepo = createApplicationRepo();

/** Days since submission (or creation for drafts) — used for "waiting" indicators. */
export function daysWaiting(app: Pick<LoanApplicationRecord, 'submittedAt' | 'createdAt' | 'decisionAt'>, now = Date.now()): number {
  const from = app.submittedAt ?? app.createdAt;
  const to = app.decisionAt ?? now;
  return Math.max(0, Math.floor((to - from) / 86_400_000));
}
