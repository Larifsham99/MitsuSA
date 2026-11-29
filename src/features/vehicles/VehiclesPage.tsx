import { Car, ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PRICE_REGIONS, type PriceRegion } from '@/core/db/types';
import { formatRM } from '@/core/money';
import { Badge, Button, Card, EmptyState, ListSkeleton, PageHeader, SelectField } from '@/components/ui';
import { useSettings } from '@/features/settings/useSettings';
import { LoadCatalogButton } from '@/features/demo/SampleDataButtons';
import { ModelDialog } from './dialogs';
import { useCatalog } from './hooks';
import { REGION_LABELS } from './vehicleLabels';
import { currentPrice } from './vehicleRepo';

export function VehiclesPage() {
  const catalog = useCatalog();
  const settings = useSettings();
  const [regionOverride, setRegion] = useState<PriceRegion>();
  const region = regionOverride ?? settings.defaultRegion;
  const [adding, setAdding] = useState(false);

  return (
    <div>
      <PageHeader title="Katalog Kenderaan" subtitle="Model, varian dan harga OTR" actions={<Button icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Model</Button>} />

      {!catalog ? (
        <ListSkeleton />
      ) : catalog.models.length === 0 ? (
        <Card>
          <EmptyState
            icon={Car}
            title="Katalog masih kosong"
            description="Tambah model, kemudian varian dan harga OTR mengikut senarai harga terkini pengedar anda."
            action={<div className="flex flex-col items-center gap-2"><Button icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Tambah model</Button><LoadCatalogButton /></div>}
          />
        </Card>
      ) : (
        <>
          <div className="mb-3 max-w-xs">
            <SelectField label="Harga untuk wilayah" value={region} onChange={(e) => setRegion(e.target.value as PriceRegion)}>
              {PRICE_REGIONS.map((r) => <option key={r} value={r}>{REGION_LABELS[r]}</option>)}
            </SelectField>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {catalog.models.map((m) => {
              const variants = catalog.variants.filter((v) => v.modelId === m.id);
              const prices = variants
                .filter((v) => v.active)
                .map((v) => currentPrice(catalog.pricesByVariant.get(v.id) ?? [], region)?.otrPriceSen)
                .filter((p): p is number => p !== undefined);
              const from = prices.length ? Math.min(...prices) : undefined;
              return (
                <Link key={m.id} to={`/vehicles/${m.id}`} data-testid="model-card">
                  <Card className="flex items-center gap-4 p-4 transition-shadow hover:shadow-raised">
                    <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-white">
                      <Car className="size-6" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate font-semibold text-navy-900">{m.name}</p>
                        {!m.active && <Badge tone="slate">Tidak aktif</Badge>}
                      </div>
                      <p className="text-sm text-slate-500">{m.segment} · {variants.length} varian</p>
                      <p className="mt-0.5 text-sm font-semibold text-brand-700">{from !== undefined ? `Dari ${formatRM(from, { decimals: false })}` : <span className="font-normal text-slate-400">Harga belum ditetapkan</span>}</p>
                    </div>
                    <ChevronRight className="size-5 text-slate-300" />
                  </Card>
                </Link>
              );
            })}
          </div>
        </>
      )}
      <ModelDialog open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}
