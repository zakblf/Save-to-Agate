// Draws the toolbar and store icons from Agate's icon (static/icons/icon.svg,
// the écrin in black on white, Agate's White icon, on a rounded tile with a
// faint outline so it holds on a white toolbar).
// Needs Playwright's Chromium:
//     node scripts/icons.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

// Playwright as installed for the machine, not a dependency of the extension.
const { chromium } = createRequire(import.meta.url)('playwright');

const svg = readFileSync('static/icons/icon.svg', 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();
for (const size of [16, 32, 48, 128]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('width="1024" height="1024"', `width="${size}" height="${size}"`)}</body></html>`);
  await page.locator('svg').screenshot({ path: `static/icons/${size}.png`, omitBackground: true });
}
await browser.close();
