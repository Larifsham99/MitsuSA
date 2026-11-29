import { expect, test } from '@playwright/test';
import { setupVault, unlock } from './helpers';

test('manage models, variants and price history', async ({ page }) => {
  await setupVault(page);
  await page.goto('./#/vehicles');
  await expect(page.getByText('Katalog masih kosong')).toBeVisible();

  await page.getByRole('button', { name: 'Tambah model' }).click();
  let dlg = page.getByRole('dialog');
  await dlg.getByLabel(/Nama model/).fill('Triton');
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByTestId('model-card')).toContainText('Harga belum ditetapkan');

  // Duplicate model rejected
  await page.getByRole('button', { name: 'Model' }).click();
  dlg = page.getByRole('dialog');
  await dlg.getByLabel(/Nama model/).fill('triton');
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByText('Model "triton" sudah wujud')).toBeVisible();
  await dlg.getByRole('button', { name: 'Batal' }).click();

  await page.getByTestId('model-card').click();
  await page.getByRole('button', { name: 'Tambah varian' }).click();
  dlg = page.getByRole('dialog');
  await dlg.getByLabel(/Nama varian/).fill('2.4 Athlete 4WD AT');
  await dlg.getByLabel('Warna').fill('Putih, Merah');
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByTestId('variant-card')).toContainText('Warna: Putih, Merah');

  await page.getByRole('button', { name: 'Kemas kini harga' }).click();
  dlg = page.getByRole('dialog');
  await dlg.getByLabel(/Harga OTR/).fill('abc');
  await expect(dlg.getByText('Format RM tidak sah')).toBeVisible();
  await dlg.getByLabel(/Harga OTR/).fill('150,888.00');
  await dlg.getByRole('button', { name: 'Simpan harga' }).click();
  await expect(page.getByTestId('variant-card')).toContainText('RM 150,888.00');

  // New price replaces the current one; old one stays in history
  await page.getByRole('button', { name: 'Kemas kini harga' }).click();
  dlg = page.getByRole('dialog');
  await dlg.getByLabel(/Harga OTR/).fill('152000');
  await dlg.getByRole('button', { name: 'Simpan harga' }).click();
  await expect(page.getByTestId('variant-card')).toContainText('RM 152,000.00');
  await page.getByRole('button', { name: /Sejarah \(2\)/ }).click();
  await expect(page.getByRole('dialog')).toContainText('RM 150,888.00');
  await page.getByRole('dialog').getByRole('button', { name: 'Tutup' }).last().click();

  // Catalog summary + persistence
  await page.reload();
  await unlock(page);
  await page.goto('./#/vehicles');
  await expect(page.getByTestId('model-card')).toContainText('Dari RM 152,000');

  // Customer can pick model/variant
  await page.goto('./#/customers/new');
  await page.getByLabel('Model diminati').selectOption({ label: 'Triton' });
  await page.getByLabel('Varian').selectOption({ label: '2.4 Athlete 4WD AT' });
  await page.getByLabel(/Nama penuh/).fill('Farah');
  await page.getByLabel(/No\. telefon/).fill('0112345678');
  await page.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByText('Triton 2.4 Athlete 4WD AT')).toBeVisible();

  // Delete model cascades and clears customer interest
  await page.goto('./#/vehicles');
  await page.getByTestId('model-card').click();
  await page.getByRole('button', { name: 'Padam model' }).click();
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByText('Katalog masih kosong')).toBeVisible();
  await page.goto('./#/customers');
  await page.getByTestId('customer-row').click();
  await expect(page.getByText('Belum pasti')).toBeVisible();
});
