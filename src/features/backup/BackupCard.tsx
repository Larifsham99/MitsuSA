import { useLiveQuery } from 'dexie-react-hooks';
import { DatabaseBackup, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { LAST_BACKUP_KEY, backupFileName, createBackup, markBackupDone } from '@/core/backup/backup';
import { db } from '@/core/db/db';
import { formatDateTime, relativeDay } from '@/core/format';
import { Button, useToast } from '@/components/ui';
import { formatBytes } from '@/features/documents/image';
import { deliverFile } from '@/features/quotations/quotationService';
import { useKey } from '@/features/security/VaultProvider';
import { RestoreDialog } from './RestoreDialog';

export const BACKUP_REMINDER_DAYS = 7;

export function useLastBackup(): number | null | undefined {
  return useLiveQuery(async () => ((await db.meta.get(LAST_BACKUP_KEY))?.value as number | undefined) ?? null, []);
}

export function useBackupAction() {
  const key = useKey();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const { blob, header } = await createBackup(key, db, __APP_VERSION__);
      const file = new File([blob], backupFileName(header.createdAt), { type: 'application/octet-stream' });
      await deliverFile(file, 'share');
      await markBackupDone(header.createdAt);
      toast.success(`Backup disimpan (${formatBytes(file.size)})`);
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') toast.error('Backup dibatalkan – fail tidak disimpan');
      else toast.error(e instanceof Error ? e.message : 'Backup gagal');
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

export function BackupSection() {
  const last = useLastBackup();
  const backup = useBackupAction();
  const [restoring, setRestoring] = useState(false);
  return (
    <div className="space-y-3 text-sm">
      <p className="text-slate-600">
        Backup terakhir: <b className="text-navy-900" data-testid="last-backup">{last ? `${formatDateTime(last)} (${relativeDay(last)})` : 'Belum pernah'}</b>
      </p>
      <p className="text-xs text-slate-500">
        Fail backup mengandungi SEMUA data termasuk dokumen, dienkrip sepenuhnya. Simpan di Google Drive / e-mel / komputer.
        Untuk memulihkan, anda perlukan <b>kod pemulihan</b> (bukan PIN).
      </p>
      <div className="flex flex-wrap gap-2">
        <Button icon={<DatabaseBackup className="size-4" />} loading={backup.busy} onClick={backup.run}>Buat backup sekarang</Button>
        <Button variant="secondary" icon={<RotateCcw className="size-4" />} onClick={() => setRestoring(true)}>Pulihkan daripada backup</Button>
      </div>
      <RestoreDialog open={restoring} onClose={() => setRestoring(false)} replacing />
    </div>
  );
}
