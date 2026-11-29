import { expect, test } from '@playwright/test';
import { addCustomer, setupVault, unlock } from './helpers';

test.beforeEach(async ({ page }) => {
  await setupVault(page);
});

test('validates required fields on the customer form', async ({ page }) => {
  await page.goto('./#/customers/new');
  await page.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByText('Nama diperlukan')).toBeVisible();
  await expect(page.getByText('No. telefon diperlukan')).toBeVisible();
  await page.getByLabel(/No\. telefon/).fill('123');
  await page.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByText(/telefon Malaysia tidak sah/)).toBeVisible();
});

test('add, persist across reload, search, edit and delete a customer', async ({ page }) => {
  await addCustomer(page, { name: 'Ahmad bin Ali', phone: '012-345 6789', ic: '900101-14-5678' });
  await expect(page.getByText('012-345 6789')).toBeVisible();

  // Persistence across reload (lock → unlock)
  await page.reload();
  await unlock(page);
  await expect(page.getByTestId('customer-name')).toHaveText('Ahmad bin Ali');

  // Search from list
  await addCustomer(page, { name: 'Siti Aminah', phone: '0198765432' });
  await page.goto('./#/customers');
  await expect(page.getByTestId('customer-row')).toHaveCount(2);
  await page.getByLabel('Cari pelanggan').fill('012345');
  await expect(page.getByTestId('customer-row')).toHaveCount(1);
  await expect(page.getByTestId('customer-row')).toContainText('Ahmad bin Ali');
  await page.getByLabel('Cari pelanggan').fill('tiada-sesiapa');
  await expect(page.getByText('Tiada padanan')).toBeVisible();

  // Edit
  await page.getByLabel('Cari pelanggan').fill('Siti');
  await page.getByTestId('customer-row').click();
  await page.getByRole('link', { name: 'Edit' }).click();
  await page.getByLabel('Pekerjaan').fill('Guru');
  await page.getByLabel('Status').selectOption('prospect');
  await page.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByText('Guru')).toBeVisible();
  await expect(page.getByText('Status: Lead → Prospek')).toBeVisible();

  // Duplicate phone warning
  await page.goto('./#/customers/new');
  await page.getByLabel(/No\. telefon/).fill('0198765432');
  await expect(page.getByText('No. ini sudah digunakan oleh')).toBeVisible();

  // Delete with confirmation (cancel first, then confirm)
  await page.goto('./#/customers?status=all');
  await page.getByText('Siti Aminah').click();
  await page.getByRole('button', { name: 'Padam pelanggan' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Batal' }).click();
  await expect(page.getByTestId('customer-name')).toHaveText('Siti Aminah');
  await page.getByRole('button', { name: 'Padam pelanggan' }).click();
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByRole('heading', { name: 'Pelanggan', exact: true })).toBeVisible();
  await expect(page.getByTestId('customer-row')).toHaveCount(1);
});

test('activities, status and follow-up flow into the dashboard', async ({ page }) => {
  await addCustomer(page, { name: 'Raj Kumar', phone: '0175556666' });
  await page.getByLabel('Catatan aktiviti').fill('Minta test drive hujung minggu');
  await page.getByRole('radio', { name: 'Panggilan' }).click();
  await page.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByText('Minta test drive hujung minggu')).toBeVisible();

  await page.getByLabel('Status jualan').selectOption('booking');
  await expect(page.getByText('Status: Lead → Booking')).toBeVisible();

  const yesterday = new Date(Date.now() - 86_400_000);
  const ymd = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
  await page.getByRole('button', { name: 'Jadualkan' }).click();
  await page.getByRole('dialog').getByLabel('Tarikh', { exact: true }).fill(ymd);
  await page.getByRole('dialog').getByRole('button', { name: 'Jadualkan' }).click();
  await expect(page.getByTestId('customer-followups')).toContainText(/Tertunggak/);

  await page.getByRole('link', { name: 'Utama' }).first().click();
  await expect(page.getByTestId('followup-list')).toContainText('Raj Kumar');
  await expect(page.getByText('1 follow-up perlu tindakan hari ini.')).toBeVisible();
  await expect(page.getByText('Minta test drive hujung minggu')).toBeVisible();
});
