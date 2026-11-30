/**
 * Google Drive v3 implementation of SyncTransport, using only the hidden appDataFolder.
 * Files: "mitsusa-sync.bin" (encrypted state) and "doc-<id>.bin" (encrypted document bytes).
 */
import { SyncConflictError, type SyncTransport } from './engine';
import { clearToken } from './googleAuth';

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const STATE = 'mitsusa-sync.bin';
const docName = (id: string) => `doc-${id}.bin`;

export class TokenExpiredError extends Error { constructor() { super('Sesi Google tamat – log masuk semula'); } }

interface DriveFile { id: string; name: string; version?: string }

export class DriveTransport implements SyncTransport {
  private ids = new Map<string, string>();
  constructor(private token: () => Promise<string>) {}

  private async req(url: string, init: RequestInit = {}): Promise<Response> {
    const res = await fetch(url, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${await this.token()}` } });
    if (res.status === 401) { clearToken(); throw new TokenExpiredError(); }
    if (res.status === 403) throw new Error('Google Drive menolak akses (semak Google Drive API diaktifkan dan akaun ialah test user)');
    if (!res.ok && res.status !== 404) throw new Error(`Google Drive ralat ${res.status}`);
    return res;
  }

  private async find(name: string): Promise<DriveFile | null> {
    const q = encodeURIComponent(`name='${name}' and trashed=false`);
    const res = await this.req(`${API}/files?spaces=appDataFolder&q=${q}&fields=files(id,name,version)&pageSize=10`);
    const f = ((await res.json()) as { files?: DriveFile[] }).files?.[0] ?? null;
    if (f) this.ids.set(name, f.id);
    return f;
  }

  private async download(fileId: string): Promise<ArrayBuffer | null> {
    const res = await this.req(`${API}/files/${fileId}?alt=media`);
    return res.status === 404 ? null : res.arrayBuffer();
  }

  private async create(name: string, data: ArrayBuffer): Promise<void> {
    const boundary = `mitsusa${crypto.randomUUID()}`;
    const meta = JSON.stringify({ name, parents: ['appDataFolder'] });
    const body = new Blob([
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n`,
      data,
      `\r\n--${boundary}--`,
    ]);
    const res = await this.req(`${UPLOAD}/files?uploadType=multipart&fields=id`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body });
    this.ids.set(name, ((await res.json()) as { id: string }).id);
  }

  private async overwrite(fileId: string, data: ArrayBuffer): Promise<void> {
    await this.req(`${UPLOAD}/files/${fileId}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/octet-stream' }, body: data });
  }

  async getState() {
    const f = await this.find(STATE);
    if (!f) return null;
    const bytes = await this.download(f.id);
    return bytes ? { bytes, version: f.version ?? '0' } : null;
  }

  async putState(bytes: ArrayBuffer, expectedVersion: string | null) {
    // Optimistic concurrency: re-check the version right before writing.
    const f = await this.find(STATE);
    if ((f?.version ?? null) !== expectedVersion) throw new SyncConflictError();
    if (f) await this.overwrite(f.id, bytes); else await this.create(STATE, bytes);
  }

  async listDocs(): Promise<Set<string>> {
    const out = new Set<string>();
    let page = '';
    do {
      const q = encodeURIComponent("name contains 'doc-' and trashed=false");
      const res = await this.req(`${API}/files?spaces=appDataFolder&q=${q}&fields=nextPageToken,files(id,name)&pageSize=1000${page ? `&pageToken=${page}` : ''}`);
      const json = (await res.json()) as { files?: DriveFile[]; nextPageToken?: string };
      for (const f of json.files ?? []) {
        const m = /^doc-(.+)\.bin$/.exec(f.name);
        if (m) { out.add(m[1]!); this.ids.set(f.name, f.id); }
      }
      page = json.nextPageToken ?? '';
    } while (page);
    return out;
  }

  async getDoc(id: string) {
    const fileId = this.ids.get(docName(id)) ?? (await this.find(docName(id)))?.id;
    return fileId ? this.download(fileId) : null;
  }

  async putDoc(id: string, data: ArrayBuffer) {
    const fileId = this.ids.get(docName(id)) ?? (await this.find(docName(id)))?.id;
    if (fileId) await this.overwrite(fileId, data); else await this.create(docName(id), data);
  }

  async deleteAll() {
    let page = '';
    const ids: string[] = [];
    do {
      const res = await this.req(`${API}/files?spaces=appDataFolder&q=${encodeURIComponent('trashed=false')}&fields=nextPageToken,files(id)&pageSize=1000${page ? `&pageToken=${page}` : ''}`);
      const json = (await res.json()) as { files?: DriveFile[]; nextPageToken?: string };
      ids.push(...(json.files ?? []).map((f) => f.id));
      page = json.nextPageToken ?? '';
    } while (page);
    for (const id of ids) await this.req(`${API}/files/${id}`, { method: 'DELETE' });
    this.ids.clear();
  }

  async deleteDoc(id: string) {
    const fileId = this.ids.get(docName(id)) ?? (await this.find(docName(id)))?.id;
    if (!fileId) return;
    await this.req(`${API}/files/${fileId}`, { method: 'DELETE' });
    this.ids.delete(docName(id));
  }
}
