import { FileInput, MessageCircle, MessagesSquare, Pencil, Phone, PhoneCall, StickyNote, Trash2, Users, } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CUSTOMER_STATUSES, type ActivityType, type CustomerStatus } from '@/core/db/types';
import { formatDate, formatDateTime } from '@/core/format';
import { formatRM } from '@/core/money';
import { formatMyKad, formatMyPhone } from '@/core/validation';
import { AnchorButton, Badge, Button, Card, CardHeader, EmptyState, ErrorState, LinkButton, LoadingState, PageHeader, SelectField, cn, useConfirm, useToast } from '@/components/ui';
import { useCatalog } from '@/features/vehicles/hooks';
import { ACTIVITY_LABELS, CUSTOMER_STATUS_LABELS } from './customerLabels';
import { customerRepo } from './customerRepo';
import { Avatar, StatusBadge, interestLabel } from './components';
import { useActivities, useCustomer } from './hooks';
import { ScenarioCard } from '@/features/loan/ScenarioCard';
import { CustomerFollowUpCard } from '@/features/followups/CustomerFollowUpCard';
import { CustomerApplicationsCard } from '@/features/applications/CustomerApplicationsCard';
import { DocumentsCard } from '@/features/documents/DocumentsCard';
import { SalesOrdersCard } from '@/features/salesOrder/SalesOrdersCard';
import { WhatsAppComposer } from '@/features/whatsapp/WhatsAppComposer';

function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  if (value === undefined || value === null || value === '') return null;
  return (
    <div className="flex justify-between gap-4 py-2.5 text-sm">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd className="text-right font-medium break-words text-charcoal-900">{value}</dd>
    </div>
  );
}

const NOTE_TYPES: { value: Extract<ActivityType, 'note' | 'call' | 'meeting'>; label: string; icon: typeof StickyNote }[] = [
  { value: 'note', label: 'Catatan', icon: StickyNote },
  { value: 'call', label: 'Panggilan', icon: PhoneCall },
  { value: 'meeting', label: 'Pertemuan', icon: Users },
];

const ACTIVITY_DOT: Partial<Record<ActivityType, string>> = {
  created: 'bg-emerald-500',
  status_changed: 'bg-brand-600',
  call: 'bg-sky-500',
  meeting: 'bg-violet-500',
  note: 'bg-amber-500',
  follow_up_set: 'bg-navy-500',
  follow_up_done: 'bg-emerald-600',
  whatsapp: 'bg-[#25d366]',
};

