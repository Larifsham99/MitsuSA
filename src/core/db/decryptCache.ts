/**
 * In-memory cache of decrypted payloads, keyed by the ciphertext itself.
 * Every encryption uses a fresh random IV, so a changed payload always gets a new key,
 * while meta-only updates (status, follow-up date) reuse the cached plaintext.
 * Cleared when the app locks.
 */
const cache = new Map<string, unknown>();
const MAX_ENTRIES = 20_000;

export async function cachedDecrypt<T>(ciphertext: string, fn: () => Promise<T>): Promise<T> {
  if (cache.has(ciphertext)) return cache.get(ciphertext) as T;
  const v = await fn();
  if (cache.size >= MAX_ENTRIES) cache.clear();
  cache.set(ciphertext, v);
  return v;
}

export function clearDecryptCache(): void {
  cache.clear();
}
