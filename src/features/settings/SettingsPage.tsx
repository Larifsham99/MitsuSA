import { Calculator, Cloud, DatabaseBackup, Sparkles, FileText, HardDrive, KeyRound, Lock, RotateCcw, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { CURRENT_SCHEMA_VERSION, db } from '@/core/db/db';
import { PRICE_REGIONS, type PriceRegion } from '@/core/db/types';
import { normalizeMyPhone } from '@/core/validation';
import { Badge, Button, Card, LinkButton, MoneyField, PageHeader, PercentField, SelectField, TextAreaField, TextField, useConfirm, useToast } from '@/components/ui';
import { TENURE_OPTIONS } from '@/features/loan/LoanInputs';
import type { RateType, RoundingMode } from '@/core/finance/loan';
import { useVault } from '@/features/security/VaultProvider';
import { REGION_LABELS } from '@/features/vehicles/vehicleLabels';
import { ListEditor } from './ListEditor';
import { DocumentSettings } from './DocumentSettings';
import { BackupSection } from '@/features/backup/BackupCard';
import { SyncSection } from '@/features/sync/SyncSection';
import { DemoCustomerButton, LoadCatalogButton } from '@/features/demo/SampleDataButtons';
import { SAMPLE_PRICE_NOTE } from '@/features/demo/sampleData';
import { PinDialog, type PinAction } from './SecurityDialogs';
import { AUTO_LOCK_OPTIONS, settingsRepo, type AppSettings, type ProfileSettings } from './settingsRepo';
import { useSettings } from './useSettings';
import { CREDIT } from '@/core/brand';

function Section({ title, icon, children, description }: { title: string; icon: ReactNode; description?: string; children: ReactNode }) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-4 flex items-center gap-2.5">
        <div className="flex size-8 items-center justify-center rounded-lg bg-navy-50 text-navy-700">{icon}</div>
        <div>
          <h2 className="text-sm font-semibold text-navy-900">{title}</h2>
          {description && <p className="text-xs text-slate-500">{description}</p>}
        </div>
      </div>
      {children}
    </Card>
  );
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

function useStorageInfo() {
  const [info, setInfo] = useState<{ persisted: boolean | null; usage?: number; quota?: number }>({ persisted: null });
  const refresh = async () => {
    const persisted = (await navigator.storage?.persisted?.().catch(() => null)) ?? null;
    const est = await navigator.storage?.estimate?.().catch(() => undefined);
    setInfo({ persisted, usage: est?.usage, quota: est?.quota });
  };
  useEffect(() => { refresh(); }, []);
  return { info, refresh };
}

