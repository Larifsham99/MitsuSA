import { expect, test, type Page } from '@playwright/test';
import { addCustomer, setupVault } from './helpers';

async function fillCalc(page: Page, o: { price: string; dp: string; rate: string; years: number }) {
  await page.getByLabel(/Harga OTR/).fill(o.price);
  await page.getByRole('radio', { name: 'RM' }).click();
  await page.getByLabel('Deposit (RM)').fill(o.dp);
  await page.getByLabel('Tempoh').selectOption(String(o.years * 12));
  await page.getByLabel(/Kadar flat/).fill(o.rate);
}

async function addBank(page: Page, name: string, rate: string, maxMargin = '90') {
  await page.goto('./#/banks');
  await page.getByRole('button', { name: /^(Bank|Tambah bank)$/ }).first().click();
  let dlg = page.getByRole('dialog');
  await dlg.getByLabel(/Nama bank/).fill(name);
  await dlg.getByLabel('Margin maksimum (%)').fill(maxMargin);
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await expect(dlg).toBeHidden();
  await page.getByTestId('bank-card').filter({ hasText: name }).getByRole('button', { name: 'Tambah kadar' }).click();
  dlg = page.getByRole('dialog');
  await dlg.getByLabel(/Kadar \(% setahun\)/).fill(rate);
  await dlg.getByLabel('Keadaan kenderaan').selectOption('any');
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await expect(dlg).toBeHidden();
}

test.beforeEach(async ({ page }) => {
  await setupVault(page);
});

test('flat-rate calculation, EIR, schedule and early settlement', async ({ page }) => {
  await page.goto('./#/loan');
  await expect(page.getByText('Lengkapkan harga, deposit dan kadar')).toBeVisible();
  await fillCalc(page, { price: '110000', dp: '10000', rate: '3', years: 5 });
  await expect(page.getByTestId('monthly')).toHaveText('RM 1,916.67');
  await expect(page.getByText('RM 100,000.00')).toBeVisible(); // loan
  await expect(page.getByText('RM 15,000.00')).toBeVisible(); // interest
  await expect(page.getByText('5.64%')).toBeVisible(); // EIR

  // Reducing balance: RM100k @ 5% / 60m = RM1,887.12
  await page.getByRole('radio', { name: 'Reducing' }).click();
  await page.getByLabel(/Kadar reducing/).fill('5');
  await expect(page.getByTestId('monthly')).toHaveText('RM 1,887.12');

  await page.getByRole('button', { name: 'Jadual bayaran' }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByRole('row')).toHaveCount(6); // header + 5 years
  await dlg.getByRole('radio', { name: 'Bulanan' }).click();
  await expect(dlg.getByRole('row')).toHaveCount(61);
  await expect(dlg.getByTestId('settlement')).toContainText('RM');
});

test('validation errors and % deposit', async ({ page }) => {
  await page.goto('./#/loan');
  await page.getByLabel(/Harga OTR/).fill('100000');
  await page.getByLabel(/Kadar flat/).fill('2.5');
  // default deposit 10% of price
  await expect(page.getByText('= RM 10,000.00')).toBeVisible();
  await expect(page.getByTestId('monthly')).toBeVisible();
  await page.getByLabel('Deposit (%)').fill('100');
  await page.getByLabel(/Kadar flat/).click();
  await expect(page.getByText('Deposit mesti 0–99%')).toBeVisible();
  await page.getByLabel(/Kadar flat/).fill('abc');
  await expect(page.getByText('Format peratus tidak sah')).toBeVisible();
});

