/**
 * Quotation PDF layout (A4). Pure: takes data, returns a jsPDF document.
 * jsPDF is passed in so the ~350 KB library is only loaded when a PDF is actually generated.
 */
import type { jsPDF as JsPDF } from 'jspdf';
import { formatDate } from '@/core/format';
import { formatPct, type LoanInput, type LoanResult } from '@/core/finance/loan';
import { formatRM } from '@/core/money';
import { formatMyPhone } from '@/core/validation';
import type { ProfileSettings } from '@/features/settings/settingsRepo';
import { CREDIT } from '@/core/brand';

export interface QuotationData {
  quoteNo: string;
  date: number;
  validUntil: number;
  profile: ProfileSettings;
  customer?: { name: string; phone?: string };
  vehicle?: { model?: string; variant?: string };
  loan: { input: LoanInput; result: LoanResult };
  bankName?: string;
  disclaimer: string;
}

const NAVY: [number, number, number] = [11, 27, 51];
const RED: [number, number, number] = [200, 16, 46];
const GREY: [number, number, number] = [100, 116, 139];

function phone(p?: string): string {
  if (!p) return '';
  const d = p.replace(/\D/g, '');
  const n = d.startsWith('60') ? d : d.startsWith('0') ? `6${d}` : d;
  return /^60\d{8,10}$/.test(n) ? formatMyPhone(n) : p;
}

export function buildQuotationPdf(JsPDFCtor: typeof JsPDF, q: QuotationData): JsPDF {
  const doc = new JsPDFCtor({ unit: 'mm', format: 'a4', compress: false });
  doc.setProperties({ title: `Sebut harga ${q.quoteNo}`, creator: `MitsuSA – ${CREDIT}` });
  const W = 210;
  const M = 16;
  let y = 0;

  // Header band
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, W, 34, 'F');
  doc.setFillColor(...RED);
  doc.rect(0, 34, W, 1.2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('SEBUT HARGA', M, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(q.profile.dealer || 'Pengedar', M, 22);
  if (q.profile.branch) doc.text(q.profile.branch, M, 27);
  doc.setFontSize(9);
  doc.text(`No.: ${q.quoteNo}`, W - M, 13, { align: 'right' });
  doc.text(`Tarikh: ${formatDate(q.date)}`, W - M, 19, { align: 'right' });
  doc.text(`Sah sehingga: ${formatDate(q.validUntil)}`, W - M, 25, { align: 'right' });

  // Parties
  y = 46;
  const col = (x: number, title: string, lines: string[]) => {
    doc.setTextColor(...GREY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text(title, x, y);
    doc.setTextColor(...NAVY);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    lines.filter(Boolean).forEach((l, i) => doc.text(l, x, y + 6 + i * 5.5));
  };
  col(M, 'PELANGGAN', [q.customer?.name ?? '-', phone(q.customer?.phone)]);
  col(W / 2 + 4, 'SALES ADVISOR', [q.profile.name || '-', phone(q.profile.phone)]);

  // Vehicle
  y = 70;
  doc.setDrawColor(226, 232, 240);
  doc.line(M, y, W - M, y);
  y += 9;
  doc.setTextColor(...GREY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('KENDERAAN', M, y);
  doc.setTextColor(...NAVY);
  doc.setFontSize(14);
  doc.text([q.vehicle?.model, q.vehicle?.variant].filter(Boolean).join(' ') || '-', M, y + 7);

  // Price & loan table
  const { input, result } = q.loan;
  const rows: [string, string, boolean?][] = [
    ['Harga OTR', formatRM(input.priceSen)],
    ...(input.discountSen > 0 ? ([['Diskaun / rebat', `- ${formatRM(input.discountSen)}`], ['Harga selepas diskaun', formatRM(input.priceSen - input.discountSen)]] as [string, string][]) : []),
    ['Deposit', formatRM(input.downpaymentSen)],
    ['Jumlah pinjaman', formatRM(result.loanSen), true],
    ...(q.bankName ? ([['Bank', q.bankName]] as [string, string][]) : []),
    ['Kadar faedah', `${formatPct(input.ratePct)} setahun (${input.rateType === 'flat' ? 'flat' : 'reducing balance'})`],
    ['Kadar efektif (EIR)', formatPct(result.eirPct)],
    ['Tempoh', `${input.tenureMonths} bulan (${(input.tenureMonths / 12).toLocaleString('ms-MY', { maximumFractionDigits: 1 })} tahun)`],
    ['Jumlah faedah', formatRM(result.totalInterestSen)],
    ['Jumlah bayaran balik', formatRM(result.totalPayableSen)],
  ];
  y += 16;
  doc.setFontSize(10.5);
  rows.forEach(([label, value, bold], i) => {
    if (i % 2 === 0) { doc.setFillColor(248, 250, 252); doc.rect(M, y - 5, W - 2 * M, 8, 'F'); }
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setTextColor(...(bold ? NAVY : GREY));
    doc.text(label, M + 3, y);
    doc.setTextColor(...NAVY);
    doc.text(value, W - M - 3, y, { align: 'right' });
    y += 8;
  });

  // Monthly instalment highlight
  y += 4;
  doc.setFillColor(...NAVY);
  doc.roundedRect(M, y, W - 2 * M, 20, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('ANSURAN BULANAN', M + 6, y + 8);
  if (result.lastMonthlySen !== result.monthlySen) doc.text(`Bayaran akhir: ${formatRM(result.lastMonthlySen)}`, M + 6, y + 14);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(formatRM(result.monthlySen), W - M - 6, y + 13, { align: 'right' });
  y += 32;

  // Disclaimer
  doc.setTextColor(...GREY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const lines = doc.splitTextToSize(q.disclaimer, W - 2 * M) as string[];
  doc.text(lines, M, y);
  y += lines.length * 3.6 + 18;

  // Signatures
  doc.setDrawColor(148, 163, 184);
  const sig = (x: number, label: string, name: string) => {
    doc.line(x, y, x + 70, y);
    doc.setFontSize(8.5);
    doc.setTextColor(...GREY);
    doc.text(label, x, y + 5);
    doc.setTextColor(...NAVY);
    if (name) doc.text(name, x, y + 10);
  };
  sig(M, 'Disediakan oleh', q.profile.name);
  sig(W - M - 70, 'Pelanggan', q.customer?.name ?? '');

  // Footer
  doc.setFontSize(7);
  doc.setTextColor(...GREY);
  doc.text(`${q.quoteNo} · Dijana oleh MitsuSA`, W / 2, 290, { align: 'center' });
  return doc;
}

/** Q2026-0001 style numbers, sequential per year. */
export function formatQuoteNo(year: number, seq: number): string {
  return `Q${year}-${String(seq).padStart(4, '0')}`;
}
