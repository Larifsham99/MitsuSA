/**
 * Optional PIN screen lock (no encryption). Off by default.
 * Only a salted PBKDF2 hash of the PIN is stored. Repeated wrong attempts are rate-limited.
 */
import { base64ToBytes, bytesToBase64 } from '../crypto/encoding';
import { db, type MitsuDB } from '../db/db';

export const PIN_LOCK_KEY = 'pinLock';
const LOCKOUT_KEY = 'pinLockout';
export const PIN_LENGTH = 6;
const ITERATIONS = 150_000;
export const FREE_ATTEMPTS = 5;

interface PinLockRecord { salt: string; hash: string; iterations: number; setAt: number }
interface Lockout { failed: number; until: number }

export class WrongPinError extends Error { constructor(public readonly remaining: number) { super('PIN tidak betul'); } }
export class PinLockedOutError extends Error { constructor(public readonly until: number) { super('Terlalu banyak cubaan. Sila tunggu.'); } }

export function isValidPin(pin: string): boolean {
  return new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin);
}

async function hashPin(pin: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<string> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, material, 256);
  return bytesToBase64(new Uint8Array(bits));
}

export async function isPinEnabled(database: MitsuDB = db): Promise<boolean> {
  return !!(await database.meta.get(PIN_LOCK_KEY));
}

export async function setPin(pin: string, database: MitsuDB = db, iterations = ITERATIONS): Promise<void> {
  if (!isValidPin(pin)) throw new Error(`PIN mesti ${PIN_LENGTH} digit`);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const rec: PinLockRecord = { salt: bytesToBase64(salt), hash: await hashPin(pin, salt, iterations), iterations, setAt: Date.now() };
  await database.meta.bulkPut([{ key: PIN_LOCK_KEY, value: rec }, { key: LOCKOUT_KEY, value: { failed: 0, until: 0 } }]);
}

export async function removePin(database: MitsuDB = db): Promise<void> {
  await database.meta.bulkDelete([PIN_LOCK_KEY, LOCKOUT_KEY]);
}

export function lockoutDelayMs(failed: number): number {
  return failed < FREE_ATTEMPTS ? 0 : Math.min(30_000 * 2 ** (failed - FREE_ATTEMPTS), 15 * 60_000);
}

export async function getPinLockout(database: MitsuDB = db): Promise<Lockout> {
  return ((await database.meta.get(LOCKOUT_KEY))?.value as Lockout | undefined) ?? { failed: 0, until: 0 };
}

/** Resolves if the PIN is right; throws WrongPinError / PinLockedOutError otherwise. */
export async function verifyPin(pin: string, database: MitsuDB = db, now = Date.now()): Promise<void> {
  const rec = (await database.meta.get(PIN_LOCK_KEY))?.value as PinLockRecord | undefined;
  if (!rec) return;
  const lock = await getPinLockout(database);
  if (lock.until > now) throw new PinLockedOutError(lock.until);
  const ok = (await hashPin(pin, base64ToBytes(rec.salt), rec.iterations)) === rec.hash;
  if (ok) {
    await database.meta.put({ key: LOCKOUT_KEY, value: { failed: 0, until: 0 } });
    return;
  }
  const failed = lock.failed + 1;
  await database.meta.put({ key: LOCKOUT_KEY, value: { failed, until: now + lockoutDelayMs(failed) } });
  throw new WrongPinError(Math.max(0, FREE_ATTEMPTS - failed));
}
