import { FileDown, Save, Share2 } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db/db';
import type { SalesOrder, SalesOrderAmount } from '@/core/db/types';
import { formatRM } from '@/core/money';
import { fromDateInput, toDateInput } from '@/core/format';
import { Button, Card, ErrorState, LoadingState, MoneyField, PageHeader, SelectField, TextAreaField, TextField, cn, useToast } from '@/components/ui';
import { useSettingsLoaded } from '@/features/settings/useSettings';
import { useCatalog } from '@/features/vehicles/hooks';
import { useCustomer } from '@/features/customers/hooks';
import { deliverFile } from '@/features/quotations/quotationService';
import { documentRepo } from '@/features/documents/documentRepo';
import { PDPA_PURPOSES } from './pdpaPurposes';
import { computeTotals, prefillOrder, tenureLabel, validateOrder, type SalesOrderDraft } from './salesOrder';
import { buildSalesOrderPdf, loadFormAssets, salesOrderFileName, type FormPart } from './salesOrderPdf';
import { salesOrderRepo } from './salesOrderRepo';

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <Card className="p-4 sm:p-5">
      <h2 className="text-sm font-semibold text-navy-900">{title}</h2>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
    </Card>
  );
}

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <fieldset className="sm:col-span-2">
      <legend className="mb-1.5 text-sm font-medium text-slate-700">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([v, text]) => (
          <button
            key={v}
            type="button"
            aria-pressed={value === v}
            onClick={() => onChange(v)}
            className={cn(
              'rounded-xl px-3.5 py-2 text-sm font-medium ring-1 ring-inset',
              value === v ? 'bg-navy-900 text-white ring-navy-900' : 'bg-white text-slate-700 ring-slate-300',
            )}
          >
            {text}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function TotalRow({ label, sen }: { label: string; sen: number }) {
  return (
    <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm sm:col-span-2">
      <span className="font-semibold text-charcoal-900">{label}</span>
      <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-navy-900">{formatRM(sen)}</span>
    </div>
  );
}

const AMOUNT_LABELS: Record<SalesOrderAmount, string> = {
  sellingPrice: 'Selling Price (harga jualan)',
  inspection: 'Inspection & Handling Charges',
  numberPlate: 'Number Plate',
  accessories: 'Accessories',
  extra: 'Lain-lain (baris kosong)',
  less1: '(-) Less 1',
  less2: '(-) Less 2',
  roadTax: 'Road Tax',
  registrationFee: 'Registration Fee',
  hpOwnership: 'H. P. Ownership',
  insurancePremium: 'Insurance Premium',
  ncd: 'Less : NCD (RM)',
  windscreen: 'Windscreen',
  deposit: 'Deposit',
  downpayment: 'Downpayment',
  tradeIn: 'Trade In Value',
};

export function SalesOrderPage() {
  const { id: customerId = '', orderId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const settings = useSettingsLoaded();
  const catalog = useCatalog();
  const { data: customer, loading, error } = useCustomer(customerId);
  const existing = useLiveQuery(async () => (orderId ? (await db.salesOrders.get(orderId)) ?? null : null), [orderId]);
  const scenario = useLiveQuery(
    async () => (await db.loanScenarios.where('[customerId+createdAt]').between([customerId, -Infinity], [customerId, Infinity]).last()) ?? null,
    [customerId],
  );
  const banks = useLiveQuery(() => db.banks.orderBy('sortOrder').toArray(), []);

  const [order, setOrder] = useState<SalesOrderDraft>();
  const [savedId, setSavedId] = useState<string | undefined>(orderId);
  const [busy, setBusy] = useState<string>();
  const [part, setPart] = useState<FormPart>('all');
  const [keepCopy, setKeepCopy] = useState(true);
  const [missing, setMissing] = useState<string[]>([]);

  // Build the draft once everything it depends on has loaded.
  useEffect(() => {
    if (order || !customer || !settings || !catalog || existing === undefined || scenario === undefined || banks === undefined) return;
    if (existing) {
      const { id: _i, customerId: _c, createdAt: _cr, updatedAt: _u, ...draft } = existing as SalesOrder;
      setOrder(draft);
      return;
    }
    const bankName = scenario?.bankId ? banks.find((b) => b.id === scenario.bankId)?.name : undefined;
    setOrder(prefillOrder({ customer, catalog, scenario: scenario ?? undefined, bankName, soldBy: settings.profile.name, region: settings.defaultRegion }));
  }, [order, customer, settings, catalog, existing, scenario, banks]);

  const totals = useMemo(() => (order ? computeTotals(order.amounts) : undefined), [order]);
  const variant = order?.vehicle.variantId ? catalog?.variantById.get(order.vehicle.variantId) : undefined;

  if (error) return <ErrorState message={error} />;
  if (loading || !order || !totals) return <LoadingState />;
  if (!customer) return <ErrorState message="Pelanggan tidak dijumpai" />;

  const patch = <K extends keyof SalesOrderDraft>(k: K, v: Partial<SalesOrderDraft[K]> | SalesOrderDraft[K]) =>
    setOrder((o) => o && ({ ...o, [k]: typeof v === 'object' && v !== null && !Array.isArray(v) ? { ...(o[k] as object), ...v } : v }));
  const setAmount = (k: SalesOrderAmount, sen: number | undefined) => patch('amounts', { ...order.amounts, [k]: sen });
  const money = (k: SalesOrderAmount) => <MoneyField key={k} label={AMOUNT_LABELS[k]} value={order.amounts[k]} onChange={(v) => setAmount(k, v)} />;
  const corporate = order.buyer.buyerType === 'corporate';

  const save = async (): Promise<string> => {
    const id = await salesOrderRepo.save(customerId, order, savedId);
    if (!savedId) {
      setSavedId(id);
      navigate(`/customers/${customerId}/vso/${id}`, { replace: true });
    }
    return id;
  };

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    try {
      await fn();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Operasi gagal');
    } finally {
      setBusy(undefined);
    }
  };

  const onSave = () => run('save', async () => {
    await save();
    toast.success('Sales order disimpan');
  });

  const onPdf = (mode: 'download' | 'share') => run(mode, async () => {
    const gaps = validateOrder(order);
    setMissing(gaps);
    if (gaps.length) {
      toast.error('Lengkapkan dahulu maklumat bertanda');
      return;
    }
    await save();
    const bytes = await buildSalesOrderPdf(order, await loadFormAssets(), part);
    const file = new File([bytes.slice().buffer as ArrayBuffer], salesOrderFileName(order, part), { type: 'application/pdf' });
    if (keepCopy) {
      await documentRepo.add({ customerId, typeId: 'sales_order', typeLabel: 'VSO & PDPA', mime: 'application/pdf', bytes: await file.arrayBuffer(), fileName: file.name });
    }
    await deliverFile(file, mode);
    toast.success(keepCopy ? 'PDF dijana & salinan disimpan dalam Dokumen' : 'PDF dijana');
  });

  const variants = catalog?.variants.filter((v) => v.active) ?? [];
  const modelName = (modelId: string) => catalog?.modelById.get(modelId)?.name ?? '';

  return (
    <div className="space-y-4">
      <PageHeader title="Sales Order (VSO & PDPA)" subtitle={customer.name} back={`/customers/${customerId}`} />

      {missing.length > 0 && (
        <Card className="border border-brand-200 bg-brand-50 p-4 text-sm text-brand-800" role="alert">
          Belum diisi: <b>{missing.join(', ')}</b>
        </Card>
      )}

      <Section title="Pembeli" hint="Diambil daripada rekod pelanggan / borang online. Perubahan di sini turut dikemas kini dalam rekod pelanggan.">
        <Choice label="Jenis pembeli" value={order.buyer.buyerType} options={[['individual', 'Individu'], ['corporate', 'Syarikat']]} onChange={(v) => patch('buyer', { buyerType: v })} />
        <TextField label={corporate ? 'Nama penandatangan (wakil syarikat)' : 'Nama penuh (seperti IC)'} required value={order.buyer.name} onChange={(e) => patch('buyer', { name: e.target.value })} />
        <TextField label="No. IC" inputMode="numeric" required={!corporate} value={order.buyer.icNumber} onChange={(e) => patch('buyer', { icNumber: e.target.value })} />
        {corporate && (
          <>
            <TextField label="Nama syarikat" required value={order.buyer.companyName} onChange={(e) => patch('buyer', { companyName: e.target.value })} />
            <TextField label="No. pendaftaran syarikat" required value={order.buyer.companyRegNo} onChange={(e) => patch('buyer', { companyRegNo: e.target.value })} />
          </>
        )}
        <div className="sm:col-span-2">
          <TextAreaField label="Alamat" value={order.buyer.address} onChange={(e) => patch('buyer', { address: e.target.value })} />
        </div>
      </Section>

      <Section title="Butiran order">
        <TextField label="No. VSO (dari pengedar)" hint="Boleh dibiar kosong" value={order.orderNo} onChange={(e) => patch('orderNo', e.target.value)} />
        <TextField label="Tarikh" type="date" value={toDateInput(order.date)} onChange={(e) => { const t = fromDateInput(e.target.value); if (t) patch('date', t); }} />
        <TextField label="Sold By (nama SA)" value={order.soldBy} onChange={(e) => patch('soldBy', e.target.value)} />
      </Section>

      <Section title="Kenderaan">
        <SelectField
          label="Pilih daripada katalog"
          value={order.vehicle.variantId ?? ''}
          onChange={(e) => {
            const v = catalog?.variantById.get(e.target.value);
            patch('vehicle', v
              ? { variantId: v.id, makeModel: `MITSUBISHI ${modelName(v.modelId)} ${v.name}`.replace(/\s+/g, ' '), cubicCapacity: (v.engine ?? '').split('·')[0]!.trim(), colour: '' }
              : { variantId: undefined });
          }}
        >
          <option value="">— Taip sendiri —</option>
          {variants.map((v) => <option key={v.id} value={v.id}>{modelName(v.modelId)} {v.name}</option>)}
        </SelectField>
        <TextField label="Make & Model" required value={order.vehicle.makeModel} onChange={(e) => patch('vehicle', { makeModel: e.target.value })} />
        <TextField label="Colour" list="vso-colours" value={order.vehicle.colour} onChange={(e) => patch('vehicle', { colour: e.target.value })} />
        <datalist id="vso-colours">{variant?.colors.map((c) => <option key={c} value={c} />)}</datalist>
        <TextField label="Cubic Capacity" value={order.vehicle.cubicCapacity} onChange={(e) => patch('vehicle', { cubicCapacity: e.target.value })} />
        <TextField label="Year Make" inputMode="numeric" value={order.vehicle.yearMake} onChange={(e) => patch('vehicle', { yearMake: e.target.value })} />
        <TextField label="Registration No. / Tender No." value={order.vehicle.regNo} onChange={(e) => patch('vehicle', { regNo: e.target.value })} />
      </Section>

      <Section title="Harga (RM)" hint="Jumlah dikira automatik — sama seperti susunan dalam borang.">
        {money('sellingPrice')}
        {money('inspection')}
        {money('numberPlate')}
        {money('accessories')}
        <TextField label="Keterangan baris kosong" placeholder="cth: Tinted" value={order.labels.extra} onChange={(e) => patch('labels', { extra: e.target.value })} />
        {money('extra')}
        <TotalRow label="Total Retail Price" sen={totals.totalRetail} />
        <TextField label="Keterangan Less 1" placeholder="cth: Diskaun" value={order.labels.less1} onChange={(e) => patch('labels', { less1: e.target.value })} />
        {money('less1')}
        <TextField label="Keterangan Less 2" value={order.labels.less2} onChange={(e) => patch('labels', { less2: e.target.value })} />
        {money('less2')}
        <TotalRow label="Total Retail Based Price" sen={totals.totalRetailBased} />
        {money('roadTax')}
        {money('registrationFee')}
        {money('hpOwnership')}
        <TotalRow label="Retail Price Without Insurance" sen={totals.retailWithoutInsurance} />
        {money('insurancePremium')}
        <TextField label="NCD %" inputMode="decimal" value={order.ncdPct} onChange={(e) => patch('ncdPct', e.target.value)} />
        {money('ncd')}
        {money('windscreen')}
        <TotalRow label="Net Invoice Price / OTR with Insurance" sen={totals.netInvoice} />
        {money('deposit')}
        {money('downpayment')}
        {money('tradeIn')}
        <TotalRow label="Balance Due From Finance" sen={totals.balanceFinance} />
      </Section>

      <Section title="Pembiayaan" hint={scenario ? 'Diisi daripada senario loan terakhir pelanggan.' : undefined}>
        <TextField label="Bank" list="vso-banks" value={order.finance.bank} onChange={(e) => patch('finance', { bank: e.target.value })} />
        <datalist id="vso-banks">{banks?.map((b) => <option key={b.id} value={b.name} />)}</datalist>
        <TextField label="Branch" value={order.finance.branch} onChange={(e) => patch('finance', { branch: e.target.value })} />
        <MoneyField label="Loan Amount" value={order.finance.loanAmountSen} onChange={(v) => patch('finance', { loanAmountSen: v })}
          hint={totals.balanceFinance > 0 && totals.balanceFinance !== order.finance.loanAmountSen ? `Baki untuk dibiayai: ${formatRM(totals.balanceFinance)}` : undefined} />
        <TextField label="Finance Period (bulan)" inputMode="numeric" value={order.finance.tenureMonths ?? ''} hint={tenureLabel(order.finance.tenureMonths)}
          onChange={(e) => { const n = Number(e.target.value.replace(/\D/g, '')); patch('finance', { tenureMonths: n > 0 ? Math.min(n, 120) : undefined }); }} />
        <TextField label="Interest Rate" placeholder="cth: 2.70% flat" value={order.finance.rate} onChange={(e) => patch('finance', { rate: e.target.value })} />
      </Section>

      <Section title="Penghantaran & nombor pendaftaran">
        <Choice label="Anggaran tempoh penghantaran" value={order.delivery} onChange={(v) => patch('delivery', v)}
          options={[['', 'Belum tentu'], ['1-2', '1 - 2 bulan'], ['2-3', '2 - 3 bulan'], ['3-4', '3 - 4 bulan'], ['other', 'Lain']]} />
        {order.delivery === 'other' && <TextField label="Tempoh lain" value={order.deliveryOther} onChange={(e) => patch('deliveryOther', e.target.value)} />}
        <Choice label="Pilih nombor pendaftaran sendiri?" value={order.regSelection} onChange={(v) => patch('regSelection', v)}
          options={[['', 'Belum tentu'], ['yes', 'Ya'], ['no', 'Tidak']]} />
      </Section>

      <Section title="Deposit dibayar (Agreement)">
        <MoneyField label="Amount" value={order.depositPaidSen} onChange={(v) => patch('depositPaidSen', v)} />
        <TextField label="Cash / Cheque No." placeholder="cth: Tunai" value={order.chequeNo} onChange={(e) => patch('chequeNo', e.target.value)} />
      </Section>

      <Card className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-navy-900">Persetujuan PDPA</h2>
            <p className="mt-0.5 text-xs text-slate-500">Tujuan yang dipersetujui pelanggan (ditanda dalam borang PDPA).</p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => patch('pdpaPurposes', order.pdpaPurposes.length === PDPA_PURPOSES.length ? [] : PDPA_PURPOSES.map((_, i) => i))}>
            {order.pdpaPurposes.length === PDPA_PURPOSES.length ? 'Kosongkan' : 'Pilih semua'}
          </Button>
        </div>
        <div className="mt-3 space-y-2">
          {PDPA_PURPOSES.map((p, i) => (
            <label key={p} className="flex items-start gap-3 text-sm text-charcoal-900">
              <input type="checkbox" className="mt-0.5 size-4 accent-navy-900" checked={order.pdpaPurposes.includes(i)}
                onChange={(e) => patch('pdpaPurposes', e.target.checked ? [...order.pdpaPurposes, i] : order.pdpaPurposes.filter((x) => x !== i))} />
              {p}
            </label>
          ))}
        </div>
      </Card>

      <Card className="flex flex-wrap items-center gap-3 p-4 sm:p-5">
        <SelectField label="Borang untuk dijana" value={part} onChange={(e) => setPart(e.target.value as FormPart)}>
          <option value="all">VSO + PDPA (4 muka surat)</option>
          <option value="vso">VSO sahaja</option>
          <option value="pdpa">PDPA sahaja</option>
        </SelectField>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" className="size-4 accent-navy-900" checked={keepCopy} onChange={(e) => setKeepCopy(e.target.checked)} />
          Simpan salinan PDF dalam Dokumen pelanggan
        </label>
      </Card>

      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 flex gap-2 rounded-2xl bg-white/95 p-2.5 shadow-lg ring-1 ring-slate-200 backdrop-blur lg:bottom-4">
        <Button variant="secondary" icon={<Save className="size-4" />} loading={busy === 'save'} disabled={!!busy} onClick={onSave}>Simpan</Button>
        <Button variant="secondary" size="icon" aria-label="Kongsi PDF" loading={busy === 'share'} disabled={!!busy} onClick={() => onPdf('share')}><Share2 className="size-4" /></Button>
        <Button className="flex-1" icon={<FileDown className="size-4" />} loading={busy === 'download'} disabled={!!busy} onClick={() => onPdf('download')}>Jana PDF</Button>
      </div>
    </div>
  );
}
