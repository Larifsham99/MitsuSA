/**
 * Vehicle Sales Order logic: totals (one place, never stored), prefill from MitsuSA data, and conversion to
 * the exact strings printed on the dealer's VSO and PDPA forms.
 */
import type { Catalog } from '@/features/vehicles/hooks';
import type { Customer, LoanScenario, SalesOrder, SalesOrderAmount } from '@/core/db/types';
import { currentPrice } from '@/features/vehicles/vehicleRepo';
import { formatMyKad } from '@/core/validation';
import type { Sen } from '@/core/money';
import type { VsoFields } from './vsoPdf';
import type { PdpaFill } from './pdpaPdf';

export type SalesOrderDraft = Omit<SalesOrder, 'id' | 'customerId' | 'createdAt' | 'updatedAt'>;

export interface SalesOrderTotals {
  totalRetail: Sen;
  totalRetailBased: Sen;
  retailWithoutInsurance: Sen;
  netInvoice: Sen;
  balanceFinance: Sen;
}

/** Same arithmetic as the printed form, top to bottom. */
export function computeTotals(a: SalesOrder['amounts']): SalesOrderTotals {
  const v = (k: SalesOrderAmount) => a[k] ?? 0;
  const totalRetail = v('sellingPrice') + v('inspection') + v('numberPlate') + v('accessories') + v('extra');
  const totalRetailBased = totalRetail - v('less1') - v('less2');
  const retailWithoutInsurance = totalRetailBased + v('roadTax') + v('registrationFee') + v('hpOwnership');
  const netInvoice = retailWithoutInsurance + v('insurancePremium') - v('ncd') + v('windscreen');
  const balanceFinance = netInvoice - v('deposit') - v('downpayment') - v('tradeIn');
  return { totalRetail, totalRetailBased, retailWithoutInsurance, netInvoice, balanceFinance };
}

