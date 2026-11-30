// @vitest-environment node
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { MitsuDB } from '@/core/db/db';
import type { Customer, LoanScenario } from '@/core/db/types';
import { createCustomerRepo } from '@/features/customers/customerRepo';
import { computeTotals, formatAmount, prefillOrder, toPdpaFill, toVsoFields, validateOrder, type SalesOrderDraft } from './salesOrder';
import { createSalesOrderRepo } from './salesOrderRepo';
import { buildSalesOrderPdf, salesOrderFileName, type FormAssets } from './salesOrderPdf';
import { buildVsoPdf } from './vsoPdf';

const NOW = new Date(2026, 10, 30, 10).getTime();
const customer: Customer = {
  id: 'c1', name: 'Ahmad bin Abdullah', phone: '60123456789', icNumber: '900101081234', address: 'No 12, Jalan Merpati, Ipoh',
  status: 'booking', source: 'Walk-in', tags: [], statusChangedAt: 1, createdAt: 1, updatedAt: 1, pdpaPurposes: [0, 1, 2],
};

function draft(over: Partial<SalesOrderDraft> = {}): SalesOrderDraft {
  return { ...prefillOrder({ customer, soldBy: 'Hafiz', region: 'peninsular', now: NOW }), ...over };
}

const asset = (p: string) => { const b = readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
const assets: FormAssets = {
  regular: asset('public/fonts/form-sans-regular.ttf'),
  bold: asset('public/fonts/form-sans-bold.ttf'),
  pdpa: asset('public/forms/pdpa-notice.pdf'),
};

describe('sales order totals', () => {
  it('follows the printed form top to bottom', () => {
    const t = computeTotals({
      sellingPrice: 15_200_000, inspection: 30_000, numberPlate: 25_000, accessories: 120_000, less1: 300_000,
      roadTax: 9_000, registrationFee: 36_000, hpOwnership: 10_000, insurancePremium: 420_000, ncd: 105_000, windscreen: 30_000,
      deposit: 100_000, downpayment: 1_400_000,
    });
    expect(t).toEqual({ totalRetail: 15_375_000, totalRetailBased: 15_075_000, retailWithoutInsurance: 15_130_000, netInvoice: 15_475_000, balanceFinance: 13_975_000 });
    expect(computeTotals({})).toEqual({ totalRetail: 0, totalRetailBased: 0, retailWithoutInsurance: 0, netInvoice: 0, balanceFinance: 0 });
  });

  it('formats amounts the same on every phone', () => {
    expect(formatAmount(15_200_000)).toBe('152,000.00');
    expect(formatAmount(5)).toBe('0.05');
    expect(formatAmount(-123_456)).toBe('-1,234.56');
    expect(formatAmount(undefined)).toBe('');
  });
});

describe('prefill and printed values', () => {
  it('fills buyer, SA and finance from MitsuSA data', () => {
    const scenario = {
      input: { priceSen: 9_880_000, discountSen: 200_000, downpaymentSen: 1_000_000, ratePct: 2.7, rateType: 'flat', tenureMonths: 108 },
      result: { loanSen: 8_680_000 },
    } as unknown as LoanScenario;
    const d = prefillOrder({ customer, scenario, bankName: 'Maybank', soldBy: 'Hafiz', region: 'peninsular', now: NOW });
    expect(d.buyer).toMatchObject({ buyerType: 'individual', name: 'Ahmad bin Abdullah', icNumber: '900101081234' });
    expect(d.amounts).toEqual({ sellingPrice: 9_880_000, less1: 200_000, downpayment: 1_000_000 });
    expect(d.finance).toMatchObject({ bank: 'Maybank', loanAmountSen: 8_680_000, tenureMonths: 108, rate: '2.7% flat' });
    expect(d.pdpaPurposes).toEqual([0, 1, 2]);
    expect(d.vehicle.yearMake).toBe('2026');
  });

  it('prints upper-case names, formatted IC and computed totals', () => {
    const f = toVsoFields(draft({ amounts: { sellingPrice: 10_000_000, deposit: 100_000 }, depositPaidSen: 100_000, delivery: '1-2', regSelection: 'no' }));
    expect(f).toMatchObject({
      soldTo: 'AHMAD BIN ABDULLAH', icNo: '900101-08-1234', date: '30/11/2026', soldBy: 'Hafiz', sellingPrice: '100,000.00',
      totalRetail: '100,000.00', netInvoice: '100,000.00', balanceFinance: '99,000.00', amount: '1,000.00', inspection: '', companyNo: '',
    });
    // No amounts at all → totals stay blank so the SA can hand-write them.
    expect(toVsoFields(draft({ amounts: {} })).totalRetail).toBe('');
  });

  it('prints the company for corporate buyers (VSO and PDPA)', () => {
    const d = draft({ buyer: { ...draft().buyer, buyerType: 'corporate', companyName: 'Ali Trading Sdn Bhd', companyRegNo: '201901000123' } });
    expect(toVsoFields(d)).toMatchObject({ soldTo: 'ALI TRADING SDN BHD', companyNo: '201901000123', customerName: 'AHMAD BIN ABDULLAH' });
    expect(toPdpaFill(d)).toMatchObject({ buyerType: 'corporate', idNumber: '201901000123', companyName: 'ALI TRADING SDN BHD' });
    expect(toPdpaFill(draft())).toMatchObject({ buyerType: 'individual', idNumber: '900101-08-1234', purposes: [0, 1, 2] });
  });

  it('lists what is missing before printing', () => {
    expect(validateOrder(draft())).toEqual(['Model kenderaan', 'Harga jualan']);
    const corp = draft({ buyer: { ...draft().buyer, buyerType: 'corporate', icNumber: '' } });
    expect(validateOrder(corp)).toContain('Nama syarikat');
    expect(validateOrder(corp)).not.toContain('No. IC pembeli');
  });
});

describe('sales order storage', () => {
  let d: MitsuDB;
  beforeEach(async () => { d = new MitsuDB(`so-${Math.random()}`); await d.open(); });

  it('saves the order and writes the buyer details back to the customer', async () => {
    const id = await createCustomerRepo(d).create({ name: 'Ahmad', phone: '60123456789', status: 'booking', source: 'x', tags: [] });
    const repo = createSalesOrderRepo(d);
    const o = draft({ buyer: { ...draft().buyer, name: 'Ahmad bin Abdullah', address: 'Ipoh' }, pdpaPurposes: [2, 0] });
    const oid = await repo.save(id, o);
    const c = await d.customers.get(id);
    expect(c).toMatchObject({ name: 'Ahmad bin Abdullah', icNumber: '900101081234', address: 'Ipoh', buyerType: 'individual', pdpaPurposes: [0, 2] });
    expect((await repo.listForCustomer(id)).map((x) => x.id)).toEqual([oid]);
    // Saving again updates in place (one timeline entry only).
    await repo.save(id, { ...o, orderNo: 'A123' }, oid);
    expect(await d.salesOrders.count()).toBe(1);
    expect((await d.salesOrders.get(oid))!.orderNo).toBe('A123');
    expect((await d.activities.where('customerId').equals(id).toArray()).filter((a) => a.summary.startsWith('Sales order'))).toHaveLength(1);
    // Deleting the customer removes the orders too.
    await createCustomerRepo(d).remove(id);
    expect(await d.salesOrders.count()).toBe(0);
  });
});

describe('PDF output', () => {
  it('builds VSO (1 A4 page) + the original PDPA notice (3 Letter pages)', async () => {
    const o = draft({ vehicle: { ...draft().vehicle, makeModel: 'MITSUBISHI XPANDER' }, amounts: { sellingPrice: 10_000_000 } });
    const all = await PDFDocument.load(await buildSalesOrderPdf(o, assets, 'all'));
    expect(all.getPageCount()).toBe(4);
    expect(all.getPage(0).getSize()).toEqual({ width: 595, height: 842 });
    expect(all.getPage(1).getSize()).toEqual({ width: 612, height: 792 });
    expect((await PDFDocument.load(await buildSalesOrderPdf(o, assets, 'vso'))).getPageCount()).toBe(1);
    expect((await PDFDocument.load(await buildSalesOrderPdf(o, assets, 'pdpa'))).getPageCount()).toBe(3);
    expect(salesOrderFileName({ ...o, orderNo: 'A/12' }, 'all')).toBe('VSO-PDPA-Ahmad-bin-Abdullah-A12.pdf');
  });

  it('draws a blank VSO template', async () => {
    const pdf = await PDFDocument.load(await buildVsoPdf(null, { regular: assets.regular, bold: assets.bold }));
    expect(pdf.getPageCount()).toBe(1);
  });
});
