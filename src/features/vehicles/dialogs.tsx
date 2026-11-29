import { useEffect, useState, type FormEvent } from 'react';
import { PRICE_REGIONS, type PriceRegion, type VehicleModel, type VehiclePrice, type VehicleVariant } from '@/core/db/types';
import { formatDate, fromDateInput, startOfDay, toDateInput } from '@/core/format';
import { formatRM } from '@/core/money';
import { Badge, Button, Dialog, EmptyState, MoneyField, SelectField, TextAreaField, TextField, useConfirm, useToast } from '@/components/ui';
import { useSettings } from '@/features/settings/useSettings';
import { Trash2, History } from 'lucide-react';
import { REGION_LABELS } from './vehicleLabels';
import { currentPrice, vehicleRepo } from './vehicleRepo';

function useSubmit(onDone: () => void) {
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const submit = async (fn: () => Promise<unknown>, ok: string) => {
    setSaving(true);
    try {
      await fn();
      toast.success(ok);
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  };
  return { saving, submit };
}

// ───────────── Model ─────────────

export function ModelDialog({ open, onClose, model }: { open: boolean; onClose: () => void; model?: VehicleModel }) {
  const settings = useSettings();
  const [name, setName] = useState('');
  const [segment, setSegment] = useState('');
  const [description, setDescription] = useState('');
  const [active, setActive] = useState(true);
  const [error, setError] = useState<string>();
  const { saving, submit } = useSubmit(onClose);

  useEffect(() => {
    if (!open) return;
    setName(model?.name ?? '');
    setSegment(model?.segment ?? settings.vehicleSegments[0] ?? '');
    setDescription(model?.description ?? '');
    setActive(model?.active ?? true);
    setError(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, model]);

  const segments = segment && !settings.vehicleSegments.includes(segment) ? [...settings.vehicleSegments, segment] : settings.vehicleSegments;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Nama model diperlukan');
    const input = { name, segment, description: description.trim() || undefined, active };
    submit(() => (model ? vehicleRepo.updateModel(model.id, input) : vehicleRepo.createModel(input)), model ? 'Model dikemas kini' : 'Model ditambah');
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      dismissable={!saving}
      title={model ? 'Edit Model' : 'Model Baharu'}
      footer={<><Button variant="secondary" onClick={onClose}>Batal</Button><Button type="submit" form="model-form" loading={saving}>Simpan</Button></>}
    >
      <form id="model-form" onSubmit={onSubmit} className="space-y-4" noValidate>
        <TextField label="Nama model" required placeholder="cth: Triton" value={name} onChange={(e) => { setName(e.target.value); setError(undefined); }} error={error} />
        <SelectField label="Segmen" value={segment} onChange={(e) => setSegment(e.target.value)}>
          {segments.map((s) => <option key={s} value={s}>{s}</option>)}
        </SelectField>
        <TextAreaField label="Penerangan" value={description} onChange={(e) => setDescription(e.target.value)} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-navy-900" checked={active} onChange={(e) => setActive(e.target.checked)} /> Aktif (dijual)</label>
      </form>
    </Dialog>
  );
}

// ───────────── Variant ─────────────

export function VariantDialog({ open, onClose, modelId, variant }: { open: boolean; onClose: () => void; modelId: string; variant?: VehicleVariant }) {
  const [f, setF] = useState({ name: '', transmission: '', fuel: '', engine: '', seats: '', colors: '', specs: '', active: true });
  const [error, setError] = useState<string>();
  const { saving, submit } = useSubmit(onClose);

  useEffect(() => {
    if (!open) return;
    setF({
      name: variant?.name ?? '',
      transmission: variant?.transmission ?? '',
      fuel: variant?.fuel ?? '',
      engine: variant?.engine ?? '',
      seats: variant?.seats?.toString() ?? '',
      colors: variant?.colors.join(', ') ?? '',
      specs: variant?.specs ?? '',
      active: variant?.active ?? true,
    });
    setError(undefined);
  }, [open, variant]);

  const set = (k: keyof typeof f, v: string | boolean) => setF((s) => ({ ...s, [k]: v }));

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!f.name.trim()) return setError('Nama varian diperlukan');
    const seats = f.seats.trim() ? Number(f.seats) : undefined;
    if (seats !== undefined && (!Number.isInteger(seats) || seats < 1 || seats > 60)) return setError('Bilangan tempat duduk tidak sah');
    const input = {
      modelId,
      name: f.name,
      transmission: f.transmission.trim() || undefined,
      fuel: f.fuel.trim() || undefined,
      engine: f.engine.trim() || undefined,
      seats,
      colors: f.colors.split(',').map((c) => c.trim()).filter(Boolean),
      specs: f.specs.trim() || undefined,
      active: f.active,
    };
    submit(() => (variant ? vehicleRepo.updateVariant(variant.id, input) : vehicleRepo.createVariant(input)), variant ? 'Varian dikemas kini' : 'Varian ditambah');
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      dismissable={!saving}
      title={variant ? 'Edit Varian' : 'Varian Baharu'}
      size="lg"
      footer={<><Button variant="secondary" onClick={onClose}>Batal</Button><Button type="submit" form="variant-form" loading={saving}>Simpan</Button></>}
    >
      <form id="variant-form" onSubmit={onSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
        <div className="sm:col-span-2"><TextField label="Nama varian" required placeholder="cth: 2.4 Athlete 4WD AT" value={f.name} onChange={(e) => { set('name', e.target.value); setError(undefined); }} error={error} /></div>
        <TextField label="Transmisi" placeholder="AT / MT / CVT" value={f.transmission} onChange={(e) => set('transmission', e.target.value)} />
        <TextField label="Bahan api" placeholder="Petrol / Diesel / PHEV" value={f.fuel} onChange={(e) => set('fuel', e.target.value)} />
        <TextField label="Enjin" placeholder="cth: 2.4L MIVEC Turbo Diesel" value={f.engine} onChange={(e) => set('engine', e.target.value)} />
        <TextField label="Tempat duduk" inputMode="numeric" value={f.seats} onChange={(e) => set('seats', e.target.value.replace(/\D/g, ''))} />
        <div className="sm:col-span-2"><TextField label="Warna" hint="Asingkan dengan koma" placeholder="Putih, Hitam, Merah" value={f.colors} onChange={(e) => set('colors', e.target.value)} /></div>
        <div className="sm:col-span-2"><TextAreaField label="Spesifikasi / ciri utama" rows={4} value={f.specs} onChange={(e) => set('specs', e.target.value)} /></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-navy-900" checked={f.active} onChange={(e) => set('active', e.target.checked)} /> Aktif (dijual)</label>
      </form>
    </Dialog>
  );
}

