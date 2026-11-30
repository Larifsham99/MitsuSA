/**
 * App access state (name kept for history). Data is stored plainly since the "simple" update:
 * - fresh install       → 'welcome'  (start new / get data from Google Drive / restore a backup)
 * - old encrypted data  → 'convert'  (enter the old PIN one last time; data is converted)
 * - optional PIN on     → 'locked' until the PIN is entered
 * - otherwise           → 'unlocked'
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { db } from '@/core/db/db';
import { convertDatabaseToPlain, isPlainFormat, markPlain, needsConversion } from '@/core/legacy/convert';
import { isPinEnabled, setPin, verifyPin } from '@/core/security/pinLock';
import { unlockForConversion, unlockForConversionWithRecovery } from '@/core/security/vault';

export type VaultStatus = 'loading' | 'welcome' | 'convert' | 'locked' | 'unlocked';

interface VaultContextValue {
  status: VaultStatus;
  pinEnabled: boolean;
  /** Re-reads whether a PIN is set (after enabling/disabling in Settings). */
  refreshPin: () => Promise<void>;
  unlock: (pin: string) => Promise<void>;
  lock: () => void;
  startFresh: () => Promise<void>;
  convert: (secret: { pin?: string; recoveryCode?: string }, keepPinAsLock: boolean, onProgress?: (done: number, total: number) => void) => Promise<void>;
}

const VaultContext = createContext<VaultContextValue | null>(null);

async function initialStatus(): Promise<{ status: VaultStatus; pinEnabled: boolean }> {
  if (await needsConversion()) return { status: 'convert', pinEnabled: false };
  const pinEnabled = await isPinEnabled();
  if (!(await isPlainFormat())) {
    // Never set up yet. A database that already holds data (e.g. restored) is simply marked plain.
    const hasData = (await db.customers.count()) > 0 || (await db.vehicleModels.count()) > 0;
    if (!hasData) return { status: 'welcome', pinEnabled };
    await markPlain();
  }
  return { status: pinEnabled ? 'locked' : 'unlocked', pinEnabled };
}

export function VaultProvider({ children, autoLockMinutes }: { children: ReactNode; autoLockMinutes: number }) {
  const [status, setStatus] = useState<VaultStatus>('loading');
  const [pinEnabled, setPinEnabled] = useState(false);

  useEffect(() => {
    initialStatus().then(
      (r) => { setStatus(r.status); setPinEnabled(r.pinEnabled); },
      () => setStatus('unlocked'),
    );
  }, []);

  const refreshPin = useCallback(async () => setPinEnabled(await isPinEnabled()), []);
  const lock = useCallback(() => setStatus((s) => (s === 'unlocked' && pinEnabled ? 'locked' : s)), [pinEnabled]);

  const unlock = useCallback(async (pin: string) => {
    await verifyPin(pin);
    setStatus('unlocked');
  }, []);

  const startFresh = useCallback(async () => {
    await markPlain();
    setStatus('unlocked');
  }, []);

  const convert = useCallback<VaultContextValue['convert']>(async (secret, keepPinAsLock, onProgress) => {
    const key = secret.pin ? await unlockForConversion(secret.pin) : await unlockForConversionWithRecovery(secret.recoveryCode ?? '');
    await convertDatabaseToPlain(key, db, onProgress);
    if (keepPinAsLock && secret.pin) await setPin(secret.pin);
    setPinEnabled(await isPinEnabled());
    setStatus('unlocked');
  }, []);

  // Auto-lock only applies when the optional PIN is on.
  useEffect(() => {
    if (status !== 'unlocked' || !pinEnabled) return;
    const limit = autoLockMinutes * 60_000;
    let last = Date.now();
    let hiddenAt: number | null = null;
    const bump = () => { last = Date.now(); };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (hiddenAt !== null) {
        if (Date.now() - hiddenAt >= limit) lock();
        hiddenAt = null;
        bump();
      }
    };
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const;
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    document.addEventListener('visibilitychange', onVisibility);
    const timer = setInterval(() => { if (Date.now() - last >= limit) lock(); }, 5_000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, bump));
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(timer);
    };
  }, [status, pinEnabled, autoLockMinutes, lock]);

  const value = useMemo<VaultContextValue>(
    () => ({ status, pinEnabled, refreshPin, unlock, lock, startFresh, convert }),
    [status, pinEnabled, refreshPin, unlock, lock, startFresh, convert],
  );
  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}

export function useVault(): VaultContextValue {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error('useVault must be used inside VaultProvider');
  return ctx;
}
