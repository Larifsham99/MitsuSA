import { CheckCircle2, FileCheck2, MessageCircle, Pencil, Phone, Trash2, XCircle } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { type ApplicationStatus } from '@/core/db/types';
import { formatDate, formatDateTime } from '@/core/format';
import { calculateLoan, formatPct } from '@/core/finance/loan';
import { formatRM } from '@/core/money';
import { normalizeMyPhone } from '@/core/validation';
import { AnchorButton, Button, Card, CardHeader, EmptyState, ErrorState, LinkButton, LoadingState, PageHeader, cn, useConfirm, useToast } from '@/components/ui';
import { useCustomer } from '@/features/customers/hooks';
import { DocumentsCard } from '@/features/documents/DocumentsCard';
import { applicationRepo } from './applicationRepo';
import { ApplicationDialog, StatusDialog } from './ApplicationDialogs';
import { ApplicationStatusBadge, WaitingChip } from './components';
import { useApplication } from './hooks';
import { APPLICATION_STATUS_LABELS } from './labels';

const NEXT_ACTIONS: Record<ApplicationStatus, ApplicationStatus[]> = {
  draft: ['submitted', 'cancelled'],
  submitted: ['pending_docs', 'approved', 'rejected', 'cancelled'],
  pending_docs: ['submitted', 'approved', 'rejected', 'cancelled'],
  approved: ['cancelled'],
  rejected: ['submitted'],
  cancelled: ['draft'],
};

