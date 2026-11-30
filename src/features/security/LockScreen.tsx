import { CloudDownload, DatabaseBackup, KeyRound, Lock, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PIN_LENGTH, PinLockedOutError, WrongPinError, getPinLockout } from '@/core/security/pinLock';
import { LockedOutError, WrongSecretError } from '@/core/security/vault';
import { Button, cn, useConfirm } from '@/components/ui';
import { LogoMark } from '@/components/Logo';
import { RestoreDialog } from '@/features/backup/RestoreDialog';
import { useSettings } from '@/features/settings/useSettings';
import { SetupFromDriveDialog } from '@/features/sync/SetupFromDriveDialog';
import { db } from '@/core/db/db';
import { PinField } from './PinField';
import { useVault } from './VaultProvider';
import { canResetPinWithGoogle, resetPinWithGoogle } from './forgotPin';
import { CREDIT } from '@/core/brand';

function Shell({ children, title, subtitle }: { children: ReactNode; title: string; subtitle?: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-gradient-to-b from-navy-900 to-navy-950 px-6 py-10 text-white pt-safe">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <LogoMark className="mb-4 size-14 rounded-2xl ring-1 ring-white/10" />
          <h1 className="text-xl font-bold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-white/65">{subtitle}</p>}
        </div>
        {children}
      </div>
    </div>
  );
}

const ghost = 'text-white/85 hover:bg-white/10';

function pinError(e: unknown): string {
  if (e instanceof WrongPinError) return e.remaining > 0 ? `PIN tidak betul. ${e.remaining} cubaan lagi sebelum dikunci sementara.` : 'PIN tidak betul. Akses dikunci sementara.';
  if (e instanceof WrongSecretError) return e.remainingBeforeLockout > 0 ? `Tidak betul. ${e.remainingBeforeLockout} cubaan lagi sebelum dikunci sementara.` : 'Tidak betul. Akses dikunci sementara.';
  if (e instanceof PinLockedOutError || e instanceof LockedOutError) return 'Terlalu banyak cubaan. Sila tunggu.';
  return e instanceof Error ? e.message : 'Ralat tidak dijangka';
}

function useCountdown(trigger: number) {
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { getPinLockout().then((s) => { setNow(Date.now()); setUntil(s.until); }, () => undefined); }, [trigger]);
  useEffect(() => {
    if (until <= Date.now()) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [until]);
  return until > now ? Math.ceil((until - now) / 1000) : 0;
}

// ─────────────── First run ───────────────

export function WelcomeScreen() {
  const { startFresh } = useVault();
  const [fromDrive, setFromDrive] = useState(false);
  const [restoring, setRestoring] = useState(false);
  return (
    <Shell title="Selamat datang ke MitsuSA" subtitle="Pembantu jualan peribadi anda. Semua data disimpan dalam peranti ini.">
      <div className="space-y-2">
        <Button size="lg" block icon={<Sparkles className="size-4" />} onClick={startFresh}>Mula guna MitsuSA</Button>
        <Button variant="ghost" block className={ghost} icon={<CloudDownload className="size-4" />} onClick={() => setFromDrive(true)}>
          Peranti ke-2/3? Ambil data dari Google Drive
        </Button>
        <Button variant="ghost" block className={ghost} icon={<DatabaseBackup className="size-4" />} onClick={() => setRestoring(true)}>
          Pulihkan daripada fail backup
        </Button>
      </div>
      <p className="mt-6 text-center text-xs text-white/50" data-testid="credit">{CREDIT}</p>
      <SetupFromDriveDialog open={fromDrive} onClose={() => setFromDrive(false)} />
      <RestoreDialog open={restoring} onClose={() => setRestoring(false)} />
    </Shell>
  );
}

// ─────────────── One-time conversion of old encrypted data ───────────────

