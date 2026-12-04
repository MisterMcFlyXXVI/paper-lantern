// Rasterizes public/icons/icon.svg into PNG fallbacks (Apple touch icon, PWA, favicon).
// Requires Playwright + Chromium (`npm i -D playwright && npx playwright install chromium`).
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const svg = readFileSync('public/icons/icon.svg', 'utf8');
const targets = [
  ['public/icons/apple-touch-icon.png', 180, false],
  ['public/icons/icon-192.png', 192, false],
  ['public/icons/icon-512.png', 512, false],
  ['public/icons/icon-maskable-512.png', 512, true],
  ['public/icons/favicon-32.png', 32, false],
];
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [file, size, maskable] of targets) {
  await page.setViewportSize({ width: size, height: size });
  // Apple and maskable icons get a full-bleed square background (the OS applies its own mask).
  const fullBleed = maskable || size === 180;
  const inner = maskable ? Math.round(size * 0.8) : size;
  const s = fullBleed ? svg.replace('rx="112"', 'rx="0"') : svg;
  await page.setContent(`<html><body style="margin:0;background:${fullBleed ? '#141210' : 'transparent'};display:grid;place-items:center;width:${size}px;height:${size}px">
    <div style="width:${inner}px;height:${inner}px">${s.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div></body></html>`);
  await page.screenshot({ path: file, omitBackground: !fullBleed, clip: { x: 0, y: 0, width: size, height: size } });
  console.log('wrote', file);
}
await browser.close();
