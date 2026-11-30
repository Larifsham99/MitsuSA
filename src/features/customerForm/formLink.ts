/**
 * Customer self-service form — no server.
 *  1. The SA sends a link:      <app>#/borang?sa=<SA phone>&san=<SA name>&ref=<customer id>&nm=<name>&m=<models>
 *  2. The customer fills it and taps "Hantar": WhatsApp opens to the SA's number with a readable summary and an
 *     import link:              <app>#/terima?d=<base64url JSON>
 *  3. The SA taps the import link (or pastes the message) → reviews → saves. Nothing is retyped.
 * Data travels only inside WhatsApp. Everything is validated again on import (links can be edited by anyone).
 */
import { BUYER_TYPES, SALUTATIONS, type BuyerType, type Salutation } from '@/core/db/types';
import { PDPA_PURPOSES } from '@/features/salesOrder/pdpaPurposes';
import { formatRM, parseRM } from '@/core/money';
import { digitsOnly, formatMyKad, formatMyPhone, isValidEmail, isValidMyKad, normalizeMyPhone } from '@/core/validation';

export const FORM_VERSION = 1;
const MAX = { name: 120, text: 120, address: 300, notes: 500 };

export interface FormConfig {
  saPhone: string; // normalised 60…
  saName: string;
  ref?: string; // existing customer id
  name?: string; // prefill
  models: string[];
}

export interface FormSubmission {
  v: number;
  ref?: string;
  salutation?: Salutation;
  name: string;
  phone: string; // normalised 60…
  icNumber?: string;
  email?: string;
  occupation?: string;
  employer?: string;
  monthlyIncomeSen?: number;
  address?: string;
  model?: string;
  notes?: string;
  buyerType?: BuyerType;
  companyName?: string;
  companyRegNo?: string;
  /** PDPA purposes ticked (indexes into PDPA_PURPOSES). */
  pdpa?: number[];
  consentAt: number;
}

/** Base URL of the app (works on GitHub Pages sub-path and locally). */
export function appBaseUrl(loc: Pick<Location, 'origin' | 'pathname'> = window.location): string {
  return `${loc.origin}${loc.pathname}`;
}

export function buildFormUrl(base: string, c: FormConfig): string {
  const q = new URLSearchParams({ sa: c.saPhone, san: c.saName });
  if (c.ref) q.set('ref', c.ref);
  if (c.name) q.set('nm', c.name);
  if (c.models.length) q.set('m', c.models.join('|'));
  return `${base}#/borang?${q.toString()}`;
}

export function parseFormConfig(hash: string): FormConfig | null {
  const qs = hash.split('?')[1] ?? '';
  const q = new URLSearchParams(qs);
  const saPhone = normalizeMyPhone(q.get('sa') ?? '');
  if (!saPhone) return null;
  return {
    saPhone,
    saName: (q.get('san') ?? '').slice(0, MAX.name),
    ref: q.get('ref')?.slice(0, 64) || undefined,
    name: q.get('nm')?.slice(0, MAX.name) || undefined,
    models: (q.get('m') ?? '').split('|').map((m) => m.trim()).filter(Boolean).slice(0, 20),
  };
}

function b64urlEncode(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(s: string): string {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export interface FormValues {
  salutation: string;
  name: string;
  phone: string;
  icNumber: string;
  email: string;
  occupation: string;
  employer: string;
  income: string;
  address: string;
  model: string;
  notes: string;
  buyerType: string;
  companyName: string;
  companyRegNo: string;
  pdpa: number[];
  consent: boolean;
}

export function cleanPurposes(list: unknown): number[] {
  if (!Array.isArray(list)) return [];
  const ok = list.filter((i): i is number => Number.isInteger(i) && i >= 0 && i < PDPA_PURPOSES.length);
  return [...new Set(ok)].sort((a, b) => a - b);
}

export type FormErrors = Partial<Record<keyof FormValues, string>>;

export function validateFormValues(v: FormValues): FormErrors {
  const e: FormErrors = {};
  if (!v.name.trim()) e.name = 'Sila isi nama penuh';
  else if (v.name.trim().length > MAX.name) e.name = 'Nama terlalu panjang';
  if (!normalizeMyPhone(v.phone)) e.phone = 'No. telefon tidak sah (cth: 012-345 6789)';
  if (v.icNumber.trim() && !isValidMyKad(v.icNumber)) e.icNumber = 'No. MyKad mesti 12 digit';
  if (v.email.trim() && !isValidEmail(v.email)) e.email = 'E-mel tidak sah';
  if (v.income.trim()) { const sen = parseRM(v.income); if (sen === null || sen < 0) e.income = 'Jumlah tidak sah (cth: 4500)'; }
  if (v.salutation && !(SALUTATIONS as readonly string[]).includes(v.salutation)) e.salutation = 'Pilihan tidak sah';
  if (v.buyerType && !(BUYER_TYPES as readonly string[]).includes(v.buyerType)) e.buyerType = 'Pilihan tidak sah';
  if (v.buyerType === 'corporate') {
    if (!v.companyName.trim()) e.companyName = 'Sila isi nama syarikat';
    if (!v.companyRegNo.trim()) e.companyRegNo = 'Sila isi no. pendaftaran syarikat';
  }
  if (!v.consent) e.consent = 'Sila tandakan persetujuan';
  return e;
}

const clip = (s: string, n: number) => s.trim().slice(0, n) || undefined;

export function valuesToSubmission(v: FormValues, ref?: string, now = Date.now()): FormSubmission {
  const income = v.income.trim() ? parseRM(v.income) ?? undefined : undefined;
  return {
    v: FORM_VERSION,
    ref,
    salutation: (SALUTATIONS as readonly string[]).includes(v.salutation) ? (v.salutation as Salutation) : undefined,
    name: v.name.trim().slice(0, MAX.name),
    phone: normalizeMyPhone(v.phone)!,
    icNumber: v.icNumber.trim() ? digitsOnly(v.icNumber) : undefined,
    email: clip(v.email, MAX.text)?.toLowerCase(),
    occupation: clip(v.occupation, MAX.text),
    employer: clip(v.employer, MAX.text),
    monthlyIncomeSen: income,
    address: clip(v.address, MAX.address),
    model: clip(v.model, MAX.text),
    notes: clip(v.notes, MAX.notes),
    buyerType: (BUYER_TYPES as readonly string[]).includes(v.buyerType) ? (v.buyerType as BuyerType) : undefined,
    companyName: v.buyerType === 'corporate' ? clip(v.companyName, MAX.text) : undefined,
    companyRegNo: v.buyerType === 'corporate' ? clip(v.companyRegNo, MAX.text) : undefined,
    pdpa: v.pdpa.length ? cleanPurposes(v.pdpa) : undefined,
    consentAt: now,
  };
}

export function encodeSubmission(s: FormSubmission): string {
  // Drop undefined keys to keep the link short.
  return b64urlEncode(JSON.stringify(Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined))));
}

