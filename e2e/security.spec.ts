import { expect, test } from '@playwright/test';
import { PIN, addCustomer, rawTable, setupVault, unlock } from './helpers';

test('first-run setup, lock and unlock with PIN', async ({ page }) => {
  await setupVault(page);
  await page.getByRole('button', { name: 'Kunci aplikasi' }).click();
  await unlock(page);
  await expect(page.getByText(/Selamat (pagi|tengah hari|petang|malam)/)).toBeVisible();
});

test('setup rejects mismatched PIN confirmation', async ({ page }) => {
  await page.goto('./');
  await page.getByLabel('PIN baharu').fill('111222');
  await page.getByLabel('Sahkan PIN').fill('333444');
  await expect(page.getByRole('alert')).toContainText('tidak sepadan');
});

test('wrong PIN shows remaining attempts', async ({ page }) => {
  await setupVault(page);
  await page.reload();
  await unlock(page, '000000');
  await expect(page.getByRole('alert')).toContainText('4 cubaan lagi');
  await page.getByLabel('PIN', { exact: true }).fill(PIN);
  await expect(page.getByText(/Selamat (pagi|tengah hari|petang|malam)/)).toBeVisible();
});

test('customer data is encrypted at rest in IndexedDB', async ({ page }) => {
  await setupVault(page);
  await addCustomer(page, { name: 'Zulkifli Rahman', phone: '0137778888', ic: '880808-08-8888' });
  const raw = JSON.stringify([...(await rawTable(page, 'customers')), ...(await rawTable(page, 'activities'))]);
  expect(raw).not.toContain('Zulkifli');
  expect(raw).not.toContain('137778888');
  expect(raw).not.toContain('880808');
  expect(raw).toContain('"enc":"v1.');
});

test('forgot PIN: recovery code resets PIN and keeps data', async ({ page }) => {
  const code = await setupVault(page);
  await addCustomer(page, { name: 'Lim Wei Ming', phone: '0162223333' });
  await page.reload();
  await page.getByRole('button', { name: 'Lupa PIN?' }).click();
  await page.getByLabel('Kod pemulihan').fill(code.toLowerCase());
  await page.getByLabel('PIN baharu', { exact: true }).fill('135790');
  await page.getByLabel('Sahkan PIN baharu').fill('135790');
  await page.getByRole('button', { name: 'Pulihkan & buka' }).click();
  await expect(page.getByTestId('customer-name')).toHaveText('Lim Wei Ming');
  await page.getByRole('button', { name: 'Kunci aplikasi' }).click();
  await unlock(page, '135790');
  await expect(page.getByTestId('customer-name')).toHaveText('Lim Wei Ming');
});

test('change PIN from settings', async ({ page }) => {
  await setupVault(page);
  await page.goto('./#/settings');
  await page.getByRole('button', { name: 'Tukar PIN' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('PIN semasa').fill(PIN);
  await dlg.getByLabel('PIN baharu', { exact: true }).fill('975310');
  await dlg.getByLabel('Sahkan PIN baharu').fill('975310');
  await dlg.getByRole('button', { name: 'Tukar PIN' }).click();
  await expect(page.getByText('PIN ditukar')).toBeVisible();
  await page.reload();
  await unlock(page, '975310');
  await expect(page.getByRole('heading', { name: 'Tetapan' })).toBeVisible();
});

test('locks out temporarily after 5 wrong PINs', async ({ page }) => {
  await setupVault(page);
  await page.reload();
  for (let i = 0; i < 5; i++) {
    await unlock(page, '000000');
    await expect(page.getByRole('alert')).toContainText(/Tidak betul|Cuba lagi/);
  }
  await expect(page.getByRole('alert')).toContainText(/Cuba lagi dalam \d+ saat/);
  await expect(page.getByLabel('PIN', { exact: true })).toBeDisabled();
});
