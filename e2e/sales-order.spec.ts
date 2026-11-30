import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { rawTable, setupVault } from './helpers';

test('customer form → VSO & PDPA PDF, with data kept in MitsuSA', async ({ page, context }) => {
  await context.route('https://wa.me/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: 'wa' }));
  await setupVault(page);
  await page.goto('./#/settings');
  await page.getByLabel('Nama', { exact: true }).fill('Hafiz');
  await page.getByLabel('No. telefon').fill('0198887777');
  await page.getByRole('button', { name: 'Simpan profil' }).click();
  await expect(page.getByText('Profil disimpan')).toBeVisible();

  // The customer fills the public form, including company details and PDPA ticks.
  const c = await context.newPage();
  await c.goto(page.url().split('#')[0] + '#/borang?sa=60198887777&san=Hafiz');
  await c.getByLabel(/Nama penuh/).fill('Aminah binti Yusof');
  await c.getByLabel('No. telefon').fill('0167778888');
  await c.getByLabel('No. MyKad').fill('900101-08-1234');
  await c.getByLabel('Alamat').fill('No 12, Jalan Merpati, 31400 Ipoh');
  await c.getByRole('button', { name: 'Syarikat' }).click();
  await c.getByRole('textbox', { name: 'Nama syarikat', exact: true }).fill('Aminah Enterprise');
  await c.getByLabel(/No\. pendaftaran syarikat/).fill('SA0123456-X');
  await c.getByText('Tanda semua').click();
  await c.getByTestId('pdpa-purposes').getByRole('checkbox').nth(3).uncheck();
  await c.getByLabel('Persetujuan').check();
  await c.getByRole('button', { name: 'Semak & hantar' }).click();
  const text = decodeURIComponent((await c.getByTestId('send-to-sa').getAttribute('href'))!.split('text=')[1]!);
  expect(text).toContain('PDPA: bersetuju 7/8 tujuan');
  await c.close();

  await page.goto(/https?:\/\/\S+#\/terima\?d=[A-Za-z0-9_-]+/.exec(text)![0]);
  await page.getByRole('button', { name: 'Simpan pelanggan baharu' }).click();
  await expect(page.getByTestId('customer-name')).toHaveText('Aminah binti Yusof');
  await expect(page.getByText('7/8 tujuan dipersetujui')).toBeVisible();

  // SA prepares the sales order: buyer details are already there.
  await page.getByRole('link', { name: 'Buat VSO' }).click();
  await expect(page.getByLabel(/^No\. IC/)).toHaveValue('900101081234');
  await expect(page.getByRole('textbox', { name: 'Nama syarikat', exact: true })).toHaveValue('Aminah Enterprise');
  await expect(page.getByRole('checkbox', { name: /Maklumkan produk/ })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: /Pematuhan peraturan/ })).toBeChecked();

  // Printing needs the vehicle and price first.
  await page.getByRole('button', { name: 'Jana PDF' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Belum diisi' })).toContainText('Model kenderaan');

  await page.getByLabel('Make & Model').fill('Mitsubishi Xpander 1.5 AT');
  await page.getByLabel('Selling Price (harga jualan)').fill('98800');
  await page.getByLabel('Road Tax').fill('90');
  await page.getByLabel('Deposit', { exact: true }).fill('1000');
  await expect(page.getByText('Net Invoice Price / OTR with Insurance').locator('..')).toContainText('RM 98,890.00');
  await expect(page.getByText('Balance Due From Finance').locator('..')).toContainText('RM 97,890.00');
  await page.getByRole('button', { name: '1 - 2 bulan' }).click();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Jana PDF' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('VSO-PDPA-Aminah-binti-Yusof.pdf');
  const pdf = await PDFDocument.load(readFileSync((await file.path())!));
  expect(pdf.getPageCount()).toBe(4);
  await expect(page.getByText('salinan disimpan dalam Dokumen')).toBeVisible();

  // Stored in MitsuSA: the order, the customer details and a copy of the PDF.
  const orders = (await rawTable(page, 'salesOrders')) as { amounts: Record<string, number>; delivery: string; buyer: { companyRegNo: string } }[];
  expect(orders).toHaveLength(1);
  expect(orders[0]).toMatchObject({ amounts: { sellingPrice: 9_880_000, roadTax: 9_000, deposit: 100_000 }, delivery: '1-2', buyer: { companyRegNo: 'SA0123456-X' } });
  const docs = (await rawTable(page, 'documents')) as { typeLabel: string; mime: string }[];
  expect(docs).toEqual([expect.objectContaining({ typeLabel: 'VSO & PDPA', mime: 'application/pdf' })]);

  await page.goto(page.url().replace(/\/vso\/.*$/, ''));
  await expect(page.getByRole('link', { name: /Mitsubishi Xpander 1\.5 AT/ })).toBeVisible();
});
