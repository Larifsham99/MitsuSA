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

export type ActivityType = 'created' | 'updated' | 'status_changed' | 'note' | 'call' | 'meeting' | 'follow_up_set';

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
