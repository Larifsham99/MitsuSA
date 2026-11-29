/**
 * Web Crypto primitives for MitsuSA.
 *
 * Design (envelope encryption):
 * - A random 256-bit Data Encryption Key (DEK) encrypts customer data with AES-GCM.
 * - The DEK is stored only in wrapped form: once wrapped with a key derived from the PIN
 *   (PBKDF2-SHA256), and once with a key derived from the recovery code.
 * - Changing the PIN only re-wraps the DEK; data never needs re-encryption.
 */
import { base64ToBytes, bytesToBase64 } from './encoding';

export const CIPHER_PREFIX = 'v1';
export const DEFAULT_PBKDF2_ITERATIONS = 600_000;

export interface WrappedKey {
  iv: string;
  data: string;
}

const subtle = () => globalThis.crypto.subtle;

export function randomBytes(n: number): Uint8Array<ArrayBuffer> {
  return globalThis.crypto.getRandomValues(new Uint8Array(n));
}

export async function generateDataKey(): Promise<CryptoKey> {
  return subtle().generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

export async function deriveKek(secret: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const material = await subtle().importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['wrapKey', 'unwrapKey'],
  );
}

export async function wrapDataKey(dek: CryptoKey, kek: CryptoKey): Promise<WrappedKey> {
  const iv = randomBytes(12);
  const data = await subtle().wrapKey('raw', dek, kek, { name: 'AES-GCM', iv });
  return { iv: bytesToBase64(iv), data: bytesToBase64(new Uint8Array(data)) };
}

/** Throws (OperationError) if the KEK is wrong. */
export async function unwrapDataKey(wrapped: WrappedKey, kek: CryptoKey, extractable = false): Promise<CryptoKey> {
  return subtle().unwrapKey(
    'raw',
    base64ToBytes(wrapped.data),
    kek,
    { name: 'AES-GCM', iv: base64ToBytes(wrapped.iv) },
    { name: 'AES-GCM', length: 256 },
    extractable,
    ['encrypt', 'decrypt'],
  );
}

/** Encrypts a UTF-8 string → "v1.<iv>.<ciphertext>" (base64). */
export async function encryptString(key: CryptoKey, plaintext: string): Promise<string> {
  const iv = randomBytes(12);
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plaintext));
  return `${CIPHER_PREFIX}.${bytesToBase64(iv)}.${bytesToBase64(new Uint8Array(ct))}`;
}

export async function decryptString(key: CryptoKey, payload: string): Promise<string> {
  const [prefix, iv, ct] = payload.split('.');
  if (prefix !== CIPHER_PREFIX || !iv || !ct) throw new Error('Format data terenkrip tidak sah');
  const pt = await subtle().decrypt({ name: 'AES-GCM', iv: base64ToBytes(iv) }, key, base64ToBytes(ct));
  return new TextDecoder().decode(pt);
}

export async function encryptJSON<T>(key: CryptoKey, value: T): Promise<string> {
  return encryptString(key, JSON.stringify(value));
}

export async function decryptJSON<T>(key: CryptoKey, payload: string): Promise<T> {
  return JSON.parse(await decryptString(key, payload)) as T;
}

/** Encrypts raw bytes → ArrayBuffer laid out as iv (12 bytes) ‖ ciphertext. */
export async function encryptBytes(key: CryptoKey, data: ArrayBuffer | Uint8Array<ArrayBuffer>): Promise<ArrayBuffer> {
  const iv = randomBytes(12);
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, key, data));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv, 0);
  out.set(ct, 12);
  return out.buffer;
}

export async function decryptBytes(key: CryptoKey, payload: ArrayBuffer): Promise<ArrayBuffer> {
  const bytes = new Uint8Array(payload);
  if (bytes.length < 13) throw new Error('Data fail rosak');
  return subtle().decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12));
}
