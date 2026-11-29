import { useEffect, useState, type FormEvent } from 'react';
import { readBackupHeader, restoreBackup, WrongRecoveryCodeError, type BackupHeader } from '@/core/backup/backup';
import { formatDateTime } from '@/core/format';
import { PIN_LENGTH, isValidPin } from '@/core/security/vault';
import { Button, Dialog, TextAreaField, TextField, useConfirm } from '@/components/ui';
import { formatBytes } from '@/features/documents/image';

/** Restore from a .mitsusa file. Works both before setup (new phone) and from Settings (replaces data). */
export function RestoreDialog({ open, onClose, replacing = false }: { open: boolean; onClose: () => void; replacing?: boolean }) {
  const confirm = useConfirm();
  const [file, setFile] = useState<File>();
  const [header, setHeader] = useState<BackupHeader>();
  const [code, setCode] = useState('');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (open) { setFile(undefined); setHeader(undefined); setCode(''); setPin(''); setPin2(''); setError(undefined); } }, [open]);

  const pick = async (f: File | undefined) => {
    setFile(f);
    setHeader(undefined);
    setError(undefined);
    if (!f) return;
    try { setHeader((await readBackupHeader(f)).header); } catch (e) { setError(e instanceof Error ? e.message : 'Fail tidak sah'); }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file || !header) return setError('Pilih fail backup');
    if (!code.trim()) return setError('Masukkan kod pemulihan');
    if (!isValidPin(pin)) return setError(`PIN baharu mesti ${PIN_LENGTH} digit`);
    if (pin !== pin2) return setError('PIN baharu tidak sepadan');
    if (replacing && !(await confirm({
      title: 'Ganti semua data?', tone: 'danger', confirmLabel: 'Pulihkan', requireText: 'PULIH',
      message: 'Semua data dalam peranti ini akan DIGANTIKAN dengan isi backup. Data yang tiada dalam backup akan hilang.',
    }))) return;
    setBusy(true);
    setError(undefined);
    try {
      await restoreBackup(file, code, pin);
      window.location.reload();
    } catch (err) {
      setError(err instanceof WrongRecoveryCodeError ? err.message : err instanceof Error ? err.message : 'Pemulihan gagal');
      setBusy(false);
    }
  };

  const digits = (s: string) => s.replace(/\D/g, '').slice(0, PIN_LENGTH);
  const counts = header?.counts;

  return (
    <Dialog open={open} onClose={onClose} dismissable={!busy} title="Pulihkan daripada backup"
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Batal</Button><Button type="submit" form="restore-form" loading={busy}>Pulihkan</Button></>}>
      <form id="restore-form" onSubmit={submit} className="space-y-4" noValidate>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">Fail backup (.mitsusa)</span>
          <input type="file" accept=".mitsusa,application/octet-stream" aria-label="Fail backup" onChange={(e) => pick(e.target.files?.[0])}
            className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-navy-50 file:px-3 file:py-2 file:font-semibold file:text-navy-800" />
        </label>
        {header && counts && (
          <div className="rounded-xl bg-slate-50 p-3 text-sm" data-testid="backup-info">
            <p className="font-semibold text-navy-900">Backup {formatDateTime(header.createdAt)}</p>
            <p className="text-slate-600">{counts.customers ?? 0} pelanggan · {counts.documents ?? 0} dokumen · {counts.loanApplications ?? 0} permohonan · {formatBytes(file?.size ?? 0)}</p>
          </div>
        )}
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
