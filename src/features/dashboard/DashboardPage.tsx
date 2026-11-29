import { ArrowRight, CalendarCheck2, Car, CheckCircle2, ClipboardList, TrendingUp, UserPlus, Users, type LucideIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { FollowUp } from '@/core/db/types';
import { Link } from 'react-router-dom';
import { formatDate, formatDateTime } from '@/core/format';
import { Card, CardHeader, EmptyState, ErrorState, LinkButton, ListSkeleton, cn } from '@/components/ui';
import { ACTIVITY_LABELS, CUSTOMER_STATUS_LABELS } from '@/features/customers/customerLabels';
import { useActivities, useCustomers } from '@/features/customers/hooks';
import { useSettings } from '@/features/settings/useSettings';
import { CompleteFollowUpDialog } from '@/features/followups/FollowUpDialogs';
import { FollowUpItem } from '@/features/followups/FollowUpItem';
import { useFollowUps } from '@/features/followups/hooks';
import { WhatsAppComposer } from '@/features/whatsapp/WhatsAppComposer';
import { useApplications } from '@/features/applications/hooks';
import { OPEN_APPLICATION_STATUSES } from '@/features/applications/labels';
import { daysWaiting } from '@/features/applications/applicationRepo';
import { BACKUP_REMINDER_DAYS, useBackupAction, useLastBackup } from '@/features/backup/BackupCard';
import { DatabaseBackup, GraduationCap, X } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db/db';
import { GUIDE_CHAPTERS, GUIDE_DISMISSED_KEY } from '@/features/guide/chapters';
import { useGuideProgress } from '@/features/guide/GuidePage';
import { Button } from '@/components/ui';
import { computeDashboardStats } from './stats';

function greeting(h: number) {
  if (h < 12) return 'Selamat pagi';
  if (h < 15) return 'Selamat tengah hari';
  if (h < 19) return 'Selamat petang';
  return 'Selamat malam';
}

function Kpi({ label, value, icon: Icon, to, accent }: { label: string; value: number | string; icon: LucideIcon; to: string; accent?: boolean }) {
  return (
    <Link to={to} className="block">
      <Card className="h-full p-4 transition-shadow hover:shadow-raised">
        <div className={cn('mb-3 flex size-9 items-center justify-center rounded-xl', accent ? 'bg-brand-50 text-brand-600' : 'bg-navy-50 text-navy-700')}>
          <Icon className="size-5" />
        </div>
        <p className="text-2xl font-bold tracking-tight text-navy-900">{value}</p>
        <p className="text-xs font-medium text-slate-500">{label}</p>
      </Card>
    </Link>
  );
}

export function DashboardPage() {
  const { data: customers, error } = useCustomers();
  const { data: activities } = useActivities(undefined, 8);
  const settings = useSettings();
  const { data: followUps } = useFollowUps({ closedLimit: 0 });
  const stats = useMemo(() => (customers && followUps ? computeDashboardStats(customers, followUps) : undefined), [customers, followUps]);
  const byId = useMemo(() => new Map((customers ?? []).map((c) => [c.id, c])), [customers]);
  const { data: apps } = useApplications();
  const openApps = (apps ?? []).filter((a) => OPEN_APPLICATION_STATUSES.includes(a.status));
  const staleApps = openApps.filter((a) => a.status !== 'draft' && daysWaiting(a) > 7).length;
  const guideDone = useGuideProgress();
  const guideDismissed = useLiveQuery(async () => !!(await db.meta.get(GUIDE_DISMISSED_KEY))?.value, []);
  const showGuide = guideDone !== undefined && guideDismissed === false && guideDone.length < GUIDE_CHAPTERS.length;
  const lastBackup = useLastBackup();
  const backup = useBackupAction();
  const backupDue = lastBackup !== undefined && (customers?.length ?? 0) > 0 && (lastBackup === null || Date.now() - lastBackup > BACKUP_REMINDER_DAYS * 86_400_000);
  const [completing, setCompleting] = useState<FollowUp>();
  const [wa, setWa] = useState<FollowUp>();
  const now = new Date();
  const firstName = settings.profile.name.split(' ')[0];

  return (
    <div className="space-y-5">
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-navy-900 via-navy-800 to-navy-700 p-5 text-white shadow-raised">
        <p className="text-sm text-white/70">{formatDate(now.getTime(), 'long')}</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">{greeting(now.getHours())}{firstName ? `, ${firstName}` : ''}</h1>
        {stats && (
          <p className="mt-2 text-sm text-white/80">
            {stats.overdue.length + stats.dueToday.length > 0
              ? `${stats.overdue.length + stats.dueToday.length} follow-up perlu tindakan hari ini.`
              : 'Tiada follow-up tertunggak. Teruskan prospek baharu!'}
          </p>
        )}
        <div className="mt-4 flex gap-2">
          <LinkButton to="/customers/new" size="sm" icon={<UserPlus className="size-4" />}>Pelanggan baharu</LinkButton>
          <LinkButton to="/vehicles" size="sm" variant="secondary" className="bg-white/10 text-white ring-white/20 hover:bg-white/20" icon={<Car className="size-4" />}>Katalog</LinkButton>
        </div>
      </section>

      {showGuide && (
        <Card className="flex items-center gap-3 p-4" data-testid="guide-card">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-white"><GraduationCap className="size-5" /></div>
          <div className="flex-1 text-sm">
            <b className="text-navy-900">{guideDone!.length ? `Panduan: ${guideDone!.length}/${GUIDE_CHAPTERS.length} bab` : 'Baru guna MitsuSA?'}</b>
            <p className="text-slate-500">Ikuti panduan langkah demi langkah – dari dapat lead hingga penyerahan.</p>
          </div>
          <LinkButton to="/guide" size="sm">Buka</LinkButton>
          <button type="button" aria-label="Sembunyikan panduan" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
            onClick={() => db.meta.put({ key: GUIDE_DISMISSED_KEY, value: true })}>
            <X className="size-4" />
          </button>
        </Card>
      )}

      {backupDue && (
        <Card className="flex items-center gap-3 p-4 ring-amber-200" data-testid="backup-reminder">
          <DatabaseBackup className="size-6 shrink-0 text-amber-600" />
          <div className="flex-1 text-sm">
            <b className="text-navy-900">{lastBackup ? `Backup terakhir ${Math.floor((Date.now() - lastBackup) / 86_400_000)} hari lalu` : 'Data anda belum pernah di-backup'}</b>
            <p className="text-slate-500">Jika telefon hilang atau rosak, data tanpa backup tidak boleh dipulihkan.</p>
          </div>
          <Button size="sm" loading={backup.busy} onClick={backup.run}>Backup</Button>
        </Card>
      )}

      {!settings.profile.name && (
        <Card className="flex items-center gap-3 p-4">
          <div className="flex-1 text-sm"><b className="text-navy-900">Lengkapkan profil anda</b><p className="text-slate-500">Nama & no. telefon akan digunakan dalam sebut harga dan mesej.</p></div>
          <LinkButton to="/settings" size="sm" variant="secondary">Tetapan</LinkButton>
        </Card>
      )}

      {error ? (
        <ErrorState message={error} />
      ) : !stats ? (
        <ListSkeleton rows={3} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Pelanggan aktif" value={stats.activeCount} icon={Users} to="/customers" />
            <Kpi label="Lead baharu bulan ini" value={stats.newThisMonth} icon={TrendingUp} to="/customers?status=all" />
            <Kpi label="Dalam proses (booking–lulus)" value={stats.inProgress} icon={ClipboardList} to="/customers?status=booking" />
            <Kpi label="Diserahkan bulan ini" value={stats.deliveredThisMonth} icon={CheckCircle2} to="/customers?status=delivered" accent />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
            <Card className="overflow-hidden lg:col-span-3">
              <CardHeader
                title="Follow-up hari ini"
                subtitle={`${stats.overdue.length} tertunggak · ${stats.dueToday.length} hari ini · ${stats.upcomingWeek} minggu ini`}
                action={<Link to="/followups" className="text-xs font-semibold text-navy-700">Semua</Link>}
              />
              {stats.overdue.length + stats.dueToday.length === 0 ? (
                <EmptyState icon={CalendarCheck2} title="Semua beres" description="Tiada follow-up untuk hari ini." className="py-8" />
              ) : (
                <ul className="divide-y divide-slate-100 border-t border-slate-100" data-testid="followup-list">
                  {[...stats.overdue, ...stats.dueToday].slice(0, 6).map((f) => (
                    <FollowUpItem key={f.id} followUp={f} customer={byId.get(f.customerId)} onComplete={setCompleting} onWhatsApp={setWa} />
                  ))}
                </ul>
              )}
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader title="Pipeline jualan" subtitle={stats.conversionRate !== null ? `Kadar penutupan ${(stats.conversionRate * 100).toFixed(0)}%` : undefined} />
              <ul className="space-y-1 px-4 pb-4">
                {stats.pipeline.map(({ status, count }) => {
                  const max = Math.max(1, ...stats.pipeline.map((p) => p.count));
                  return (
                    <li key={status}>
                      <Link to={`/customers?status=${status}`} className="flex items-center gap-3 rounded-lg py-1.5 text-sm hover:bg-slate-50">
                        <span className="w-28 shrink-0 text-slate-600">{CUSTOMER_STATUS_LABELS[status]}</span>
                        <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <span className={cn('block h-full rounded-full', status === 'lost' ? 'bg-slate-400' : status === 'delivered' ? 'bg-brand-600' : 'bg-navy-700')} style={{ width: `${(count / max) * 100}%` }} />
                        </span>
                        <span className="w-6 text-right font-semibold text-navy-900">{count}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Card>
          </div>

          {openApps.length > 0 && (
            <Link to="/applications" className="block" data-testid="loan-summary">
              <Card className="flex items-center gap-3 p-4 transition-shadow hover:shadow-raised">
                <div className="flex size-10 items-center justify-center rounded-xl bg-navy-50 text-navy-700"><ClipboardList className="size-5" /></div>
                <div className="flex-1 text-sm">
                  <p className="font-semibold text-navy-900">{openApps.length} permohonan loan dalam proses</p>
                  <p className={staleApps ? 'font-medium text-brand-700' : 'text-slate-500'}>{staleApps ? `${staleApps} menunggu lebih 7 hari – hubungi bank` : 'Semua dalam tempoh biasa'}</p>
                </div>
                <ArrowRight className="size-4 text-slate-300" />
              </Card>
            </Link>
          )}

          <Card>
            <CardHeader title="Aktiviti terkini" />
            {!activities || activities.length === 0 ? (
              <EmptyState icon={ClipboardList} title="Belum ada aktiviti" className="py-8" />
            ) : (
              <ul className="divide-y divide-slate-100 border-t border-slate-100">
                {activities.map((a) => (
                  <li key={a.id}>
                    <Link to={`/customers/${a.customerId}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm"><b className="text-navy-900">{byId.get(a.customerId)?.name ?? 'Pelanggan'}</b> · {a.summary}</p>
                        <p className="text-xs text-slate-500">{ACTIVITY_LABELS[a.type]} · {formatDateTime(a.at)}</p>
                      </div>
                      <ArrowRight className="size-4 shrink-0 text-slate-300" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
      <CompleteFollowUpDialog followUp={completing} onClose={() => setCompleting(undefined)} />
      <WhatsAppComposer open={!!wa} onClose={() => setWa(undefined)} customer={wa ? byId.get(wa.customerId) : undefined} followUp={wa} />
    </div>
  );
}
