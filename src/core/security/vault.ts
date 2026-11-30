/**
 * Vault: PIN + recovery-code protection for the data encryption key (DEK).
 * Only wrapped (encrypted) copies of the DEK are ever persisted.
 */
import {
  DEFAULT_PBKDF2_ITERATIONS,
  deriveKek,
  generateDataKey,
  randomBytes,
  unwrapDataKey,
  wrapDataKey,
  type WrappedKey,
} from '../crypto/crypto';
import { base64ToBytes, bytesToBase64, bytesToReadableCode, normalizeReadableCode } from '../crypto/encoding';
import { db, type MitsuDB } from '../db/db';

export const PIN_LENGTH = 6;
const VAULT_KEY = 'vault';
const LOCKOUT_KEY = 'lockout';
export const MAX_FREE_ATTEMPTS = 5;

export interface VaultRecord {
  version: 1;
  iterations: number;
  pinSalt: string;
  pinWrapped: WrappedKey;
  recoverySalt: string;
  recoveryWrapped: WrappedKey;
  createdAt: number;
  pinChangedAt: number;
}

export interface LockoutState {
  failedCount: number;
  lockedUntil: number;
}

export class WrongSecretError extends Error {
  constructor(public readonly remainingBeforeLockout: number) {
    super('PIN tidak betul');
  }
}
export class LockedOutError extends Error {
  constructor(public readonly until: number) {
    super('Terlalu banyak cubaan. Sila tunggu.');
  }
}

export function isValidPin(pin: string): boolean {
  return new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin);
}

function assertPin(pin: string) {
  if (!isValidPin(pin)) throw new Error(`PIN mesti ${PIN_LENGTH} digit`);
}

export function generateRecoveryCode(): string {
  return bytesToReadableCode(randomBytes(20)); // 160 bits → 32 chars
}

export async function getVault(database: MitsuDB = db): Promise<VaultRecord | undefined> {
  return (await database.meta.get(VAULT_KEY))?.value as VaultRecord | undefined;
}

export async function isVaultInitialized(database: MitsuDB = db): Promise<boolean> {
  return (await getVault(database)) !== undefined;
}

async function wrapWith(dek: CryptoKey, secret: string, iterations: number) {
  const salt = randomBytes(16);
  const kek = await deriveKek(secret, salt, iterations);
  return { salt: bytesToBase64(salt), wrapped: await wrapDataKey(dek, kek) };
}

/** Creates a new vault. Returns the session key and the one-time recovery code. */
export async function initializeVault(
  pin: string,
  opts: { iterations?: number; database?: MitsuDB } = {},
): Promise<{ key: CryptoKey; recoveryCode: string }> {
  assertPin(pin);
  const database = opts.database ?? db;
  if (await isVaultInitialized(database)) throw new Error('Vault sudah wujud');
  const iterations = opts.iterations ?? DEFAULT_PBKDF2_ITERATIONS;
  const dek = await generateDataKey();
  const recoveryCode = generateRecoveryCode();
  const pinPart = await wrapWith(dek, pin, iterations);
  const recPart = await wrapWith(dek, normalizeReadableCode(recoveryCode), iterations);
  const now = Date.now();
  const record: VaultRecord = {
    version: 1,
    iterations,
    pinSalt: pinPart.salt,
    pinWrapped: pinPart.wrapped,
    recoverySalt: recPart.salt,
    recoveryWrapped: recPart.wrapped,
    createdAt: now,
    pinChangedAt: now,
  };
  await database.meta.put({ key: VAULT_KEY, value: record });
  // Session key is re-imported as non-extractable.
  const key = await unwrapDataKey(pinPart.wrapped, await deriveKek(pin, base64ToBytes(pinPart.salt), iterations));
  return { key, recoveryCode };
}

export async function getLockout(database: MitsuDB = db): Promise<LockoutState> {
  return ((await database.meta.get(LOCKOUT_KEY))?.value as LockoutState | undefined) ?? { failedCount: 0, lockedUntil: 0 };
}

/** Delay after the free attempts: 30s, 60s, 120s … capped at 15 minutes. */
export function lockoutDelayMs(failedCount: number): number {
  if (failedCount < MAX_FREE_ATTEMPTS) return 0;
  return Math.min(30_000 * 2 ** (failedCount - MAX_FREE_ATTEMPTS), 15 * 60_000);
}

async function withAttemptGuard<T>(database: MitsuDB, attempt: () => Promise<T>, now = Date.now()): Promise<T> {
  const state = await getLockout(database);
  if (state.lockedUntil > now) throw new LockedOutError(state.lockedUntil);
  try {
    const result = await attempt();
    await database.meta.put({ key: LOCKOUT_KEY, value: { failedCount: 0, lockedUntil: 0 } satisfies LockoutState });
    return result;
  } catch (err) {
    if (err instanceof Error && err.name === 'OperationError') {
      const failedCount = state.failedCount + 1;
      const lockedUntil = now + lockoutDelayMs(failedCount);
      await database.meta.put({ key: LOCKOUT_KEY, value: { failedCount, lockedUntil } satisfies LockoutState });
      throw new WrongSecretError(Math.max(0, MAX_FREE_ATTEMPTS - failedCount));
    }
    throw err;
  }
}