test('reverse calculator from monthly budget', async ({ page }) => {
  await page.goto('./#/loan?tab=reverse');
  await page.getByLabel(/Bajet ansuran/).fill('1916.67');
  await page.getByLabel(/Harga OTR/).fill('110000');
  await page.getByLabel('Tempoh').selectOption('60');
  await page.getByLabel(/Kadar \(%/).fill('3');
  await expect(page.getByTestId('max-loan')).toHaveText('RM 100,000.00');
  await expect(page.getByTestId('required-dp')).toContainText('RM 10,000.00');
  await page.getByRole('button', { name: 'Guna dalam kalkulator' }).click();
  await expect(page.getByTestId('monthly')).toHaveText('RM 1,916.67');
});

test('bank comparison ranks banks and flags margin limits', async ({ page }) => {
  await page.goto('./#/loan?tab=compare');
  await expect(page.getByText('Belum ada kadar bank')).toBeVisible();
  await addBank(page, 'Bank Alpha', '3.1');
  await addBank(page, 'Bank Beta', '2.6');
  await addBank(page, 'Bank Gamma', '2.2', '80');

  await page.goto('./#/loan?tab=compare');
  await page.getByLabel(/Harga OTR/).fill('110000');
  await page.getByRole('radio', { name: 'RM' }).click();
  await page.getByLabel('Deposit (RM)').fill('11000'); // 90% margin
  await page.getByLabel('Tempoh').selectOption('84');
  const cards = page.getByTestId('compare-list').locator('> div');
  await expect(cards.first()).toContainText('Bank Beta');
  await expect(cards.first()).toContainText('Terbaik');
  await expect(page.getByText(/Margin 90.0% melebihi 80%/)).toBeVisible();
  await expect(cards.last()).toContainText('Bank Gamma');

  await cards.first().getByRole('button', { name: 'Guna kadar ini' }).click();
  await expect(page.getByRole('tab', { name: 'Kalkulator' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByLabel(/Kadar flat/)).toHaveValue('2.6');
  await expect(page.getByTestId('monthly')).toBeVisible();
});

test('save a scenario to a customer and reopen it', async ({ page }) => {
  await addCustomer(page, { name: 'Nurul Huda', phone: '0145556677' });
  await page.getByRole('link', { name: 'Kira loan' }).click();
  await expect(page.getByText('Untuk Nurul Huda')).toBeVisible();
  await fillCalc(page, { price: '110000', dp: '10000', rate: '3', years: 5 });
  await page.getByRole('button', { name: 'Simpan senario' }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByLabel('Pelanggan')).toHaveValue(/.+/);
  await dlg.getByLabel('Label').fill('Pakej A');
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await page.getByRole('button', { name: 'Lihat' }).click();

  const list = page.getByTestId('scenario-list');
  await expect(list).toContainText('Pakej A');
  await expect(list).toContainText('RM 1,916.67/bln');
  await list.getByRole('link', { name: 'Buka dalam kalkulator' }).click();
  await expect(page.getByTestId('monthly')).toHaveText('RM 1,916.67');

  await page.goto('./#/customers');
  await page.getByTestId('customer-row').click();
  await page.getByRole('button', { name: 'Padam senario' }).click();
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByText('Tiada senario')).toBeVisible();
});

test('calculator prefills price from customer vehicle interest', async ({ page }) => {
  await page.goto('./#/vehicles');
  await page.getByRole('button', { name: 'Tambah model' }).click();
  await page.getByRole('dialog').getByLabel(/Nama model/).fill('Xpander');
  await page.getByRole('dialog').getByRole('button', { name: 'Simpan' }).click();
  await page.getByTestId('model-card').click();
  await page.getByRole('button', { name: 'Tambah varian' }).click();
  await page.getByRole('dialog').getByLabel(/Nama varian/).fill('1.5 AT');
  await page.getByRole('dialog').getByRole('button', { name: 'Simpan' }).click();
  await page.getByRole('button', { name: 'Kemas kini harga' }).click();
  await page.getByRole('dialog').getByLabel(/Harga OTR/).fill('99800');
  await page.getByRole('dialog').getByRole('button', { name: 'Simpan harga' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();

  await page.goto('./#/customers/new');
  await page.getByLabel(/Nama penuh/).fill('Hafiz');
  await page.getByLabel(/No\. telefon/).fill('0123000111');
  await page.getByLabel('Model diminati').selectOption({ label: 'Xpander' });
  await page.getByLabel('Varian').selectOption({ label: '1.5 AT' });
  await page.getByRole('button', { name: 'Simpan' }).click();
  await page.getByRole('link', { name: 'Kira loan' }).click();
  await expect(page.getByLabel(/Harga OTR/)).toHaveValue('99800.00');
  await expect(page.getByLabel('Model')).toHaveValue(/.+/);
});
