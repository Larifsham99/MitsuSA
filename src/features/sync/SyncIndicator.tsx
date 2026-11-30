import { Cloud, CloudAlert, CloudOff, RefreshCw } from 'lucide-react';
import { relativeDay, formatDateTime } from '@/core/format';
import { cn } from '@/components/ui';
import { useSync } from './SyncProvider';

/** Header button: shows sync state; tapping syncs (and signs in to Google if needed). */
export function SyncIndicator({ dark = true, withLabel = false }: { dark?: boolean; withLabel?: boolean }) {
  const { enabled, status, lastSyncAt, syncNow, error } = useSync();
  if (!enabled) return null;
  const Icon = status === 'syncing' ? RefreshCw : status === 'error' ? CloudAlert : status === 'needs-signin' ? CloudOff : Cloud;
  const label =
    status === 'syncing' ? 'Sedang sync…'
      : status === 'needs-signin' ? 'Ketik untuk sync'
        : status === 'error' ? `Sync gagal: ${error ?? ''}`
          : lastSyncAt ? `Sync ${relativeDay(lastSyncAt) === 'Hari ini' ? new Date(lastSyncAt).toLocaleTimeString('ms-MY', { hour: '2-digit', minute: '2-digit' }) : relativeDay(lastSyncAt)}` : 'Sync';
  return (
    <button type="button" onClick={() => syncNow(true)} disabled={status === 'syncing'}
      title={lastSyncAt ? `Sync terakhir: ${formatDateTime(lastSyncAt)}` : 'Sync dengan Google Drive'}
      aria-label={`Sync Google Drive – ${label}`} data-testid="sync-indicator" data-status={status}
      className={cn('relative flex items-center gap-2 rounded-xl p-2 text-sm', dark ? 'text-white/80 hover:bg-white/10' : 'text-slate-600 hover:bg-slate-100')}>
      <Icon className={cn('size-5', status === 'syncing' && 'animate-spin')} />
      {withLabel && <span className="truncate">{label}</span>}
      {(status === 'needs-signin' || status === 'error') && <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-amber-400" aria-hidden />}
    </button>
  );
}
