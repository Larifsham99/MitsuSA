import { expect, test } from '@playwright/test';
import { setupVault } from './helpers';

test('load sample catalog and demo customer, then use them in the calculator', async ({ page }) => {
  await setupVault(page);
  await page.goto('./#/vehicles');
  await page.getByRole('button', { name: 'Muat katalog Xforce, Xpander & Triton' }).click();
  await expect(page.getByTestId('model-card')).toHaveCount(3);
  await expect(page.getByTestId('model-card').filter({ hasText: 'Xpander' })).toContainText('Dari RM 99,980');
  await expect(page.getByTestId('model-card').filter({ hasText: 'Triton' })).toContainText('6 varian');
  await page.getByTestId('model-card').filter({ hasText: 'Triton' }).click();
  const athlete = page.getByTestId('variant-card').filter({ hasText: 'Athlete AT' });
  await expect(athlete).toContainText('RM 159,980.00');
  await expect(athlete).toContainText('204PS / 470Nm');
  await expect(athlete).toContainText('Yamabuki Orange');

  await page.goto('./#/customers?status=all');
  await page.getByRole('button', { name: 'Tambah pelanggan demo' }).click();
  await expect(page.getByTestId('customer-name')).toHaveText('Ahmad Demo bin Contoh');
  await expect(page.getByText('#demo')).toBeVisible();
  await expect(page.getByText('Xpander Plus').first()).toBeVisible();
  await expect(page.getByTestId('scenario-list')).toContainText('RM 1,130.96/bln');
  await expect(page.getByTestId('customer-followups')).toContainText('Esok');

  // Regression: long scenario labels once pushed the page wider than the phone screen.
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await page.getByRole('link', { name: 'Kira loan' }).click();
  await expect(page.getByLabel(/Harga OTR/)).toHaveValue('109980.00');

  // Loading again does not duplicate anything.
  await page.goto('./#/settings');
  await page.getByRole('button', { name: 'Muat katalog Xforce, Xpander & Triton' }).click();
  await expect(page.getByText('Katalog contoh sudah ada')).toBeVisible();
});

test('no page scrolls horizontally on a phone (with realistic data)', async ({ page }) => {
  await setupVault(page);
  await page.goto('./#/customers?status=all');
  await page.getByRole('button', { name: 'Tambah pelanggan demo' }).click();
  await expect(page.getByTestId('customer-name')).toBeVisible();
  const customerUrl = page.url().split('#')[1]!;
  const routes = ['/', '/customers', customerUrl, '/followups', '/loan', '/loan?tab=reverse', '/loan?tab=compare', '/applications',
    '/commissions', '/analytics', '/vehicles', '/templates', '/banks', '/settings', '/more'];
  for (const r of routes) {
    await page.goto(`./#${r}`);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    await page.waitForTimeout(150);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `horizontal overflow on ${r}`).toBeLessThanOrEqual(0);
  }
});
