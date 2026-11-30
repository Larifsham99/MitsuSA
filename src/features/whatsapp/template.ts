/**
 * WhatsApp template rendering. Pure functions — no DB, no UI.
 * Variables use {{name}} syntax. Missing values render as "[name]" and are reported so the SA can fix them.
 */
import type { Customer, FollowUp, VehicleModel, VehicleVariant } from '@/core/db/types';
import { formatDate } from '@/core/format';
import { formatPct, type LoanInput, type LoanResult } from '@/core/finance/loan';
import { formatRM } from '@/core/money';
import { formatMyPhone } from '@/core/validation';
import type { ProfileSettings } from '@/features/settings/settingsRepo';

export const TEMPLATE_VARIABLES = [
  { key: 'salam', label: 'Salam ikut masa', sample: 'Selamat pagi' },
  { key: 'nama', label: 'Nama (dengan panggilan)', sample: 'Encik Ahmad' },
  { key: 'nama_pendek', label: 'Nama tanpa panggilan', sample: 'Ahmad' },
  { key: 'nama_penuh', label: 'Nama penuh', sample: 'Ahmad bin Ali' },
  { key: 'model', label: 'Model', sample: 'Triton' },
  { key: 'varian', label: 'Varian', sample: '2.4 Athlete AT' },
  { key: 'harga', label: 'Harga OTR', sample: 'RM 150,888.00' },
  { key: 'diskaun', label: 'Diskaun', sample: 'RM 2,000.00' },
  { key: 'deposit', label: 'Deposit', sample: 'RM 15,088.80' },
  { key: 'pinjaman', label: 'Jumlah pinjaman', sample: 'RM 133,799.20' },
  { key: 'tempoh', label: 'Tempoh', sample: '9 tahun' },
  { key: 'kadar', label: 'Kadar faedah', sample: '2.60% flat' },
  { key: 'eir', label: 'EIR', sample: '4.81%' },
  { key: 'ansuran', label: 'Ansuran bulanan', sample: 'RM 1,529.53' },
  { key: 'bank', label: 'Bank', sample: 'Bank Contoh' },
  { key: 'tarikh_followup', label: 'Tarikh follow-up', sample: '5 Dis 2026' },
  { key: 'sa_nama', label: 'Nama SA', sample: 'Hafiz' },
  { key: 'sa_telefon', label: 'Telefon SA', sample: '012-345 6789' },
  { key: 'dealer', label: 'Pengedar', sample: 'Pengedar Contoh' },
  { key: 'cawangan', label: 'Cawangan', sample: 'Shah Alam' },
  { key: 'pautan_borang', label: 'Pautan borang pelanggan', sample: 'https://…/#/borang?…' },
] as const;

export type TemplateVar = (typeof TEMPLATE_VARIABLES)[number]['key'];
export type TemplateValues = Partial<Record<TemplateVar, string>>;

const VAR_RE = /\{\{\s*([a-z_]+)\s*\}\}/g;

export function greeting(hour: number): string {
  if (hour < 12) return 'Selamat pagi';
  if (hour < 15) return 'Selamat tengah hari';
  if (hour < 19) return 'Selamat petang';
  return 'Selamat malam';
}

/** "Ahmad bin Ali" → "Ahmad"; "Siti Nur Aminah binti Hassan" → "Siti Nur Aminah"; "Raj a/l Kumar" → "Raj". */
export function shortName(full: string): string {
  return full.trim().split(/\s+(?:bin|binti|bt|b\.|a\/l|a\/p|s\/o|d\/o)\s+/i)[0]!.trim();
}

export interface LoanContext {
  input: LoanInput;
  result: LoanResult;
  bankName?: string;
}

export interface TemplateContext {
  customer?: Pick<Customer, 'name' | 'salutation'>;
  profile: ProfileSettings;
  model?: VehicleModel;
  variant?: VehicleVariant;
  loan?: LoanContext;
  nextFollowUp?: Pick<FollowUp, 'dueAt'>;
  /** Link to the customer self-service form (built by the caller). */
  formLink?: string;
  now?: Date;
}

export function buildTemplateValues(ctx: TemplateContext): TemplateValues {
  const v: TemplateValues = { salam: greeting((ctx.now ?? new Date()).getHours()) };
  const set = (k: TemplateVar, val: string | undefined) => { if (val && val.trim()) v[k] = val.trim(); };
  if (ctx.customer) {
    const short = shortName(ctx.customer.name);
    set('nama', ctx.customer.salutation ? `${ctx.customer.salutation} ${short}` : short);
    set('nama_pendek', short);
    set('nama_penuh', ctx.customer.salutation ? `${ctx.customer.salutation} ${ctx.customer.name}` : ctx.customer.name);
  }
  set('pautan_borang', ctx.formLink);
  set('model', ctx.model?.name);
  set('varian', ctx.variant?.name);
  set('sa_nama', ctx.profile.name);
  if (ctx.profile.phone) set('sa_telefon', formatPhoneLoose(ctx.profile.phone));
  set('dealer', ctx.profile.dealer);
  set('cawangan', ctx.profile.branch);
  if (ctx.loan) {
    const { input, result } = ctx.loan;
    set('harga', formatRM(input.priceSen));
    if (input.discountSen > 0) set('diskaun', formatRM(input.discountSen));
    set('deposit', formatRM(input.downpaymentSen));
    set('pinjaman', formatRM(result.loanSen));
    set('tempoh', input.tenureMonths % 12 === 0 ? `${input.tenureMonths / 12} tahun` : `${input.tenureMonths} bulan`);
    set('kadar', `${formatPct(input.ratePct)} ${input.rateType === 'flat' ? 'flat' : 'reducing'}`);
    set('eir', formatPct(result.eirPct));
    set('ansuran', formatRM(result.monthlySen));
    set('bank', ctx.loan.bankName);
  }
  if (ctx.nextFollowUp) set('tarikh_followup', formatDate(ctx.nextFollowUp.dueAt));
  return v;
}

function formatPhoneLoose(p: string): string {
  const d = p.replace(/\D/g, '');
  const norm = d.startsWith('60') ? d : d.startsWith('0') ? `6${d}` : d;
  return /^60\d{8,10}$/.test(norm) ? formatMyPhone(norm) : p;
}

export function templateVariablesUsed(body: string): string[] {
  return [...new Set([...body.matchAll(VAR_RE)].map((m) => m[1]!))];
}

export interface RenderResult {
  text: string;
  missing: string[];
  unknown: string[];
}

export function renderTemplate(body: string, values: TemplateValues): RenderResult {
  const known = new Set<string>(TEMPLATE_VARIABLES.map((t) => t.key));
  const missing = new Set<string>();
  const unknown = new Set<string>();
  const text = body.replace(VAR_RE, (_, name: string) => {
    if (!known.has(name)) { unknown.add(name); return `[${name}]`; }
    const val = values[name as TemplateVar];
    if (val === undefined) { missing.add(name); return `[${name}]`; }
    return val;
  });
  return { text, missing: [...missing], unknown: [...unknown] };
}

export function sampleValues(): TemplateValues {
  return Object.fromEntries(TEMPLATE_VARIABLES.map((t) => [t.key, t.sample])) as TemplateValues;
}

/** wa.me deep link. Without a phone it opens WhatsApp's contact picker (share to anyone). */
export function whatsappUrl(phone: string | undefined, text: string): string {
  const base = phone ? `https://wa.me/${phone.replace(/\D/g, '')}` : 'https://wa.me/';
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}
