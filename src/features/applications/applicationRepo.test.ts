import { beforeEach, describe, expect, it } from 'vitest';
import { generateDataKey } from '@/core/crypto/crypto';
import { MitsuDB } from '@/core/db/db';
import { createCustomerRepo } from '@/features/customers/customerRepo';
import { advancedCustomerStatus, createApplicationRepo, daysWaiting, type ApplicationInput } from './applicationRepo';

let database: MitsuDB;
let key: CryptoKey;
let repo: ReturnType<typeof createApplicationRepo>;
let cid: string;
const input = (o: Partial<ApplicationInput> = {}): ApplicationInput => ({ customerId: cid, bankName: 'Bank A', appliedAmountSen: 9_900_000, tenureMonths: 108, ...o });

beforeEach(async () => {
  database = new MitsuDB(`test-app-${Math.random()}`);
  await database.open();
  key = await generateDataKey();
  repo = createApplicationRepo(database);
  cid = await createCustomerRepo(database).create(key, { name: 'Z', phone: '60123456789', status: 'prospect', source: '', tags: [] });
});

describe('applicationRepo', () => {
  it('validates input and encrypts officer details', async () => {
    await expect(repo.create(key, input({ bankName: ' ' }))).rejects.toThrow();
    await expect(repo.create(key, input({ appliedAmountSen: 0 }))).rejects.toThrow();
    await expect(repo.create(key, input({ customerId: 'nope' }))).rejects.toThrow();
    const id = await repo.create(key, input({ officerName: 'Encik Rahim', officerPhone: '0133334444', notes: 'Gaji tunai' }));
    const raw = (await database.loanApplications.get(id))!;
    expect(JSON.stringify(raw)).not.toContain('Rahim');
    expect(await repo.decryptSecure(key, raw)).toEqual({ officerName: 'Encik Rahim', officerPhone: '0133334444', notes: 'Gaji tunai' });
    expect(raw.status).toBe('draft');
    expect(raw.submittedAt).toBeUndefined();
  });

  it('tracks status history and advances the customer pipeline forward only', async () => {
    const id = await repo.create(key, input());
    await repo.changeStatus(key, id, { status: 'submitted' });
    expect((await database.customers.get(cid))?.status).toBe('loan_submitted');
    await expect(repo.changeStatus(key, id, { status: 'approved' })).rejects.toThrow('butiran kelulusan');
    await repo.changeStatus(key, id, { status: 'approved', approved: { amountSen: 9_500_000, ratePct: 2.6, rateType: 'flat', tenureMonths: 108 } });
    const app = (await database.loanApplications.get(id))!;
    expect(app.history.map((h) => h.status)).toEqual(['draft', 'submitted', 'approved']);
    expect(app.approvedAmountSen).toBe(9_500_000);
    expect(app.decisionAt).toBeDefined();
    expect((await database.customers.get(cid))?.status).toBe('approved');
    // A second bank rejecting must not move the customer backwards.
    const id2 = await repo.create(key, input({ bankName: 'Bank B' }), 'submitted');
    await repo.changeStatus(key, id2, { status: 'rejected' });
    expect((await database.customers.get(cid))?.status).toBe('approved');
  });

  it('never auto-changes delivered or lost customers', () => {
    expect(advancedCustomerStatus('delivered', 'approved')).toBeUndefined();
    expect(advancedCustomerStatus('lost', 'loan_submitted')).toBeUndefined();
    expect(advancedCustomerStatus('approved', 'loan_submitted')).toBeUndefined();
    expect(advancedCustomerStatus('lead', 'loan_submitted')).toBe('loan_submitted');
  });

  it('computes days waiting', () => {
    const d = 86_400_000;
    expect(daysWaiting({ createdAt: 0, submittedAt: d }, 5 * d)).toBe(4);
    expect(daysWaiting({ createdAt: 0, submittedAt: d, decisionAt: 3 * d }, 99 * d)).toBe(2);
  });

  it('is removed with the customer', async () => {
    await repo.create(key, input());
    await createCustomerRepo(database).remove(cid);
    expect(await database.loanApplications.count()).toBe(0);
  });
});
