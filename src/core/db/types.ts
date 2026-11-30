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

/** Personal fields (stored as normal fields since v6 — earlier versions encrypted them). */
export const SALUTATIONS = ['Encik', 'Cik', 'Puan', 'Tuan', "Dato'", 'Datin', 'Dr.'] as const;
export type Salutation = (typeof SALUTATIONS)[number];

export interface CustomerSecure {
  /** How to address the customer in messages, e.g. "Encik". */
  salutation?: Salutation;
  name: string;
  phone: string; // normalised, e.g. 60123456789
  icNumber?: string;
  email?: string;
  address?: string;
  occupation?: string;
  employer?: string;
  monthlyIncomeSen?: Sen;
  notes?: string;
  /** Individual buyer or a company (for the VSO and PDPA forms). */
  buyerType?: BuyerType;
  companyName?: string;
  companyRegNo?: string;
  /** PDPA purposes the customer ticked (indexes into PDPA_PURPOSES). */
  pdpaPurposes?: number[];
  pdpaConsentAt?: Timestamp;
}

export const BUYER_TYPES = ['individual', 'corporate'] as const;
export type BuyerType = (typeof BUYER_TYPES)[number];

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
export type CustomerRecord = CustomerMeta & CustomerSecure;

export type Customer = CustomerRecord;

// ───────────── Activities (timeline) ─────────────

export type ActivityType = 'created' | 'updated' | 'status_changed' | 'note' | 'call' | 'meeting' | 'follow_up_set' | 'follow_up_done' | 'whatsapp';

export interface ActivityRecord {
  id: ID;
  customerId: ID;
  type: ActivityType;
  at: Timestamp;
  summary: string;
}

export type Activity = ActivityRecord;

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
  note?: string;
  outcome?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type FollowUp = FollowUpRecord;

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
  officerName?: string;
  officerPhone?: string;
  notes?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type LoanApplication = LoanApplicationRecord;

// ───────────── Documents (v4) ─────────────


export interface DocumentRecord {
  id: ID;
  customerId: ID;
  applicationId?: ID;
  typeId: string;
  /** Snapshot of the type label at upload time. */
  typeLabel: string;
  mime: string;
  /** File size in bytes (after optional compression). */
  size: number;
  fileName: string;
  note?: string;
  /** The file bytes. */
  data: ArrayBuffer;
  createdAt: Timestamp;
}

export type DocumentInfo = Omit<DocumentRecord, 'data'>;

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

// ───────────── Vehicle sales orders (v6) ─────────────

/** Amounts on the dealer's Vehicle Sales Order, in sen. Totals are always recomputed, never stored. */
export const SALES_ORDER_AMOUNTS = [
  'sellingPrice', 'inspection', 'numberPlate', 'accessories', 'extra', 'less1', 'less2', 'roadTax', 'registrationFee',
  'hpOwnership', 'insurancePremium', 'ncd', 'windscreen', 'deposit', 'downpayment', 'tradeIn',
] as const;
export type SalesOrderAmount = (typeof SALES_ORDER_AMOUNTS)[number];

export interface SalesOrder {
  id: ID;
  customerId: ID;
  /** Dealer's VSO number (free text, may be empty until the dealer assigns one). */
  orderNo: string;
  date: Timestamp;
  /** Snapshot of the buyer as printed (the customer record may change later). */
  buyer: { buyerType: BuyerType; name: string; icNumber: string; address: string; companyName: string; companyRegNo: string };
  soldBy: string;
  vehicle: { variantId?: ID; makeModel: string; colour: string; cubicCapacity: string; yearMake: string; regNo: string };
  amounts: Partial<Record<SalesOrderAmount, Sen>>;
  labels: { extra: string; less1: string; less2: string };
  ncdPct: string;
  finance: { bank: string; branch: string; loanAmountSen?: Sen; tenureMonths?: number; rate: string };
  delivery: '1-2' | '2-3' | '3-4' | 'other' | '';
  deliveryOther: string;
  regSelection: 'yes' | 'no' | '';
  depositPaidSen?: Sen;
  chequeNo: string;
  pdpaPurposes: number[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
