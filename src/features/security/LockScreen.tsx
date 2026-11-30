import { Copy, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { LockedOutError, PIN_LENGTH, WrongSecretError, getLockout } from '@/core/security/vault';
import { Button, cn } from '@/components/ui';
import { LogoMark } from '@/components/Logo';
import { PinField } from './PinField';
import { useVault } from './VaultProvider';
import { RestoreDialog } from '@/features/backup/RestoreDialog';
import { SetupFromDriveDialog } from '@/features/sync/SetupFromDriveDialog';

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

function describeError(e: unknown): string {
  if (e instanceof WrongSecretError) {
    return e.remainingBeforeLockout > 0
      ? `Tidak betul. ${e.remainingBeforeLockout} cubaan lagi sebelum dikunci sementara.`
      : 'Tidak betul. Akses dikunci sementara.';
  }
  if (e instanceof LockedOutError) return 'Terlalu banyak cubaan. Sila tunggu.';
  return e instanceof Error ? e.message : 'Ralat tidak dijangka';
}

function useLockoutCountdown(trigger: number) {
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    getLockout().then(
      (s) => {
        setNow(Date.now());
        setUntil(s.lockedUntil);
      },
      () => undefined,
    );
  }, [trigger]);
  useEffect(() => {
    if (until <= Date.now()) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [until]);
  return until > now ? Math.ceil((until - now) / 1000) : 0;
}

// ─────────────── Setup ───────────────

export function SetupScreen() {
  const { setup, finishSetup } = useVault();
  const [step, setStep] = useState<'pin' | 'confirm' | 'recovery'>('pin');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [ack, setAck] = useState(false);
  const [copied, setCopied] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [fromDrive, setFromDrive] = useState(false);

  const doConfirm = async (v: string) => {
    if (v !== pin) {
      setError('PIN tidak sepadan. Sila cuba semula.');
      setConfirmPin('');
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      setCode(await setup(pin));
      setStep('recovery');
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(false);
    }
  };

  if (step === 'recovery') {
    return (
      <Shell title="Simpan Kod Pemulihan" subtitle="Kod ini satu-satunya cara untuk membuka data jika anda lupa PIN. Ia hanya dipaparkan sekali.">
        <div className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/15">
          <p data-testid="recovery-code" className="text-center font-mono text-[15px] leading-7 tracking-wider break-words select-all">{code}</p>
          <Button
            variant="secondary"
            size="sm"
            block
            className="mt-3"
            icon={<Copy className="size-4" />}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(code);
                setCopied(true);
              } catch {
                setCopied(false);
              }
            }}
          >
            {copied ? 'Disalin' : 'Salin kod'}
          </Button>
        </div>
        <label className="mt-5 flex items-start gap-3 text-sm text-white/80">
          <input type="checkbox" className="mt-0.5 size-5 accent-brand-600" checked={ack} onChange={(e) => setAck(e.target.checked)} />
          Saya telah menyimpan kod ini di tempat selamat (bukan dalam telefon ini sahaja).
        </label>
        <Button className="mt-6" size="lg" block disabled={!ack} onClick={finishSetup}>Mula guna MitsuSA</Button>
      </Shell>
    );
  }

  return (
    <Shell
      title={step === 'pin' ? 'Selamat datang ke MitsuSA' : 'Sahkan PIN'}
      subtitle={step === 'pin' ? `Cipta PIN ${PIN_LENGTH} digit. Data pelanggan akan dienkrip dengan PIN ini.` : 'Masukkan PIN sekali lagi.'}
    >
      <div className="space-y-6">
        {step === 'pin' ? (
          <PinField key="p1" label="PIN baharu" value={pin} onChange={(v) => { setPin(v); setError(undefined); }} onComplete={() => setStep('confirm')} autoFocus />
        ) : (
          <PinField key="p2" label="Sahkan PIN" value={confirmPin} onChange={(v) => { setConfirmPin(v); setError(undefined); }} onComplete={doConfirm} disabled={busy} invalid={!!error} autoFocus />
        )}
        <p className={cn('min-h-5 text-center text-sm', error ? 'text-brand-100' : 'text-white/50')} role={error ? 'alert' : undefined}>
          {busy ? 'Menyediakan enkripsi…' : error ?? (step === 'pin' ? 'Elakkan PIN mudah seperti 123456.' : '')}
        </p>
        {step === 'confirm' && (
          <Button variant="ghost" block className="text-white hover:bg-white/10" onClick={() => { setStep('pin'); setPin(''); setConfirmPin(''); setError(undefined); }}>
            Tukar PIN
          </Button>
        )}
        <div className="flex items-start gap-2 rounded-xl bg-white/5 p-3 text-xs text-white/60">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-400" />
          Semua data disimpan dalam peranti ini sahaja dan dienkrip (AES-256). Tiada data dihantar ke pelayan.
        </div>
        {step === 'pin' && (
          <div className="space-y-1">
            <Button variant="ghost" block className="text-white/80 hover:bg-white/10" onClick={() => setFromDrive(true)}>
              Peranti ke-2/3? Sediakan dari Google Drive
            </Button>
            <Button variant="ghost" block className="text-white/80 hover:bg-white/10" onClick={() => setRestoring(true)}>
              Telefon baharu? Pulihkan daripada backup
            </Button>
          </div>
        )}
      </div>
      <RestoreDialog open={restoring} onClose={() => setRestoring(false)} />
      <SetupFromDriveDialog open={fromDrive} onClose={() => setFromDrive(false)} />
    </Shell>
  );
}

