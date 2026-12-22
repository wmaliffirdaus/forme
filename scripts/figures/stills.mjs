// Renders src/figure/stills/*.webp, the pictures shown where 3D is not available.
// Run: node scripts/figures/stills.mjs (needs Playwright's Chromium)
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const out = new URL('../../src/figure/stills/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const server = await createServer({ configFile: false, server: { port: 4188 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 360, height: 480 }, deviceScaleFactor: 1.5, reducedMotion: 'reduce' });
await page.route('**/still', (r) => r.fulfill({ contentType: 'text/html', body: '<div id="h" style="width:360px;height:480px"></div>' }));
await page.goto('http://localhost:4188/still');
const files = await page.evaluate(async () => {
  const [{ createViewer }, { loadFigure }] = await Promise.all([import('/src/figure/viewer.ts'), import('/src/figure/data.ts')]);
  const v = createViewer(document.getElementById('h'));
  const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
  const files = {};
  for (const sex of ['female', 'male']) {
    const data = await loadFigure(sex);
    for (const shape of data.meta.shapes) for (const [name, angle] of [['front', 0], ['side', -Math.PI / 2], ['back', Math.PI]]) {
      v.setFigure(data, shape);
      v.turnTo(angle);
      await frame(); await frame();
      v.resize(); // draws now, so the canvas can be read in the same task
      files[`${sex}-${shape}-${name}`] = document.querySelector('canvas').toDataURL('image/webp', 0.8).split(',')[1];
    }
  }
  return files;
});
for (const [name, data] of Object.entries(files)) writeFileSync(`${out}${name}.webp`, Buffer.from(data, 'base64'));
console.log(`${Object.keys(files).length} pictures`);
await browser.close();
await server.close();
