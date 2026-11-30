import { expect, test } from '@playwright/test';
import { addCustomer, setupVault, unlock } from './helpers';
import { LEGACY_PIN, LEGACY_RECOVERY, seedLegacy } from './legacy';

test('first run: no PIN, no recovery code – straight into the app, data persists', async ({ page }) => {
  await setupVault(page);
  await addCustomer(page, { name: 'Pelanggan Pertama', phone: '0137778888' });
  await page.reload();
  await expect(page.getByTestId('customer-name')).toHaveText('Pelanggan Pertama');
  await expect(page.getByRole('heading', { name: 'MitsuSA dikunci' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Kunci aplikasi' })).toBeHidden();
});

test('optional PIN: enable, wrong PIN, unlock, change and disable', async ({ page }) => {
  await setupVault(page);
  await page.goto('./#/settings');
  await page.getByRole('button', { name: 'Hidupkan PIN' }).click();
  let dlg = page.getByRole('dialog');
  await dlg.getByLabel('PIN baharu', { exact: true }).fill('246810');
  await dlg.getByLabel('Sahkan PIN baharu').fill('246811');
  await dlg.getByRole('button', { name: 'Hidupkan PIN' }).click();
  await expect(dlg.getByText('PIN tidak sepadan')).toBeVisible();
  await dlg.getByLabel('Sahkan PIN baharu').fill('246810');
  await dlg.getByRole('button', { name: 'Hidupkan PIN' }).click();
  await expect(page.getByText('PIN dihidupkan')).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'MitsuSA dikunci' })).toBeVisible();
  await page.getByLabel('PIN', { exact: true }).fill('000000');
  await expect(page.getByRole('alert')).toContainText('4 cubaan lagi');
  await page.getByLabel('PIN', { exact: true }).fill('246810');
  await expect(page.getByRole('heading', { name: 'Tetapan' })).toBeVisible();

  await page.getByRole('button', { name: 'Tukar PIN' }).click();
  dlg = page.getByRole('dialog');
  await dlg.getByLabel('PIN semasa').fill('246810');
  await dlg.getByLabel('PIN baharu', { exact: true }).fill('975310');
  await dlg.getByLabel('Sahkan PIN baharu').fill('975310');
  await dlg.getByRole('button', { name: 'Tukar PIN' }).click();
  await expect(page.getByText('PIN ditukar')).toBeVisible();
  await page.reload();
  await unlock(page, '975310');
  await expect(page.getByRole('heading', { name: 'Tetapan' })).toBeVisible();

  await page.getByRole('button', { name: 'Matikan PIN' }).click();
  dlg = page.getByRole('dialog');
  await dlg.getByLabel('PIN semasa').fill('975310');
  await dlg.getByRole('button', { name: 'Matikan PIN' }).click();
  await expect(page.getByText('PIN dimatikan')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Tetapan' })).toBeVisible();
});

test('optional PIN: locks out temporarily after 5 wrong attempts', async ({ page }) => {
  await setupVault(page);
  await page.goto('./#/settings');
  await page.getByRole('button', { name: 'Hidupkan PIN' }).click();
  await page.getByRole('dialog').getByLabel('PIN baharu', { exact: true }).fill('246810');
  await page.getByRole('dialog').getByLabel('Sahkan PIN baharu').fill('246810');
  await page.getByRole('dialog').getByRole('button', { name: 'Hidupkan PIN' }).click();
  await expect(page.getByText('PIN dihidupkan')).toBeVisible();
  await page.reload();
  for (let i = 0; i < 5; i++) {
    await page.getByLabel('PIN', { exact: true }).fill('000000');
    await expect(page.getByRole('alert')).toContainText(/tidak betul|Cuba lagi/);
  }
  await expect(page.getByRole('alert')).toContainText(/Cuba lagi dalam \d+ saat/);
  await expect(page.getByLabel('PIN', { exact: true })).toBeDisabled();
});

test('update from the old encrypted version: enter the old PIN once, all data is converted', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Mula guna MitsuSA' })).toBeVisible(); // database created
  await seedLegacy(page, { seedDb: true, customerName: 'Pelanggan Versi Lama' });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Kemas kini MitsuSA' })).toBeVisible();
  await page.getByLabel('PIN', { exact: true }).fill('000000');
  await expect(page.getByRole('alert')).toContainText(/tidak betul/i);
  await page.getByLabel('PIN', { exact: true }).fill(LEGACY_PIN);
  await expect(page.getByText(/Selamat (pagi|tengah hari|petang|malam)/)).toBeVisible();

  await page.goto('./#/customers?status=all');
  await page.getByTestId('customer-row').click();
  await expect(page.getByTestId('customer-name')).toHaveText('Pelanggan Versi Lama');
  await expect(page.getByText('850505-10-5555')).toBeVisible();
  await expect(page.getByText('Pelanggan ditambah')).toBeVisible();
  await page.getByRole('button', { name: 'Lihat IC_lama.pdf' }).click();
  await expect(page.getByRole('dialog', { name: 'IC_lama.pdf' })).toBeVisible();
  await page.keyboard.press('Escape');

  // No PIN afterwards (it was not kept).
  await page.reload();
  await expect(page.getByTestId('customer-name')).toHaveText('Pelanggan Versi Lama');
});

test('update from the old version: forgot PIN → convert with the recovery code, and optionally keep a PIN', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Mula guna MitsuSA' })).toBeVisible();
  await seedLegacy(page, { seedDb: true, customerName: 'Pelanggan Kod Pemulihan' });
  await page.reload();
  await page.getByRole('button', { name: 'Lupa PIN? Guna kod pemulihan' }).click();
  await page.getByLabel('Kod pemulihan').fill(LEGACY_RECOVERY.toLowerCase());
  await page.getByRole('button', { name: 'Tukar data' }).click();
  await expect(page.getByText(/Selamat (pagi|tengah hari|petang|malam)/)).toBeVisible();
  await page.goto('./#/customers?status=all');
  await expect(page.getByTestId('customer-row')).toContainText('Pelanggan Kod Pemulihan');
});

test('update from the old version keeping the old PIN as a screen lock', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Mula guna MitsuSA' })).toBeVisible();
  await seedLegacy(page, { seedDb: true, customerName: 'Pelanggan Kekal PIN' });
  await page.reload();
  await page.getByLabel(/Kekalkan PIN ini sebagai kunci skrin/).check();
  await page.getByLabel('PIN', { exact: true }).fill(LEGACY_PIN);
  await expect(page.getByText(/Selamat (pagi|tengah hari|petang|malam)/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'MitsuSA dikunci' })).toBeVisible();
  await page.getByLabel('PIN', { exact: true }).fill(LEGACY_PIN);
  await expect(page.getByText(/Selamat (pagi|tengah hari|petang|malam)/)).toBeVisible();
});
