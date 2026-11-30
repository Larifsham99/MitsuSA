import { db, type MitsuDB } from '@/core/db/db';
import type { Customer, ID } from '@/core/db/types';
import { createCustomerRepo, type CustomerInput } from '@/features/customers/customerRepo';
import type { FormSubmission } from './formLink';

export const FORM_SOURCE = 'Borang online';

/** Fields the customer filled, merged over an existing customer — blanks never erase what the SA already has. */
export function mergeSubmission(existing: Customer | undefined, s: FormSubmission, modelId?: ID): CustomerInput {
  const pick = <T,>(fromForm: T | undefined, current: T | undefined) => (fromForm !== undefined && fromForm !== '' ? fromForm : current);
  const base: CustomerInput = existing
    ? { ...existing }
    : { name: s.name, phone: s.phone, status: 'lead', source: FORM_SOURCE, tags: [] };
  const formNote = s.notes ? `Dari borang: ${s.notes}` : undefined;
  // Importing the same link twice must not duplicate the note.
  const notes = existing?.notes?.includes(formNote ?? '\u0000') ? existing.notes : [existing?.notes, formNote].filter(Boolean).join('\n') || undefined;
  return {
    ...base,
    salutation: pick(s.salutation, existing?.salutation),
    name: s.name,
    phone: s.phone,
    icNumber: pick(s.icNumber, existing?.icNumber),
    email: pick(s.email, existing?.email),
    occupation: pick(s.occupation, existing?.occupation),
    employer: pick(s.employer, existing?.employer),
    monthlyIncomeSen: pick(s.monthlyIncomeSen, existing?.monthlyIncomeSen),
    address: pick(s.address, existing?.address),
    buyerType: pick(s.buyerType, existing?.buyerType),
    companyName: pick(s.companyName, existing?.companyName),
    companyRegNo: pick(s.companyRegNo, existing?.companyRegNo),
    pdpaPurposes: s.pdpa ?? existing?.pdpaPurposes,
    pdpaConsentAt: s.pdpa ? s.consentAt : existing?.pdpaConsentAt,
    interestedModelId: existing?.interestedModelId ?? modelId,
    interestedVariantId: existing?.interestedModelId ? existing.interestedVariantId : undefined,
    notes,
  };
}

/** Which existing customer (if any) this submission belongs to: the link's ref first, else the same phone number. */
export async function findMatch(s: FormSubmission, database: MitsuDB = db): Promise<{ customer?: Customer; by?: 'ref' | 'phone' }> {
  if (s.ref) {
    const c = await database.customers.get(s.ref);
    if (c) return { customer: c, by: 'ref' };
  }
  const byPhone = await database.customers.filter((c) => c.phone === s.phone).first();
  return byPhone ? { customer: byPhone, by: 'phone' } : {};
}

export async function modelIdFor(name: string | undefined, database: MitsuDB = db): Promise<ID | undefined> {
  if (!name) return undefined;
  const n = name.trim().toLowerCase();
  return (await database.vehicleModels.filter((m) => m.name.toLowerCase() === n).first())?.id;
}

/** Saves the submission (update the matched customer, or create a new one) and logs it on the timeline. */
export async function applySubmission(s: FormSubmission, target: { updateId?: ID }, database: MitsuDB = db): Promise<ID> {
  const repo = createCustomerRepo(database);
  const modelId = await modelIdFor(s.model, database);
  const existing = target.updateId ? await database.customers.get(target.updateId) : undefined;
  const input = mergeSubmission(existing, s, modelId);
  const id = existing ? (await repo.update(existing.id, input), existing.id) : await repo.create(input);
  await repo.logActivity(id, 'note', existing ? 'Maklumat dikemas kini melalui borang pelanggan' : 'Pelanggan mengisi borang maklumat');
  return id;
}
