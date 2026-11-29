import type { TemplateCategory } from '@/core/db/types';

export const TEMPLATE_CATEGORY_LABELS: Record<TemplateCategory, string> = {
  greeting: 'Salam / perkenalan',
  follow_up: 'Follow-up',
  quotation: 'Sebut harga',
  documents: 'Dokumen',
  loan: 'Loan',
  delivery: 'Penyerahan',
  other: 'Lain-lain',
};
