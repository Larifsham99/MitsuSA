import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as vault from '@/core/security/vault';
import { clearDecryptCache } from '@/core/db/decryptCache';

export type VaultStatus = 'loading' | 'uninitialized' | 'locked' | 'unlocked';

interface VaultContextValue {
  status: VaultStatus;
  key: CryptoKey | null;
  setup: (pin: string) => Promise<string>;
  unlock: (pin: string) => Promise<void>;
  recover: (code: string, newPin: string) => Promise<void>;
  lock: () => void;
  /** Call after recovery-code is acknowledged during setup. */
  finishSetup: () => void;
  pendingKey: boolean;
}

const VaultContext = createContext<VaultContextValue | null>(null);

export function VaultProvider({ children, autoLockMinutes }: { children: ReactNode; autoLockMinutes: number }) {
  const [status, setStatus] = useState<VaultStatus>('loading');
  const [key, setKey] = useState<CryptoKey | null>(null);
  const setupKey = useRef<CryptoKey | null>(null);
  const [pendingKey, setPendingKey] = useState(false);

  useEffect(() => {
    vault.isVaultInitialized().then(
      (init) => setStatus(init ? 'locked' : 'uninitialized'),
      () => setStatus('uninitialized'),
    );
  }, []);

  const lock = useCallback(() => {
    setKey(null);
    clearDecryptCache();
    setStatus((s) => (s === 'unlocked' ? 'locked' : s));
  }, []);

  const setup = useCallback(async (pin: string) => {
    const { key: k, recoveryCode } = await vault.initializeVault(pin);
    setupKey.current = k;
    setPendingKey(true);
    // Ask browser to keep our data (reduces eviction risk). Best-effort.
    navigator.storage?.persist?.().catch(() => undefined);
    return recoveryCode;
  }, []);

  const finishSetup = useCallback(() => {
    if (!setupKey.current) return;
    setKey(setupKey.current);
    setupKey.current = null;
    setPendingKey(false);
    setStatus('unlocked');
  }, []);

  const unlock = useCallback(async (pin: string) => {
    const k = await vault.unlockWithPin(pin);
    setKey(k);
    setStatus('unlocked');
  }, []);

  const recover = useCallback(async (code: string, newPin: string) => {
    const k = await vault.resetPinWithRecovery(code, newPin);
    setKey(k);
    setStatus('unlocked');
  }, []);

  // Auto-lock after inactivity, and when the app has been hidden for the same duration.
  useEffect(() => {
    if (status !== 'unlocked') return;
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
  }, [status, autoLockMinutes, lock]);

  const value = useMemo<VaultContextValue>(
    () => ({ status, key, setup, unlock, recover, lock, finishSetup, pendingKey }),
    [status, key, setup, unlock, recover, lock, finishSetup, pendingKey],
  );

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}

export function useVault(): VaultContextValue {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error('useVault must be used inside VaultProvider');
  return ctx;
}

/** For screens behind the lock: the key is guaranteed. */
export function useKey(): CryptoKey {
  const { key } = useVault();
  if (!key) throw new Error('Data dikunci');
  return key;
}
