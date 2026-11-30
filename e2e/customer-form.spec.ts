import { expect, test, type Page } from '@playwright/test';
import { addCustomer, setupVault } from './helpers';

async function profile(page: Page) {
  await page.goto('./#/settings');
  await page.getByLabel('Nama', { exact: true }).fill('Hafiz');
  await page.getByLabel('No. telefon').fill('0198887777');
  await page.getByRole('button', { name: 'Simpan profil' }).click();
  await expect(page.getByText('Profil disimpan')).toBeVisible();
}

test('salutation is used in WhatsApp messages', async ({ page }) => {
  await setupVault(page);
  await page.goto('./#/customers/new');
  await page.getByLabel('Panggilan').selectOption('Puan');
  await page.getByLabel(/Nama penuh/).fill('Siti Aminah binti Abu');
  await page.getByLabel(/No\. telefon/).fill('0123334444');
  await page.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByTestId('customer-salutation')).toHaveText('Puan');
  await page.getByRole('button', { name: 'WhatsApp', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Template').selectOption({ label: 'Salam perkenalan' });
  await expect(page.getByRole('dialog').getByLabel('Mesej WhatsApp')).toHaveValue(/Puan Siti Aminah, saya/);
});

test('customer fills the form on their phone; the SA saves it with one tap (no retyping)', async ({ page, browser, context }) => {
  await context.route('https://wa.me/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: 'wa' }));
  await setupVault(page);
  await profile(page);
  await addCustomer(page, { name: 'Rosli', phone: '0145556666' });

  // SA sends the form link to this customer.
  await page.getByRole('button', { name: 'Borang', exact: true }).click();
  const composer = page.getByRole('dialog');
  // The composer picks the form template asynchronously — wait for the link to appear.
  await expect(composer.getByLabel('Mesej WhatsApp')).toHaveValue(/#\/borang\?/);
  const msg = await composer.getByLabel('Mesej WhatsApp').inputValue();
  const formUrl = /https?:\/\/\S+#\/borang\?\S+/.exec(msg)![0];
  expect(formUrl).toContain('sa=60198887777');
  await page.keyboard.press('Escape');

  // Customer's phone: separate browser, no MitsuSA data.
  const cust = await browser.newContext();
  await cust.route('https://wa.me/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: 'wa' }));
  const c = await cust.newPage();
  await c.goto(formUrl);
  await expect(c.getByRole('heading', { name: 'Borang maklumat pelanggan' })).toBeVisible();
  await expect(c.getByLabel(/Nama penuh/)).toHaveValue('Rosli'); // prefilled
  await c.getByRole('button', { name: 'Semak & hantar' }).click();
  await expect(c.getByText('Sila tandakan persetujuan')).toBeVisible();
  await c.getByLabel('Panggilan').selectOption('Encik');
  await c.getByLabel(/Nama penuh/).fill('Rosli bin Hamid');
  await c.getByLabel('No. telefon').fill('014-555 6666');
  await c.getByLabel('No. MyKad').fill('880808-08-8888');
  await c.getByLabel('Pekerjaan').fill('Juruteknik');
  await c.getByLabel(/Pendapatan bulanan/).fill('4200');
  await c.getByLabel('Persetujuan').check();
  await c.getByRole('button', { name: 'Semak & hantar' }).click();
  const send = c.getByTestId('send-to-sa');
  const waUrl = (await send.getAttribute('href'))!;
  expect(waUrl.startsWith('https://wa.me/60198887777?text=')).toBe(true);
  const text = decodeURIComponent(waUrl.split('text=')[1]!);
  expect(text).toContain('Nama: Encik Rosli bin Hamid');
  expect(await c.evaluate(() => indexedDB.databases ? indexedDB.databases().then((d) => d.length) : 0)).toBe(0); // nothing stored on the customer's phone
  await cust.close();

  // SA taps the link in the WhatsApp message.
  const importLink = /https?:\/\/\S+#\/terima\?d=[A-Za-z0-9_-]+/.exec(text)![0];
  await page.goto(importLink);
  await expect(page.getByTestId('form-summary')).toContainText('880808-08-8888');
  await expect(page.getByRole('radio', { name: /Kemas kini Rosli/ })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: 'Kemas kini pelanggan' }).click();
  await expect(page.getByTestId('customer-name')).toHaveText('Rosli bin Hamid');
  await expect(page.getByTestId('customer-salutation')).toHaveText('Encik');
  await expect(page.getByText('880808-08-8888')).toBeVisible();
  await expect(page.getByText('Juruteknik')).toBeVisible();
  await expect(page.getByText('Maklumat dikemas kini melalui borang pelanggan')).toBeVisible();
  await page.goto('./#/customers?status=all');
  await expect(page.getByTestId('customer-row')).toHaveCount(1); // updated, not duplicated
});

test('pasting a received form message creates a new customer', async ({ page }) => {
  await setupVault(page);
  await profile(page);
  // Build a message the way the public form does, from the public page itself.
  const formUrl = `${new URL(page.url()).origin}${new URL(page.url()).pathname}#/borang?sa=60198887777&san=Hafiz`;
  const c = await page.context().newPage();
  await c.goto(formUrl);
  await c.getByLabel(/Nama penuh/).fill('Lim Wei Ming');
  await c.getByLabel('No. telefon').fill('0167778888');
  await c.getByLabel('Persetujuan').check();
  await c.getByRole('button', { name: 'Semak & hantar' }).click();
  const text = decodeURIComponent((await c.getByTestId('send-to-sa').getAttribute('href'))!.split('text=')[1]!);
  await c.close();

  await page.goto('./#/customers');
  await page.getByRole('button', { name: 'Borang', exact: true }).click();
  await page.getByLabel('Tampal mesej borang yang diterima').fill(`ini mesej lain\n${text}`);
  await page.getByRole('button', { name: 'Baca borang' }).click();
  await page.getByRole('button', { name: 'Simpan pelanggan baharu' }).click();
  await expect(page.getByTestId('customer-name')).toHaveText('Lim Wei Ming');
  await expect(page.getByText('Borang online')).toBeVisible();
});

test('a broken form link shows a friendly message', async ({ page }) => {
  await setupVault(page);
  await page.goto('./#/terima?d=rosak');
  await expect(page.getByText('Borang tidak dapat dibaca')).toBeVisible();
  const c = await page.context().newPage();
  await c.goto(page.url().split('#')[0] + '#/borang?sa=1');
  await expect(c.getByText('Pautan borang tidak lengkap')).toBeVisible();
});
