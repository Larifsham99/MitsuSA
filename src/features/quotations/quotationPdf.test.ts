import { jsPDF } from 'jspdf';
import { describe, expect, it } from 'vitest';
import { MitsuDB } from '@/core/db/db';
import { calculateLoan, type LoanInput } from '@/core/finance/loan';
import { buildQuotationPdf, formatQuoteNo } from './quotationPdf';
import { nextQuoteNumber } from './quotationService';

const input: LoanInput = { priceSen: 11_000_000, discountSen: 200_000, downpaymentSen: 1_000_000, ratePct: 3, rateType: 'flat', tenureMonths: 60 };

describe('quotation PDF', () => {
  it('contains the engine-calculated figures and party details', () => {
    const result = calculateLoan(input);
    const doc = buildQuotationPdf(jsPDF, {
      quoteNo: 'Q2026-0007', date: new Date(2026, 10, 29).getTime(), validUntil: new Date(2026, 11, 6).getTime(),
      profile: { name: 'Hafiz Rahman', phone: '0123456789', dealer: 'Pengedar Contoh', branch: 'Shah Alam' },
      customer: { name: 'Ahmad bin Ali', phone: '60198887777' },
      vehicle: { model: 'Triton', variant: '2.4 AT' },
      loan: { input, result }, bankName: 'Bank A', disclaimer: 'Anggaran sahaja.',
    });
    const out = doc.output();
    expect(out.startsWith('%PDF-')).toBe(true);
    for (const s of ['SEBUT HARGA', 'Q2026-0007', 'Ahmad bin Ali', '019-888 7777', 'Hafiz Rahman', 'Triton 2.4 AT', 'Bank A', 'Anggaran sahaja.',
      `RM 1,878.33`, 'RM 98,000.00', 'RM 108,000.00', '- RM 2,000.00', '3.00% setahun \\(flat\\)']) {
      expect(out).toContain(s);
    }
    // 98,000 × 3% × 5 = 14,700 → 112,700 / 60 = 1,878.33
    expect(result.monthlySen).toBe(187_833);
  });

  it('numbers quotations sequentially per year', async () => {
    const d = new MitsuDB(`test-q-${Math.random()}`);
    expect(await nextQuoteNumber(d, new Date(2026, 0, 1).getTime())).toBe('Q2026-0001');
    expect(await nextQuoteNumber(d, new Date(2026, 5, 1).getTime())).toBe('Q2026-0002');
    expect(await nextQuoteNumber(d, new Date(2027, 0, 1).getTime())).toBe('Q2027-0001');
    expect(formatQuoteNo(2026, 12)).toBe('Q2026-0012');
  });
});
