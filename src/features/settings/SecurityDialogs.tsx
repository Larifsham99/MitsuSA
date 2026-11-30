import { useEffect, useState, type FormEvent } from 'react';
import { PIN_LENGTH, PinLockedOutError, WrongPinError, isValidPin, removePin, setPin, verifyPin } from '@/core/security/pinLock';
import { Button, Dialog, TextField, useToast } from '@/components/ui';
import { useVault } from '@/features/security/VaultProvider';

export type PinAction = 'enable' | 'change' | 'disable';

function pinError(e: unknown): string {
  if (e instanceof WrongPinError) return 'PIN semasa tidak betul';
  if (e instanceof PinLockedOutError) return 'Terlalu banyak cubaan. Sila tunggu sebentar.';
  return e instanceof Error ? e.message : 'Ralat';
}

const pinProps = { type: 'password', inputMode: 'numeric' as const, maxLength: PIN_LENGTH, autoComplete: 'off' };
const digits = (s: string) => s.replace(/\D/g, '').slice(0, PIN_LENGTH);
const TITLES: Record<PinAction, string> = { enable: 'Hidupkan PIN', change: 'Tukar PIN', disable: 'Matikan PIN' };

/** Optional screen-lock PIN: enable / change / disable. */
export function PinDialog({ action, onClose }: { action: PinAction | undefined; onClose: () => void }) {
  const toast = useToast();
  const { refreshPin } = useVault();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [next2, setNext2] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (action) { setCurrent(''); setNext(''); setNext2(''); setError(undefined); } }, [action]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!action) return;
    if (action !== 'disable') {
      if (!isValidPin(next)) return setError(`PIN mesti ${PIN_LENGTH} digit`);
      if (next !== next2) return setError('PIN tidak sepadan');
    }
    setBusy(true);
    try {
      if (action !== 'enable') await verifyPin(current);
      if (action === 'disable') await removePin(); else await setPin(next);
      await refreshPin();
      toast.success(action === 'enable' ? 'PIN dihidupkan' : action === 'change' ? 'PIN ditukar' : 'PIN dimatikan');
      onClose();
    } catch (err) {
      setError(pinError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!action} onClose={onClose} dismissable={!busy} title={action ? TITLES[action] : ''} size="sm"
      footer={<><Button variant="secondary" onClick={onClose}>Batal</Button><Button type="submit" form="pin-form" loading={busy}>{action ? TITLES[action] : ''}</Button></>}>
      <form id="pin-form" onSubmit={submit} className="space-y-4" noValidate>
        {action === 'enable' && <p className="text-sm text-slate-600">PIN {PIN_LENGTH} digit akan diminta setiap kali app dibuka atau selepas tidak aktif.</p>}
        {action !== 'enable' && <TextField label="PIN semasa" {...pinProps} value={current} onChange={(e) => { setCurrent(digits(e.target.value)); setError(undefined); }} />}
        {action !== 'disable' && (
          <>
            <TextField label="PIN baharu" {...pinProps} value={next} onChange={(e) => { setNext(digits(e.target.value)); setError(undefined); }} />
            <TextField label="Sahkan PIN baharu" {...pinProps} value={next2} onChange={(e) => { setNext2(digits(e.target.value)); setError(undefined); }} />
          </>
        )}
        {error && <p className="text-sm font-medium text-brand-700" role="alert">{error}</p>}
      </form>
    </Dialog>
  );
}
