import { useEffect, useState, type FormEvent } from 'react';
import { DriveTransport } from '@/core/sync/driveTransport';
import { SYNC_ENABLED_KEY, remoteNeedsRecoveryCode, setupFromSync } from '@/core/sync/engine';
import { getAccessToken, hasValidToken } from '@/core/sync/googleAuth';
import { DB_NAME } from '@/core/db/db';
import { Button, Dialog, TextAreaField, TextField } from '@/components/ui';
import { DEFAULT_SETTINGS } from '@/features/settings/settingsRepo';

/** Device 2/3: sign in to Google → all data is pulled from Drive. */
export function SetupFromDriveDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [clientId, setClientId] = useState(DEFAULT_SETTINGS.sync.clientId);
  const [signedIn, setSignedIn] = useState(false);
  const [needsCode, setNeedsCode] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setSignedIn(hasValidToken()); setNeedsCode(false); setError(undefined); setCode(''); } }, [open]);
  const transport = () => new DriveTransport(() => getAccessToken(clientId, false));

  const signIn = async () => {
    setError(undefined);
    try {
      await getAccessToken(clientId, true);
      const legacy = await remoteNeedsRecoveryCode(transport());
      if (legacy === null) { setError('Tiada data MitsuSA dalam Google Drive akaun ini. Pastikan anda log masuk dengan Gmail yang sama seperti peranti pertama.'); return; }
      setNeedsCode(legacy);
      setSignedIn(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Log masuk gagal');
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!signedIn) return setError('Log masuk Google dahulu');
    if (needsCode && !code.trim()) return setError('Masukkan kod pemulihan lama peranti pertama');
    setBusy(true);
    setError(undefined);
    try {
      await setupFromSync(transport(), { recoveryCode: code }, DB_NAME, [{ key: SYNC_ENABLED_KEY, value: true }]);
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Persediaan gagal');
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} dismissable={!busy} title="Ambil data dari Google Drive"
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Batal</Button><Button type="submit" form="drive-setup" loading={busy} disabled={!signedIn}>Ambil data</Button></>}>
      <form id="drive-setup" onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-sm text-slate-600">Untuk peranti ke-2 atau ke-3. Log masuk dengan <b>Gmail yang sama</b> seperti peranti pertama – semua data akan dimuat turun.</p>
        <TextField label="Google Client ID" value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder="xxxxxxxx.apps.googleusercontent.com" autoComplete="off" spellCheck={false}
          hint="Sama seperti di Tetapan → Sync pada peranti pertama" />
        <Button variant={signedIn ? 'secondary' : 'navy'} block onClick={signIn} disabled={!clientId.trim() || signedIn}>
          {signedIn ? '✓ Log masuk Google berjaya' : 'Log masuk Google'}
        </Button>
        {needsCode && (
          <TextAreaField label="Kod pemulihan lama" rows={2} value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX-…" autoComplete="off" spellCheck={false}
            hint="Data di Drive masih format lama (sebelum kemas kini). Kod ini diperlukan sekali sahaja." />
        )}
        {error && <p className="text-sm font-medium text-brand-700" role="alert">{error}</p>}
      </form>
    </Dialog>
  );
}
