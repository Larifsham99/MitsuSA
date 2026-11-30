import type { BrowserContext, Route } from '@playwright/test';

/**
 * Minimal fake of Google Identity Services + Drive v3 (appDataFolder) for e2e tests.
 * Shared between browser contexts so two "devices" talk to the same Drive.
 */
export class FakeDrive {
  files = new Map<string, { id: string; name: string; version: number; data: Buffer }>();
  private seq = 0;

  /** Puts a file into the fake appDataFolder (e.g. an old-format sync file). */
  putFile(name: string, base64: string) {
    const id = `f${++this.seq}`;
    this.files.set(id, { id, name, version: 1, data: Buffer.from(base64, 'base64') });
  }

  plaintext(): string {
    return [...this.files.values()].map((f) => f.data.toString('latin1')).join('|');
  }

  async install(ctx: BrowserContext) {
    await ctx.route('https://accounts.google.com/gsi/client', (r) =>
      r.fulfill({
        contentType: 'application/javascript',
        body: `window.google = { accounts: { oauth2: {
          initTokenClient: (c) => ({ requestAccessToken: () => {
            const n = Number(localStorage.getItem('fake.tokenRequests') || '0') + 1;
            localStorage.setItem('fake.tokenRequests', String(n));
            localStorage.setItem('fake.loginHint', c.login_hint || '');
            setTimeout(() => c.callback({ access_token: 'fake-token', expires_in: 3600 }), 10);
          } }),
          revoke: () => {} } } };`,
      }),
    );
    await ctx.route('https://www.googleapis.com/**', (r) => this.handle(r));
  }

  private cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS' };

  private async handle(route: Route) {
    const req = route.request();
    const url = new URL(req.url());
    const json = (body: unknown, status = 200) => route.fulfill({ status, headers: { ...this.cors, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: this.cors });
    if (req.headers()['authorization'] !== 'Bearer fake-token') return json({ error: 'unauthorized' }, 401);
    if (url.pathname === '/drive/v3/about') return json({ user: { emailAddress: 'sa@example.com' } });

    const idMatch = /\/files\/([^/?]+)/.exec(url.pathname);
    if (url.pathname === '/drive/v3/files' && req.method() === 'GET') {
      const q = url.searchParams.get('q') ?? '';
      const eq = /name='([^']+)'/.exec(q)?.[1];
      const contains = /name contains '([^']+)'/.exec(q)?.[1];
      const files = [...this.files.values()].filter((f) => (eq ? f.name === eq : contains ? f.name.includes(contains) : true));
      return json({ files: files.map((f) => ({ id: f.id, name: f.name, version: String(f.version) })) });
    }
    if (url.pathname.startsWith('/drive/v3/files/') && req.method() === 'GET') {
      const f = this.files.get(idMatch![1]!);
      return f ? route.fulfill({ status: 200, headers: { ...this.cors, 'Content-Type': 'application/octet-stream' }, body: f.data }) : json({}, 404);
    }
    if (url.pathname.startsWith('/drive/v3/files/') && req.method() === 'DELETE') {
      this.files.delete(idMatch![1]!);
      return route.fulfill({ status: 204, headers: this.cors });
    }
    if (url.pathname === '/upload/drive/v3/files' && req.method() === 'POST') {
      const body = req.postDataBuffer()!;
      const boundary = /boundary=(.+)$/.exec(req.headers()['content-type'] ?? '')![1]!;
      const sep = Buffer.from(`--${boundary}`);
      const p1 = body.indexOf(sep) + sep.length;
      const p2 = body.indexOf(sep, p1);
      const p3 = body.indexOf(sep, p2 + sep.length);
      const part = (a: number, b: number) => { const s = body.subarray(a, b); const h = s.indexOf('\r\n\r\n'); return s.subarray(h + 4, s.length - 2); };
      const meta = JSON.parse(part(p1, p2).toString('utf8')) as { name: string };
      const data = Buffer.from(part(p2 + sep.length, p3));
      const id = `f${++this.seq}`;
      this.files.set(id, { id, name: meta.name, version: 1, data });
      return json({ id });
    }
    if (url.pathname.startsWith('/upload/drive/v3/files/') && req.method() === 'PATCH') {
      const f = this.files.get(idMatch![1]!)!;
      f.data = Buffer.from(req.postDataBuffer()!);
      f.version++;
      return json({ id: f.id });
    }
    return json({ error: `unhandled ${req.method()} ${url.pathname}` }, 500);
  }
}
