import { beforeEach, describe, expect, it } from 'vitest';
import { MitsuDB } from '@/core/db/db';
import { createCustomerRepo } from '@/features/customers/customerRepo';
import { createVehicleRepo } from '@/features/vehicles/vehicleRepo';
import { valuesToSubmission, type FormValues } from './formLink';
import { FORM_SOURCE, applySubmission, findMatch } from './importForm';

let d: MitsuDB;
beforeEach(async () => { d = new MitsuDB(`form-${Math.random()}`); await d.open(); });

const v: FormValues = { salutation: 'Puan', name: 'Siti Aminah', phone: '0198887777', icNumber: '', email: '', occupation: 'Jururawat', employer: '', income: '5200', address: '', model: 'Xpander', notes: 'Hujung minggu', consent: true };

describe('importing a customer form', () => {
  it('creates a new lead with salutation, mapped model and a timeline entry', async () => {
    const mid = await createVehicleRepo(d).createModel({ name: 'Xpander', segment: 'MPV', active: true });
    const s = valuesToSubmission(v);
    expect(await findMatch(s, d)).toEqual({});
    const id = await applySubmission(s, {}, d);
    const c = (await d.customers.get(id))!;
    expect(c).toMatchObject({ salutation: 'Puan', name: 'Siti Aminah', phone: '60198887777', source: FORM_SOURCE, status: 'lead', interestedModelId: mid, monthlyIncomeSen: 520_000, notes: 'Dari borang: Hujung minggu' });
    expect((await d.activities.where('customerId').equals(id).toArray()).some((a) => a.summary.includes('borang'))).toBe(true);
  });

  it('updates the referenced customer without erasing fields the form left blank', async () => {
    const id = await createCustomerRepo(d).create({ name: 'Siti', phone: '60111111111', status: 'booking', source: 'Walk-in', tags: ['vip'], icNumber: '900101145678', notes: 'Nota SA' });
    const s = valuesToSubmission(v, id);
    expect((await findMatch(s, d)).by).toBe('ref');
    await applySubmission(s, { updateId: id }, d);
    const c = (await d.customers.get(id))!;
    expect(c).toMatchObject({ name: 'Siti Aminah', phone: '60198887777', status: 'booking', source: 'Walk-in', tags: ['vip'], icNumber: '900101145678', occupation: 'Jururawat', salutation: 'Puan' });
    expect(c.notes).toBe('Nota SA\nDari borang: Hujung minggu');
  });

  it('matches an existing customer by phone when there is no ref', async () => {
    const id = await createCustomerRepo(d).create({ name: 'X', phone: '60198887777', status: 'lead', source: '', tags: [] });
    expect(await findMatch(valuesToSubmission(v), d)).toMatchObject({ by: 'phone', customer: { id } });
  });
});