// ─────────────── Unlock & recovery ───────────────

export function UnlockScreen() {
  const { unlock, recover } = useVault();
  const [mode, setMode] = useState<'pin' | 'recover'>('pin');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const wait = useLockoutCountdown(attempt);
  const pinRef = useRef<HTMLInputElement>(null);

  const [code, setCode] = useState('');
  const [newPin, setNewPin] = useState('');
  const [newPin2, setNewPin2] = useState('');

  const tryUnlock = async (v: string) => {
    setBusy(true);
    setError(undefined);
    try {
      await unlock(v);
    } catch (e) {
      setError(describeError(e));
      setPin('');
      setAttempt((n) => n + 1);
      setTimeout(() => pinRef.current?.focus(), 0);
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'recover') {
    const mismatch = newPin2.length === PIN_LENGTH && newPin !== newPin2;
    return (
      <Shell title="Pulihkan Akses" subtitle="Masukkan kod pemulihan dan cipta PIN baharu.">
        <form
          className="space-y-5"
          onSubmit={async (e) => {
            e.preventDefault();
            if (newPin !== newPin2) return;
            setBusy(true);
            setError(undefined);
            try {
              await recover(code, newPin);
            } catch (err) {
              setError(err instanceof WrongSecretError ? 'Kod pemulihan tidak betul.' : describeError(err));
              setAttempt((n) => n + 1);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="block space-y-1.5">
            <span className="text-sm text-white/80">Kod pemulihan</span>
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              rows={2}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              className="block w-full rounded-xl bg-white/10 px-3 py-2.5 font-mono text-sm tracking-wider text-white ring-1 ring-white/20 placeholder:text-white/30 focus:ring-2 focus:ring-white/60 focus:outline-none"
              placeholder="XXXX-XXXX-XXXX-…"
            />
          </label>
          <div className="space-y-3">
            <p className="text-center text-sm text-white/80">PIN baharu</p>
            <PinField label="PIN baharu" value={newPin} onChange={setNewPin} />
            <p className="text-center text-sm text-white/80">Sahkan PIN baharu</p>
            <PinField label="Sahkan PIN baharu" value={newPin2} onChange={setNewPin2} invalid={mismatch} />
          </div>
          <p className="min-h-5 text-center text-sm text-brand-100" role="alert">
            {wait > 0 ? `Cuba lagi dalam ${wait} saat` : mismatch ? 'PIN tidak sepadan.' : error}
          </p>
          <Button type="submit" size="lg" block loading={busy} disabled={wait > 0 || !code.trim() || newPin.length !== PIN_LENGTH || newPin !== newPin2}>
            Pulihkan & buka
          </Button>
          <Button variant="ghost" block className="text-white hover:bg-white/10" onClick={() => { setMode('pin'); setError(undefined); }}>
            Kembali ke PIN
          </Button>
        </form>
      </Shell>
    );
  }

  return (
    <Shell title="MitsuSA dikunci" subtitle="Masukkan PIN untuk meneruskan.">
      <div className="space-y-6">
        <PinField ref={pinRef} label="PIN" value={pin} onChange={(v) => { setPin(v); setError(undefined); }} onComplete={tryUnlock} disabled={busy || wait > 0} invalid={!!error} autoFocus />
        <p className="min-h-5 text-center text-sm text-brand-100" role="alert">
          {busy ? <span className="text-white/60">Membuka…</span> : wait > 0 ? `Cuba lagi dalam ${wait} saat` : error}
        </p>
        <div className="flex justify-center gap-2 text-white/50">
          <Lock className="size-4" />
          <span className="text-xs">Data dienkrip pada peranti ini</span>
        </div>
        <Button variant="ghost" block className="text-white/80 hover:bg-white/10" icon={<KeyRound className="size-4" />} onClick={() => { setMode('recover'); setError(undefined); }}>
          Lupa PIN?
        </Button>
      </div>
    </Shell>
  );
}
