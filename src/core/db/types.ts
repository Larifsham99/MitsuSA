import type { Sen } from '../money';

export type ID = string;
/** Unix epoch milliseconds. */
export type Timestamp = number;

// ───────────── Customers (CRM) ─────────────

export const CUSTOMER_STATUSES = [
  'lead',
  'prospect',
  'booking',
  'loan_submitted',
  'approved',
  'delivered',
  'lost',
] as const;
export type CustomerStatus = (typeof CUSTOMER_STATUSES)[number];

/** Sensitive fields — stored only inside the encrypted `enc` payload. */
export interface CustomerSecure {
  name: string;
  phone: string; // normalised, e.g. 60123456789
  icNumber?: string;
  email?: string;
  address?: string;
  occupation?: string;
  employer?: string;
  monthlyIncomeSen?: Sen;
  notes?: string;
}

/** Non-sensitive, indexable fields. */
export interface CustomerMeta {
  id: ID;
  status: CustomerStatus;
  source: string;
  interestedModelId?: ID;
  interestedVariantId?: ID;
  tags: string[];
  nextFollowUpAt?: Timestamp;
  /** When `status` last changed (used for "delivered this month" etc.). */
  statusChangedAt: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/** What is persisted in IndexedDB. */
export interface CustomerRecord extends CustomerMeta {
  enc: string;
}

/** Decrypted, in-memory view. */
export type Customer = CustomerMeta & CustomerSecure;

// ───────────── Activities (timeline) ─────────────

export type ActivityType = 'created' | 'updated' | 'status_changed' | 'note' | 'call' | 'meeting' | 'follow_up_set' | 'follow_up_done' | 'whatsapp';

export interface ActivityRecord {
  id: ID;
  customerId: ID;
  type: ActivityType;
  at: Timestamp;
  /** Encrypted summary text (may contain customer details). */
  enc: string;
}

export interface Activity extends Omit<ActivityRecord, 'enc'> {
  summary: string;
}

// ───────────── Vehicle catalog ─────────────

export interface VehicleModel {
  id: ID;
  name: string;
  segment: string; // e.g. Pickup, MPV, SUV
  description?: string;
  active: boolean;
  sortOrder: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface VehicleVariant {
  id: ID;
  modelId: ID;
  name: string;
  transmission?: string;
  fuel?: string;
  engine?: string;
  seats?: number;
  colors: string[];
  specs?: string;
  active: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export const PRICE_REGIONS = ['peninsular', 'sabah', 'sarawak', 'labuan'] as const;
export type PriceRegion = (typeof PRICE_REGIONS)[number];

/** Price history row. The current price is the latest `effectiveFrom` ≤ now. */
export interface VehiclePrice {
  id: ID;
  variantId: ID;
  region: PriceRegion;
  otrPriceSen: Sen;
  effectiveFrom: Timestamp;
  note?: string;
  createdAt: Timestamp;
}

// ───────────── Settings & meta ─────────────

export interface SettingRecord<T = unknown> {
  key: string;
  value: T;
}

export interface MetaRecord<T = unknown> {
  key: string;
  value: T;
}

// ───────────── Banks & rates (v2) ─────────────

export const VEHICLE_CONDITIONS = ['new', 'recond', 'used'] as const;
export type VehicleCondition = (typeof VEHICLE_CONDITIONS)[number];

export interface Bank {
  id: ID;
  name: string;
  active: boolean;
  /** Max tenure the bank offers (months). */
  maxTenureMonths: number;
  /** Max margin of finance (% of price after discount). */
  maxMarginPct: number;
  notes?: string;
  sortOrder: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface BankRate {
  id: ID;
  bankId: ID;
  /** Free label, e.g. "Standard", "Kakitangan Kerajaan", "Promo Dis". */
  label: string;
  rateType: import('../finance/loan').RateType;
  ratePct: number;
  condition: VehicleCondition | 'any';
  tenureMinMonths: number;
  tenureMaxMonths: number;
  minLoanSen?: number;
  maxLoanSen?: number;
  effectiveFrom: Timestamp;
  active: boolean;
  notes?: string;
  createdAt: Timestamp;
}

// ───────────── Saved loan scenarios (v2) ─────────────

export interface LoanScenario {
  id: ID;
  customerId: ID;
  label: string;
  modelId?: ID;
  variantId?: ID;
  bankId?: ID;
  input: import('../finance/loan').LoanInput;
  /** Snapshot so later rate changes never alter a quote already given. */
  result: import('../finance/loan').LoanResult;
  rounding: import('../finance/loan').RoundingMode;
  createdAt: Timestamp;
}

// ───────────── Follow-ups (v3) ─────────────

export const FOLLOW_UP_TYPES = ['call', 'whatsapp', 'meeting', 'test_drive', 'other'] as const;
export type FollowUpType = (typeof FOLLOW_UP_TYPES)[number];
export type FollowUpStatus = 'pending' | 'done' | 'skipped';

export interface FollowUpSecure {
  note?: string;
  outcome?: string;
}

export interface FollowUpRecord {
  id: ID;
  customerId: ID;
  type: FollowUpType;
  status: FollowUpStatus;
  dueAt: Timestamp;
  completedAt?: Timestamp;
  /** Encrypted FollowUpSecure. Absent for rows migrated from v2 (no key available during upgrade). */
  enc?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type FollowUp = Omit<FollowUpRecord, 'enc'> & FollowUpSecure;

// ───────────── WhatsApp templates (v3) ─────────────

export const TEMPLATE_CATEGORIES = ['greeting', 'follow_up', 'quotation', 'documents', 'loan', 'delivery', 'other'] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];

export interface MessageTemplate {
  id: ID;
  name: string;
  category: TemplateCategory;
  body: string;
  sortOrder: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// ───────────── Loan applications (v4) ─────────────

export const APPLICATION_STATUSES = ['draft', 'submitted', 'pending_docs', 'approved', 'rejected', 'cancelled'] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export interface ApplicationHistoryEntry {
  status: ApplicationStatus;
  at: Timestamp;
}

/** Encrypted part: may contain officer names/phones and remarks about the customer. */
export interface ApplicationSecure {
  officerName?: string;
  officerPhone?: string;
  notes?: string;
}

export interface LoanApplicationRecord {
  id: ID;
  customerId: ID;
  bankId?: ID;
  /** Snapshot of the bank name in case the bank is deleted later. */
  bankName: string;
  scenarioId?: ID;
  checklistId?: string;
  status: ApplicationStatus;
  refNo?: string;
  appliedAmountSen: number;
  tenureMonths: number;
  approvedAmountSen?: number;
  approvedRatePct?: number;
  approvedRateType?: import('../finance/loan').RateType;
  approvedTenureMonths?: number;
  submittedAt?: Timestamp;
  decisionAt?: Timestamp;
  history: ApplicationHistoryEntry[];
  enc?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type LoanApplication = Omit<LoanApplicationRecord, 'enc'> & ApplicationSecure;

// ───────────── Documents (v4) ─────────────

/** Encrypted metadata (file names often contain the customer's name). */
export interface DocumentSecure {
  fileName: string;
  note?: string;
}

export interface DocumentRecord {
  id: ID;
  customerId: ID;
  applicationId?: ID;
  typeId: string;
  /** Snapshot of the type label at upload time. */
  typeLabel: string;
  mime: string;
  /** Plaintext size (bytes) after optional compression. */
  size: number;
  metaEnc: string;
  /** iv (12 bytes) + AES-GCM ciphertext. */
  data: ArrayBuffer;
  createdAt: Timestamp;
}

export type DocumentInfo = Omit<DocumentRecord, 'metaEnc' | 'data'> & DocumentSecure;

// ───────────── Commissions (v5) ─────────────

export type CommissionStatus = 'expected' | 'received';

export interface Commission {
  id: ID;
  customerId: ID;
  amountSen: number;
  status: CommissionStatus;
  /** Delivery month "YYYY-MM" (for monthly totals). */
  period: string;
  receivedAt?: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
