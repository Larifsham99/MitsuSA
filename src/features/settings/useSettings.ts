import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db/db';
import { DEFAULT_SETTINGS, type AppSettings } from './settingsRepo';

export function useSettings(): AppSettings {
  return (
    useLiveQuery(async () => {
      const rows = await db.settings.toArray();
      const out: Record<string, unknown> = { ...DEFAULT_SETTINGS };
      for (const r of rows) if (r.key in DEFAULT_SETTINGS) out[r.key] = r.value;
      return out as unknown as AppSettings;
    }, []) ?? DEFAULT_SETTINGS
  );
}
