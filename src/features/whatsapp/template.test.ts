import { beforeEach, describe, expect, it } from 'vitest';
import { MitsuDB } from '@/core/db/db';
import { calculateLoan, type LoanInput } from '@/core/finance/loan';
import { DEFAULT_SETTINGS } from '@/features/settings/settingsRepo';
import { DEFAULT_TEMPLATES } from './defaultTemplates';
import { buildTemplateValues, greeting, renderTemplate, shortName, templateVariablesUsed, whatsappUrl } from './template';
import { createTemplateRepo, validateTemplate } from './templateRepo';

const profile = { name: 'Hafiz', phone: '0123456789', dealer: 'Pengedar ABC', branch: 'Shah Alam' };
const loanInput: LoanInput = { priceSen: 11_000_000, discountSen: 0, downpaymentSen: 1_000_000, ratePct: 3, rateType: 'flat', tenureMonths: 60 };

describe('template rendering', () => {
  it('short names strip patronymics', () => {
    expect(shortName('Ahmad bin Ali')).toBe('Ahmad');
    expect(shortName('Siti Nur Aminah binti Hassan')).toBe('Siti Nur Aminah');
    expect(shortName('Raj a/l Kumar')).toBe('Raj');
    expect(shortName('Lim Wei Ming')).toBe('Lim Wei Ming');
  });
  it('greets by time of day', () => {
    expect(greeting(8)).toBe('Selamat pagi');
    expect(greeting(13)).toBe('Selamat tengah hari');
    expect(greeting(17)).toBe('Selamat petang');
    expect(greeting(21)).toBe('Selamat malam');
  });
  it('fills customer, vehicle, loan (from the shared engine) and SA values', () => {
    const values = buildTemplateValues({
      customer: { name: 'Ahmad bin Ali', salutation: 'Encik' },
      profile,
      model: { name: 'Triton' } as never,
      variant: { name: '2.4 AT' } as never,
      loan: { input: loanInput, result: calculateLoan(loanInput), bankName: 'Bank A' },
      nextFollowUp: { dueAt: new Date(2026, 11, 5).getTime() },
      now: new Date(2026, 0, 1, 9),
    });
    const r = renderTemplate('{{salam}} {{nama}}, {{model}} {{varian}}: {{ansuran}}/bln, {{tempoh}}, {{kadar}}, {{bank}}. {{sa_nama}} {{sa_telefon}} {{tarikh_followup}}', values);
    expect(r.missing).toEqual([]);
    expect(r.text).toBe('Selamat pagi Encik Ahmad, Triton 2.4 AT: RM 1,916.67/bln, 5 tahun, 3.00% flat, Bank A. Hafiz 012-345 6789 5 Dis 2026');
  });
  it('salutation: {{nama}} includes it, {{nama_pendek}} does not; form link variable', () => {
    const v = buildTemplateValues({ customer: { name: 'Siti binti Abu', salutation: 'Puan' }, profile, formLink: 'https://x/#/borang?sa=1' });
    expect(renderTemplate('{{nama}}|{{nama_pendek}}|{{nama_penuh}}|{{pautan_borang}}', v).text).toBe('Puan Siti|Siti|Puan Siti binti Abu|https://x/#/borang?sa=1');
    expect(renderTemplate('{{nama}}', buildTemplateValues({ customer: { name: 'Raj' }, profile })).text).toBe('Raj');
  });

  it('reports missing and unknown variables', () => {
    const r = renderTemplate('Hi {{nama}} {{ansuran}} {{tak_wujud}}', buildTemplateValues({ customer: { name: 'A' }, profile: DEFAULT_SETTINGS.profile }));
    expect(r.text).toBe('Hi A [ansuran] [tak_wujud]');
    expect(r.missing).toEqual(['ansuran']);
    expect(r.unknown).toEqual(['tak_wujud']);
  });
  it('tolerates spaces inside braces and lists used variables', () => {
    expect(renderTemplate('{{ nama }}', { nama: 'X' }).text).toBe('X');
    expect(templateVariablesUsed('{{a}} {{b}} {{a}}')).toEqual(['a', 'b']);
  });
  it('builds wa.me links with encoded text', () => {
    expect(whatsappUrl('60123456789', 'Hai & selamat\nbaris 2')).toBe('https://wa.me/60123456789?text=Hai%20%26%20selamat%0Abaris%202');
    expect(whatsappUrl(undefined, 'x')).toBe('https://wa.me/?text=x');
  });
  it('all default templates are valid', () => {
    for (const t of DEFAULT_TEMPLATES) expect(validateTemplate(t)).toBeUndefined();
  });
});

describe('templateRepo', () => {
  let repo: ReturnType<typeof createTemplateRepo>;
  let database: MitsuDB;
  beforeEach(async () => {
    database = new MitsuDB(`test-tpl-${Math.random()}`);
    await database.open();
    repo = createTemplateRepo(database);
  });
  it('seeds defaults once and does not re-seed after user deletes them', async () => {
    await repo.ensureDefaults();
    expect(await database.messageTemplates.count()).toBe(DEFAULT_TEMPLATES.length);
    await repo.ensureDefaults();
    expect(await database.messageTemplates.count()).toBe(DEFAULT_TEMPLATES.length);
    await database.messageTemplates.clear();
    await repo.ensureDefaults();
    expect(await database.messageTemplates.count()).toBe(0);
    expect(await repo.restoreDefaults()).toBe(DEFAULT_TEMPLATES.length);
    expect(await repo.restoreDefaults()).toBe(0);
  });
  it('gives existing users newly introduced default templates once', async () => {
    await database.meta.put({ key: 'templatesSeeded', value: true }); // an older install, version 1
    await database.messageTemplates.add({ id: 'x', name: 'Salam perkenalan', category: 'greeting', body: 'Hai', sortOrder: 1, createdAt: 1, updatedAt: 1 });
    await repo.ensureDefaults();
    expect((await database.messageTemplates.toArray()).map((t) => t.name).sort()).toEqual(['Borang maklumat pelanggan', 'Salam perkenalan']);
    await repo.ensureDefaults();
    expect(await database.messageTemplates.count()).toBe(2);
  });

  it('validates template content', async () => {
    await expect(repo.create({ name: '', category: 'other', body: 'x' })).rejects.toThrow();
    await expect(repo.create({ name: 'a', category: 'other', body: '{{salah}}' })).rejects.toThrow('tidak dikenali');
    const id = await repo.create({ name: ' Ok ', category: 'other', body: 'Hai {{nama}}' });
    expect((await database.messageTemplates.get(id))?.name).toBe('Ok');
  });
});