/** Decodes and re-validates a submission from an (untrusted) link. Throws with a friendly message. */
export function decodeSubmission(d: string): FormSubmission {
  let raw: Record<string, unknown>;
  try { raw = JSON.parse(b64urlDecode(d.trim())); } catch { throw new Error('Pautan borang rosak atau tidak lengkap'); }
  if (raw.v !== FORM_VERSION) throw new Error('Versi borang tidak disokong');
  const str = (k: string) => (typeof raw[k] === 'string' ? (raw[k] as string) : '');
  const values: FormValues = {
    salutation: str('salutation'), name: str('name'), phone: str('phone'), icNumber: str('icNumber'), email: str('email'),
    occupation: str('occupation'), employer: str('employer'),
    income: typeof raw.monthlyIncomeSen === 'number' && Number.isSafeInteger(raw.monthlyIncomeSen) ? String(raw.monthlyIncomeSen / 100) : '',
    address: str('address'), model: str('model'), notes: str('notes'), consent: typeof raw.consentAt === 'number',
    buyerType: str('buyerType'), companyName: str('companyName'), companyRegNo: str('companyRegNo'), pdpa: cleanPurposes(raw.pdpa),
  };
  const errors = validateFormValues(values);
  const first = Object.values(errors)[0];
  if (first) throw new Error(`Data borang tidak sah: ${first}`);
  return valuesToSubmission(values, str('ref').slice(0, 64) || undefined, raw.consentAt as number);
}

export function importUrl(base: string, s: FormSubmission): string {
  return `${base}#/terima?d=${encodeSubmission(s)}`;
}

/** Finds the import payload in a link or a whole pasted WhatsApp message. */
export function extractPayload(text: string): string | null {
  const m = /[#&?]\/?terima\?d=([A-Za-z0-9_-]+)/.exec(text) ?? /[?&]d=([A-Za-z0-9_-]{20,})/.exec(text);
  return m?.[1] ?? null;
}

/** The WhatsApp message the customer sends: readable summary + one-tap import link. */
export function submissionMessage(s: FormSubmission, base: string, saName: string): string {
  const lines: (string | false | undefined)[] = [
    `Salam${saName ? ` ${saName}` : ''}, berikut maklumat saya:`,
    '',
    `Nama: ${s.salutation ? `${s.salutation} ` : ''}${s.name}`,
    `Telefon: ${formatMyPhone(s.phone)}`,
    s.icNumber && `MyKad: ${formatMyKad(s.icNumber)}`,
    s.email && `E-mel: ${s.email}`,
    s.occupation && `Pekerjaan: ${s.occupation}`,
    s.employer && `Majikan: ${s.employer}`,
    s.monthlyIncomeSen !== undefined && `Pendapatan: ${formatRM(s.monthlyIncomeSen)}`,
    s.address && `Alamat: ${s.address}`,
    s.model && `Model diminati: ${s.model}`,
    s.notes && `Catatan: ${s.notes}`,
    s.buyerType === 'corporate' && `Syarikat: ${s.companyName ?? ''} (${s.companyRegNo ?? ''})`,
    s.pdpa && `PDPA: bersetuju ${s.pdpa.length}/${PDPA_PURPOSES.length} tujuan`,
    '',
    'Simpan terus ke MitsuSA:',
    importUrl(base, s),
  ];
  return lines.filter((l): l is string => typeof l === 'string').join('\n');
}