export function SettingsPage() {
  const settings = useSettings();
  const { lock, pinEnabled } = useVault();
  const toast = useToast();
  const confirm = useConfirm();
  const [profile, setProfile] = useState<ProfileSettings>(settings.profile);
  const [profileError, setProfileError] = useState<string>();
  const [savingProfile, setSavingProfile] = useState(false);
  const [pinAction, setPinAction] = useState<PinAction>();
  const { info, refresh } = useStorageInfo();

  useEffect(() => setProfile(settings.profile), [settings.profile]);
  // Numeric settings are saved on blur, not on every keystroke.
  const [dpDraft, setDpDraft] = useState<number | undefined>(settings.finance.defaultDownpaymentPct);
  const [comDraft, setComDraft] = useState<number | undefined>(settings.commission.defaultAmountSen);
  useEffect(() => setDpDraft(settings.finance.defaultDownpaymentPct), [settings.finance.defaultDownpaymentPct]);
  useEffect(() => setComDraft(settings.commission.defaultAmountSen), [settings.commission.defaultAmountSen]);

  const save = async <K extends keyof AppSettings>(k: K, v: AppSettings[K], msg = 'Tetapan disimpan') => {
    try {
      await settingsRepo.set(k, v);
      toast.success(msg);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Gagal menyimpan');
    }
  };

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (profile.phone.trim() && !normalizeMyPhone(profile.phone)) return setProfileError('No. telefon tidak sah');
    setSavingProfile(true);
    await save('profile', { name: profile.name.trim(), phone: profile.phone.trim(), dealer: profile.dealer.trim(), branch: profile.branch.trim() }, 'Profil disimpan');
    setSavingProfile(false);
  };

  const resetAll = async () => {
    const ok = await confirm({
      title: 'Padam SEMUA data?',
      message: 'Semua pelanggan, katalog, dokumen dan tetapan akan dipadam daripada peranti ini. Tindakan ini tidak boleh dibatalkan.',
      confirmLabel: 'Padam semua',
      tone: 'danger',
      requireText: 'PADAM',
    });
    if (!ok) return;
    try {
      lock();
      await db.delete();
      window.location.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Gagal memadam data');
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Tetapan" />

      <Section title="Profil Sales Advisor" icon={<ShieldCheck className="size-4" />} description="Digunakan dalam sebut harga dan template mesej">
        <form onSubmit={saveProfile} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField label="Nama" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
          <TextField label="No. telefon" type="tel" value={profile.phone} onChange={(e) => { setProfile({ ...profile, phone: e.target.value }); setProfileError(undefined); }} error={profileError} />
          <TextField label="Pengedar / dealer" value={profile.dealer} onChange={(e) => setProfile({ ...profile, dealer: e.target.value })} />
          <TextField label="Cawangan" value={profile.branch} onChange={(e) => setProfile({ ...profile, branch: e.target.value })} />
          <div className="sm:col-span-2"><Button type="submit" loading={savingProfile} icon={<Save className="size-4" />}>Simpan profil</Button></div>
        </form>
      </Section>

      <Section title="Jualan & katalog" icon={<RotateCcw className="size-4" />}>
        <div className="space-y-5">
          <div className="max-w-xs">
            <SelectField label="Wilayah harga lalai" value={settings.defaultRegion} onChange={(e) => save('defaultRegion', e.target.value as PriceRegion)}>
              {PRICE_REGIONS.map((r) => <option key={r} value={r}>{REGION_LABELS[r]}</option>)}
            </SelectField>
          </div>
          <ListEditor label="Sumber lead" placeholder="cth: Pameran" items={settings.leadSources} onChange={(v) => save('leadSources', v)} />
          <ListEditor label="Segmen kenderaan" placeholder="cth: Sedan" items={settings.vehicleSegments} onChange={(v) => save('vehicleSegments', v)} />
        </div>
      </Section>

      <Section title="Kewangan & loan" icon={<Calculator className="size-4" />} description="Nilai lalai kalkulator">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <SelectField label="Pembundaran ansuran" value={settings.finance.rounding} onChange={(e) => save('finance', { ...settings.finance, rounding: e.target.value as RoundingMode })}
            hint="Bayaran terakhir dilaraskan supaya jumlah tepat">
            <option value="nearest">Sen terdekat</option>
            <option value="up">Bundar ke atas (sen)</option>
          </SelectField>
          <SelectField label="Kaedah faedah lalai" value={settings.finance.defaultRateType} onChange={(e) => save('finance', { ...settings.finance, defaultRateType: e.target.value as RateType })}>
            <option value="flat">Flat (HP)</option>
            <option value="reducing">Reducing balance</option>
          </SelectField>
          <SelectField label="Tempoh lalai" value={settings.finance.defaultTenureMonths} onChange={(e) => save('finance', { ...settings.finance, defaultTenureMonths: Number(e.target.value) })}>
            {TENURE_OPTIONS.map((m) => <option key={m} value={m}>{m / 12} tahun</option>)}
          </SelectField>
          <div onBlur={() => { if (dpDraft !== undefined && dpDraft >= 0 && dpDraft < 100 && dpDraft !== settings.finance.defaultDownpaymentPct) save('finance', { ...settings.finance, defaultDownpaymentPct: dpDraft }); }}>
            <PercentField label="Deposit lalai (%)" value={dpDraft} onChange={setDpDraft} />
          </div>
          <div onBlur={() => { if (comDraft !== undefined && comDraft !== settings.commission.defaultAmountSen) save('commission', { defaultAmountSen: comDraft }); }}>
            <MoneyField label="Komisen lalai per unit (RM)" value={comDraft} onChange={setComDraft} hint="Untuk unit baharu. Boleh diubah setiap unit di halaman Komisen" />
          </div>
          <SelectField label="Sebut harga sah selama" value={settings.quotation.validityDays} onChange={(e) => save('quotation', { ...settings.quotation, validityDays: Number(e.target.value) })}>
            {[3, 7, 14, 30].map((d) => <option key={d} value={d}>{d} hari</option>)}
          </SelectField>
          <div className="sm:col-span-2">
            <TextAreaField label="Penafian dalam sebut harga" defaultValue={settings.quotation.disclaimer} key={settings.quotation.disclaimer}
              onBlur={(e) => { if (e.target.value.trim() && e.target.value !== settings.quotation.disclaimer) save('quotation', { ...settings.quotation, disclaimer: e.target.value.trim() }); }} />
          </div>
          <div className="sm:col-span-2"><LinkButton to="/banks" variant="secondary">Urus bank & kadar faedah</LinkButton></div>
        </div>
      </Section>

      <Section title="Dokumen loan" icon={<FileText className="size-4" />} description="Sesuaikan ikut keperluan bank">
        <DocumentSettings types={settings.documentTypes} checklists={settings.documentChecklists}
          onTypes={(v) => save('documentTypes', v)} onChecklists={(v) => save('documentChecklists', v)} />
      </Section>

      <Section title="Kunci PIN (pilihan)" icon={<Lock className="size-4" />} description="Halang orang lain membuka app pada telefon ini">
        <div className="space-y-4 text-sm">
          <div className="flex items-center gap-2">
            <span className="text-slate-600">Status:</span>
            {pinEnabled ? <Badge tone="green">Aktif</Badge> : <Badge>Tidak aktif</Badge>}
          </div>
          {pinEnabled && (
            <div className="max-w-xs">
              <SelectField label="Kunci automatik selepas tidak aktif" value={settings.security.autoLockMinutes} onChange={(e) => save('security', { ...settings.security, autoLockMinutes: Number(e.target.value) })}>
                {AUTO_LOCK_OPTIONS.map((m) => <option key={m} value={m}>{m} minit</option>)}
              </SelectField>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {pinEnabled ? (
              <>
                <Button variant="secondary" icon={<KeyRound className="size-4" />} onClick={() => setPinAction('change')}>Tukar PIN</Button>
                <Button variant="secondary" onClick={() => setPinAction('disable')}>Matikan PIN</Button>
                <Button variant="navy" icon={<Lock className="size-4" />} onClick={lock}>Kunci sekarang</Button>
              </>
            ) : (
              <Button variant="secondary" icon={<KeyRound className="size-4" />} onClick={() => setPinAction('enable')}>Hidupkan PIN</Button>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Data disimpan dalam peranti ini dan (jika disambung) dalam Google Drive anda. Pastikan telefon sendiri ada kunci skrin.
            Lupa PIN? Jika sync Google Drive aktif, sahkan dengan log masuk Google untuk set semula.
          </p>
        </div>
      </Section>

      <Section title="Sync beberapa peranti (Google Drive)" icon={<Cloud className="size-4" />} description="Telefon, tablet & laptop dengan data yang sama">
        <SyncSection />
      </Section>

      <Section title="Backup & pulih" icon={<DatabaseBackup className="size-4" />} description="Lindungi data daripada telefon hilang / rosak">
        <BackupSection />
      </Section>

      <Section title="Storan peranti" icon={<HardDrive className="size-4" />}>
        <div className="space-y-3 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-600">Storan kekal (tidak dipadam automatik oleh browser)</span>
            {info.persisted === null ? <Badge>Tidak disokong</Badge> : info.persisted ? <Badge tone="green">Aktif</Badge> : <Badge tone="amber">Tidak aktif</Badge>}
          </div>
          {info.usage !== undefined && info.quota !== undefined && (
            <div className="flex items-center justify-between"><span className="text-slate-600">Digunakan</span><span className="font-medium">{formatBytes(info.usage)} / {formatBytes(info.quota)}</span></div>
          )}
          {info.persisted === false && (
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                const granted = await navigator.storage.persist().catch(() => false);
                await refresh();
                if (granted) toast.success('Storan kekal diaktifkan');
                else toast.error('Browser menolak. Pasang MitsuSA ke skrin utama (Add to Home Screen) dan cuba lagi.');
              }}
            >
              Minta storan kekal
            </Button>
          )}
          <p className="text-xs text-slate-500">Data (termasuk dokumen) disimpan dalam peranti ini sahaja – buat backup secara berkala.</p>
        </div>
      </Section>

      <Section title="Data contoh" icon={<Sparkles className="size-4" />} description="Untuk mula pantas atau mencuba aplikasi">
        <div className="space-y-3 text-sm">
          <p className="text-slate-600">
            Katalog: Xforce (2 varian), Xpander (2), Triton (6) – spesifikasi & warna daripada brosur rasmi, harga OTR Semenanjung tanpa insurans.
            <span className="block text-xs text-slate-500">{SAMPLE_PRICE_NOTE}. Varian yang sudah ada tidak ditimpa – hanya medan kosong dilengkapkan.</span>
          </p>
          <div className="flex flex-wrap gap-2"><LoadCatalogButton /><DemoCustomerButton /></div>
          <p className="text-xs text-slate-500">Pelanggan demo bertanda <b>#demo</b> dan boleh dipadam seperti biasa.</p>
        </div>
      </Section>

      <Section title="Zon bahaya" icon={<Trash2 className="size-4" />}>
        <Button variant="danger" icon={<Trash2 className="size-4" />} onClick={resetAll}>Padam semua data</Button>
      </Section>

      <PinDialog action={pinAction} onClose={() => setPinAction(undefined)} />

      <p className="pb-4 text-center text-xs text-slate-400">MitsuSA v{__APP_VERSION__} · Schema v{CURRENT_SCHEMA_VERSION}<br />{CREDIT}</p>
    </div>
  );
}
