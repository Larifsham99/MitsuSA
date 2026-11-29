import { expect, test } from '@playwright/test';
import { PIN, addCustomer, setupVault, unlock } from './helpers';

test('serves a valid web app manifest', async ({ page, request }) => {
  await page.goto('./');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();
  const res = await request.get(href!);
  const manifest = await res.json();
  expect(manifest.name).toContain('MitsuSA');
  expect(manifest.display).toBe('standalone');
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
});

test('works fully offline after first load and keeps data', async ({ page, context }) => {
  await setupVault(page);
  await addCustomer(page, { name: 'Offline Tester', phone: '0123334444' });
  // Wait for the service worker to take control.
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await unlock(page, PIN);
  await expect(page.getByTestId('customer-name')).toHaveText('Offline Tester');
  await addCustomer(page, { name: 'Ditambah Offline', phone: '0124445555' });
  await context.setOffline(false);
});
