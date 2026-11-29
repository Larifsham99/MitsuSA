import { Car, History, Pencil, Plus, Tag, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { PRICE_REGIONS, type VehicleVariant } from '@/core/db/types';
import { formatDate } from '@/core/format';
import { formatRM } from '@/core/money';
import { Badge, Button, Card, EmptyState, LinkButton, LoadingState, PageHeader, useConfirm, useToast } from '@/components/ui';
import { useSettings } from '@/features/settings/useSettings';
import { ModelDialog, PriceDialog, PriceHistoryDialog, VariantDialog } from './dialogs';
import { useCatalog } from './hooks';
import { REGION_LABELS } from './vehicleLabels';
import { currentPrice, upcomingPrice, vehicleRepo } from './vehicleRepo';

export function ModelDetailPage() {
  const { modelId = '' } = useParams();
  const catalog = useCatalog();
  const settings = useSettings();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const [editModel, setEditModel] = useState(false);
  const [variantDialog, setVariantDialog] = useState<{ open: boolean; variant?: VehicleVariant }>({ open: false });
  const [priceFor, setPriceFor] = useState<VehicleVariant>();
  const [historyFor, setHistoryFor] = useState<VehicleVariant>();

  if (!catalog) return <LoadingState />;
  const model = catalog.modelById.get(modelId);
  if (!model) {
    return <Card><EmptyState icon={Car} title="Model tidak dijumpai" action={<LinkButton to="/vehicles" variant="secondary">Ke katalog</LinkButton>} /></Card>;
  }
  const variants = catalog.variants.filter((v) => v.modelId === model.id);

  const removeModel = async () => {
    const ok = await confirm({
      title: `Padam ${model.name}?`,
      message: `${variants.length} varian dan semua sejarah harga akan dipadam. Pelanggan yang berminat model ini akan ditetapkan kepada "Belum pasti".`,
      confirmLabel: 'Padam',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await vehicleRepo.removeModel(model.id);
      toast.success('Model dipadam');
      navigate('/vehicles', { replace: true });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Gagal memadam');
    }
  };

  const removeVariant = async (v: VehicleVariant) => {
    if (!(await confirm({ title: `Padam varian ${v.name}?`, message: 'Varian dan sejarah harganya akan dipadam.', confirmLabel: 'Padam', tone: 'danger' }))) return;
    try {
      await vehicleRepo.removeVariant(v.id);
      toast.success('Varian dipadam');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Gagal memadam');
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={model.name}
        subtitle={`${model.segment}${model.active ? '' : ' · Tidak aktif'}`}
        back="/vehicles"
        actions={
          <>
            <Button variant="secondary" size="sm" icon={<Pencil className="size-4" />} onClick={() => setEditModel(true)}>Edit</Button>
            <Button variant="danger" size="icon" aria-label="Padam model" onClick={removeModel}><Trash2 className="size-4" /></Button>
          </>
        }
      />
      {model.description && <Card className="p-4 text-sm whitespace-pre-line text-slate-600">{model.description}</Card>}

      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-navy-900">Varian ({variants.length})</h2>
        <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setVariantDialog({ open: true })}>Varian</Button>
      </div>

      {variants.length === 0 ? (
        <Card><EmptyState icon={Tag} title="Tiada varian" description="Tambah varian untuk menetapkan harga OTR." action={<Button icon={<Plus className="size-4" />} onClick={() => setVariantDialog({ open: true })}>Tambah varian</Button>} /></Card>
      ) : (
        <div className="space-y-3">
          {variants.map((v) => {
            const prices = catalog.pricesByVariant.get(v.id) ?? [];
            return (
              <Card key={v.id} className="p-4" data-testid="variant-card">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-navy-900">{v.name}</h3>
                      {!v.active && <Badge>Tidak aktif</Badge>}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">{[v.engine, v.transmission, v.fuel, v.seats && `${v.seats} tempat duduk`].filter(Boolean).join(' · ') || 'Tiada spesifikasi'}</p>
                    {v.colors.length > 0 && <p className="mt-1 text-xs text-slate-500">Warna: {v.colors.join(', ')}</p>}
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button variant="ghost" size="icon" aria-label={`Edit ${v.name}`} onClick={() => setVariantDialog({ open: true, variant: v })}><Pencil className="size-4" /></Button>
                    <Button variant="ghost" size="icon" aria-label={`Padam ${v.name}`} onClick={() => removeVariant(v)}><Trash2 className="size-4" /></Button>
                  </div>
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {PRICE_REGIONS.map((r) => {
                    const cur = currentPrice(prices, r);
                    const next = upcomingPrice(prices, r);
                    return (
                      <div key={r} className="rounded-xl bg-slate-50 px-3 py-2">
                        <dt className="text-[11px] font-medium text-slate-500">{REGION_LABELS[r]}</dt>
                        <dd className="text-sm font-semibold text-navy-900">{cur ? formatRM(cur.otrPriceSen) : <span className="font-normal text-slate-400">—</span>}</dd>
                        {next && <dd className="text-[11px] text-amber-700">{formatRM(next.otrPriceSen)} mulai {formatDate(next.effectiveFrom, 'short')}</dd>}
                      </div>
                    );
                  })}
                </dl>
                {v.specs && <p className="mt-3 text-sm whitespace-pre-line text-slate-600">{v.specs}</p>}
                <div className="mt-3 flex gap-2">
                  <Button size="sm" variant="navy" icon={<Plus className="size-4" />} onClick={() => setPriceFor(v)}>Kemas kini harga</Button>
                  <Button size="sm" variant="secondary" icon={<History className="size-4" />} onClick={() => setHistoryFor(v)}>Sejarah ({prices.length})</Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ModelDialog open={editModel} onClose={() => setEditModel(false)} model={model} />
      <VariantDialog open={variantDialog.open} onClose={() => setVariantDialog({ open: false })} modelId={model.id} variant={variantDialog.variant} />
      <PriceDialog open={!!priceFor} onClose={() => setPriceFor(undefined)} variant={priceFor} defaultRegion={settings.defaultRegion} />
      <PriceHistoryDialog open={!!historyFor} onClose={() => setHistoryFor(undefined)} variant={historyFor} prices={historyFor ? (catalog.pricesByVariant.get(historyFor.id) ?? []) : []} />
    </div>
  );
}
