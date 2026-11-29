/**
 * Optional sample data, loaded only when the user presses "Muat data contoh".
 * Prices are REFERENCE figures (Peninsular OTR without insurance) compiled from Malaysian motoring media,
 * Nov 2026 — they are stored as normal, editable catalog prices with a note, never used as hidden defaults.
 * Only variants confirmed by more than one source are included.
 */
import { db, type MitsuDB } from '@/core/db/db';
import type { ID } from '@/core/db/types';
import { startOfDay } from '@/core/format';
import { createVehicleRepo } from '@/features/vehicles/vehicleRepo';
import { createCustomerRepo } from '@/features/customers/customerRepo';
import { createFollowUpRepo } from '@/features/followups/followUpRepo';
import { createScenarioRepo } from '@/features/loan/scenarioRepo';

export const SAMPLE_PRICE_NOTE = 'Harga rujukan media (Nov 2026) – sahkan dengan senarai harga pengedar';

interface SampleVariant { name: string; priceRM: number; transmission: string; fuel: string; engine: string; seats?: number }
interface SampleModel { name: string; segment: string; description: string; variants: SampleVariant[] }

export const SAMPLE_CATALOG: SampleModel[] = [
  {
    name: 'Xforce',
    segment: 'SUV',
    description: 'SUV segmen B, dipasang tempatan (CKD). Dilancarkan di Malaysia April 2026.',
    variants: [
      { name: 'Urban', priceRM: 109_980, transmission: 'CVT', fuel: 'Petrol', engine: '1.5L', seats: 5 },
      { name: 'Ultimate', priceRM: 119_980, transmission: 'CVT', fuel: 'Petrol', engine: '1.5L', seats: 5 },
    ],
  },
  {
    name: 'Xpander',
    segment: 'MPV',
    description: 'MPV 7 tempat duduk.',
    variants: [
      { name: 'Base', priceRM: 99_980, transmission: '4AT', fuel: 'Petrol', engine: '1.5L', seats: 7 },
      { name: 'Plus', priceRM: 109_980, transmission: '4AT', fuel: 'Petrol', engine: '1.5L', seats: 7 },
    ],
  },
  {
    name: 'Triton',
    segment: 'Pickup',
    description: 'Pikap. Spesifikasi kuasa & pemacu berbeza ikut varian – rujuk brosur pengedar.',
    variants: [
      { name: 'Single Cab MT', priceRM: 101_980, transmission: 'MT', fuel: 'Diesel', engine: '2.4L' },
      { name: 'Single Cab AT', priceRM: 107_980, transmission: 'AT', fuel: 'Diesel', engine: '2.4L' },
      { name: 'GL MT', priceRM: 114_980, transmission: 'MT', fuel: 'Diesel', engine: '2.4L', seats: 5 },
      { name: 'GL AT', priceRM: 116_980, transmission: 'AT', fuel: 'Diesel', engine: '2.4L', seats: 5 },
      { name: 'Premium AT', priceRM: 145_980, transmission: 'AT', fuel: 'Diesel', engine: '2.4L', seats: 5 },
      { name: 'Athlete AT', priceRM: 159_980, transmission: 'AT', fuel: 'Diesel', engine: '2.4L', seats: 5 },
    ],
  },
];

export interface SampleResult { modelsAdded: number; variantsAdded: number; pricesAdded: number }

/** Idempotent: existing models/variants (matched by name, case-insensitive) are left untouched. */
export async function loadSampleCatalog(database: MitsuDB = db, now = Date.now()): Promise<SampleResult> {
  const repo = createVehicleRepo(database);
  const res: SampleResult = { modelsAdded: 0, variantsAdded: 0, pricesAdded: 0 };
  for (const m of SAMPLE_CATALOG) {
    const existing = (await database.vehicleModels.toArray()).find((x) => x.name.toLowerCase() === m.name.toLowerCase());
    let modelId: ID;
    if (existing) modelId = existing.id;
    else {
      modelId = await repo.createModel({ name: m.name, segment: m.segment, description: m.description, active: true });
      res.modelsAdded++;
    }
    const variants = await database.vehicleVariants.where('modelId').equals(modelId).toArray();
    for (const v of m.variants) {
      if (variants.some((x) => x.name.toLowerCase() === v.name.toLowerCase())) continue;
      const variantId = await repo.createVariant({
        modelId, name: v.name, transmission: v.transmission, fuel: v.fuel, engine: v.engine, seats: v.seats, colors: [], active: true,
      });
      res.variantsAdded++;
      await repo.addPrice({ variantId, region: 'peninsular', otrPriceSen: v.priceRM * 100, effectiveFrom: startOfDay(now), note: SAMPLE_PRICE_NOTE });
      res.pricesAdded++;
    }
  }
  return res;
}

export const DEMO_CUSTOMER_NAME = 'Ahmad Demo bin Contoh';

/**
 * Creates one clearly-labelled fictional customer (tag "demo") interested in the Xpander Plus,
 * with a call note, a follow-up tomorrow and a saved loan scenario (illustrative rate, not a bank offer).
 * Loads the sample catalog first if needed. Returns the customer id.
 */
export async function createDemoCustomer(key: CryptoKey, database: MitsuDB = db): Promise<ID> {
  await loadSampleCatalog(database);
  const model = (await database.vehicleModels.toArray()).find((m) => m.name.toLowerCase() === 'xpander')!;
  const variant = (await database.vehicleVariants.where('modelId').equals(model.id).toArray()).find((v) => v.name.toLowerCase() === 'plus');
  const priceRow = variant ? (await database.vehiclePrices.where('variantId').equals(variant.id).toArray()).sort((a, b) => b.effectiveFrom - a.effectiveFrom)[0] : undefined;

  const customers = createCustomerRepo(database);
  const id = await customers.create(key, {
    name: DEMO_CUSTOMER_NAME,
    phone: '60100000000',
    status: 'prospect',
    source: 'Walk-in',
    tags: ['demo'],
    occupation: 'Eksekutif',
    employer: 'Syarikat Contoh Sdn Bhd',
    monthlyIncomeSen: 650_000,
    interestedModelId: model.id,
    interestedVariantId: variant?.id,
    notes: 'PELANGGAN DEMO – rekod contoh untuk mencuba aplikasi. Boleh dipadam.',
  });
  await customers.addNote(key, id, 'call', 'Berminat Xpander Plus untuk keluarga, minta anggaran ansuran 9 tahun.');
  const tomorrow = startOfDay(Date.now()) + 86_400_000 + 10 * 3_600_000;
  await createFollowUpRepo(database).create(key, { customerId: id, type: 'call', dueAt: tomorrow, note: 'Hantar sebut harga & tanya bila boleh test drive' });
  if (priceRow) {
    const price = priceRow.otrPriceSen;
    await createScenarioRepo(database).save(
      {
        customerId: id,
        label: 'Contoh: Xpander Plus · 9 thn · deposit 10% (kadar andaian)',
        modelId: model.id,
        variantId: variant!.id,
        input: { priceSen: price, discountSen: 0, downpaymentSen: Math.round(price * 0.1), ratePct: 2.6, rateType: 'flat', tenureMonths: 108 },
      },
      { rounding: 'nearest' },
    );
  }
  return id;
}
