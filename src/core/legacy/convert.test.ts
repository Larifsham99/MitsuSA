import { describe, expect, it } from 'vitest';
import { WrongSecretError, getVault, unlockForConversion, unlockForConversionWithRecovery } from '../security/vault';
import { convertDatabaseToPlain, getLegacyKey, isPlainFormat, legacyRowToPlain, needsConversion } from './convert';
import { LEGACY_PIN, makeLegacyDevice } from './legacyFixtures';

describe('one-time conversion of old encrypted data', () => {
  it('converts every encrypted record on the device to plain and removes the old lock', async () => {
    const { d } = await makeLegacyDevice();
    expect(await needsConversion(d)).toBe(true);
    const key = await unlockForConversion(LEGACY_PIN, d);
    const progress: number[] = [];
    const n = await convertDatabaseToPlain(key, d, (done) => progress.push(done));
    expect(n).toBe(5);
    expect(progress.at(-1)).toBe(5);

    expect(await d.customers.get('c1')).toMatchObject({ name: 'Ahmad Lama', phone: '60123456789', icNumber: '900101145678', tags: ['vip'], status: 'prospect' });
    expect(await d.customers.get('c1')).not.toHaveProperty('enc');
    expect((await d.activities.get('a1'))?.summary).toBe('Pelanggan ditambah');
    expect((await d.followUps.get('f1'))?.note).toBe('Telefon petang');
    expect((await d.loanApplications.get('l1'))?.officerName).toBe('Encik Rahim');
    const doc = (await d.documents.get('d1'))!;
    expect(doc.fileName).toBe('IC_Ahmad.pdf');
    expect(new TextDecoder().decode(doc.data)).toBe('%PDF rahsia');
    expect(doc).not.toHaveProperty('metaEnc');
    expect(await d.vehicleModels.count()).toBe(1); // untouched

    expect(await getVault(d)).toBeUndefined();
    expect(await isPlainFormat(d)).toBe(true);
    expect(await needsConversion(d)).toBe(false);
    expect(await getLegacyKey(d)).not.toBeNull(); // kept to read old Drive/backup files
  });

  it('is resumable: rows already converted are skipped', async () => {
    const { d, key: _k } = await makeLegacyDevice();
    void _k;
    const key = await unlockForConversion(LEGACY_PIN, d);
    const c = (await d.customers.get('c1')) as unknown as Record<string, unknown>;
    await d.customers.put((await legacyRowToPlain('customers', c, key)) as never); // simulate an interrupted run
    expect(await convertDatabaseToPlain(key, d)).toBe(4);
    expect((await d.customers.get('c1'))?.name).toBe('Ahmad Lama');
  });

  it('wrong PIN changes nothing; the recovery code also works', async () => {
    const { d } = await makeLegacyDevice();
    await expect(unlockForConversion('000000', d)).rejects.toBeInstanceOf(WrongSecretError);
    expect(await needsConversion(d)).toBe(true);
  });

  it('forgotten PIN: convert with the recovery code', async () => {
    const { d, recoveryCode } = await makeLegacyDevice();
    const key = await unlockForConversionWithRecovery(recoveryCode, d);
    await convertDatabaseToPlain(key, d);
    expect((await d.customers.get('c1'))?.name).toBe('Ahmad Lama');
  });
});
