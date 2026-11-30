import { useEffect, useState, type FormEvent } from 'react';
import { DriveTransport } from '@/core/sync/driveTransport';
import { SYNC_ENABLED_KEY, setupFromSync } from '@/core/sync/engine';
import { getAccessToken, hasValidToken } from '@/core/sync/googleAuth';
import { DB_NAME } from '@/core/db/db';
import { PIN_LENGTH, isValidPin } from '@/core/security/vault';
import { Button, Dialog, TextAreaField, TextField } from '@/components/ui';
import { DEFAULT_SETTINGS } from '@/features/settings/settingsRepo';

/** New device: sign in to Google, enter the recovery code and a new PIN → all data is pulled from Drive. */
export function SetupFromDriveDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [clientId, setClientId] = useState(DEFAULT_SETTINGS.sync.clientId);
  const [signedIn, setSignedIn] = useState(false);
  const [code, setCode] = useState('');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setSignedIn(hasValidToken()); setError(undefined); setCode(''); setPin(''); setPin2(''); } }, [open]);
  const digits = (s: string) => s.replace(/\D/g, '').slice(0, PIN_LENGTH);

  const signIn = async () => {
    setError(undefined);
    try { await getAccessToken(clientId, true); setSignedIn(true); } catch (e) { setError(e instanceof Error ? e.message : 'Log masuk gagal'); }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!signedIn) return setError('Log masuk Google dahulu');
    if (!code.trim()) return setError('Masukkan kod pemulihan');
    if (!isValidPin(pin)) return setError(`PIN baharu mesti ${PIN_LENGTH} digit`);
    if (pin !== pin2) return setError('PIN baharu tidak sepadan');
    setBusy(true);
    setError(undefined);
    try {
      await setupFromSync(new DriveTransport(() => getAccessToken(clientId, false)), code, pin, DB_NAME, [{ key: SYNC_ENABLED_KEY, value: true }]);
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Persediaan gagal');
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} dismissable={!busy} title="Sediakan dari Google Drive"
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Batal</Button><Button type="submit" form="drive-setup" loading={busy} disabled={!signedIn}>Sediakan peranti ini</Button></>}>
      <form id="drive-setup" onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-sm text-slate-600">Untuk peranti ke-2 atau ke-3. Semua data akan diambil daripada Google Drive yang disambungkan pada peranti pertama.</p>
        <TextField label="Google Client ID" value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder="xxxxxxxx.apps.googleusercontent.com" autoComplete="off" spellCheck={false}
          hint="Sama seperti di Tetapan → Sync pada peranti pertama" />
        <Button variant={signedIn ? 'secondary' : 'navy'} block onClick={signIn} disabled={!clientId.trim() || signedIn}>
          {signedIn ? '✓ Log masuk Google berjaya' : 'Log masuk Google'}
        </Button>
        <TextAreaField label="Kod pemulihan" rows={2} value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX-…" autoComplete="off" spellCheck={false} />
        <div className="grid grid-cols-2 gap-3">
          <TextField label="PIN baharu" type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(digits(e.target.value))} />
          <TextField label="Sahkan PIN baharu" type="password" inputMode="numeric" autoComplete="off" value={pin2} onChange={(e) => setPin2(digits(e.target.value))} />
        </div>
        {error && <p className="text-sm font-medium text-brand-700" role="alert">{error}</p>}
      </form>
    </Dialog>
  );
}
