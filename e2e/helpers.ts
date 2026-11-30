import { expect, type Page } from '@playwright/test';

export const PIN = '246810';

/** First run: welcome screen → "Mula guna MitsuSA" (no PIN, no recovery code any more). Returns '' for compatibility. */
export async function setupVault(page: Page, _pin = PIN): Promise<string> {
  void _pin;
  await page.goto('./');
  await page.getByRole('button', { name: 'Mula guna MitsuSA' }).click();
  await expect(page.getByText(/Selamat (pagi|tengah hari|petang|malam)/)).toBeVisible();
  return '';
}

/** After a reload: enters the PIN only if the optional PIN lock is on, then waits for the app. */
export async function unlock(page: Page, pin = PIN) {
  const locked = page.getByRole('heading', { name: 'MitsuSA dikunci' });
  const app = page.getByRole('navigation').first();
  await expect(locked.or(app)).toBeVisible();
  if (await locked.isVisible()) await page.getByLabel('PIN', { exact: true }).fill(pin);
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
