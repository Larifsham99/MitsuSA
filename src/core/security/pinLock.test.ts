import { beforeEach, describe, expect, it } from 'vitest';
import { MitsuDB } from '../db/db';
import { PinLockedOutError, WrongPinError, isPinEnabled, lockoutDelayMs, removePin, setPin, verifyPin } from './pinLock';

let d: MitsuDB;
beforeEach(async () => { d = new MitsuDB(`pin-${Math.random()}`); await d.open(); });

describe('optional PIN lock', () => {
  it('is off by default; set, verify, remove', async () => {
    expect(await isPinEnabled(d)).toBe(false);
    await verifyPin('000000', d); // no PIN → always passes
    await setPin('123456', d, 1000);
    expect(await isPinEnabled(d)).toBe(true);
    await verifyPin('123456', d);
    await expect(verifyPin('000000', d)).rejects.toBeInstanceOf(WrongPinError);
    await removePin(d);
    expect(await isPinEnabled(d)).toBe(false);
  });
  it('stores only a hash, and rate-limits wrong attempts', async () => {
    await setPin('246810', d, 1000);
    expect(JSON.stringify(await d.meta.toArray())).not.toContain('246810');
    for (let i = 0; i < 5; i++) await expect(verifyPin('111111', d)).rejects.toBeInstanceOf(WrongPinError);
    await expect(verifyPin('246810', d)).rejects.toBeInstanceOf(PinLockedOutError);
    expect(lockoutDelayMs(5)).toBe(30_000);
  });
  it('rejects malformed PINs', async () => {
    await expect(setPin('12', d)).rejects.toThrow();
  });
});
