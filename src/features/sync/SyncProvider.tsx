import Dexie from 'dexie';
import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DB_NAME, db } from '@/core/db/db';
import { DriveTransport, TokenExpiredError } from '@/core/sync/driveTransport';
import { LAST_SYNC_KEY, SYNC_ENABLED_KEY, SyncKeyMismatchError, syncWithRetry, type SyncReport } from '@/core/sync/engine';
import { KeyMismatchDialog } from './KeyMismatchDialog';
import { NeedsSignInError, getAccessToken, signOut } from '@/core/sync/googleAuth';
import { SYNC_TABLES } from '@/core/sync/stamp';
import { useToast } from '@/components/ui';
import { useVault } from '@/features/security/VaultProvider';
import { useSettings } from '@/features/settings/useSettings';

export type SyncStatus = 'off' | 'idle' | 'syncing' | 'needs-signin' | 'error';

interface SyncContextValue {
  enabled: boolean;
  status: SyncStatus;
  error?: string;
  /** Drive holds data encrypted with another device's key — needs the guided resolution. */
  mismatch: boolean;
  openMismatch: () => void;
  lastSyncAt?: number;
  clientId: string;
  /** interactive = may open the Google sign-in popup (call from a tap). */
  syncNow: (interactive?: boolean) => Promise<SyncReport | undefined>;
  /** Pass the Client ID just typed (settings may not have re-rendered yet). */
  connect: (clientIdOverride?: string) => Promise<void>;
  disconnect: () => Promise<void>;
}

const SyncContext = createContext<SyncContextValue | null>(null);
const AUTO_SYNC_DELAY_MS = 20_000;
const SYNCED = new Set<string>(SYNC_TABLES);

export function SyncProvider({ children }: { children: ReactNode }) {
  const { status: vaultStatus } = useVault();
  const settings = useSettings();
  const toast = useToast();
  const clientId = settings.sync.clientId;
  const meta = useLiveQuery(async () => ({
    enabled: !!(await db.meta.get(SYNC_ENABLED_KEY))?.value,
    last: (await db.meta.get(LAST_SYNC_KEY))?.value as number | undefined,
  }), []);
  const enabled = !!meta?.enabled;
  const [status, setStatus] = useState<SyncStatus>('off');
  const [error, setError] = useState<string>();
  const [mismatch, setMismatch] = useState(false);
  const [mismatchOpen, setMismatchOpen] = useState(false);
  const running = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => { setStatus((s) => (enabled ? (s === 'off' ? 'needs-signin' : s) : 'off')); }, [enabled]);

  const syncNow = useCallback(async (interactive = true): Promise<SyncReport | undefined> => {
    if (vaultStatus !== 'unlocked' || running.current) return undefined;
    if (mismatch && interactive) { setMismatchOpen(true); return undefined; }
    running.current = true;
    setStatus('syncing');
    setError(undefined);
    try {
      await getAccessToken(clientId, interactive);
      const transport = new DriveTransport(() => getAccessToken(clientId, false));
      const report = await syncWithRetry(transport);
      setStatus('idle');
      setMismatch(false);
      if (interactive) toast.success(report.pulled || report.pushed ? `Sync selesai${report.pulled ? ` · ${report.pulled} perubahan diterima` : ''}` : 'Sync selesai – tiada perubahan');
      return report;
    } catch (e) {
      if (e instanceof SyncKeyMismatchError) {
        setStatus('error');
        setError(e.message);
        setMismatch(true);
        if (interactive) setMismatchOpen(true);
      } else if (e instanceof NeedsSignInError || e instanceof TokenExpiredError) {
        setStatus('needs-signin');
        if (interactive) toast.error(e.message);
      } else {
        const msg = e instanceof Error ? e.message : 'Sync gagal';
        setStatus('error');
        setError(msg);
        if (interactive) toast.error(msg);
      }
      return undefined;
    } finally {
      running.current = false;
    }
  }, [vaultStatus, clientId, toast, mismatch]);

  // Auto-sync (never opens popups): shortly after local changes, and when the app goes to the background.
  useEffect(() => {
    if (!enabled || vaultStatus !== 'unlocked') return;
    const schedule = () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => { void syncNow(false); }, AUTO_SYNC_DELAY_MS);
    };
    const onMutated = (parts: Record<string, unknown>) => {
      if (running.current) return; // ignore our own writes
      if (Object.keys(parts).some((p) => { const m = /^idb:\/\/([^/]+)\/([^/]+)\//.exec(p); return m?.[1] === DB_NAME && SYNCED.has(m[2]!); })) schedule();
    };
    const onHidden = () => { if (document.visibilityState === 'hidden') void syncNow(false); };
    Dexie.on('storagemutated', onMutated);
    document.addEventListener('visibilitychange', onHidden);
    void syncNow(false);
    return () => {
      Dexie.on('storagemutated').unsubscribe(onMutated);
      document.removeEventListener('visibilitychange', onHidden);
      clearTimeout(timer.current);
    };
  }, [enabled, vaultStatus, syncNow]);

  const connect = useCallback(async (clientIdOverride?: string) => {
    const id = (clientIdOverride ?? clientId).trim();
    if (!id) { toast.error('Masukkan Google Client ID dahulu'); return; }
    try {
      await getAccessToken(id, true);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Log masuk gagal');
      return;
    }
    await db.meta.put({ key: SYNC_ENABLED_KEY, value: true });
    if (await syncNow(false)) toast.success('Google Drive disambungkan – data disegerakkan');
  }, [clientId, syncNow, toast]);

  // Open the guided resolution the moment a key mismatch is first detected (also from auto-sync).
  const prevMismatch = useRef(false);
  useEffect(() => {
    if (mismatch && !prevMismatch.current) setMismatchOpen(true);
    prevMismatch.current = mismatch;
  }, [mismatch]);

  const disconnect = useCallback(async () => {
    signOut();
    await db.meta.put({ key: SYNC_ENABLED_KEY, value: false });
    setStatus('off');
    setMismatch(false);
  }, []);

  const value = useMemo<SyncContextValue>(
    () => ({ enabled, status, error, mismatch, openMismatch: () => setMismatchOpen(true), lastSyncAt: meta?.last, clientId, syncNow, connect, disconnect }),
    [enabled, status, error, mismatch, meta?.last, clientId, syncNow, connect, disconnect],
  );
  return (
    <SyncContext.Provider value={value}>
      {children}
      {vaultStatus === 'unlocked' && (
        <KeyMismatchDialog open={mismatchOpen} onClose={() => setMismatchOpen(false)} clientId={clientId}
          onResolved={() => { setMismatch(false); setStatus('idle'); setError(undefined); }} />
      )}
    </SyncContext.Provider>
  );
}

export function useSync(): SyncContextValue {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error('useSync must be used inside SyncProvider');
  return ctx;
}
