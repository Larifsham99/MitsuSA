import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PIN, addCustomer, setupVault, unlock } from './helpers';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test('backup on one phone, restore on a brand-new phone with the recovery code', async ({ page, browser }) => {
  const recovery = await setupVault(page);
  await expect(page.getByTestId('backup-reminder')).toBeHidden(); // no data yet → no nag
  await addCustomer(page, { name: 'Zainal Abidin', phone: '0191234567', ic: '850505-10-5555' });
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Muat naik MyKad' }).click();
  await (await chooser).setFiles({ name: 'IC_Zainal.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByTestId('doc-item')).toHaveCount(1);

  await page.getByRole('link', { name: 'Utama' }).first().click();
  await expect(page.getByTestId('backup-reminder')).toContainText('belum pernah di-backup');
  const dl = page.waitForEvent('download');
  await page.getByTestId('backup-reminder').getByRole('button', { name: 'Backup' }).click();
  const download = await dl;
  expect(download.suggestedFilename()).toMatch(/^MitsuSA-backup-\d{4}-\d{2}-\d{2}-\d{4}\.mitsusa$/);
  const path = (await download.path())!;
  await expect(page.getByTestId('backup-reminder')).toBeHidden();
  const raw = readFileSync(path, 'latin1');
  expect(raw.startsWith('MITSUSA1')).toBe(true);
  expect(raw).not.toContain('Zainal');
  expect(raw).not.toContain('850505');

  // A completely separate browser context = a new phone with empty storage.
  const ctx2 = await browser.newContext();
  const p2 = await ctx2.newPage();
  await p2.goto('./');
  await p2.getByRole('button', { name: 'Telefon baharu? Pulihkan daripada backup' }).click();
  const dlg = p2.getByRole('dialog');
  await dlg.getByLabel('Fail backup').setInputFiles(path);
  await expect(dlg.getByTestId('backup-info')).toContainText('1 pelanggan · 1 dokumen');
  await dlg.getByLabel('Kod pemulihan').fill('AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-GGGG-HHHH');
  await dlg.getByLabel('PIN baharu', { exact: true }).fill('112233');
  await dlg.getByLabel('Sahkan PIN baharu').fill('112233');
  await dlg.getByRole('button', { name: 'Pulihkan' }).click();
  await expect(dlg.getByRole('alert')).toContainText('Kod pemulihan tidak sepadan');

  await dlg.getByLabel('Kod pemulihan').fill(recovery);
  await dlg.getByRole('button', { name: 'Pulihkan' }).click();
  await unlock(p2, '112233');
  await p2.goto('./#/customers');
  await p2.getByTestId('customer-row').click();
  await expect(p2.getByTestId('customer-name')).toHaveText('Zainal Abidin');
  await expect(p2.getByText('850505-10-5555')).toBeVisible();
  await expect(p2.getByTestId('doc-item')).toHaveCount(1);
  await p2.getByRole('button', { name: 'Lihat IC_Zainal.png' }).click();
  await expect(p2.getByTestId('doc-preview')).toBeVisible();
  await ctx2.close();
});

test('restore from settings replaces data only after typed confirmation', async ({ page }) => {
  const recovery = await setupVault(page);
  await addCustomer(page, { name: 'Asal Satu', phone: '0111111111' });
  await page.goto('./#/settings');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Buat backup sekarang' }).click();
  const path = (await (await dl).path())!;
  await expect(page.getByTestId('last-backup')).not.toHaveText('Belum pernah');

  await addCustomer(page, { name: 'Selepas Backup', phone: '0122222222' });
  await page.goto('./#/settings');
  await page.getByRole('button', { name: 'Pulihkan daripada backup' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Fail backup').setInputFiles(path);
  await dlg.getByLabel('Kod pemulihan').fill(recovery);
  await dlg.getByLabel('PIN baharu', { exact: true }).fill(PIN);
  await dlg.getByLabel('Sahkan PIN baharu').fill(PIN);
  await dlg.getByRole('button', { name: 'Pulihkan' }).click();
  const confirm = page.getByRole('dialog').filter({ hasText: 'Ganti semua data?' });
  await expect(confirm.getByTestId('confirm-ok')).toBeDisabled();
  await confirm.getByLabel(/Taip/).fill('PULIH');
  await confirm.getByTestId('confirm-ok').click();
  await unlock(page);
  await page.goto('./#/customers?status=all');
  await expect(page.getByTestId('customer-row')).toHaveCount(1);
  await expect(page.getByTestId('customer-row')).toContainText('Asal Satu');
});

test('analytics shows KPIs, monthly chart with table view, and source performance', async ({ page }) => {
  await setupVault(page);
  await page.goto('./#/analytics');
  await expect(page.getByText('Belum cukup data')).toBeVisible();
  await addCustomer(page, { name: 'Jual Satu', phone: '0131111111' });
  await page.getByLabel('Status jualan').selectOption('delivered');
  await expect(page.getByText('Status: Lead → Diserahkan')).toBeVisible();
  await addCustomer(page, { name: 'Tak Jadi', phone: '0132222222' });
  await page.getByLabel('Status jualan').selectOption('lost');
  await expect(page.getByText('Status: Lead → Tidak Jadi')).toBeVisible();

  await page.goto('./#/analytics');
  await expect(page.getByTestId('kpi-Lead baharu')).toHaveText('2');
  await expect(page.getByTestId('kpi-Unit dijual')).toHaveText('1');
  await expect(page.getByTestId('kpi-Kadar penutupan')).toHaveText('50%');
  await expect(page.getByRole('img', { name: 'Unit dijual sebulan' })).toBeVisible();
  await page.getByRole('radio', { name: 'Jadual' }).first().click();
  await expect(page.getByRole('table').first()).toBeVisible();
  await expect(page.getByTestId('source-row').first()).toContainText('Walk-in');
});

test('every page works offline after the first visit', async ({ page, context }) => {
  await setupVault(page);
  await addCustomer(page, { name: 'Offline Semua', phone: '0145550000' });
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await unlock(page);
  await context.setOffline(true);
  await page.reload();
  await unlock(page);
  const routes: [string, RegExp | string][] = [
    ['#/', /Selamat/], ['#/customers', 'Pelanggan'], ['#/followups', 'Follow-up'], ['#/loan', 'Kalkulator Loan'],
    ['#/applications', 'Loan Tracker'], ['#/commissions', 'Komisen'], ['#/analytics', 'Analitik'], ['#/vehicles', 'Katalog Kenderaan'],
    ['#/templates', 'Template WhatsApp'], ['#/banks', 'Bank & Kadar'], ['#/settings', 'Tetapan'], ['#/more', 'Lagi'],
  ];
  for (const [r, heading] of routes) {
    await page.goto(`./${r}`);
    await expect(page.getByRole('heading', { level: 1 }).filter({ hasText: heading }).first()).toBeVisible();
  }
  await context.setOffline(false);
});
