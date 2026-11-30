import { beforeEach, describe, expect, it } from 'vitest';
import { MitsuDB } from '@/core/db/db';
import { createCustomerRepo } from '@/features/customers/customerRepo';
import { createVehicleRepo } from '@/features/vehicles/vehicleRepo';
import { valuesToSubmission, type FormValues } from './formLink';
import { FORM_SOURCE, applySubmission, findMatch } from './importForm';

let d: MitsuDB;
beforeEach(async () => { d = new MitsuDB(`form-${Math.random()}`); await d.open(); });

const v: FormValues = { salutation: 'Puan', name: 'Siti Aminah', phone: '0198887777', icNumber: '', email: '', occupation: 'Jururawat', employer: '', income: '5200', address: '', model: 'Xpander', notes: 'Hujung minggu', consent: true, buyerType: 'individual', companyName: '', companyRegNo: '', pdpa: [] };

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

  it('stores PDPA purposes and company details, and a later customer edit keeps them', async () => {
    const s = valuesToSubmission({ ...v, buyerType: 'corporate', companyName: 'Siti Enterprise', companyRegNo: 'SA0123456-X', pdpa: [0, 1, 2] }, undefined, 5000);
    const id = await applySubmission(s, {}, d);
    const repo = createCustomerRepo(d);
    expect(await repo.get(id)).toMatchObject({ buyerType: 'corporate', companyName: 'Siti Enterprise', companyRegNo: 'SA0123456-X', pdpaPurposes: [0, 1, 2], pdpaConsentAt: 5000 });
    const c = (await repo.get(id))!;
    // The customer edit form does not send these fields — they must survive.
    await repo.update(id, { name: c.name, phone: c.phone, status: c.status, source: c.source, tags: c.tags, occupation: 'Pengurus' });
    expect(await repo.get(id)).toMatchObject({ occupation: 'Pengurus', companyName: 'Siti Enterprise', pdpaPurposes: [0, 1, 2] });
  });
});