export function ConvertScreen() {
  const { convert } = useVault();
  const [mode, setMode] = useState<'pin' | 'recover'>('pin');
  const [pin, setPinValue] = useState('');
  const [code, setCode] = useState('');
  const [keepPin, setKeepPin] = useState(false);
  const [error, setError] = useState<string>();
  const [progress, setProgress] = useState<{ done: number; total: number }>();
  const pinRef = useRef<HTMLInputElement>(null);
  const busy = !!progress;

  const run = async (secret: { pin?: string; recoveryCode?: string }) => {
    setError(undefined);
    setProgress({ done: 0, total: 0 });
    try {
      await convert(secret, keepPin, (done, total) => setProgress({ done, total }));
    } catch (e) {
      setProgress(undefined);
      setError(pinError(e));
      setPinValue('');
      setTimeout(() => pinRef.current?.focus(), 0);
    }
  };

  return (
    <Shell title="Kemas kini MitsuSA" subtitle="MitsuSA kini lebih mudah: tiada lagi PIN wajib dan kod pemulihan. Masukkan PIN anda kali terakhir untuk menukar data anda.">
      {busy ? (
        <div className="space-y-3 text-center" role="status">
          <p className="text-sm text-white/80">Menukar data… jangan tutup app.</p>
          <div className="h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 5}%` }} />
          </div>
          <p className="text-xs text-white/60">{progress.done} / {progress.total || '…'}</p>
        </div>
      ) : mode === 'pin' ? (
        <div className="space-y-6">
          <PinField ref={pinRef} label="PIN" value={pin} onChange={(v) => { setPinValue(v); setError(undefined); }} onComplete={(v) => run({ pin: v })} invalid={!!error} autoFocus />
          <p className="min-h-5 text-center text-sm text-brand-100" role="alert">{error}</p>
          <label className="flex items-start gap-3 text-sm text-white/80">
            <input type="checkbox" className="mt-0.5 size-5 accent-brand-600" checked={keepPin} onChange={(e) => setKeepPin(e.target.checked)} />
            Kekalkan PIN ini sebagai kunci skrin (pilihan – boleh ubah di Tetapan)
          </label>
          <Button variant="ghost" block className={ghost} icon={<KeyRound className="size-4" />} onClick={() => { setMode('recover'); setError(undefined); }}>Lupa PIN? Guna kod pemulihan</Button>
        </div>
      ) : (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (code.trim()) void run({ recoveryCode: code }); }}>
          <label className="block space-y-1.5">
            <span className="text-sm text-white/80">Kod pemulihan</span>
            <textarea value={code} onChange={(e) => setCode(e.target.value)} rows={2} autoComplete="off" spellCheck={false} aria-label="Kod pemulihan"
              className="block w-full rounded-xl bg-white/10 px-3 py-2.5 font-mono text-sm tracking-wider text-white ring-1 ring-white/20 placeholder:text-white/30 focus:ring-2 focus:ring-white/60 focus:outline-none" placeholder="XXXX-XXXX-XXXX-…" />
          </label>
          <p className="min-h-5 text-center text-sm text-brand-100" role="alert">{error}</p>
          <Button type="submit" size="lg" block disabled={!code.trim()}>Tukar data</Button>
          <Button variant="ghost" block className={ghost} onClick={() => { setMode('pin'); setError(undefined); }}>Kembali ke PIN</Button>
        </form>
      )}
    </Shell>
  );
}

// ─────────────── Optional PIN lock ───────────────

export function UnlockScreen() {
  const { unlock } = useVault();
  const settings = useSettings();
  const confirm = useConfirm();
  const [pin, setPinValue] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [canGoogle, setCanGoogle] = useState(false);
  const wait = useCountdown(attempt);
  const pinRef = useRef<HTMLInputElement>(null);
  useEffect(() => { canResetPinWithGoogle().then(setCanGoogle, () => undefined); }, []);

  const tryUnlock = async (v: string) => {
    setBusy(true);
    setError(undefined);
    try {
      await unlock(v);
    } catch (e) {
      setError(pinError(e));
      setPinValue('');
      setAttempt((n) => n + 1);
      setTimeout(() => pinRef.current?.focus(), 0);
    } finally {
      setBusy(false);
    }
  };

  const forgot = async () => {
    setError(undefined);
    if (canGoogle) {
      try {
        await resetPinWithGoogle(settings.sync.clientId);
        window.location.reload();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Gagal');
      }
      return;
    }
    if (await confirm({
      title: 'Padam data peranti ini?', tone: 'danger', confirmLabel: 'Padam & mula semula', requireText: 'PADAM',
      message: 'Peranti ini tidak disambung ke Google Drive, jadi PIN tidak boleh diset semula. Anda boleh padam data peranti ini dan pulihkan daripada fail backup.',
    })) {
      db.close();
      await indexedDB.deleteDatabase('mitsusa');
      window.location.reload();
    }
  };

  return (
    <Shell title="MitsuSA dikunci" subtitle="Masukkan PIN untuk meneruskan.">
      <div className="space-y-6">
        <PinField ref={pinRef} label="PIN" value={pin} onChange={(v) => { setPinValue(v); setError(undefined); }} onComplete={tryUnlock} disabled={busy || wait > 0} invalid={!!error} autoFocus />
        <p className={cn('min-h-5 text-center text-sm', busy ? 'text-white/60' : 'text-brand-100')} role="alert">
          {busy ? 'Membuka…' : wait > 0 ? `Cuba lagi dalam ${wait} saat` : error}
        </p>
        <div className="flex justify-center gap-2 text-white/50"><Lock className="size-4" /><span className="text-xs">Kunci skrin pilihan – boleh dimatikan di Tetapan</span></div>
        <Button variant="ghost" block className={ghost} icon={<KeyRound className="size-4" />} onClick={forgot}>
          {canGoogle ? 'Lupa PIN? Sahkan dengan Google' : 'Lupa PIN?'}
        </Button>
      </div>
    </Shell>
  );
}

export { PIN_LENGTH };
