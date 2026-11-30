import { expect, test, type Browser, type Page } from '@playwright/test';
import { FakeDrive } from './fakeGoogle';
import { addCustomer, setupVault, unlock } from './helpers';
import { LEGACY_RECOVERY, seedLegacy } from './legacy';

// Service workers would hide network requests from Playwright's routing.
test.use({ serviceWorkers: 'block' });
const CLIENT_ID = 'test-client.apps.googleusercontent.com';

async function connect(page: Page) {
  await page.goto('./#/settings');
  await page.getByLabel('Google Client ID').fill(CLIENT_ID);
  await page.getByRole('button', { name: 'Sambung Google Drive' }).click();
}

async function newDeviceFromDrive(browser: Browser, drive: FakeDrive) {
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  await drive.install(ctx);
  const b = await ctx.newPage();
  await b.goto('./');
  await b.getByRole('button', { name: 'Peranti ke-2/3? Ambil data dari Google Drive' }).click();
  const dlg = b.getByRole('dialog');
  await dlg.getByLabel('Google Client ID').fill(CLIENT_ID);
  await dlg.getByRole('button', { name: 'Log masuk Google' }).click();
  await expect(dlg.getByRole('button', { name: /Log masuk Google berjaya/ })).toBeVisible();
  await expect(dlg.getByLabel(/Kod pemulihan/)).toBeHidden(); // new format: Google sign-in only
  await dlg.getByRole('button', { name: 'Ambil data' }).click();
  await unlock(b);
  return { ctx, b };
}

test('two devices share the same data through Google Drive (Google sign-in only)', async ({ page, context, browser }) => {
  const drive = new FakeDrive();
  await drive.install(context);
  await setupVault(page);
  await addCustomer(page, { name: 'Pelanggan Telefon', phone: '0131112222' });
  await connect(page);
  await expect(page.getByText('Google Drive disambungkan')).toBeVisible();
  await expect(page.getByTestId('sync-indicator').locator('visible=true')).toHaveAttribute('data-status', 'idle');

  const { ctx, b } = await newDeviceFromDrive(browser, drive);
  await b.goto('./#/customers');
  await expect(b.getByTestId('customer-row')).toContainText('Pelanggan Telefon');

  await addCustomer(b, { name: 'Pelanggan Tablet', phone: '0143334444' });
  await b.getByTestId('sync-indicator').locator('visible=true').click();
  await expect(b.getByText(/Sync selesai/)).toBeVisible();

  await page.getByTestId('sync-indicator').locator('visible=true').click();
  await expect(page.getByText(/perubahan diterima/)).toBeVisible();
  await page.goto('./#/customers');
  await expect(page.getByTestId('customer-row')).toHaveCount(2);
  await ctx.close();
});

test('reopening the app and tapping sync does not ask for the Google account again', async ({ page, context }) => {
  const drive = new FakeDrive();
  await drive.install(context);
  await setupVault(page);
  await connect(page);
  await expect(page.getByText('Google Drive disambungkan')).toBeVisible();
  const requests = () => page.evaluate(() => Number(localStorage.getItem('fake.tokenRequests')));
  expect(await requests()).toBe(1);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('mitsusa.googleAccount'))).toBe('"sa@example.com"');

  await page.reload(); // app closed and opened again
  await unlock(page);
  for (let i = 0; i < 2; i++) {
    await page.getByTestId('sync-indicator').locator('visible=true').click();
    await expect(page.getByText(/Sync selesai/).first()).toBeVisible();
  }
  expect(await requests()).toBe(1); // no new Google prompt

  // When Google does ask again (token expired), the remembered account is suggested — no account picker.
  await page.evaluate(() => localStorage.removeItem('mitsusa.googleToken'));
  await page.reload();
  await unlock(page);
  await page.getByTestId('sync-indicator').locator('visible=true').click();
  await expect(page.getByText(/Sync selesai/).first()).toBeVisible();
  expect(await requests()).toBe(2);
  expect(await page.evaluate(() => localStorage.getItem('fake.loginHint'))).toBe('sa@example.com');
});

/** Puts an OLD encrypted sync file (another device's key) into the fake Drive. */
async function driveWithOldFile(page: Page, drive: FakeDrive, name: string) {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Mula guna MitsuSA' })).toBeVisible();
  const legacy = await seedLegacy(page, { seedDb: false, customerName: name });
  drive.putFile('mitsusa-sync.bin', legacy.state);
  for (const [id, b64] of legacy.docs) drive.putFile(`doc-${id}.bin`, b64);
}

test('old encrypted Drive data from another device → "use Google Drive data" with the old recovery code', async ({ page, context }) => {
  const drive = new FakeDrive();
  await drive.install(context);
  await driveWithOldFile(page, drive, 'Data Drive Lama');
  await page.getByRole('button', { name: 'Mula guna MitsuSA' }).click();
  await addCustomer(page, { name: 'Data Peranti Ini', phone: '0145556666' });
  await connect(page);

  const dlg = page.getByRole('dialog', { name: 'Data Google Drive dari peranti lain' });
  await expect(dlg).toBeVisible();
  await dlg.getByRole('radio', { name: /Guna data dari Google Drive/ }).click();
  await dlg.getByLabel('Kod pemulihan peranti pertama').fill(LEGACY_RECOVERY);
  await dlg.getByRole('button', { name: 'Ganti data peranti ini' }).click();
  const confirm = page.getByRole('dialog', { name: 'Ganti data peranti ini?' });
  await confirm.getByLabel(/Taip/).fill('GANTI');
  await confirm.getByTestId('confirm-ok').click();

  await unlock(page);
  await page.goto('./#/customers?status=all');
  await expect(page.getByTestId('customer-row')).toHaveCount(1);
  await expect(page.getByTestId('customer-row')).toContainText('Data Drive Lama');
  await page.getByTestId('customer-row').click();
  await page.getByRole('button', { name: 'Lihat IC_lama.pdf' }).click();
  await expect(page.getByRole('dialog', { name: 'IC_lama.pdf' })).toBeVisible();
});

test('old encrypted Drive data from another device → "use this device\'s data" replaces Drive', async ({ page, context, browser }) => {
  const drive = new FakeDrive();
  await drive.install(context);
  await driveWithOldFile(page, drive, 'Data Drive Lama');
  await page.getByRole('button', { name: 'Mula guna MitsuSA' }).click();
  await addCustomer(page, { name: 'Data Peranti Ini', phone: '0145556666' });
  await connect(page);

  const dlg = page.getByRole('dialog', { name: 'Data Google Drive dari peranti lain' });
  await dlg.getByRole('radio', { name: /Guna data peranti ini/ }).click();
  await dlg.getByRole('button', { name: 'Ganti data di Google Drive' }).click();
  const confirm = page.getByRole('dialog', { name: 'Ganti data di Google Drive?' });
  await confirm.getByLabel(/Taip/).fill('GANTI DRIVE');
  await confirm.getByTestId('confirm-ok').click();
  await expect(page.getByTestId('mismatch-done')).toBeVisible();

  // A new device now gets this device's data with Google sign-in only.
  const { ctx, b } = await newDeviceFromDrive(browser, drive);
  await b.goto('./#/customers?status=all');
  await expect(b.getByTestId('customer-row')).toHaveCount(1);
  await expect(b.getByTestId('customer-row')).toContainText('Data Peranti Ini');
  await ctx.close();
});
