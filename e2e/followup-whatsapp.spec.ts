import { expect, test, type Page } from '@playwright/test';
import { addCustomer, setupVault } from './helpers';

test.beforeEach(async ({ page, context }) => {
  // Never hit the real WhatsApp site from tests.
  await context.route('https://wa.me/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>wa stub</p>' }));
  await setupVault(page);
});

async function scheduleFollowUp(page: Page, opts: { pick: string; type?: string; note?: string }) {
  await page.getByRole('button', { name: 'Jadualkan' }).click();
  const dlg = page.getByRole('dialog');
  if (opts.type) await dlg.getByLabel('Jenis').selectOption({ label: opts.type });
  await dlg.getByRole('button', { name: opts.pick, exact: true }).click();
  if (opts.note) await dlg.getByLabel('Nota').fill(opts.note);
  await dlg.getByRole('button', { name: 'Jadualkan' }).click();
  await expect(dlg).toBeHidden();
}

test('follow-up lifecycle: schedule, dashboard, complete with outcome and next follow-up', async ({ page }) => {
  await addCustomer(page, { name: 'Kamal Arif', phone: '0134445566' });
  await scheduleFollowUp(page, { pick: 'Hari ini', type: 'Panggilan', note: 'Tanya keputusan warna' });
  await expect(page.getByTestId('customer-followups')).toContainText('Tanya keputusan warna');

  await page.getByRole('link', { name: 'Utama' }).first().click();
  await expect(page.getByTestId('followup-list')).toContainText('Kamal Arif');

  await page.getByRole('link', { name: 'Follow-up', exact: true }).click();
  const item = page.getByTestId('followup-item').filter({ hasText: 'Kamal Arif' });
  await item.getByRole('button', { name: 'Selesai' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Hasil / catatan').fill('Pilih warna putih');
  await dlg.getByLabel('Jadualkan follow-up seterusnya').check();
  await dlg.getByRole('button', { name: '1 minggu' }).click();
  await dlg.getByRole('button', { name: 'Selesai' }).click();
  await expect(page.getByText('Semua beres!')).toBeVisible();

  await page.getByRole('tab', { name: /Akan datang/ }).click();
  await expect(page.getByTestId('followup-item')).toContainText('Kamal Arif');
  await expect(page.getByTestId('followup-item')).toContainText('7 hari lagi');
  await page.getByRole('tab', { name: /Selesai/ }).click();
  await expect(page.getByTestId('followup-item')).toContainText('Pilih warna putih');

  await page.getByRole('link', { name: 'Kamal Arif' }).click();
  await expect(page.getByText('Follow-up panggilan selesai: Pilih warna putih')).toBeVisible();
});

test('reschedule and skip from the action menu', async ({ page }) => {
  await addCustomer(page, { name: 'Wong Mei', phone: '0167778899' });
  await scheduleFollowUp(page, { pick: 'Hari ini' });
  const item = page.getByTestId('customer-followups').getByTestId('followup-item').first();
  await item.getByRole('button', { name: 'Lagi tindakan' }).click();
  await page.getByRole('menuitem', { name: 'Esok' }).click();
  await expect(item).toContainText('Esok');
  await item.getByRole('button', { name: 'Lagi tindakan' }).click();
  await page.getByRole('menuitem', { name: 'Langkau' }).click();
  await expect(item).toContainText('Dilangkau');
});

test('WhatsApp composer fills template from customer, profile and saved loan scenario', async ({ page, context }) => {
  await page.goto('./#/settings');
  await page.getByLabel('Nama', { exact: true }).fill('Hafiz Rahman');
  await page.getByLabel('No. telefon').fill('0123456789');
  await page.getByLabel('Pengedar / dealer').fill('Pengedar Contoh');
  await page.getByRole('button', { name: 'Simpan profil' }).click();

  await addCustomer(page, { name: 'Ahmad bin Ali', phone: '0198887777' });
  await page.getByRole('link', { name: 'Kira loan' }).click();
  await page.getByLabel(/Harga OTR/).fill('110000');
  await page.getByRole('radio', { name: 'RM' }).click();
  await page.getByLabel('Deposit (RM)').fill('10000');
  await page.getByLabel('Tempoh').selectOption('60');
  await page.getByLabel(/Kadar flat/).fill('3');
  await page.getByRole('button', { name: 'Simpan senario' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Simpan' }).click();
  await page.getByRole('button', { name: 'Lihat' }).click();

  await page.getByRole('button', { name: 'WhatsApp', exact: true }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Template').selectOption({ label: 'Anggaran ansuran' });
  const msg = dlg.getByLabel('Mesej WhatsApp');
  await expect(msg).toHaveValue(/Ahmad, berikut anggaran pakej/);
  await expect(msg).toHaveValue(/Ansuran bulanan: RM 1,916.67/);
  await expect(msg).toHaveValue(/Hafiz Rahman\n012-345 6789/);
  // Message is editable before sending
  await msg.press('End');
  await msg.pressSequentially(' Terima kasih!');

  const link = dlg.getByTestId('open-whatsapp');
  const href = await link.getAttribute('href');
  expect(href).toMatch(/^https:\/\/wa\.me\/60198887777\?text=/);
  expect(decodeURIComponent(href!.split('text=')[1]!)).toContain('Terima kasih!');

  const popupPromise = context.waitForEvent('page');
  await link.click();
  const popup = await popupPromise;
  await popup.close();
  await expect(page.getByText('WhatsApp: Anggaran ansuran')).toBeVisible();
});

test('composer warns about missing details', async ({ page }) => {
  await addCustomer(page, { name: 'Lee Chong', phone: '0122223333' });
  await page.getByRole('button', { name: 'WhatsApp', exact: true }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Template').selectOption({ label: 'Anggaran ansuran' });
  await expect(dlg.getByRole('alert')).toContainText('Maklumat belum lengkap');
  await expect(dlg.getByRole('alert')).toContainText('[ansuran]');
});

test('share loan estimate from the calculator without a customer', async ({ page }) => {
  await page.goto('./#/loan');
  await page.getByLabel(/Harga OTR/).fill('100000');
  await page.getByLabel(/Kadar flat/).fill('2.5');
  await page.getByRole('button', { name: 'WhatsApp', exact: true }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByLabel('Mesej WhatsApp')).toHaveValue(/Ansuran bulanan: RM/);
  expect(await dlg.getByTestId('open-whatsapp').getAttribute('href')).toMatch(/^https:\/\/wa\.me\/\?text=/);
  await dlg.getByLabel(/No\. telefon/).fill('123');
  await expect(dlg.getByText('No. telefon tidak sah')).toBeVisible();
  await dlg.getByLabel(/No\. telefon/).fill('0123456789');
  expect(await dlg.getByTestId('open-whatsapp').getAttribute('href')).toMatch(/^https:\/\/wa\.me\/60123456789\?text=/);
});

test('manage templates: create with variables, validate, delete and restore defaults', async ({ page }) => {
  await page.getByRole('link', { name: 'Lagi' }).click();
  await page.getByRole('link', { name: /Template WhatsApp/ }).click();
  await expect(page.getByTestId('template-card').first()).toBeVisible();
  const defaults = await page.getByTestId('template-card').count();

  await page.getByRole('button', { name: 'Template', exact: true }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel(/Nama template/).fill('Promo hujung bulan');
  await dlg.getByLabel('Isi mesej').fill('Hai ');
  await dlg.getByRole('button', { name: '+ Nama (dengan panggilan)' }).click();
  await dlg.getByLabel('Isi mesej').press('End');
  await dlg.getByLabel('Isi mesej').pressSequentially(', promo {{salah}}');
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await expect(dlg.getByText('Pembolehubah tidak dikenali: {{salah}}')).toBeVisible();
  await dlg.getByLabel('Isi mesej').fill('Hai {{nama}}, promo {{model}} bulan ini!');
  await expect(dlg.getByTestId('template-preview')).toHaveText('Hai Encik Ahmad, promo Triton bulan ini!');
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByTestId('template-card')).toHaveCount(defaults + 1);

  await page.getByRole('button', { name: 'Padam Salam perkenalan' }).click();
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByTestId('template-card')).toHaveCount(defaults);
  await page.getByRole('button', { name: 'Pulihkan template lalai yang dipadam' }).click();
  await expect(page.getByTestId('template-card')).toHaveCount(defaults + 1);
});
