import type { ActivityType, CustomerStatus } from '@/core/db/types';

export const CUSTOMER_STATUS_LABELS: Record<CustomerStatus, string> = {
  lead: 'Lead',
  prospect: 'Prospek',
  booking: 'Booking',
  loan_submitted: 'Loan Dihantar',
  approved: 'Loan Lulus',
  delivered: 'Diserahkan',
  lost: 'Tidak Jadi',
};

export const CUSTOMER_STATUS_TONE: Record<CustomerStatus, 'slate' | 'blue' | 'amber' | 'violet' | 'green' | 'navy' | 'red'> = {
  lead: 'slate',
  prospect: 'blue',
  booking: 'amber',
  loan_submitted: 'violet',
  approved: 'green',
  delivered: 'navy',
  lost: 'red',
};

/** Statuses considered still "in the pipeline". */
export const ACTIVE_STATUSES: CustomerStatus[] = ['lead', 'prospect', 'booking', 'loan_submitted', 'approved'];

export const ACTIVITY_LABELS: Record<ActivityType, string> = {
  created: 'Dicipta',
  updated: 'Dikemas kini',
  status_changed: 'Status',
  note: 'Catatan',
  call: 'Panggilan',
  meeting: 'Pertemuan',
  follow_up_set: 'Follow-up',
  follow_up_done: 'Follow-up selesai',
  whatsapp: 'WhatsApp',
};
