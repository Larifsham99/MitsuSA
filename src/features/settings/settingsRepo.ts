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

export interface AppSettings {
  profile: ProfileSettings;
  security: SecuritySettings;
  defaultRegion: import('@/core/db/types').PriceRegion;
  leadSources: string[];
  vehicleSegments: string[];
}

/** Defaults are only a starting point — everything is editable in Settings. */
export const DEFAULT_SETTINGS: AppSettings = {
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
