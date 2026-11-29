import { useEffect, useState, type FormEvent } from 'react';
import { LockedOutError, PIN_LENGTH, WrongSecretError, changePin, isValidPin, regenerateRecoveryCode } from '@/core/security/vault';
import { Button, Dialog, TextField, useToast } from '@/components/ui';

function pinError(e: unknown): string {
  if (e instanceof WrongSecretError) return 'PIN semasa tidak betul';
  if (e instanceof LockedOutError) return 'Terlalu banyak cubaan. Sila tunggu sebentar.';
  return e instanceof Error ? e.message : 'Ralat';
}

const pinProps = { type: 'password', inputMode: 'numeric' as const, maxLength: PIN_LENGTH, autoComplete: 'off' };
const digits = (s: string) => s.replace(/\D/g, '').slice(0, PIN_LENGTH);

export function ChangePinDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const [oldPin, setOld] = useState('');
  const [newPin, setNew] = useState('');
  const [newPin2, setNew2] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (open) { setOld(''); setNew(''); setNew2(''); setError(undefined); } }, [open]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValidPin(newPin)) return setError(`PIN baharu mesti ${PIN_LENGTH} digit`);
    if (newPin !== newPin2) return setError('PIN baharu tidak sepadan');
    if (newPin === oldPin) return setError('PIN baharu sama dengan PIN semasa');
    setBusy(true);
    try {
      await changePin(oldPin, newPin);
      toast.success('PIN ditukar');
      onClose();
    } catch (err) {
      setError(pinError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} dismissable={!busy} title="Tukar PIN" size="sm" footer={<><Button variant="secondary" onClick={onClose}>Batal</Button><Button type="submit" form="pin-form" loading={busy}>Tukar PIN</Button></>}>
      <form id="pin-form" onSubmit={submit} className="space-y-4" noValidate>
        <TextField label="PIN semasa" {...pinProps} value={oldPin} onChange={(e) => setOld(digits(e.target.value))} />
        <TextField label="PIN baharu" {...pinProps} value={newPin} onChange={(e) => setNew(digits(e.target.value))} />
        <TextField label="Sahkan PIN baharu" {...pinProps} value={newPin2} onChange={(e) => setNew2(digits(e.target.value))} error={error} />
      </form>
    </Dialog>
  );
}

export function RecoveryCodeDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [pin, setPin] = useState('');
  const [code, setCode] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (open) { setPin(''); setCode(undefined); setError(undefined); } }, [open]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      setCode(await regenerateRecoveryCode(pin));
    } catch (err) {
      setError(pinError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      dismissable={!busy}
      title="Kod pemulihan baharu"
      size="sm"
      footer={code ? <Button onClick={onClose}>Saya telah simpan</Button> : <><Button variant="secondary" onClick={onClose}>Batal</Button><Button type="submit" form="rec-form" loading={busy}>Jana kod</Button></>}
    >
      {code ? (
        <div className="space-y-3 text-sm text-slate-600">
          <p>Kod lama tidak lagi sah. Simpan kod baharu ini di tempat selamat:</p>
          <p className="rounded-xl bg-navy-50 p-3 text-center font-mono tracking-wider break-words text-navy-900 select-all" data-testid="new-recovery-code">{code}</p>
        </div>
      ) : (
        <form id="rec-form" onSubmit={submit} className="space-y-4" noValidate>
          <p className="text-sm text-slate-600">Kod pemulihan lama akan dibatalkan. Masukkan PIN untuk teruskan.</p>
          <TextField label="PIN" {...pinProps} value={pin} onChange={(e) => { setPin(digits(e.target.value)); setError(undefined); }} error={error} />
        </form>
      )}
    </Dialog>
  );
}
