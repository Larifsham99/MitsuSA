/**
 * Google sign-in for Drive sync, fully client-side (Google Identity Services token model — no server, no secret).
 * Scope: drive.appdata = a hidden per-app folder; MitsuSA cannot see any other file in the user's Drive.
 * Access tokens live ~1 hour (a Google limit). The token is kept on this device until it expires, so reopening the
 * app does not ask again; the chosen Google account is remembered so renewing is one tap without picking an account.
 */
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const GIS_SRC = 'https://accounts.google.com/gsi/client';

interface TokenResponse { access_token?: string; expires_in?: number; error?: string; error_description?: string }
interface TokenClient { requestAccessToken(o?: { prompt?: string }): void }
interface GoogleOAuth2 {
  initTokenClient(c: { client_id: string; scope: string; login_hint?: string; callback: (r: TokenResponse) => void; error_callback?: (e: { type?: string; message?: string }) => void }): TokenClient;
  revoke(token: string, done?: () => void): void;
}
declare global { interface Window { google?: { accounts?: { oauth2?: GoogleOAuth2 } } } }

export class NeedsSignInError extends Error { constructor() { super('Perlu log masuk Google'); } }

const TOKEN_KEY = 'mitsusa.googleToken';
const ACCOUNT_KEY = 'mitsusa.googleAccount';

function readStore<T>(key: string): T | null {
  try { const raw = localStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : null; } catch { return null; }
}
function writeStore(key: string, value: unknown) {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage blocked: memory only */ }
}

let token: { value: string; exp: number } | null = readStore<{ value: string; exp: number }>(TOKEN_KEY);
let loading: Promise<void> | null = null;

function setToken(t: { value: string; exp: number } | null) {
  token = t;
  writeStore(TOKEN_KEY, t);
}

/** Email of the Google account used for sync on this device (if known). */
export function rememberedAccount(): string | null {
  return readStore<string>(ACCOUNT_KEY);
}

/** Best-effort: learn which account signed in, so the next renewal skips the account picker. */
async function rememberAccount(accessToken: string) {
  try {
    const res = await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!res.ok) return;
    const email = ((await res.json()) as { user?: { emailAddress?: string } }).user?.emailAddress;
    if (email) writeStore(ACCOUNT_KEY, email);
  } catch { /* not important */ }
}

function loadGis(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = GIS_SRC;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { loading = null; reject(new Error('Tidak dapat memuatkan log masuk Google. Semak sambungan internet.')); };
    document.head.appendChild(s);
  });
  return loading;
}

export function hasValidToken(): boolean {
  return !!token && token.exp - 60_000 > Date.now();
}

/** Returns a valid access token. Without `interactive`, never opens a popup (throws NeedsSignInError instead). */
export async function getAccessToken(clientId: string, interactive: boolean): Promise<string> {
  if (hasValidToken()) return token!.value;
  if (!interactive) throw new NeedsSignInError();
  if (!clientId.trim()) throw new Error('Google Client ID belum ditetapkan (Tetapan → Sync)');
  await loadGis();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) throw new Error('Log masuk Google tidak tersedia');
  return new Promise<string>((resolve, reject) => {
    const hint = rememberedAccount();
    const client = oauth2.initTokenClient({
      client_id: clientId.trim(),
      scope: DRIVE_SCOPE,
      ...(hint ? { login_hint: hint } : {}),
      callback: (r) => {
        if (r.error || !r.access_token) return reject(new Error(r.error_description || r.error || 'Log masuk dibatalkan'));
        setToken({ value: r.access_token, exp: Date.now() + (r.expires_in ?? 3600) * 1000 });
        if (!hint) void rememberAccount(r.access_token);
        resolve(r.access_token);
      },
      error_callback: (e) => reject(new Error(e.type === 'popup_closed' ? 'Log masuk dibatalkan' : e.message || 'Log masuk gagal')),
    });
    client.requestAccessToken({ prompt: '' });
  });
}

/** Drops a token Google no longer accepts (the account stays remembered). */
export function clearToken(): void {
  setToken(null);
}

export function signOut(): void {
  const t = token?.value;
  setToken(null);
  writeStore(ACCOUNT_KEY, null);
  if (t) window.google?.accounts?.oauth2?.revoke(t);
}

/** Test hook. */
export function _setTokenForTests(value: string | null, ttlMs = 3_600_000) {
  setToken(value ? { value, exp: Date.now() + ttlMs } : null);
}
