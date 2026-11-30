import { expect, test } from '@playwright/test';
import { FakeDrive } from './fakeGoogle';
import { addCustomer, setupVault, unlock } from './helpers';

// Service workers would hide network requests from Playwright's routing.
test.use({ serviceWorkers: 'block' });
const CLIENT_ID = 'test-client.apps.googleusercontent.com';

test('two devices share the same data through Google Drive (encrypted)', async ({ page, context, browser }) => {
  const drive = new FakeDrive();
  await drive.install(context);

  // Device A: connect and sync.
  const recovery = await setupVault(page);
  await addCustomer(page, { name: 'Pelanggan Telefon', phone: '0131112222' });
  await page.goto('./#/settings');
  await page.getByLabel('Google Client ID').fill(CLIENT_ID);
  await page.getByRole('button', { name: 'Sambung Google Drive' }).click();
  await expect(page.getByText('Google Drive disambungkan')).toBeVisible();
  await expect(page.getByTestId('sync-indicator').locator('visible=true')).toHaveAttribute('data-status', 'idle');
  expect(drive.files.size).toBeGreaterThan(0);
  expect(drive.plaintext()).not.toContain('Pelanggan Telefon');

  // Device B: set up from Drive with the recovery code.
  const ctxB = await browser.newContext({ serviceWorkers: 'block' });
  await drive.install(ctxB);
  const b = await ctxB.newPage();
  await b.goto('./');
  await b.getByRole('button', { name: 'Peranti ke-2/3? Sediakan dari Google Drive' }).click();
  const dlg = b.getByRole('dialog');
  await dlg.getByLabel('Google Client ID').fill(CLIENT_ID);
  await dlg.getByRole('button', { name: 'Log masuk Google' }).click();
  await expect(dlg.getByRole('button', { name: /Log masuk Google berjaya/ })).toBeVisible();
  await dlg.getByLabel('Kod pemulihan').fill(recovery);
  await dlg.getByLabel('PIN baharu', { exact: true }).fill('777888');
  await dlg.getByLabel('Sahkan PIN baharu').fill('777888');
  await dlg.getByRole('button', { name: 'Sediakan peranti ini' }).click();
  await unlock(b, '777888');
  await b.goto('./#/customers');
  await expect(b.getByTestId('customer-row')).toContainText('Pelanggan Telefon');

  // B adds a customer and syncs (tap the cloud → signs in again after reload).
  await addCustomer(b, { name: 'Pelanggan Tablet', phone: '0143334444' });
  await b.getByTestId('sync-indicator').locator('visible=true').click();
  await expect(b.getByText(/Sync selesai/)).toBeVisible();

  // A pulls it.
  await page.getByTestId('sync-indicator').locator('visible=true').click();
  await expect(page.getByText(/1 perubahan diterima|perubahan diterima/)).toBeVisible();
  await page.goto('./#/customers');
  await expect(page.getByTestId('customer-row')).toHaveCount(2);
  await expect(page.getByTestId('customer-row').filter({ hasText: 'Pelanggan Tablet' })).toBeVisible();
  expect(drive.plaintext()).not.toContain('Pelanggan Tablet');
  await ctxB.close();
});

async function deviceAConnected(page: import('@playwright/test').Page) {
  const recovery = await setupVault(page);
  await addCustomer(page, { name: 'Data Peranti Pertama', phone: '0131112222' });
  await page.goto('./#/settings');
  await page.getByLabel('Google Client ID').fill(CLIENT_ID);
  await page.getByRole('button', { name: 'Sambung Google Drive' }).click();
  await expect(page.getByText('Google Drive disambungkan')).toBeVisible();
  return recovery;
}

async function deviceBSetUpOnItsOwn(browser: import('@playwright/test').Browser, drive: FakeDrive) {
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  await drive.install(ctx);
  const b = await ctx.newPage();
  await setupVault(b, '999000'); // mistake: new PIN instead of "Sediakan dari Google Drive"
  await addCustomer(b, { name: 'Data Peranti Kedua', phone: '0145556666' });
  await b.goto('./#/settings');
  await b.getByLabel('Google Client ID').fill(CLIENT_ID);
  await b.getByRole('button', { name: 'Sambung Google Drive' }).click();
  await expect(b.getByRole('dialog', { name: 'Data Google Drive dari peranti lain' })).toBeVisible();
  return { ctx, b };
}

test('key mismatch → "use Google Drive data" replaces this device with the first device', async ({ page, context, browser }) => {
  const drive = new FakeDrive();
  await drive.install(context);
  const recovery = await deviceAConnected(page);
  const { ctx, b } = await deviceBSetUpOnItsOwn(browser, drive);

  const dlg = b.getByRole('dialog', { name: 'Data Google Drive dari peranti lain' });
  await dlg.getByRole('radio', { name: /Guna data dari Google Drive/ }).click();
  await dlg.getByLabel('Kod pemulihan peranti pertama').fill(recovery);
  await dlg.getByLabel('PIN baharu', { exact: true }).fill('121212');
  await dlg.getByLabel('Sahkan PIN baharu').fill('121212');
  await dlg.getByRole('button', { name: 'Ganti data peranti ini' }).click();
  const confirm = b.getByRole('dialog', { name: 'Ganti data peranti ini?' });
  await expect(confirm.getByTestId('confirm-ok')).toBeDisabled();
  await confirm.getByLabel(/Taip/).fill('GANTI');
  await confirm.getByTestId('confirm-ok').click();

  await unlock(b, '121212');
  await b.goto('./#/customers?status=all');
  await expect(b.getByTestId('customer-row')).toHaveCount(1);
  await expect(b.getByTestId('customer-row')).toContainText('Data Peranti Pertama');
  // Now in sync: a change on B reaches A.
  await addCustomer(b, { name: 'Baharu Dari B', phone: '0167778888' });
  await b.getByTestId('sync-indicator').locator('visible=true').click();
  await expect(b.getByText(/Sync selesai/)).toBeVisible();
  await page.getByTestId('sync-indicator').locator('visible=true').click();
  await page.goto('./#/customers');
  await expect(page.getByTestId('customer-row').filter({ hasText: 'Baharu Dari B' })).toBeVisible();
  await ctx.close();
});

test('key mismatch → "use this device\'s data" replaces Drive; the other device is then told to resolve', async ({ page, context, browser }) => {
  const drive = new FakeDrive();
  await drive.install(context);
  await deviceAConnected(page);
  const { ctx, b } = await deviceBSetUpOnItsOwn(browser, drive);

  const dlg = b.getByRole('dialog', { name: 'Data Google Drive dari peranti lain' });
  await dlg.getByRole('radio', { name: /Guna data peranti ini/ }).click();
  await dlg.getByRole('button', { name: 'Ganti data di Google Drive' }).click();
  const confirm = b.getByRole('dialog', { name: 'Ganti data di Google Drive?' });
  await confirm.getByLabel(/Taip/).fill('GANTI DRIVE');
  await confirm.getByTestId('confirm-ok').click();
  await expect(b.getByTestId('mismatch-done')).toBeVisible();
  expect(drive.plaintext()).not.toContain('Data Peranti Kedua');

  // Device A now sees the guided dialog instead of a cryptic error.
  await page.getByTestId('sync-indicator').locator('visible=true').click();
  await expect(page.getByRole('dialog', { name: 'Data Google Drive dari peranti lain' })).toBeVisible();
  await ctx.close();
});