// ───────────── Price ─────────────

export function PriceDialog({ open, onClose, variant, defaultRegion }: { open: boolean; onClose: () => void; variant?: VehicleVariant; defaultRegion: PriceRegion }) {
  const [region, setRegion] = useState<PriceRegion>(defaultRegion);
  const [price, setPrice] = useState<number | undefined>();
  const [date, setDate] = useState(toDateInput(startOfDay()));
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const { saving, submit } = useSubmit(onClose);

  useEffect(() => {
    if (!open) return;
    setRegion(defaultRegion);
    setPrice(undefined);
    setDate(toDateInput(startOfDay()));
    setNote('');
    setError(undefined);
  }, [open, defaultRegion]);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!variant) return;
    if (!price || price <= 0) return setError('Masukkan harga OTR');
    const effectiveFrom = fromDateInput(date);
    if (effectiveFrom === undefined) return setError('Tarikh berkuat kuasa tidak sah');
    submit(() => vehicleRepo.addPrice({ variantId: variant.id, region, otrPriceSen: price, effectiveFrom, note: note.trim() || undefined }), 'Harga disimpan');
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      dismissable={!saving}
      title={`Harga – ${variant?.name ?? ''}`}
      footer={<><Button variant="secondary" onClick={onClose}>Batal</Button><Button type="submit" form="price-form" loading={saving}>Simpan harga</Button></>}
    >
      <form id="price-form" onSubmit={onSubmit} className="space-y-4" noValidate>
        <SelectField label="Wilayah" value={region} onChange={(e) => setRegion(e.target.value as PriceRegion)}>
          {PRICE_REGIONS.map((r) => <option key={r} value={r}>{REGION_LABELS[r]}</option>)}
        </SelectField>
        <MoneyField label="Harga OTR (RM)" required value={price} onChange={(v) => { setPrice(v); setError(undefined); }} error={error} hint="Harga tidak dihardcode – sentiasa rujuk senarai harga terkini pengedar." />
        <TextField label="Berkuat kuasa mulai" type="date" value={date} onChange={(e) => setDate(e.target.value)} hint="Harga lama disimpan sebagai sejarah." />
        <TextField label="Catatan" placeholder="cth: Tanpa insurans, senarai harga Nov 2026" value={note} onChange={(e) => setNote(e.target.value)} />
      </form>
    </Dialog>
  );
}

export function PriceHistoryDialog({ open, onClose, variant, prices }: { open: boolean; onClose: () => void; variant?: VehicleVariant; prices: VehiclePrice[] }) {
  const confirm = useConfirm();
  const toast = useToast();
  const now = Date.now();
  const sorted = [...prices].sort((a, b) => a.region.localeCompare(b.region) || b.effectiveFrom - a.effectiveFrom);
  const currentIds = new Set(PRICE_REGIONS.map((r) => currentPrice(prices, r, now)?.id).filter(Boolean));

  return (
    <Dialog open={open} onClose={onClose} title={`Sejarah harga – ${variant?.name ?? ''}`} footer={<Button variant="secondary" onClick={onClose}>Tutup</Button>}>
      {sorted.length === 0 ? (
        <EmptyState icon={History} title="Tiada rekod harga" className="py-6" />
      ) : (
        <ul className="divide-y divide-slate-100">
          {sorted.map((p) => (
            <li key={p.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-navy-900">{formatRM(p.otrPriceSen)}</span>
                  <Badge>{REGION_LABELS[p.region]}</Badge>
                  {currentIds.has(p.id) && <Badge tone="green">Semasa</Badge>}
                  {p.effectiveFrom > now && <Badge tone="amber">Akan datang</Badge>}
                </div>
                <p className="text-xs text-slate-500">Mulai {formatDate(p.effectiveFrom)}{p.note && ` · ${p.note}`}</p>
              </div>
              <button
                type="button"
                aria-label="Padam harga"
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-brand-700"
                onClick={async () => {
                  if (!(await confirm({ title: 'Padam rekod harga?', message: `${formatRM(p.otrPriceSen)} (${REGION_LABELS[p.region]}) akan dipadam.`, confirmLabel: 'Padam', tone: 'danger' }))) return;
                  try {
                    await vehicleRepo.removePrice(p.id);
                    toast.success('Rekod harga dipadam');
                  } catch (e) {
                    toast.error(e instanceof Error ? e.message : 'Gagal memadam');
                  }
                }}
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
