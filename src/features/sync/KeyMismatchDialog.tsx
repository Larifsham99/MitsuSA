import { AlertTriangle, CloudDownload, CloudUpload, DatabaseBackup } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { DB_NAME } from '@/core/db/db';
import { DriveTransport } from '@/core/sync/driveTransport';
import { SYNC_ENABLED_KEY, replaceRemoteWithLocal, setupFromSync } from '@/core/sync/engine';
import { getAccessToken } from '@/core/sync/googleAuth';
import { PIN_LENGTH, isValidPin } from '@/core/security/vault';
import { Button, Card, Dialog, TextAreaField, TextField, cn, useConfirm, useToast } from '@/components/ui';
import { useBackupAction } from '@/features/backup/BackupCard';
import { useKey } from '@/features/security/VaultProvider';

type Choice = 'drive' | 'device';

/**
 * Shown when Google Drive holds MitsuSA data encrypted with a different key (another device was set up on its own).
 * Guides the user to one of two safe outcomes, each behind a typed confirmation.
 */
export function KeyMismatchDialog({ open, onClose, clientId, onResolved }: { open: boolean; onClose: () => void; clientId: string; onResolved: () => void }) {
  const key = useKey();
  const toast = useToast();
  const confirm = useConfirm();
  const backup = useBackupAction();
  const [choice, setChoice] = useState<Choice>('drive');
  const [code, setCode] = useState('');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [doneDevice, setDoneDevice] = useState(false);
  useEffect(() => { if (open) { setChoice('drive'); setCode(''); setPin(''); setPin2(''); setError(undefined); setDoneDevice(false); } }, [open]);
  const digits = (s: string) => s.replace(/\D/g, '').slice(0, PIN_LENGTH);
  const transport = () => new DriveTransport(() => getAccessToken(clientId, false));

  const useDrive = async (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return setError('Masukkan kod pemulihan peranti pertama');
    if (!isValidPin(pin)) return setError(`PIN baharu mesti ${PIN_LENGTH} digit`);
    if (pin !== pin2) return setError('PIN baharu tidak sepadan');
    if (!(await confirm({
      title: 'Ganti data peranti ini?', tone: 'danger', confirmLabel: 'Ganti', requireText: 'GANTI',
      message: 'Semua data dalam peranti ini akan digantikan dengan data dari Google Drive. Pastikan anda sudah buat backup jika data peranti ini masih diperlukan.',
    }))) return;
    setBusy(true);
    setError(undefined);
    try {
      await getAccessToken(clientId, true);
      await setupFromSync(transport(), code, pin, DB_NAME, [{ key: SYNC_ENABLED_KEY, value: true }]);
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal');
      setBusy(false);
    }
  };

  const useDevice = async () => {
    if (!(await confirm({
      title: 'Ganti data di Google Drive?', tone: 'danger', confirmLabel: 'Ganti data Drive', requireText: 'GANTI DRIVE',
      message: 'Data MitsuSA di Google Drive (dari peranti lain) akan DIPADAM dan diganti dengan data peranti ini. Data dalam peranti ini tidak berubah. Peranti lain perlu disediakan semula dari Google Drive.',
    }))) return;
    setBusy(true);
    setError(undefined);
    try {
      await getAccessToken(clientId, true);
      await replaceRemoteWithLocal(key, transport());
      setDoneDevice(true);
      onResolved();
      toast.success('Data peranti ini kini menjadi data utama di Google Drive');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal');
    } finally {
      setBusy(false);
    }
  };

  const option = (c: Choice, Icon: typeof CloudDownload, title: string, desc: string) => (
    <button type="button" role="radio" aria-checked={choice === c} onClick={() => { setChoice(c); setError(undefined); }}
      className={cn('flex w-full items-start gap-3 rounded-xl p-3 text-left ring-1', choice === c ? 'bg-navy-50 ring-2 ring-navy-700' : 'ring-slate-200 hover:bg-slate-50')}>
      <Icon className="mt-0.5 size-5 shrink-0 text-navy-700" />
      <span><b className="block text-sm text-navy-900">{title}</b><span className="text-xs text-slate-600">{desc}</span></span>
    </button>
  );

  return (
    <Dialog open={open} onClose={onClose} dismissable={!busy} size="lg" title="Data Google Drive dari peranti lain">
      {doneDevice ? (
        <div className="space-y-3 text-sm" data-testid="mismatch-done">
          <p className="font-semibold text-emerald-700">Selesai. Google Drive kini memegang data peranti ini.</p>
          <p className="text-slate-600">
            Pada peranti lain: <b>Tetapan → Zon bahaya → Padam semua data</b>, kemudian di skrin pertama pilih
            <b> "Peranti ke-2/3? Sediakan dari Google Drive"</b> dan masukkan <b>kod pemulihan peranti INI</b>.
          </p>
          <Button onClick={onClose}>Tutup</Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <p>Peranti ini dan Google Drive mempunyai data MitsuSA yang <b>berasingan</b> (peranti ini disediakan dengan PIN baharu, bukan dari Google Drive). Pilih data mana yang hendak digunakan. Tiada apa-apa dipadam sehingga anda sahkan.</p>
          </div>
          <Card className="flex items-center gap-3 p-3 text-sm">
            <DatabaseBackup className="size-5 shrink-0 text-navy-700" />
            <p className="flex-1 text-slate-600">Disyorkan: backup data peranti ini dahulu.</p>
            <Button size="sm" variant="secondary" loading={backup.busy} onClick={backup.run}>Backup</Button>
          </Card>
          <div role="radiogroup" aria-label="Pilih data" className="space-y-2">
            {option('drive', CloudDownload, 'Guna data dari Google Drive', 'Data peranti ini digantikan dengan data peranti pertama. Perlukan kod pemulihan peranti pertama.')}
            {option('device', CloudUpload, 'Guna data peranti ini', 'Data di Google Drive digantikan dengan data peranti ini. Peranti lain perlu disediakan semula.')}
          </div>

          {choice === 'drive' ? (
            <form onSubmit={useDrive} className="space-y-3" noValidate>
              <TextAreaField label="Kod pemulihan peranti pertama" rows={2} value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX-…" autoComplete="off" spellCheck={false} />
              <div className="grid grid-cols-2 gap-3">
                <TextField label="PIN baharu" type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(digits(e.target.value))} />
                <TextField label="Sahkan PIN baharu" type="password" inputMode="numeric" autoComplete="off" value={pin2} onChange={(e) => setPin2(digits(e.target.value))} />
              </div>
              {error && <p className="text-sm font-medium text-brand-700" role="alert">{error}</p>}
              <Button type="submit" block loading={busy}>Ganti data peranti ini</Button>
            </form>
          ) : (
            <div className="space-y-3">
              {error && <p className="text-sm font-medium text-brand-700" role="alert">{error}</p>}
              <Button block variant="navy" loading={busy} onClick={useDevice}>Ganti data di Google Drive</Button>
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}
