import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { addCustomer, setupVault } from './helpers';

test.beforeEach(async ({ page }) => {
  await setupVault(page);
});

test('quotation PDF downloads with engine figures and is logged on the customer', async ({ page }) => {
  await page.goto('./#/settings');
  await page.getByLabel('Nama', { exact: true }).fill('Hafiz Rahman');
  await page.getByLabel('Pengedar / dealer').fill('Pengedar Contoh');
  await page.getByRole('button', { name: 'Simpan profil' }).click();

  await addCustomer(page, { name: 'Ahmad bin Ali', phone: '0198887777' });
  await page.getByRole('link', { name: 'Kira loan' }).click();
  await page.getByLabel(/Harga OTR/).fill('110000');
  await page.getByRole('radio', { name: 'RM' }).click();
  await page.getByLabel('Deposit (RM)').fill('10000');
  await page.getByLabel('Tempoh').selectOption('60');
  await page.getByLabel(/Kadar flat/).fill('3');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Sebut harga PDF' }).click();
  const d = await download;
  expect(d.suggestedFilename()).toMatch(/^Sebut-harga-Q\d{4}-0001\.pdf$/);
  const pdf = readFileSync((await d.path())!, 'latin1');
  expect(pdf.startsWith('%PDF-')).toBe(true);
  for (const s of ['Ahmad bin Ali', 'Hafiz Rahman', 'Pengedar Contoh', 'RM 1,916.67', 'RM 100,000.00']) expect(pdf).toContain(s);

  // Second quotation gets the next number; generated from the saved scenario card.
  await page.getByRole('button', { name: 'Simpan senario' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Simpan' }).click();
  await page.getByRole('button', { name: 'Lihat' }).click();
  const d2p = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Sebut harga PDF' }).click();
  expect((await d2p).suggestedFilename()).toMatch(/-0002\.pdf$/);
  await expect(page.getByText(/Sebut harga Q\d{4}-0001 dijana/)).toBeVisible();
});

test('commission is created on delivery, editable and tracked as received', async ({ page }) => {
  await page.goto('./#/settings');
  await page.getByLabel('Komisen lalai per unit (RM)').fill('500');
  await page.getByLabel('Komisen lalai per unit (RM)').blur();
  await expect(page.getByText('Tetapan disimpan')).toBeVisible();

  await addCustomer(page, { name: 'Lina Tan', phone: '0167776666' });
  await page.getByLabel('Status jualan').selectOption('delivered');
  await expect(page.getByText('Status: Lead → Diserahkan')).toBeVisible();

  await page.goto('./#/commissions');
  await expect(page.getByTestId('commission-row')).toContainText('Lina Tan');
  // Amounts are hidden by default, like a banking app.
  await expect(page.getByTestId('com-Belum terima')).toHaveText('RM ••••');
  await expect(page.getByTestId('commission-row')).not.toContainText('500');
  await page.getByTestId('toggle-amounts').click();
  await expect(page.getByTestId('com-Belum terima')).toHaveText('RM 500');
  await page.getByRole('button', { name: 'Ubah jumlah Lina Tan' }).click();
  await page.getByRole('dialog').getByLabel('Komisen (RM)').fill('650');
  await page.getByRole('dialog').getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByTestId('com-Belum terima')).toHaveText('RM 650');
  await page.getByLabel('Diterima: Lina Tan').check();
  await expect(page.getByTestId('com-Diterima')).toHaveText('RM 650');
  await expect(page.getByTestId('com-Belum terima')).toHaveText('RM 0');
});

test('commission amounts are hidden again when returning to the page', async ({ page }) => {
  await addCustomer(page, { name: 'Unit Rahsia', phone: '0168889999' });
  await page.getByLabel('Status jualan').selectOption('delivered');
  await expect(page.getByText('Status: Lead → Diserahkan')).toBeVisible();
  await page.goto('./#/commissions');
  await page.getByTestId('toggle-amounts').click();
  await expect(page.getByTestId('com-Belum terima')).not.toHaveText('RM ••••');
  await page.getByTestId('toggle-amounts').click();
  await expect(page.getByTestId('com-Belum terima')).toHaveText('RM ••••');
  await page.getByTestId('toggle-amounts').click();
  await page.goto('./#/');
  await page.goto('./#/commissions');
  await expect(page.getByTestId('com-Diterima')).toHaveText('RM ••••');
});
