import { db, type MitsuDB } from '@/core/db/db';

export interface ProfileSettings {
  name: string;
  phone: string;
  dealer: string;
  branch: string;
}

export interface SecuritySettings {
  autoLockMinutes: number;
}

export interface FinanceSettings {
  rounding: import('@/core/finance/loan').RoundingMode;
  defaultRateType: import('@/core/finance/loan').RateType;
  defaultTenureMonths: number;
  defaultDownpaymentPct: number;
}

export interface DocumentType {
  id: string;
  label: string;
}

export interface DocumentChecklist {
  id: string;
  name: string;
  typeIds: string[];
}

export interface CommissionSettings {
  /** Default commission per delivered unit; editable per unit. */
  defaultAmountSen: number;
}

export interface QuotationSettings {
  validityDays: number;
  /** Footer text printed on every quotation. */
  disclaimer: string;
}

export interface SyncSettings {
  /** Google OAuth Client ID (public identifier, not a secret). */
  clientId: string;
}

export interface AppSettings {
  sync: SyncSettings;
  commission: CommissionSettings;
  quotation: QuotationSettings;
  documentTypes: DocumentType[];
  documentChecklists: DocumentChecklist[];
  finance: FinanceSettings;
  profile: ProfileSettings;
  security: SecuritySettings;
  defaultRegion: import('@/core/db/types').PriceRegion;
  leadSources: string[];
  vehicleSegments: string[];
}

/** Defaults are only a starting point — everything is editable in Settings. */
/** Starting lists only — editable in Settings to match each bank's actual requirements. */
export const DEFAULT_DOCUMENT_TYPES: DocumentType[] = [
  { id: 'mykad', label: 'MyKad' },
  { id: 'license', label: 'Lesen memandu' },
  { id: 'payslip', label: 'Slip gaji' },
  { id: 'bank_statement', label: 'Penyata bank' },
  { id: 'ea_be', label: 'Borang EA / BE' },
  { id: 'employer_letter', label: 'Surat pengesahan majikan' },
  { id: 'ssm', label: 'Pendaftaran SSM' },
  { id: 'form_b', label: 'Borang B' },
  { id: 'other', label: 'Lain-lain' },
];

export const DEFAULT_SETTINGS: AppSettings = {
  sync: { clientId: (import.meta.env?.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '' },
  commission: { defaultAmountSen: 0 },
  quotation: {
    validityDays: 7,
    disclaimer: 'Sebut harga ini adalah anggaran sahaja dan tertakluk kepada kelulusan bank, harga semasa pengedar serta terma dan syarat. Harga OTR mungkin berubah tanpa notis.',
  },
  documentTypes: DEFAULT_DOCUMENT_TYPES,
  documentChecklists: [
    { id: 'salaried', name: 'Makan gaji', typeIds: ['mykad', 'license', 'payslip', 'bank_statement', 'ea_be'] },
    { id: 'self_employed', name: 'Berniaga sendiri', typeIds: ['mykad', 'license', 'ssm', 'bank_statement', 'form_b'] },
  ],
  finance: { rounding: 'nearest', defaultRateType: 'flat', defaultTenureMonths: 108, defaultDownpaymentPct: 10 },
  profile: { name: '', phone: '', dealer: '', branch: '' },
  security: { autoLockMinutes: 5 },
  defaultRegion: 'peninsular',
  leadSources: ['Walk-in', 'Facebook', 'Instagram', 'TikTok', 'WhatsApp', 'Rujukan', 'Roadshow', 'Mudah.my', 'Lain-lain'],
  vehicleSegments: ['Pickup', 'MPV', 'SUV', 'Crossover', 'Lain-lain'],
};

export const AUTO_LOCK_OPTIONS = [1, 2, 5, 10, 15, 30] as const;

export function createSettingsRepo(database: MitsuDB = db) {
  return {
    async getAll(): Promise<AppSettings> {
      const rows = await database.settings.toArray();
      const out: Record<string, unknown> = { ...DEFAULT_SETTINGS };
      for (const r of rows) if (r.key in DEFAULT_SETTINGS) out[r.key] = r.value;
      return out as unknown as AppSettings;
    },
    async set<K extends keyof AppSettings>(key: K, value: AppSettings[K]): Promise<void> {
      await database.settings.put({ key, value });
    },
  };
}

export const settingsRepo = createSettingsRepo();
