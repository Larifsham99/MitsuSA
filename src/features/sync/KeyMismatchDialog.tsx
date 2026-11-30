import { AlertTriangle, CloudDownload, CloudUpload, DatabaseBackup } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { DB_NAME } from '@/core/db/db';
import { DriveTransport } from '@/core/sync/driveTransport';
import { SYNC_ENABLED_KEY, replaceRemoteWithLocal, setupFromSync } from '@/core/sync/engine';
import { getAccessToken } from '@/core/sync/googleAuth';
import { Button, Card, Dialog, TextAreaField, cn, useConfirm, useToast } from '@/components/ui';
import { useBackupAction } from '@/features/backup/BackupCard';

type Choice = 'drive' | 'device';

/**
 * Shown when Google Drive holds old-format (encrypted) MitsuSA data that this device can't read —
 * e.g. another device was set up separately before the update. Two safe outcomes, each behind a typed confirmation.
 */
export function KeyMismatchDialog({ open, onClose, clientId, onResolved }: { open: boolean; onClose: () => void; clientId: string; onResolved: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const backup = useBackupAction();
  const [choice, setChoice] = useState<Choice>('drive');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [doneDevice, setDoneDevice] = useState(false);
  useEffect(() => { if (open) { setChoice('drive'); setCode(''); setError(undefined); setDoneDevice(false); } }, [open]);
  const transport = () => new DriveTransport(() => getAccessToken(clientId, false));

  const useDrive = async (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return setError('Masukkan kod pemulihan peranti pertama');
    if (!(await confirm({
      title: 'Ganti data peranti ini?', tone: 'danger', confirmLabel: 'Ganti', requireText: 'GANTI',
      message: 'Semua data dalam peranti ini akan digantikan dengan data dari Google Drive. Pastikan anda sudah buat backup jika data peranti ini masih diperlukan.',
    }))) return;
    setBusy(true);
    setError(undefined);
    try {
      await getAccessToken(clientId, true);
      await setupFromSync(transport(), { recoveryCode: code }, DB_NAME, [{ key: SYNC_ENABLED_KEY, value: true }]);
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
      await replaceRemoteWithLocal(transport());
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
            <b> "Ambil data dari Google Drive"</b>.
          </p>
          <Button onClick={onClose}>Tutup</Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <p>Google Drive mengandungi data MitsuSA <b>format lama</b> daripada peranti lain yang disediakan secara berasingan. Pilih data mana yang hendak digunakan. Tiada apa-apa dipadam sehingga anda sahkan.</p>
          </div>
          <Card className="flex items-center gap-3 p-3 text-sm">
            <DatabaseBackup className="size-5 shrink-0 text-navy-700" />
            <p className="flex-1 text-slate-600">Disyorkan: backup data peranti ini dahulu.</p>
            <Button size="sm" variant="secondary" loading={backup.busy} onClick={backup.run}>Backup</Button>
          </Card>
          <div role="radiogroup" aria-label="Pilih data" className="space-y-2">
            {option('drive', CloudDownload, 'Guna data dari Google Drive', 'Data peranti ini digantikan dengan data peranti pertama. Perlukan kod pemulihan lama peranti pertama.')}
            {option('device', CloudUpload, 'Guna data peranti ini', 'Data di Google Drive digantikan dengan data peranti ini. Peranti lain perlu disediakan semula.')}
          </div>
          {choice === 'drive' ? (
            <form onSubmit={useDrive} className="space-y-3" noValidate>
              <TextAreaField label="Kod pemulihan peranti pertama" rows={2} value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX-…" autoComplete="off" spellCheck={false} />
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
