/**
 * Google sign-in for Drive sync, fully client-side (Google Identity Services token model — no server, no secret).
 * Scope: drive.appdata = a hidden per-app folder; MitsuSA cannot see any other file in the user's Drive.
 * Access tokens live ~1 hour and are kept in memory only. Getting a new one needs a user tap (popup).
 */
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const GIS_SRC = 'https://accounts.google.com/gsi/client';

interface TokenResponse { access_token?: string; expires_in?: number; error?: string; error_description?: string }
interface TokenClient { requestAccessToken(o?: { prompt?: string }): void }
interface GoogleOAuth2 {
  initTokenClient(c: { client_id: string; scope: string; callback: (r: TokenResponse) => void; error_callback?: (e: { type?: string; message?: string }) => void }): TokenClient;
  revoke(token: string, done?: () => void): void;
}
declare global { interface Window { google?: { accounts?: { oauth2?: GoogleOAuth2 } } } }

export class NeedsSignInError extends Error { constructor() { super('Perlu log masuk Google'); } }

let token: { value: string; exp: number } | null = null;
let loading: Promise<void> | null = null;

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
    const client = oauth2.initTokenClient({
      client_id: clientId.trim(),
      scope: DRIVE_SCOPE,
      callback: (r) => {
        if (r.error || !r.access_token) return reject(new Error(r.error_description || r.error || 'Log masuk dibatalkan'));
        token = { value: r.access_token, exp: Date.now() + (r.expires_in ?? 3600) * 1000 };
        resolve(r.access_token);
      },
      error_callback: (e) => reject(new Error(e.type === 'popup_closed' ? 'Log masuk dibatalkan' : e.message || 'Log masuk gagal')),
    });
    client.requestAccessToken({ prompt: '' });
  });
}

export function signOut(): void {
  const t = token?.value;
  token = null;
  if (t) window.google?.accounts?.oauth2?.revoke(t);
}

/** Test hook. */
export function _setTokenForTests(value: string | null, ttlMs = 3_600_000) {
  token = value ? { value, exp: Date.now() + ttlMs } : null;
}
