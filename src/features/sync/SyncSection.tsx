import { Cloud, LogOut, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatDateTime } from '@/core/format';
import { Badge, Button, TextField, useConfirm } from '@/components/ui';
import { settingsRepo } from '@/features/settings/settingsRepo';
import { useSync } from './SyncProvider';

export const GOOGLE_SETUP_STEPS = [
  'Buka console.cloud.google.com dan log masuk dengan akaun Gmail anda. Cipta projek baharu (cth: "MitsuSA").',
  'Pergi ke APIs & Services → Library, cari "Google Drive API" dan tekan Enable.',
  'Pergi ke OAuth consent screen: pilih External, isi nama app & e-mel. Di Scopes tambah ".../auth/drive.appdata". Di Test users tambah alamat Gmail anda.',
  'Pergi ke Credentials → Create credentials → OAuth client ID → Web application. Di "Authorized JavaScript origins" masukkan https://larifsham99.github.io',
  'Salin "Client ID" (berakhir dengan .apps.googleusercontent.com) dan tampal di bawah.',
];

export function SyncSection() {
  const { enabled, status, error, lastSyncAt, clientId, connect, disconnect, syncNow, mismatch, openMismatch } = useSync();
  const confirm = useConfirm();
  const [draft, setDraft] = useState(clientId);
  const [busy, setBusy] = useState(false);
  useEffect(() => setDraft(clientId), [clientId]);

  const saveClientId = async () => {
    const v = draft.trim();
    if (v !== clientId) await settingsRepo.set('sync', { clientId: v });
  };

  return (
    <div className="space-y-4 text-sm">
      <p className="text-slate-600">
        Guna MitsuSA pada beberapa peranti (cth: telefon, tablet, laptop) dengan data yang sama. Data disimpan dalam folder
        tersembunyi khas MitsuSA dalam Google Drive anda, dilindungi oleh akaun Google anda. MitsuSA tidak boleh melihat fail lain dalam Drive anda.
      </p>

      <div className="flex items-center gap-2">
        <span className="text-slate-600">Status peranti ini:</span>
        {enabled ? <Badge tone={status === 'error' ? 'red' : status === 'needs-signin' ? 'amber' : 'green'}>{status === 'error' ? 'Ralat' : status === 'needs-signin' ? 'Perlu log masuk' : status === 'syncing' ? 'Sedang sync' : 'Disambung'}</Badge> : <Badge>Tidak disambung</Badge>}
      </div>
      {enabled && <p className="text-slate-600">Sync terakhir: <b data-testid="last-sync">{lastSyncAt ? formatDateTime(lastSyncAt) : '—'}</b></p>}
      {error && <p className="text-brand-700" role="alert">{error}</p>}
      {mismatch && <Button variant="primary" onClick={openMismatch}>Selesaikan: pilih data yang hendak digunakan</Button>}

      <details className="rounded-xl bg-slate-50 p-3">
        <summary className="cursor-pointer font-semibold text-navy-900">Persediaan sekali sahaja: dapatkan Google Client ID (percuma)</summary>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-slate-600">
          {GOOGLE_SETUP_STEPS.map((s) => <li key={s}>{s}</li>)}
        </ol>
      </details>

      <div onBlur={saveClientId}>
        <TextField label="Google Client ID" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="xxxxxxxx.apps.googleusercontent.com" autoComplete="off" spellCheck={false} />
      </div>

      <div className="flex flex-wrap gap-2">
        {!enabled ? (
          <Button icon={<Cloud className="size-4" />} loading={busy} disabled={!draft.trim()}
            onClick={async () => { setBusy(true); await saveClientId(); await connect(draft.trim()); setBusy(false); }}>
            Sambung Google Drive
          </Button>
        ) : (
          <>
            <Button icon={<RefreshCw className="size-4" />} loading={status === 'syncing'} onClick={() => syncNow(true)}>Sync sekarang</Button>
            <Button variant="secondary" icon={<LogOut className="size-4" />} onClick={async () => {
              if (await confirm({ title: 'Putuskan sync peranti ini?', message: 'Data dalam peranti ini dan dalam Google Drive TIDAK dipadam. Peranti ini cuma berhenti sync.', confirmLabel: 'Putuskan' })) await disconnect();
            }}>Putuskan</Button>
          </>
        )}
      </div>
      <p className="text-xs text-slate-500">
        Peranti ke-2 / ke-3: pasang MitsuSA, kemudian pada skrin pertama pilih <b>"Ambil data dari Google Drive"</b> dan log masuk dengan Gmail yang sama.
        Sync berlaku automatik bila ada perubahan dan bila app ditutup; selepas kira-kira 1 jam, ketik ikon awan di atas untuk log masuk semula.
      </p>
    </div>
  );
}
