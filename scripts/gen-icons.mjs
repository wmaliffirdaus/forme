// Renders the PWA icons from public/favicon.svg with the pre-installed
// Chromium. Run: npm run gen:icons
import { createRequire } from 'node:module';
// Uses the machine's Playwright (pre-installed); it is not a project dependency.
const { chromium } = createRequire(import.meta.url)('playwright');
import { readFile } from 'node:fs/promises';

const svg = await readFile(new URL('../public/favicon.svg', import.meta.url), 'utf8');
const square = svg.replace('rx="112"', 'rx="0"');
// Maskable icons need the artwork inside the central 80% safe zone.
const maskable = square.replace('<path', '<g transform="translate(51.2 51.2) scale(0.8)"><path').replace('</svg>', '</g></svg>');

const targets = [
  { file: 'icon-192.png', size: 192, src: svg },
  { file: 'icon-512.png', size: 512, src: svg },
  { file: 'apple-touch-icon.png', size: 180, src: square },
  { file: 'icon-maskable-512.png', size: 512, src: maskable }
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const t of targets) {
  await page.setViewportSize({ width: t.size, height: t.size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${t.src.replace('<svg ', `<svg width="${t.size}" height="${t.size}" `)}</body></html>`);
  await page.screenshot({ path: new URL(`../public/${t.file}`, import.meta.url).pathname, omitBackground: true });
  console.log('wrote', t.file);
}
await browser.close();
