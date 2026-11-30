import { expect, test } from '@playwright/test';
import { setupVault, unlock } from './helpers';

test('guide: open from dashboard, follow a chapter link, track progress across reloads', async ({ page }) => {
  await setupVault(page);
  await page.getByTestId('guide-card').getByRole('link', { name: 'Buka' }).click();
  await expect(page.getByRole('heading', { name: 'Panduan' })).toBeVisible();
  await expect(page.getByTestId('guide-progress')).toHaveText('0%');

  // First chapter opens automatically; its action buttons go to real screens.
  const setup = page.getByTestId('guide-chapter').filter({ hasText: 'Persediaan awal' });
  await expect(setup.getByText('kunci skrin').first()).toBeVisible();
  await setup.getByLabel('Saya faham').click(); // chapter then collapses and the next one opens
  await expect(page.getByTestId('guide-progress')).toHaveText('7%');

  // Next chapter (new lead) is opened automatically; its button leads to the customer form.
  const lead = page.getByTestId('guide-chapter').filter({ hasText: '1. Dapat lead baharu' });
  await expect(lead.getByRole('link', { name: 'Tambah pelanggan' })).toBeVisible();
  await lead.getByRole('link', { name: 'Tambah pelanggan' }).click();
  await expect(page.getByRole('heading', { name: 'Pelanggan Baharu' })).toBeVisible();

  await page.reload();
  await unlock(page);
  await page.goto('./#/guide');
  await expect(page.getByTestId('guide-progress')).toHaveText('7%');

  // Dismiss the dashboard card.
  await page.goto('./#/');
  await page.getByRole('button', { name: 'Sembunyikan panduan' }).click();
  await expect(page.getByTestId('guide-card')).toBeHidden();
  // Still reachable from the "Lagi" menu.
  await page.getByRole('link', { name: 'Lagi' }).click();
  await page.getByRole('link', { name: /Panduan/ }).click();
  await expect(page.getByRole('heading', { name: 'Panduan' })).toBeVisible();
});

test('developer credit is shown', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByTestId('credit')).toHaveText('Dibangunkan oleh MAWAR IKHLAS DIGITAL');
  
  await setupVault(page);
  await page.goto('./#/more');
  await expect(page.getByTestId('credit').locator('visible=true')).toContainText('MAWAR IKHLAS DIGITAL');

});
