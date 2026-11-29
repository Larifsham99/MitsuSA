import { expect, type Page } from '@playwright/test';

export const PIN = '246810';

/** Completes first-run setup and returns the recovery code. */
export async function setupVault(page: Page, pin = PIN): Promise<string> {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Selamat datang ke MitsuSA' })).toBeVisible();
  await page.getByLabel('PIN baharu').fill(pin);
  await page.getByLabel('Sahkan PIN').fill(pin);
  const codeEl = page.getByTestId('recovery-code');
  await expect(codeEl).toBeVisible({ timeout: 15_000 });
  const code = (await codeEl.textContent())!.trim();
  const start = page.getByRole('button', { name: 'Mula guna MitsuSA' });
  await expect(start).toBeDisabled();
  await page.getByRole('checkbox').check();
  await start.click();
  await expect(page.getByText(/Selamat (pagi|tengah hari|petang|malam)/)).toBeVisible();
  return code;
}

export async function unlock(page: Page, pin = PIN) {
  await expect(page.getByRole('heading', { name: 'MitsuSA dikunci' })).toBeVisible();
  await page.getByLabel('PIN', { exact: true }).fill(pin);
}

export async function addCustomer(page: Page, data: { name: string; phone: string; ic?: string }) {
  await page.goto('./#/customers/new');
  await page.getByLabel(/Nama penuh/).fill(data.name);
  await page.getByLabel(/No\. telefon/).fill(data.phone);
  if (data.ic) await page.getByLabel('No. MyKad').fill(data.ic);
  await page.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByTestId('customer-name')).toHaveText(data.name);
}

/** Reads every record of a table directly from IndexedDB (raw, as stored). */
export async function rawTable(page: Page, table: string): Promise<unknown[]> {
  return page.evaluate(
    (t) =>
      new Promise<unknown[]>((resolve, reject) => {
        const req = indexedDB.open('mitsusa');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const tx = req.result.transaction(t, 'readonly');
          const all = tx.objectStore(t).getAll();
          all.onsuccess = () => { resolve(all.result); req.result.close(); };
          all.onerror = () => reject(all.error);
        };
      }),
    table,
  );
}
