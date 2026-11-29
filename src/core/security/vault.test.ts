import { beforeEach, describe, expect, it } from 'vitest';
import { MitsuDB } from '../db/db';
import { decryptString, encryptString } from '../crypto/crypto';
import {
  LockedOutError,
  WrongSecretError,
  changePin,
  getLockout,
  initializeVault,
  isVaultInitialized,
  lockoutDelayMs,
  regenerateRecoveryCode,
  resetPinWithRecovery,
  unlockWithPin,
} from './vault';

const ITER = 1000; // fast for tests; production uses 600k
let database: MitsuDB;

beforeEach(async () => {
  database = new MitsuDB(`test-vault-${Math.random()}`);
  await database.open();
});

describe('vault', () => {
  it('initialises and unlocks with the correct PIN; same key decrypts data', async () => {
    expect(await isVaultInitialized(database)).toBe(false);
    const { key, recoveryCode } = await initializeVault('123456', { iterations: ITER, database });
    expect(recoveryCode).toMatch(/^[A-Z0-9]{4}(-[A-Z0-9]{4}){7}$/);
    const cipher = await encryptString(key, 'Ahmad bin Ali');
    expect(cipher).not.toContain('Ahmad');
    const key2 = await unlockWithPin('123456', database);
    expect(await decryptString(key2, cipher)).toBe('Ahmad bin Ali');
  });

  it('session key is not extractable', async () => {
    const { key } = await initializeVault('123456', { iterations: ITER, database });
    expect(key.extractable).toBe(false);
  });

  it('rejects wrong PIN and locks out after repeated failures', async () => {
    await initializeVault('123456', { iterations: ITER, database });
    for (let i = 0; i < 4; i++) await expect(unlockWithPin('000000', database)).rejects.toBeInstanceOf(WrongSecretError);
    await expect(unlockWithPin('000000', database)).rejects.toBeInstanceOf(WrongSecretError);
    await expect(unlockWithPin('123456', database)).rejects.toBeInstanceOf(LockedOutError);
    expect((await getLockout(database)).failedCount).toBe(5);
  });

  it('resets failure count after a successful unlock', async () => {
    await initializeVault('123456', { iterations: ITER, database });
    await expect(unlockWithPin('000000', database)).rejects.toThrow();
    await unlockWithPin('123456', database);
    expect((await getLockout(database)).failedCount).toBe(0);
  });

  it('changes PIN without re-encrypting data', async () => {
    const { key } = await initializeVault('123456', { iterations: ITER, database });
    const cipher = await encryptString(key, 'rahsia');
    await changePin('123456', '654321', database);
    await expect(unlockWithPin('123456', database)).rejects.toBeInstanceOf(WrongSecretError);
    const k = await unlockWithPin('654321', database);
    expect(await decryptString(k, cipher)).toBe('rahsia');
  });

  it('recovers with recovery code (case/dash-insensitive) and sets a new PIN', async () => {
    const { key, recoveryCode } = await initializeVault('123456', { iterations: ITER, database });
    const cipher = await encryptString(key, 'data');
    const k = await resetPinWithRecovery(recoveryCode.toLowerCase().replace(/-/g, ' '), '111111', database);
    expect(await decryptString(k, cipher)).toBe('data');
    await unlockWithPin('111111', database);
    await expect(resetPinWithRecovery('AAAA-BBBB', '222222', database)).rejects.toBeInstanceOf(WrongSecretError);
  });

  it('regenerates recovery code and invalidates the old one', async () => {
    const { recoveryCode } = await initializeVault('123456', { iterations: ITER, database });
    const fresh = await regenerateRecoveryCode('123456', database);
    expect(fresh).not.toBe(recoveryCode);
    await expect(resetPinWithRecovery(recoveryCode, '111111', database)).rejects.toBeInstanceOf(WrongSecretError);
    await resetPinWithRecovery(fresh, '111111', database);
  });

  it('rejects invalid PIN format and double init', async () => {
    await expect(initializeVault('12', { iterations: ITER, database })).rejects.toThrow();
    await initializeVault('123456', { iterations: ITER, database });
    await expect(initializeVault('123456', { iterations: ITER, database })).rejects.toThrow('Vault sudah wujud');
  });

  it('computes escalating lockout delays', () => {
    expect(lockoutDelayMs(4)).toBe(0);
    expect(lockoutDelayMs(5)).toBe(30_000);
    expect(lockoutDelayMs(6)).toBe(60_000);
    expect(lockoutDelayMs(50)).toBe(15 * 60_000);
  });
});