/** "152,000.00" — fixed format so printouts never depend on the phone's language setting. */
export function formatAmount(sen: Sen | undefined): string {
  if (sen === undefined || !Number.isFinite(sen)) return '';
  const abs = Math.abs(Math.round(sen));
  const whole = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sen < 0 ? '-' : ''}${whole}.${String(abs % 100).padStart(2, '0')}`;
}

export function formatDMY(t: number): string {
  const d = new Date(t);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

export function tenureLabel(months: number | undefined): string {
  if (!months) return '';
  return months % 12 === 0 ? `${months / 12} tahun (${months} bulan)` : `${months} bulan`;
}

function formatIc(ic: string): string {
  return /^\d{12}$/.test(ic) ? formatMyKad(ic) : ic;
}

const up = (s: string) => s.trim().toUpperCase();

/** Engine text like "2.4L MIVEC Turbo Diesel · 184PS" → "2.4L MIVEC Turbo Diesel". */
function engineCapacity(engine: string | undefined): string {
  return (engine ?? '').split('·')[0]!.trim();
}

export interface PrefillSources {
  customer: Customer;
  catalog?: Catalog;
  scenario?: LoanScenario;
  bankName?: string;
  soldBy: string;
  region: Parameters<typeof currentPrice>[1];
  now?: number;
}

/** A new order filled from what MitsuSA already knows — the SA only completes the gaps. */
export function prefillOrder(s: PrefillSources): SalesOrderDraft {
  const now = s.now ?? Date.now();
  const c = s.customer;
  const variantId = s.scenario?.variantId ?? c.interestedVariantId;
  const variant = variantId ? s.catalog?.variantById.get(variantId) : undefined;
  const model = variant ? s.catalog?.modelById.get(variant.modelId) : undefined;
  const price = variant ? currentPrice(s.catalog?.pricesByVariant.get(variant.id) ?? [], s.region, now) : undefined;
  const input = s.scenario?.input;
  const amounts: SalesOrder['amounts'] = {};
  const selling = input?.priceSen ?? price?.otrPriceSen;
  if (selling) amounts.sellingPrice = selling;
  if (input?.discountSen) amounts.less1 = input.discountSen;
  if (input?.downpaymentSen) amounts.downpayment = input.downpaymentSen;
  return {
    orderNo: '',
    date: now,
    buyer: {
      buyerType: c.buyerType ?? 'individual',
      name: c.name,
      icNumber: c.icNumber ?? '',
      address: c.address ?? '',
      companyName: c.companyName ?? '',
      companyRegNo: c.companyRegNo ?? '',
    },
    soldBy: s.soldBy,
    vehicle: {
      variantId: variant?.id,
      makeModel: variant ? `MITSUBISHI ${model?.name ?? ''} ${variant.name}`.replace(/\s+/g, ' ').trim() : '',
      colour: '',
      cubicCapacity: engineCapacity(variant?.engine),
      yearMake: String(new Date(now).getFullYear()),
      regNo: '',
    },
    amounts,
    labels: { extra: '', less1: input?.discountSen ? 'Diskaun' : '', less2: '' },
    ncdPct: '',
    finance: {
      bank: s.bankName ?? '',
      branch: '',
      loanAmountSen: s.scenario?.result.loanSen,
      tenureMonths: input?.tenureMonths,
      rate: input ? `${input.ratePct}% ${input.rateType === 'flat' ? 'flat' : 'reducing'}` : '',
    },
    delivery: '',
    deliveryOther: '',
    regSelection: '',
    depositPaidSen: undefined,
    chequeNo: '',
    pdpaPurposes: c.pdpaPurposes ?? [],
  };
}

/** Exact strings printed on the VSO. Totals come from computeTotals, never from user input. */
export function toVsoFields(o: SalesOrderDraft): VsoFields {
  const a = o.amounts;
  const t = computeTotals(a);
  const corporate = o.buyer.buyerType === 'corporate';
  const amt = (k: SalesOrderAmount) => formatAmount(a[k]);
  const hasAny = Object.values(a).some((v) => v !== undefined);
  const total = (v: Sen) => (hasAny ? formatAmount(v) : '');
  return {
    orderNo: o.orderNo.trim(),
    date: formatDMY(o.date),
    soldTo: up(corporate && o.buyer.companyName ? o.buyer.companyName : o.buyer.name),
    icNo: formatIc(o.buyer.icNumber.trim()),
    address: up(o.buyer.address),
    companyNo: corporate ? up(o.buyer.companyRegNo) : '',
    soldBy: o.soldBy.trim(),
    makeModel: up(o.vehicle.makeModel),
    colour: up(o.vehicle.colour),
    cubicCapacity: o.vehicle.cubicCapacity.trim(),
    yearMake: o.vehicle.yearMake.trim(),
    regNo: up(o.vehicle.regNo),
    sellingPrice: amt('sellingPrice'),
    inspection: amt('inspection'),
    numberPlate: amt('numberPlate'),
    accessories: amt('accessories'),
    extraLabel: o.labels.extra.trim(),
    extra: amt('extra'),
    totalRetail: total(t.totalRetail),
    less1Label: o.labels.less1.trim(),
    less1: amt('less1'),
    less2Label: o.labels.less2.trim(),
    less2: amt('less2'),
    totalRetailBased: total(t.totalRetailBased),
    roadTax: amt('roadTax'),
    registrationFee: amt('registrationFee'),
    hpOwnership: amt('hpOwnership'),
    retailWithoutInsurance: total(t.retailWithoutInsurance),
    insurancePremium: amt('insurancePremium'),
    ncdPct: o.ncdPct.trim(),
    ncd: amt('ncd'),
    windscreen: amt('windscreen'),
    netInvoice: total(t.netInvoice),
    deposit: amt('deposit'),
    downpayment: amt('downpayment'),
    tradeIn: amt('tradeIn'),
    balanceFinance: total(t.balanceFinance),
    bank: o.finance.bank.trim(),
    branch: o.finance.branch.trim(),
    loanAmount: o.finance.loanAmountSen ? `RM ${formatAmount(o.finance.loanAmountSen)}` : '',
    financePeriod: tenureLabel(o.finance.tenureMonths),
    interestRate: o.finance.rate.trim(),
    delivery: o.delivery,
    deliveryOther: o.deliveryOther.trim(),
    regSelection: o.regSelection,
    amount: formatAmount(o.depositPaidSen),
    chequeNo: o.chequeNo.trim(),
    customerName: up(o.buyer.name),
  };
}

export function toPdpaFill(o: SalesOrderDraft): PdpaFill {
  const corporate = o.buyer.buyerType === 'corporate';
  return {
    buyerType: o.buyer.buyerType,
    purposes: o.pdpaPurposes,
    date: formatDMY(o.date),
    name: up(o.buyer.name),
    companyName: corporate ? up(o.buyer.companyName) : undefined,
    idNumber: corporate ? up(o.buyer.companyRegNo) : formatIc(o.buyer.icNumber.trim()),
  };
}

/** What must be filled before printing; returns friendly Malay messages. */
export function validateOrder(o: SalesOrderDraft): string[] {
  const e: string[] = [];
  if (!o.buyer.name.trim()) e.push('Nama pembeli');
  if (o.buyer.buyerType === 'individual' && !o.buyer.icNumber.trim()) e.push('No. IC pembeli');
  if (o.buyer.buyerType === 'corporate' && !o.buyer.companyName.trim()) e.push('Nama syarikat');
  if (o.buyer.buyerType === 'corporate' && !o.buyer.companyRegNo.trim()) e.push('No. pendaftaran syarikat');
  if (!o.vehicle.makeModel.trim()) e.push('Model kenderaan');
  if (!o.amounts.sellingPrice) e.push('Harga jualan');
  return e;
}
