/** In-memory cache of decrypted records, keyed by id + updatedAt. Cleared when the app locks. */
const cache = new Map<string, unknown>();

export function cacheKey(kind: string, id: string, version: number | string): string {
  return `${kind}:${id}:${version}`;
}

export async function cachedDecrypt<T>(k: string, fn: () => Promise<T>): Promise<T> {
  if (cache.has(k)) return cache.get(k) as T;
  const v = await fn();
  cache.set(k, v);
  return v;
}

export function clearDecryptCache(): void {
  cache.clear();
}
