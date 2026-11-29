import { expect, test, type Page } from '@playwright/test';
import { addCustomer, setupVault, unlock } from './helpers';

// 1×1 PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF SULIT-900101145678');

async function addBank(page: Page, name: string) {
  await page.goto('./#/banks');
  await page.getByRole('button', { name: /^(Bank|Tambah bank)$/ }).first().click();
  await page.getByRole('dialog').getByLabel(/Nama bank/).fill(name);
  await page.getByRole('dialog').getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
}

async function upload(page: Page, buttonName: string | RegExp, file: { name: string; mimeType: string; buffer: Buffer }) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: buttonName }).first().click();
  await (await chooser).setFiles(file);
}

test.beforeEach(async ({ page }) => {
  await setupVault(page);
});

test('loan application lifecycle updates tracker and customer pipeline', async ({ page }) => {
  await addBank(page, 'Bank Delta');
  await addCustomer(page, { name: 'Farid Hakim', phone: '0139990000' });
  await page.getByRole('button', { name: 'Mohon loan' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Bank', { exact: true }).selectOption({ label: 'Bank Delta' });
  await dlg.getByLabel(/Jumlah pinjaman dipohon/).fill('95000');
  await dlg.getByLabel('Pegawai bank').fill('Encik Rahim');
  await dlg.getByLabel('Telefon pegawai').fill('0133334444');
  await dlg.getByRole('button', { name: 'Simpan' }).click();

  await expect(page.getByRole('heading', { name: 'Bank Delta' })).toBeVisible();
  await expect(page.getByText('Dihantar').first()).toBeVisible();
  await expect(page.getByText('Encik Rahim')).toBeVisible();

  await page.getByRole('button', { name: 'Tunggu dokumen' }).click();
  await page.getByRole('dialog').getByLabel(/Catatan/).fill('Perlu penyata 6 bulan');
  await page.getByRole('dialog').getByRole('button', { name: 'Sahkan' }).click();
  await expect(page.getByText('Tunggu dokumen').first()).toBeVisible();

  await page.getByRole('button', { name: 'Lulus' }).click();
  const st = page.getByRole('dialog');
  await st.getByRole('button', { name: 'Sahkan' }).click();
  await expect(st.getByText('Masukkan jumlah dan kadar yang diluluskan')).toBeVisible();
  await st.getByLabel(/Jumlah diluluskan/).fill('90000');
  await st.getByLabel(/Kadar diluluskan/).fill('2.5');
  await st.getByLabel('Tempoh').selectOption('60');
  await st.getByRole('button', { name: 'Sahkan' }).click();
  // 90,000 × 2.5% × 5 = 11,250 → (101,250 / 60) = 1,687.50
  await expect(page.getByTestId('approved-box')).toContainText('RM 1,687.50');

  await page.getByRole('link', { name: /Lihat profil Farid Hakim/ }).click();
  await expect(page.getByText('Loan Lulus').first()).toBeVisible();
  await expect(page.getByText(/Loan Dihantar → Loan Lulus \(automatik\)/)).toBeVisible();

  await page.goto('./#/applications?tab=approved');
  await expect(page.getByTestId('application-row')).toContainText('Farid Hakim');
  await page.goto('./#/applications');
  await expect(page.getByText('Tiada permohonan dalam proses')).toBeVisible();
});

test('documents: checklist upload, encrypted at rest, view, persist and delete', async ({ page }) => {
  await addCustomer(page, { name: 'Nadia Omar', phone: '0145556666' });
  await expect(page.getByTestId('checklist-progress')).toHaveText('0/5 lengkap');

  await upload(page, 'Muat naik MyKad', { name: 'IC_Nadia_Omar.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByTestId('checklist-progress')).toHaveText('1/5 lengkap');
  await upload(page, 'Muat naik Slip gaji', { name: 'slip_gaji_nadia.pdf', mimeType: 'application/pdf', buffer: PDF });
  await expect(page.getByTestId('checklist-progress')).toHaveText('2/5 lengkap');
  await expect(page.getByTestId('doc-item')).toHaveCount(2);

  // Encrypted at rest: neither file names nor file contents are readable in IndexedDB.
  const raw = await page.evaluate(() => new Promise<string>((resolve, reject) => {
    const req = indexedDB.open('mitsusa');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const all = req.result.transaction('documents').objectStore('documents').getAll();
      all.onsuccess = () => {
        resolve(all.result.map((d: { metaEnc: string; data: ArrayBuffer }) => d.metaEnc + new TextDecoder('latin1').decode(d.data)).join('|'));
        req.result.close();
      };
    };
  }));
  expect(raw).not.toContain('Nadia');
  expect(raw).not.toContain('IHDR');
  expect(raw).not.toContain('900101145678');

  await page.getByRole('button', { name: 'Lihat IC_Nadia_Omar.png' }).click();
  await expect(page.getByTestId('doc-preview')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.reload();
  await unlock(page);
  await expect(page.getByTestId('doc-item')).toHaveCount(2);

  await page.getByRole('button', { name: 'Padam slip_gaji_nadia.pdf' }).click();
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByTestId('doc-item')).toHaveCount(1);
  await expect(page.getByTestId('checklist-progress')).toHaveText('1/5 lengkap');
});

test('rejects unsupported file types', async ({ page }) => {
  await addCustomer(page, { name: 'Test Fail', phone: '0121112222' });
  await upload(page, 'Muat naik', { name: 'nota.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(page.getByText(/nota.txt: Jenis fail tidak disokong/)).toBeVisible();
  await expect(page.getByTestId('doc-item')).toHaveCount(0);
});

test('custom document types and checklists from settings', async ({ page }) => {
  await page.goto('./#/settings');
  await page.getByLabel('Tambah jenis dokumen').fill('Penyata KWSP');
  await page.getByLabel('Tambah jenis dokumen').press('Enter');
  await page.getByLabel('Senarai semak baharu').fill('Kakitangan kerajaan');
  await page.getByRole('button', { name: 'Tambah', exact: true }).last().click();
  const editor = page.getByTestId('checklist-editor').filter({ hasText: 'Kakitangan kerajaan' });
  await editor.getByLabel('MyKad').check();
  await editor.getByLabel('Penyata KWSP').check();

  await addCustomer(page, { name: 'Puan Rosnah', phone: '0128887777' });
  await page.getByLabel('Senarai semak').selectOption({ label: 'Kakitangan kerajaan' });
  await expect(page.getByTestId('checklist-progress')).toHaveText('0/2 lengkap');
  await expect(page.getByRole('button', { name: 'Muat naik Penyata KWSP' })).toBeVisible();
});
