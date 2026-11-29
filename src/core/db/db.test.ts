import { describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA_VERSION, MitsuDB } from './db';
import { createSettingsRepo, DEFAULT_SETTINGS } from '@/features/settings/settingsRepo';

describe('database schema', () => {
  it('opens at the current schema version with all tables', async () => {
    const d = new MitsuDB(`test-schema-${Math.random()}`);
    await d.open();
    expect(d.verno).toBe(CURRENT_SCHEMA_VERSION);
    expect(d.tables.map((t) => t.name).sort()).toEqual(
      ['activities', 'customers', 'meta', 'settings', 'vehicleModels', 'vehiclePrices', 'vehicleVariants'].sort(),
    );
  });

  it('settings fall back to defaults and persist overrides', async () => {
    const d = new MitsuDB(`test-settings-${Math.random()}`);
    const s = createSettingsRepo(d);
    expect(await s.getAll()).toEqual(DEFAULT_SETTINGS);
    await s.set('security', { autoLockMinutes: 10 });
    expect((await s.getAll()).security.autoLockMinutes).toBe(10);
    expect((await s.getAll()).leadSources).toEqual(DEFAULT_SETTINGS.leadSources);
  });
});