async function requireVault(database: MitsuDB): Promise<VaultRecord> {
  const vault = await getVault(database);
  if (!vault) throw new Error('Vault belum disediakan');
  return vault;
}

async function unwrapWithPin(vault: VaultRecord, pin: string, extractable: boolean) {
  const kek = await deriveKek(pin, base64ToBytes(vault.pinSalt), vault.iterations);
  return unwrapDataKey(vault.pinWrapped, kek, extractable);
}

async function unwrapWithRecovery(vault: VaultRecord, code: string, extractable: boolean) {
  const kek = await deriveKek(normalizeReadableCode(code), base64ToBytes(vault.recoverySalt), vault.iterations);
  return unwrapDataKey(vault.recoveryWrapped, kek, extractable);
}

export async function unlockWithPin(pin: string, database: MitsuDB = db): Promise<CryptoKey> {
  const vault = await requireVault(database);
  return withAttemptGuard(database, () => unwrapWithPin(vault, pin, false));
}

export async function changePin(oldPin: string, newPin: string, database: MitsuDB = db): Promise<void> {
  assertPin(newPin);
  const vault = await requireVault(database);
  const dek = await withAttemptGuard(database, () => unwrapWithPin(vault, oldPin, true));
  const part = await wrapWith(dek, newPin, vault.iterations);
  await database.meta.put({
    key: VAULT_KEY,
    value: { ...vault, pinSalt: part.salt, pinWrapped: part.wrapped, pinChangedAt: Date.now() } satisfies VaultRecord,
  });
}

/** Forgotten PIN: recovery code unlocks the DEK and a new PIN is set. */
export async function resetPinWithRecovery(code: string, newPin: string, database: MitsuDB = db): Promise<CryptoKey> {
  assertPin(newPin);
  const vault = await requireVault(database);
  const dek = await withAttemptGuard(database, () => unwrapWithRecovery(vault, code, true));
  const part = await wrapWith(dek, newPin, vault.iterations);
  const updated: VaultRecord = { ...vault, pinSalt: part.salt, pinWrapped: part.wrapped, pinChangedAt: Date.now() };
  await database.meta.put({ key: VAULT_KEY, value: updated });
  return unwrapWithPin(updated, newPin, false);
}

/** Issues a new recovery code (the old one stops working). Requires the PIN. */
export async function regenerateRecoveryCode(pin: string, database: MitsuDB = db): Promise<string> {
  const vault = await requireVault(database);
  const dek = await withAttemptGuard(database, () => unwrapWithPin(vault, pin, true));
  const recoveryCode = generateRecoveryCode();
  const part = await wrapWith(dek, normalizeReadableCode(recoveryCode), vault.iterations);
  await database.meta.put({
    key: VAULT_KEY,
    value: { ...vault, recoverySalt: part.salt, recoveryWrapped: part.wrapped } satisfies VaultRecord,
  });
  return recoveryCode;
}

/** Unwraps an extractable DEK from a recovery-code wrap (used when restoring a backup on a new device). */
export async function unwrapRecoveryWrap(
  wrap: { iterations: number; recoverySalt: string; recoveryWrapped: WrappedKey },
  code: string,
): Promise<CryptoKey> {
  const kek = await deriveKek(normalizeReadableCode(code), base64ToBytes(wrap.recoverySalt), wrap.iterations);
  return unwrapDataKey(wrap.recoveryWrapped, kek, true);
}

/** Builds a vault record around an existing DEK: keeps the given recovery wrap, adds a new PIN wrap. */
export async function buildVaultRecord(
  dek: CryptoKey,
  recovery: { iterations: number; recoverySalt: string; recoveryWrapped: WrappedKey },
  newPin: string,
): Promise<VaultRecord> {
  assertPin(newPin);
  const part = await wrapWith(dek, newPin, recovery.iterations);
  const now = Date.now();
  return {
    version: 1, iterations: recovery.iterations, pinSalt: part.salt, pinWrapped: part.wrapped,
    recoverySalt: recovery.recoverySalt, recoveryWrapped: recovery.recoveryWrapped, createdAt: now, pinChangedAt: now,
  };
}

export const VAULT_META_KEY = VAULT_KEY;
export const LOCKOUT_META_KEY = LOCKOUT_KEY;

/** For the one-time conversion: returns an EXTRACTABLE data key from the PIN (rate-limited like unlock). */
export async function unlockForConversion(pin: string, database: MitsuDB = db): Promise<CryptoKey> {
  const vault = await requireVault(database);
  return withAttemptGuard(database, () => unwrapWithPin(vault, pin, true));
}

/** For the one-time conversion when the PIN is forgotten: extractable data key from the recovery code. */
export async function unlockForConversionWithRecovery(code: string, database: MitsuDB = db): Promise<CryptoKey> {
  const vault = await requireVault(database);
  return withAttemptGuard(database, () => unwrapWithRecovery(vault, code, true));
}
