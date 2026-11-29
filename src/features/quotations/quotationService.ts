import { encryptString } from '@/core/crypto/crypto';
import { db, newId, type MitsuDB } from '@/core/db/db';
import type { LoanInput, LoanResult } from '@/core/finance/loan';
import type { AppSettings } from '@/features/settings/settingsRepo';
import { buildQuotationPdf, formatQuoteNo, type QuotationData } from './quotationPdf';

const SEQ_KEY = 'quoteSeq';

/** Reserves the next quotation number atomically. */
export async function nextQuoteNumber(database: MitsuDB = db, now = Date.now()): Promise<string> {
  const year = new Date(now).getFullYear();
  return database.transaction('rw', database.meta, async () => {
    const cur = (await database.meta.get(SEQ_KEY))?.value as { year: number; seq: number } | undefined;
    const seq = cur && cur.year === year ? cur.seq + 1 : 1;
    await database.meta.put({ key: SEQ_KEY, value: { year, seq } });
    return formatQuoteNo(year, seq);
  });
}

export interface GenerateArgs {
  key: CryptoKey;
  settings: AppSettings;
  customer?: { id: string; name: string; phone?: string };
  vehicle?: { model?: string; variant?: string };
  loan: { input: LoanInput; result: LoanResult };
  bankName?: string;
}

/** Builds the PDF, logs it on the customer timeline, and returns it as a File (caller saves/shares). */
export async function generateQuotation(a: GenerateArgs, database: MitsuDB = db): Promise<File> {
  const { jsPDF } = await import('jspdf');
  const now = Date.now();
  const quoteNo = await nextQuoteNumber(database, now);
  const data: QuotationData = {
    quoteNo,
    date: now,
    validUntil: now + a.settings.quotation.validityDays * 86_400_000,
    profile: a.settings.profile,
    customer: a.customer && { name: a.customer.name, phone: a.customer.phone },
    vehicle: a.vehicle,
    loan: a.loan,
    bankName: a.bankName,
    disclaimer: a.settings.quotation.disclaimer,
  };
  const doc = buildQuotationPdf(jsPDF, data);
  const blob = doc.output('blob');
  if (a.customer) {
    const enc = await encryptString(a.key, `Sebut harga ${quoteNo} dijana`);
    await database.activities.add({ id: newId(), customerId: a.customer.id, type: 'note', at: now, enc });
  }
  return new File([blob], `Sebut-harga-${quoteNo}.pdf`, { type: 'application/pdf' });
}

/** Triggers a download, or the share sheet on phones that support sharing files. */
export async function deliverFile(file: File, prefer: 'download' | 'share' = 'download'): Promise<void> {
  if (prefer === 'share' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    await navigator.share({ files: [file], title: file.name });
    return;
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