export function ApplicationDetailPage() {
  const { id = '' } = useParams();
  const { data: app, loading, error } = useApplication(id);
  const { data: customer } = useCustomer(app?.customerId);
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [target, setTarget] = useState<ApplicationStatus>();

  if (error) return <ErrorState message={error} />;
  if (loading) return <LoadingState />;
  if (!app) return <Card><EmptyState icon={FileCheck2} title="Permohonan tidak dijumpai" action={<LinkButton to="/applications" variant="secondary">Ke Loan Tracker</LinkButton>} /></Card>;

  const approvedMonthly = app.status === 'approved' && app.approvedAmountSen && app.approvedRatePct && app.approvedRateType && app.approvedTenureMonths
    ? calculateLoan({ priceSen: app.approvedAmountSen + 1, discountSen: 0, downpaymentSen: 1, ratePct: app.approvedRatePct, rateType: app.approvedRateType, tenureMonths: app.approvedTenureMonths }).monthlySen
    : undefined;
  const officerPhone = app.officerPhone ? normalizeMyPhone(app.officerPhone) : null;

  return (
    <div className="space-y-4">
      <PageHeader title={app.bankName} subtitle={customer?.name} back="/applications"
        actions={<>
          <Button variant="secondary" size="sm" icon={<Pencil className="size-4" />} onClick={() => setEditing(true)}>Edit</Button>
          <Button variant="danger" size="icon" aria-label="Padam permohonan" onClick={async () => {
            if (!(await confirm({ title: 'Padam permohonan?', message: 'Rekod permohonan dipadam. Dokumen pelanggan tidak dipadam.', confirmLabel: 'Padam', tone: 'danger' }))) return;
            await applicationRepo.remove(app.id);
            toast.success('Permohonan dipadam');
            navigate('/applications', { replace: true });
          }}><Trash2 className="size-4" /></Button>
        </>} />

      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ApplicationStatusBadge status={app.status} />
          <WaitingChip app={app} />
        </div>
        {/* Simple progress stepper */}
        <ol className="mt-4 grid grid-cols-3 gap-2 text-center text-[11px] font-medium" aria-label="Kemajuan">
          {(['submitted', 'pending_docs', 'approved'] as const).map((s, i) => {
            const reached = app.history.some((h) => h.status === s) || (s === 'pending_docs' && app.status === 'approved');
            const failed = (app.status === 'rejected' || app.status === 'cancelled') && i === 2;
            return (
              <li key={s} className={cn('rounded-lg px-2 py-2', failed ? 'bg-brand-50 text-brand-700' : reached ? 'bg-navy-900 text-white' : 'bg-slate-100 text-slate-500')}>
                {failed ? APPLICATION_STATUS_LABELS[app.status] : APPLICATION_STATUS_LABELS[s]}
              </li>
            );
          })}
        </ol>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-slate-500">Dipohon</dt><dd className="font-semibold">{formatRM(app.appliedAmountSen)} · {app.tenureMonths / 12} thn</dd></div>
          {app.refNo && <div><dt className="text-slate-500">No. rujukan</dt><dd className="font-semibold">{app.refNo}</dd></div>}
          {app.submittedAt && <div><dt className="text-slate-500">Dihantar</dt><dd className="font-semibold">{formatDate(app.submittedAt)}</dd></div>}
          {app.decisionAt && <div><dt className="text-slate-500">Keputusan</dt><dd className="font-semibold">{formatDate(app.decisionAt)}</dd></div>}
        </dl>
        {app.status === 'approved' && app.approvedAmountSen !== undefined && (
          <div className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900" data-testid="approved-box">
            <p className="font-semibold">Diluluskan: {formatRM(app.approvedAmountSen)} @ {formatPct(app.approvedRatePct ?? 0)} {app.approvedRateType === 'reducing' ? 'reducing' : 'flat'} · {(app.approvedTenureMonths ?? 0) / 12} thn</p>
            {approvedMonthly !== undefined && <p>Anggaran ansuran: <b>{formatRM(approvedMonthly)}</b> / bulan</p>}
          </div>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          {NEXT_ACTIONS[app.status].map((s) => (
            <Button key={s} size="sm" variant={s === 'approved' ? 'primary' : s === 'rejected' || s === 'cancelled' ? 'danger' : 'navy'}
              icon={s === 'approved' ? <CheckCircle2 className="size-4" /> : s === 'rejected' || s === 'cancelled' ? <XCircle className="size-4" /> : undefined}
              onClick={() => setTarget(s)}>
              {s === 'submitted' && app.status === 'draft' ? 'Tandakan dihantar' : APPLICATION_STATUS_LABELS[s]}
            </Button>
          ))}
        </div>
      </Card>

      {(app.officerName || app.officerPhone || app.notes) && (
        <Card className="p-4 text-sm">
          {(app.officerName || app.officerPhone) && (
            <div className="flex items-center justify-between gap-3">
              <div><p className="text-slate-500">Pegawai bank</p><p className="font-semibold">{app.officerName ?? '—'}</p><p className="text-slate-500">{app.officerPhone}</p></div>
              {officerPhone && (
                <div className="flex gap-2">
                  <AnchorButton href={`tel:+${officerPhone}`} size="icon" variant="secondary" aria-label="Telefon pegawai"><Phone className="size-4" /></AnchorButton>
                  <AnchorButton href={`https://wa.me/${officerPhone}`} target="_blank" rel="noopener noreferrer" size="icon" variant="secondary" aria-label="WhatsApp pegawai"><MessageCircle className="size-4 text-emerald-600" /></AnchorButton>
                </div>
              )}
            </div>
          )}
          {app.notes && <p className="mt-3 whitespace-pre-line text-slate-600">{app.notes}</p>}
        </Card>
      )}

      <DocumentsCard customerId={app.customerId} applicationId={app.id} checklistId={app.checklistId} title="Dokumen permohonan" />

      <Card>
        <CardHeader title="Sejarah status" />
        <ol className="space-y-2 px-4 pb-4 text-sm">
          {[...app.history].reverse().map((h, i) => (
            <li key={i} className="flex justify-between gap-3"><ApplicationStatusBadge status={h.status} /><span className="text-slate-500">{formatDateTime(h.at)}</span></li>
          ))}
        </ol>
      </Card>
      {customer && <LinkButton to={`/customers/${customer.id}`} variant="ghost" size="sm">Lihat profil {customer.name}</LinkButton>}

      <ApplicationDialog open={editing} onClose={() => setEditing(false)} application={app} />
      <StatusDialog application={app} target={target} onClose={() => setTarget(undefined)} />
    </div>
  );
}

