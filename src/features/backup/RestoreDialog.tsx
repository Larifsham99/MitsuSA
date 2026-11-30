import { useEffect, useState, type FormEvent } from 'react';
import { readBackupHeader, restoreBackup, type BackupHeader } from '@/core/backup/backup';
import { formatDateTime } from '@/core/format';
import { Button, Dialog, TextAreaField, useConfirm } from '@/components/ui';
import { formatBytes } from '@/features/documents/image';

/** Restore from a .mitsusa file. Works on a new device (welcome screen) and from Settings (replaces data). */
export function RestoreDialog({ open, onClose, replacing = false }: { open: boolean; onClose: () => void; replacing?: boolean }) {
  const confirm = useConfirm();
  const [file, setFile] = useState<File>();
  const [header, setHeader] = useState<BackupHeader>();
  const [needsCode, setNeedsCode] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (open) { setFile(undefined); setHeader(undefined); setNeedsCode(false); setCode(''); setError(undefined); } }, [open]);

  const pick = async (f: File | undefined) => {
    setFile(f);
    setHeader(undefined);
    setError(undefined);
    if (!f) return;
    try {
      const r = await readBackupHeader(f);
      setHeader(r.header);
      setNeedsCode(r.needsRecoveryCode);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Fail tidak sah');
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file || !header) return setError('Pilih fail backup');
    if (needsCode && !code.trim()) return setError('Fail backup lama ini memerlukan kod pemulihan');
    if (replacing && !(await confirm({
      title: 'Ganti semua data?', tone: 'danger', confirmLabel: 'Pulihkan', requireText: 'PULIH',
      message: 'Semua data dalam peranti ini akan DIGANTIKAN dengan isi backup. Data yang tiada dalam backup akan hilang.',
    }))) return;
    setBusy(true);
    setError(undefined);
    try {
      await restoreBackup(file, { recoveryCode: code });
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pemulihan gagal');
      setBusy(false);
    }
  };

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
        {needsCode && (
          <TextAreaField label="Kod pemulihan (backup format lama)" rows={2} value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX-…" autoComplete="off" spellCheck={false}
            hint="Backup yang dibuat sebelum kemas kini ini dikunci dengan kod pemulihan. Backup baharu tidak memerlukannya." />
        )}
        {error && <p className="text-sm font-medium text-brand-700" role="alert">{error}</p>}
      </form>
    </Dialog>
  );
}
