import type { Page } from '@playwright/test';

export const LEGACY_PIN = '135790';
export const LEGACY_RECOVERY = 'ABCD-EFGH-JKLM-NPQR-STUV-WXYZ-2345-6789';

/**
 * Recreates, inside the browser, data exactly as the OLD encrypted MitsuSA stored it (vault with PIN + recovery
 * wraps, encrypted customer/activity/document), and optionally returns an old "MITSYNC1" Drive file encrypted
 * with the same key. The app must already have created its database (i.e. be on the welcome screen).
 */
export async function seedLegacy(page: Page, opts: { seedDb: boolean; customerName: string }): Promise<{ state: string; docs: [string, string][] }> {
  return page.evaluate(async ({ pin, recovery, seedDb, customerName }) => {
    const te = new TextEncoder();
    const b64 = (u8: Uint8Array) => { let s = ''; for (const b of u8) s += String.fromCharCode(b); return btoa(s); };
    const dek = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    const kek = async (secret: string, salt: Uint8Array) => {
      const m = await crypto.subtle.importKey('raw', te.encode(secret), 'PBKDF2', false, ['deriveKey']);
      return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: 1000 }, m, { name: 'AES-GCM', length: 256 }, false, ['wrapKey', 'unwrapKey']);
    };
    const wrap = async (secret: string) => {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = new Uint8Array(await crypto.subtle.wrapKey('raw', dek, await kek(secret, salt), { name: 'AES-GCM', iv }));
      return { salt: b64(salt), wrapped: { iv: b64(iv), data: b64(data) } };
    };
    const encBytes = async (bytes: Uint8Array) => {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, dek, bytes as BufferSource));
      const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return out;
    };
    const encStr = async (s: string) => {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, dek, te.encode(s)));
      return `v1.${b64(iv)}.${b64(ct)}`;
    };
    const p = await wrap(pin);
    const r = await wrap(recovery.toUpperCase().replace(/[^A-Z0-9]/g, ''));
    const now = Date.now();
    const vault = { version: 1, iterations: 1000, pinSalt: p.salt, pinWrapped: p.wrapped, recoverySalt: r.salt, recoveryWrapped: r.wrapped, createdAt: now, pinChangedAt: now };
    const customer = { id: 'legacy-c1', status: 'prospect', source: 'Walk-in', tags: [], createdAt: now, updatedAt: now, statusChangedAt: now, _m: 1,
      enc: await encStr(JSON.stringify({ name: customerName, phone: '60123450000', icNumber: '850505105555' })) };
    const activity = { id: 'legacy-a1', customerId: 'legacy-c1', type: 'created', at: now, _m: 1, enc: await encStr('Pelanggan ditambah') };
    const docBytes = await encBytes(te.encode('%PDF dokumen lama'));
    const doc = { id: 'legacy-d1', customerId: 'legacy-c1', typeId: 'mykad', typeLabel: 'MyKad', mime: 'application/pdf', size: 17, createdAt: now, _m: 1,
      metaEnc: await encStr(JSON.stringify({ fileName: 'IC_lama.pdf' })), data: docBytes.buffer };

    if (seedDb) {
      await new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('mitsusa');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const tx = req.result.transaction(['meta', 'customers', 'activities', 'documents'], 'readwrite');
          tx.objectStore('meta').put({ key: 'vault', value: vault });
          tx.objectStore('meta').delete('dataFormat');
          tx.objectStore('customers').put(customer);
          tx.objectStore('activities').put(activity);
          tx.objectStore('documents').put(doc);
          tx.oncomplete = () => { req.result.close(); resolve(); };
          tx.onerror = () => reject(tx.error);
        };
      });
    }

    // Old Drive sync file: "MITSYNC1" | u32 | header | AES-GCM(gzip(JSON))
    const payload = te.encode(JSON.stringify({ tables: { customers: [customer], activities: [activity], documents: [{ ...doc, data: undefined }] } }));
    const gz = new Uint8Array(await new Response(new Blob([payload]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    const body = await encBytes(gz);
    const header = te.encode(JSON.stringify({ format: 'mitsusa-sync', version: 1, syncId: 'legacy', schemaVersion: 5, updatedAt: now,
      recovery: { iterations: 1000, recoverySalt: r.salt, recoveryWrapped: r.wrapped } }));
    const file = new Uint8Array(12 + header.length + body.length);
    file.set(te.encode('MITSYNC1'));
    new DataView(file.buffer).setUint32(8, header.length, true);
    file.set(header, 12);
    file.set(body, 12 + header.length);
    return { state: b64(file), docs: [['legacy-d1', b64(docBytes)]] as [string, string][] };
  }, { pin: LEGACY_PIN, recovery: LEGACY_RECOVERY, ...opts });
}
