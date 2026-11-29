// Renders public/icons/icon.svg into PNG icons using the pre-installed Playwright Chromium.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';

const svg = readFileSync(new URL('../public/icons/icon.svg', import.meta.url), 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();

async function render(size, file, { maskable = false } = {}) {
  await page.setViewportSize({ width: size, height: size });
  // Maskable: full-bleed background with the mark inside the 80% safe zone.
  const inner = maskable
    ? `<div style="width:${size}px;height:${size}px;background:#0B1B33;display:flex;align-items:center;justify-content:center"><div style="width:${size * 0.7}px;height:${size * 0.7}px">${svg.replace('rx="16"', 'rx="0"')}</div></div>`
    : `<div style="width:${size}px;height:${size}px">${svg}</div>`;
  await page.setContent(`<html><body style="margin:0;background:transparent">${inner}</body></html><style>svg{width:100%;height:100%;display:block}</style>`);
  await page.screenshot({ path: new URL(`../public/icons/${file}`, import.meta.url).pathname, omitBackground: !maskable });
}

await render(192, 'icon-192.png');
await render(512, 'icon-512.png');
await render(512, 'icon-maskable-512.png', { maskable: true });
await browser.close();
console.log('Icons generated');
