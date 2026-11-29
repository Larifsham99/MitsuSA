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

interface SampleVariant { name: string; priceRM: number; transmission: string; fuel: string; engine: string; seats?: number; colors: string[]; specs?: string }
interface SampleModel { name: string; segment: string; description: string; variants: SampleVariant[] }

/** Specs & colours: official Mitsubishi Motors Malaysia brochures. Prices: Malaysian motoring media (see note). */
const XF_COLORS = ['Graphite Gray', 'Diamond Black Mica', 'Red Metallic', 'Quartz White Pearl'];
const XP_COLORS = ['Graphite Gray', 'Red Metallic', 'Diamond Black Mica', 'Quartz White Pearl'];

export const SAMPLE_CATALOG: SampleModel[] = [
  {
    name: 'Xforce',
    segment: 'SUV',
    description: 'SUV segmen B, dipasang tempatan (CKD). 1.5L MIVEC 105PS / 141Nm, CVT, rim 18", ground clearance 222mm.',
    variants: [
      { name: 'Urban', priceRM: 109_980, transmission: 'CVT', fuel: 'Petrol', engine: '1.5L MIVEC · 105PS / 141Nm', seats: 5, colors: XF_COLORS,
        specs: 'Skrin sentuh 8" (Apple CarPlay & Android Auto berwayar), 6 pembesar suara, meter TFT 4.2", tempat duduk leatherette anti-haba.' },
      { name: 'Ultimate', priceRM: 119_980, transmission: 'CVT', fuel: 'Petrol', engine: '1.5L MIVEC · 105PS / 141Nm', seats: 5, colors: XF_COLORS,
        specs: 'Skrin 12.3" (CarPlay & Android Auto tanpa wayar), Dynamic Sound Yamaha Premium 8 pembesar suara, meter digital 8", pengecas tanpa wayar, power tailgate kick-motion, Drive Mode (Normal/Wet/Gravel/Mud), Adaptive Cruise Control.' },
    ],
  },
  {
    name: 'Xpander',
    segment: 'MPV',
    description: 'MPV 3 baris. 1.5L MIVEC 105PS / 141Nm, automatik 4-kelajuan.',
    variants: [
      { name: 'Standard', priceRM: 99_980, transmission: '4AT', fuel: 'Petrol', engine: '1.5L MIVEC · 105PS / 141Nm', seats: 7, colors: XP_COLORS,
        specs: 'Bumper aksen hitam, lampu T-shape LED.' },
      { name: 'Plus', priceRM: 109_980, transmission: '4AT', fuel: 'Petrol', engine: '1.5L MIVEC · 105PS / 141Nm', seats: 7, colors: XP_COLORS,
        specs: 'Bumper aksen perak, kamera 360°, pengecas tanpa wayar.' },
    ],
  },
  {
    name: 'Triton',
    segment: 'Pickup',
    description: 'Pikap. Double cab: 2.4L 4N16 turbo diesel, 4WD. Single cab tiada dalam brosur double cab – sahkan spesifikasi dengan pengedar.',
    variants: [
      { name: 'Athlete AT', priceRM: 159_980, transmission: '6AT', fuel: 'Diesel', engine: '2.4L 4N16 MIVEC two-stage turbo · 204PS / 470Nm', seats: 5,
        colors: ['Yamabuki Orange', 'Jet Black Mica', 'White Diamond'],
        specs: 'Super Select II 4WD (7 mod pemanduan), rim 18" gloss black, Adaptive Cruise Control, 7 beg udara, tempat duduk suede knit & leatherette.' },
      { name: 'Premium AT', priceRM: 145_980, transmission: '6AT', fuel: 'Diesel', engine: '2.4L 4N16 turbo · 184PS / 430Nm', seats: 5,
        colors: ['White Diamond', 'Graphite Gray'],
        specs: 'Easy Select 4WD, rim 18" silver, lampu LED, tempat duduk kulit, 7 beg udara, FCM/BSW/LDW.' },
      { name: 'GL AT', priceRM: 116_980, transmission: '6AT', fuel: 'Diesel', engine: '2.4L 4N16 turbo · 184PS / 430Nm', seats: 5,
        colors: ['Solid White', 'Blade Silver'], specs: 'Easy Select 4WD, rim 16" silver, lampu halogen, 3 beg udara, tempat duduk fabrik.' },
      { name: 'GL MT', priceRM: 114_980, transmission: '6MT', fuel: 'Diesel', engine: '2.4L 4N16 turbo · 184PS / 430Nm', seats: 5,
        colors: ['Solid White', 'Blade Silver'], specs: 'Easy Select 4WD, rim 16" silver, lampu halogen, 3 beg udara, tempat duduk fabrik.' },
      { name: 'Single Cab AT', priceRM: 107_980, transmission: 'AT', fuel: 'Diesel', engine: '2.4L', colors: [] },
      { name: 'Single Cab MT', priceRM: 101_980, transmission: 'MT', fuel: 'Diesel', engine: '2.4L', colors: [] },
    ],
  },
];

export interface SampleResult { modelsAdded: number; variantsAdded: number; pricesAdded: number; variantsUpdated: number }

/** Idempotent: existing models/variants (matched by name, case-insensitive) are left untouched. */
export async function loadSampleCatalog(database: MitsuDB = db, now = Date.now()): Promise<SampleResult> {
  const repo = createVehicleRepo(database);
  const res: SampleResult = { modelsAdded: 0, variantsAdded: 0, pricesAdded: 0, variantsUpdated: 0 };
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
      const found = variants.find((x) => x.name.toLowerCase() === v.name.toLowerCase() || (v.name === 'Standard' && x.name.toLowerCase() === 'base'));
      if (found) {
        // Only fill fields the user left empty — never overwrite their edits.
        const patch: Partial<typeof found> = {};
        if (!found.colors.length && v.colors.length) patch.colors = v.colors;
        if (!found.specs && v.specs) patch.specs = v.specs;
        if ((!found.engine || found.engine === '1.5L' || found.engine === '2.4L') && v.engine !== found.engine) patch.engine = v.engine;
        if (!found.transmission || found.transmission === 'AT' || found.transmission === 'MT') if (v.transmission !== found.transmission) patch.transmission = v.transmission;
        if (Object.keys(patch).length) {
          await database.vehicleVariants.update(found.id, { ...patch, updatedAt: Date.now() });
          res.variantsUpdated++;
        }
        continue;
      }
      const variantId = await repo.createVariant({
        modelId, name: v.name, transmission: v.transmission, fuel: v.fuel, engine: v.engine, seats: v.seats, colors: v.colors, specs: v.specs, active: true,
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