export function CustomerDetailPage() {
  const { id = '' } = useParams();
  const { data: customer, loading, error } = useCustomer(id);
  const { data: activities } = useActivities(id);
  const catalog = useCatalog();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();

  const [noteType, setNoteType] = useState<(typeof NOTE_TYPES)[number]['value']>('note');
  const [note, setNote] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [waOpen, setWaOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  if (error) return <ErrorState message={error} />;
  if (loading) return <LoadingState />;
  if (!customer) {
    return (
      <Card>
        <EmptyState icon={Users} title="Pelanggan tidak dijumpai" description="Rekod mungkin telah dipadam." action={<LinkButton to="/customers" variant="secondary">Ke senarai pelanggan</LinkButton>} />
      </Card>
    );
  }

  const run = async (fn: () => Promise<void>, ok?: string) => {
    try {
      await fn();
      if (ok) toast.success(ok);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Operasi gagal');
    }
  };

  const onDelete = async () => {
    const yes = await confirm({
      title: 'Padam pelanggan?',
      message: <>Semua maklumat <b>{customer.name}</b> – termasuk aktiviti, follow-up, senario, permohonan loan dan dokumen – akan dipadam secara kekal.</>,
      confirmLabel: 'Padam',
      tone: 'danger',
    });
    if (!yes) return;
    await run(async () => {
      await customerRepo.remove(customer.id);
      navigate('/customers', { replace: true });
    }, 'Pelanggan dipadam');
  };

  const onAddNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;
    setSavingNote(true);
    await run(async () => {
      await customerRepo.addNote(customer.id, noteType, note);
      setNote('');
    }, 'Aktiviti direkod');
    setSavingNote(false);
  };

  const interest = interestLabel(customer, catalog);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Butiran Pelanggan"
        back="/customers"
        actions={
          <>
            <LinkButton to={`/customers/${customer.id}/edit`} variant="secondary" size="sm" icon={<Pencil className="size-4" />}>Edit</LinkButton>
            <Button variant="danger" size="icon" onClick={onDelete} aria-label="Padam pelanggan"><Trash2 className="size-4" /></Button>
          </>
        }
      />

      <Card className="p-4 sm:p-5">
        <div className="flex items-center gap-4">
          <Avatar name={customer.name} className="size-14 text-base" />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-bold text-navy-900">
              {customer.salutation && <span className="mr-1 font-semibold text-slate-500" data-testid="customer-salutation">{customer.salutation}</span>}
              <span data-testid="customer-name">{customer.name}</span>
            </h2>
            <p className="text-sm text-slate-500">{formatMyPhone(customer.phone)}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <StatusBadge status={customer.status} />
              {customer.tags.map((t) => <Badge key={t}>#{t}</Badge>)}
            </div>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          <AnchorButton href={`tel:+${customer.phone}`} variant="secondary" block icon={<Phone className="size-4" />}>Telefon</AnchorButton>
          <Button variant="secondary" block icon={<MessageCircle className="size-4 text-emerald-600" />} onClick={() => setWaOpen(true)}>WhatsApp</Button>
          <Button variant="secondary" block icon={<FileInput className="size-4" />} onClick={() => setFormOpen(true)}>Borang</Button>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <SelectField
            label="Status jualan"
            value={customer.status}
            onChange={(e) => run(() => customerRepo.setStatus(customer.id, e.target.value as CustomerStatus), 'Status dikemas kini')}
          >
            {CUSTOMER_STATUSES.map((s) => <option key={s} value={s}>{CUSTOMER_STATUS_LABELS[s]}</option>)}
          </SelectField>
          <p className="mt-2 text-xs text-slate-500">Sejak {formatDate(customer.statusChangedAt)}</p>
        </Card>

        <CustomerFollowUpCard customer={customer} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ScenarioCard customerId={customer.id} />
        <CustomerApplicationsCard customerId={customer.id} />
      </div>
      <SalesOrdersCard customerId={customer.id} />
      <DocumentsCard customerId={customer.id} />
      <WhatsAppComposer open={waOpen} onClose={() => setWaOpen(false)} customer={customer} />
      <WhatsAppComposer open={formOpen} onClose={() => setFormOpen(false)} customer={customer} defaultTemplateName="Borang maklumat pelanggan" />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Maklumat" />
          <dl className="divide-y divide-slate-100 px-4 pb-2">
            <InfoRow label="Minat" value={interest ?? 'Belum pasti'} />
            <InfoRow label="Sumber" value={customer.source || '—'} />
            <InfoRow label="MyKad" value={customer.icNumber && formatMyKad(customer.icNumber)} />
            <InfoRow label="E-mel" value={customer.email} />
            <InfoRow label="Pekerjaan" value={customer.occupation} />
            <InfoRow label="Majikan" value={customer.employer} />
            <InfoRow label="Pendapatan" value={customer.monthlyIncomeSen !== undefined ? `${formatRM(customer.monthlyIncomeSen)} / bulan` : undefined} />
            <InfoRow label="Alamat" value={customer.address && <span className="whitespace-pre-line">{customer.address}</span>} />
            <InfoRow label="Syarikat" value={customer.buyerType === 'corporate' ? [customer.companyName, customer.companyRegNo].filter(Boolean).join(' · ') : undefined} />
            <InfoRow label="PDPA" value={customer.pdpaPurposes ? `${customer.pdpaPurposes.length}/8 tujuan dipersetujui` : undefined} />
            <InfoRow label="Didaftar" value={formatDate(customer.createdAt)} />
          </dl>
          {customer.notes && (
            <div className="border-t border-slate-100 px-4 py-3">
              <p className="mb-1 text-xs font-medium text-slate-500">Nota</p>
              <p className="text-sm whitespace-pre-line">{customer.notes}</p>
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="Aktiviti" subtitle="Rekod panggilan, pertemuan dan catatan" />
          <form onSubmit={onAddNote} className="space-y-2 px-4 pb-3">
            <div className="flex gap-1.5" role="radiogroup" aria-label="Jenis aktiviti">
              {NOTE_TYPES.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={noteType === value}
                  onClick={() => setNoteType(value)}
                  className={cn('flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset', noteType === value ? 'bg-navy-900 text-white ring-navy-900' : 'bg-white text-slate-600 ring-slate-200')}
                >
                  <Icon className="size-3.5" /> {label}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Apa yang dibincangkan?"
                aria-label="Catatan aktiviti"
                className="block h-11 min-w-0 flex-1 rounded-xl border-0 px-3 text-[15px] ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-navy-500 focus:outline-none"
              />
              <Button type="submit" variant="navy" loading={savingNote} disabled={!note.trim()}>Simpan</Button>
            </div>
          </form>
          {!activities ? (
            <LoadingState />
          ) : activities.length === 0 ? (
            <EmptyState icon={MessagesSquare} title="Tiada aktiviti" className="py-6" />
          ) : (
            <ol className="border-t border-slate-100 px-4 py-3">
              {activities.map((a, i) => (
                <li key={a.id} className="group relative flex gap-3 pb-4 last:pb-1">
                  {i < activities.length - 1 && <span className="absolute top-3 left-[5px] h-full w-px bg-slate-200" aria-hidden />}
                  <span className={cn('relative mt-1.5 size-[11px] shrink-0 rounded-full ring-2 ring-white', ACTIVITY_DOT[a.type] ?? 'bg-slate-400')} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm break-words whitespace-pre-line">{a.summary}</p>
                    <p className="text-xs text-slate-500">{ACTIVITY_LABELS[a.type]} · {formatDateTime(a.at)}</p>
                  </div>
                  {(a.type === 'note' || a.type === 'call' || a.type === 'meeting') && (
                    <button
                      type="button"
                      aria-label="Padam aktiviti"
                      className="self-start rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-brand-700"
                      onClick={async () => {
                        if (await confirm({ title: 'Padam aktiviti?', message: 'Rekod aktiviti ini akan dipadam.', confirmLabel: 'Padam', tone: 'danger' }))
                          run(() => customerRepo.deleteActivity(a.id), 'Aktiviti dipadam');
                      }}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </div>
  );
}
