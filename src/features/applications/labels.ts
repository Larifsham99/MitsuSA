import type { ApplicationStatus } from '@/core/db/types';
import type { Tone } from '@/components/ui';

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  draft: 'Draf',
  submitted: 'Dihantar',
  pending_docs: 'Tunggu dokumen',
  approved: 'Lulus',
  rejected: 'Ditolak',
  cancelled: 'Dibatalkan',
};

export const APPLICATION_STATUS_TONE: Record<ApplicationStatus, Tone> = {
  draft: 'slate',
  submitted: 'blue',
  pending_docs: 'amber',
  approved: 'green',
  rejected: 'red',
  cancelled: 'slate',
};

export const OPEN_APPLICATION_STATUSES: ApplicationStatus[] = ['draft', 'submitted', 'pending_docs'];
