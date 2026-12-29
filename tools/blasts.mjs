// The player's explosions, element by element and instant by instant (tools/blasts.html), as one picture.
// Usage: node tools/blasts.mjs <out.png> ["of=ice,light&at=1,4,9,18&radius=2.2&cell=260&reduce=1"] [--port 4330]
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const [out, query = ''] = process.argv.slice(2).filter((a, i, all) => a !== '--port' && all[i - 1] !== '--port');
const p = process.argv.indexOf('--port');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: p > 0 ? Number(process.argv[p + 1]) : 4330, hmr: false, watch: null } });
await server.listen();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
  const problem = (m) => { failed = true; console.error(m); };
  page.on('pageerror', (e) => problem(e.stack ?? e.message));
  page.on('console', (m) => { if (m.type() === 'error') problem(m.text().slice(0, 1500)); });
  await page.goto(`${server.resolvedUrls.local[0]}tools/blasts.html?${query}`, { waitUntil: 'commit' });
  await page.waitForFunction(() => document.title === 'ready', null, { timeout: 100000 });
  const png = await page.evaluate(() => document.getElementById('s').toDataURL('image/png').split(',')[1]);
  writeFileSync(out, Buffer.from(png, 'base64'));
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
