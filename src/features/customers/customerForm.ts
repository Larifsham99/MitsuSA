import { SALUTATIONS, type Customer, type CustomerStatus, type Salutation } from '@/core/db/types';
import type { Sen } from '@/core/money';
import { digitsOnly, isValidEmail, isValidMyKad, normalizeMyPhone } from '@/core/validation';
import type { CustomerInput } from './customerRepo';

export interface CustomerFormValues {
  salutation: string;
  name: string;
  phone: string;
  icNumber: string;
  email: string;
  status: CustomerStatus;
  source: string;
  interestedModelId: string;
  interestedVariantId: string;
  tags: string;
  occupation: string;
  employer: string;
  monthlyIncomeSen: Sen | undefined;
  address: string;
  notes: string;
}

export type CustomerFormErrors = Partial<Record<keyof CustomerFormValues, string>>;

export function emptyCustomerForm(defaultSource = ''): CustomerFormValues {
  return {
    salutation: '', name: '', phone: '', icNumber: '', email: '', status: 'lead', source: defaultSource,
    interestedModelId: '', interestedVariantId: '', tags: '', occupation: '', employer: '',
    monthlyIncomeSen: undefined, address: '', notes: '',
  };
}

export function customerToForm(c: Customer): CustomerFormValues {
  return {
    salutation: c.salutation ?? '',
    name: c.name,
    phone: c.phone ? `0${c.phone.replace(/^60/, '')}` : '',
    icNumber: c.icNumber ?? '',
    email: c.email ?? '',
    status: c.status,
    source: c.source,
    interestedModelId: c.interestedModelId ?? '',
    interestedVariantId: c.interestedVariantId ?? '',
    tags: c.tags.join(', '),
    occupation: c.occupation ?? '',
    employer: c.employer ?? '',
    monthlyIncomeSen: c.monthlyIncomeSen,
    address: c.address ?? '',
    notes: c.notes ?? '',
  };
}

export function validateCustomerForm(v: CustomerFormValues): CustomerFormErrors {
  const e: CustomerFormErrors = {};
  if (!v.name.trim()) e.name = 'Nama diperlukan';
  else if (v.name.trim().length > 120) e.name = 'Nama terlalu panjang';
  if (!v.phone.trim()) e.phone = 'No. telefon diperlukan';
  else if (!normalizeMyPhone(v.phone)) e.phone = 'No. telefon Malaysia tidak sah (cth: 012-345 6789)';
  if (v.icNumber.trim() && !isValidMyKad(v.icNumber)) e.icNumber = 'No. MyKad mesti 12 digit (cth: 900101-14-5678)';
  if (v.email.trim() && !isValidEmail(v.email)) e.email = 'Format e-mel tidak sah';
  if (v.monthlyIncomeSen !== undefined && v.monthlyIncomeSen < 0) e.monthlyIncomeSen = 'Pendapatan tidak sah';
  return e;
}

export function formToInput(v: CustomerFormValues): CustomerInput {
  const opt = (s: string) => (s.trim() ? s.trim() : undefined);
  return {
    salutation: (SALUTATIONS as readonly string[]).includes(v.salutation) ? (v.salutation as Salutation) : undefined,
    name: v.name.trim(),
    phone: normalizeMyPhone(v.phone)!,
    icNumber: v.icNumber.trim() ? digitsOnly(v.icNumber) : undefined,
    email: opt(v.email)?.toLowerCase(),
    status: v.status,
    source: v.source,
    interestedModelId: opt(v.interestedModelId),
    interestedVariantId: v.interestedModelId ? opt(v.interestedVariantId) : undefined,
    tags: [...new Set(v.tags.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean))],
    occupation: opt(v.occupation),
    employer: opt(v.employer),
    monthlyIncomeSen: v.monthlyIncomeSen,
    address: opt(v.address),
    notes: opt(v.notes),
  };
}

/** Finds another customer with the same phone (duplicate warning). */
export function findDuplicatePhone(list: Customer[], phoneInput: string, excludeId?: string): Customer | undefined {
  const p = normalizeMyPhone(phoneInput);
  if (!p) return undefined;
  return list.find((c) => c.phone === p && c.id !== excludeId);
}
