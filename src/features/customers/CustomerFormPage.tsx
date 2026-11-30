import { AlertTriangle, Save } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CUSTOMER_STATUSES, SALUTATIONS } from '@/core/db/types';
import { Button, Card, ErrorState, LoadingState, MoneyField, PageHeader, SelectField, TextAreaField, TextField, useToast } from '@/components/ui';
import { useSettings } from '@/features/settings/useSettings';
import { useCatalog } from '@/features/vehicles/hooks';
import { customerRepo } from './customerRepo';
import { CUSTOMER_STATUS_LABELS } from './customerLabels';
import {
  customerToForm,
  emptyCustomerForm,
  findDuplicatePhone,
  formToInput,
  validateCustomerForm,
  type CustomerFormErrors,
  type CustomerFormValues,
} from './customerForm';
import { useCustomer, useCustomers } from './hooks';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="p-4 sm:p-5">
      <h2 className="mb-4 text-sm font-semibold text-navy-900">{title}</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
    </Card>
  );
}

export function CustomerFormPage() {
  const { id } = useParams();
  const isEdit = !!id;
  const { data: existing, loading, error } = useCustomer(id);
  const { data: all } = useCustomers();
  const settings = useSettings();
  const catalog = useCatalog();
  const navigate = useNavigate();
  const toast = useToast();

  const [values, setValues] = useState<CustomerFormValues>(() => emptyCustomerForm(settings.leadSources[0] ?? ''));
  const [errors, setErrors] = useState<CustomerFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(!isEdit);

  useEffect(() => {
    if (isEdit && existing && !loaded) {
      setValues(customerToForm(existing));
      setLoaded(true);
    }
  }, [isEdit, existing, loaded]);

  const set = <K extends keyof CustomerFormValues>(k: K, v: CustomerFormValues[K]) => {
    setValues((s) => ({ ...s, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const duplicate = useMemo(() => (all ? findDuplicatePhone(all, values.phone, id) : undefined), [all, values.phone, id]);
  const variants = useMemo(
    () => (catalog && values.interestedModelId ? catalog.variants.filter((v) => v.modelId === values.interestedModelId) : []),
    [catalog, values.interestedModelId],
  );
  const sources = useMemo(
    () => (values.source && !settings.leadSources.includes(values.source) ? [...settings.leadSources, values.source] : settings.leadSources),
    [settings.leadSources, values.source],
  );

  if (isEdit && error) return <ErrorState message={error} />;
  if (isEdit && (loading || !loaded)) {
    if (existing === null) return <ErrorState message="Pelanggan tidak dijumpai." />;
    return <LoadingState />;
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const errs = validateCustomerForm(values);
    setErrors(errs);
    if (Object.keys(errs).length) {
      toast.error('Sila betulkan medan yang ditanda.');
      return;
    }
    setSaving(true);
    try {
      const input = formToInput(values);
      if (isEdit) {
        await customerRepo.update(id, input);
        toast.success('Pelanggan dikemas kini');
        navigate(`/customers/${id}`, { replace: true });
      } else {
        const newId = await customerRepo.create(input);
        toast.success('Pelanggan ditambah');
        navigate(`/customers/${newId}`, { replace: true });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <PageHeader title={isEdit ? 'Edit Pelanggan' : 'Pelanggan Baharu'} back={isEdit ? `/customers/${id}` : '/customers'} />

      <Section title="Maklumat asas">
        <SelectField label="Panggilan" name="salutation" value={values.salutation} onChange={(e) => set('salutation', e.target.value)} hint="Digunakan dalam mesej WhatsApp, cth: “Encik Ahmad”">
          <option value="">— Tiada —</option>
          {SALUTATIONS.map((s) => <option key={s} value={s}>{s}</option>)}
        </SelectField>
        <TextField label="Nama penuh" required name="name" autoComplete="off" value={values.name} onChange={(e) => set('name', e.target.value)} error={errors.name} />
        <div className="space-y-1.5">
          <TextField label="No. telefon" required name="phone" type="tel" inputMode="tel" placeholder="012-345 6789" value={values.phone} onChange={(e) => set('phone', e.target.value)} error={errors.phone} />
          {duplicate && (
            <p className="flex items-center gap-1.5 text-xs text-amber-700">
              <AlertTriangle className="size-3.5" /> No. ini sudah digunakan oleh{' '}
              <Link className="font-semibold underline" to={`/customers/${duplicate.id}`}>{duplicate.name}</Link>
            </p>
          )}
        </div>
        <TextField label="No. MyKad" name="icNumber" inputMode="numeric" placeholder="900101-14-5678" value={values.icNumber} onChange={(e) => set('icNumber', e.target.value)} error={errors.icNumber} />
        <TextField label="E-mel" name="email" type="email" value={values.email} onChange={(e) => set('email', e.target.value)} error={errors.email} />
      </Section>

      <Section title="Jualan">
        <SelectField label="Status" name="status" value={values.status} onChange={(e) => set('status', e.target.value as CustomerFormValues['status'])}>
          {CUSTOMER_STATUSES.map((s) => <option key={s} value={s}>{CUSTOMER_STATUS_LABELS[s]}</option>)}
        </SelectField>
        <SelectField label="Sumber lead" name="source" value={values.source} onChange={(e) => set('source', e.target.value)} hint="Senarai boleh diubah di Tetapan">
          <option value="">— Tiada —</option>
          {sources.map((s) => <option key={s} value={s}>{s}</option>)}
        </SelectField>
        <SelectField
          label="Model diminati"
          name="interestedModelId"
          value={values.interestedModelId}
          onChange={(e) => { set('interestedModelId', e.target.value); set('interestedVariantId', ''); }}
          hint={catalog && catalog.models.length === 0 ? 'Tambah model di Katalog dahulu' : undefined}
        >
          <option value="">— Belum pasti —</option>
          {catalog?.models.map((m) => <option key={m.id} value={m.id}>{m.name}{m.active ? '' : ' (tidak aktif)'}</option>)}
        </SelectField>
        <SelectField label="Varian" name="interestedVariantId" value={values.interestedVariantId} disabled={!values.interestedModelId || variants.length === 0} onChange={(e) => set('interestedVariantId', e.target.value)}>
          <option value="">— Belum pasti —</option>
          {variants.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </SelectField>
        <div className="sm:col-span-2">
          <TextField label="Tag" name="tags" placeholder="cth: panas, trade-in, korporat" hint="Asingkan dengan koma" value={values.tags} onChange={(e) => set('tags', e.target.value)} />
        </div>
      </Section>

      <Section title="Pekerjaan & kewangan">
        <TextField label="Pekerjaan" name="occupation" value={values.occupation} onChange={(e) => set('occupation', e.target.value)} />
        <TextField label="Majikan" name="employer" value={values.employer} onChange={(e) => set('employer', e.target.value)} />
        <MoneyField label="Pendapatan bulanan (RM)" name="monthlyIncomeSen" value={values.monthlyIncomeSen} onChange={(v) => set('monthlyIncomeSen', v)} error={errors.monthlyIncomeSen} />
      </Section>

      <Section title="Lain-lain">
        <div className="sm:col-span-2"><TextAreaField label="Alamat" name="address" value={values.address} onChange={(e) => set('address', e.target.value)} /></div>
        <div className="sm:col-span-2"><TextAreaField label="Nota" name="notes" value={values.notes} onChange={(e) => set('notes', e.target.value)} /></div>
      </Section>

      <div className="sticky bottom-20 z-10 flex gap-2 lg:bottom-4">
        <Button variant="secondary" className="flex-1 sm:flex-none" onClick={() => navigate(isEdit ? `/customers/${id}` : '/customers')}>Batal</Button>
        <Button type="submit" className="flex-1 sm:flex-none sm:px-8" loading={saving} icon={<Save className="size-4" />}>Simpan</Button>
      </div>
    </form>
  );
}
