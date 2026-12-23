// Pictures of a floor's rooms through the level viewer (tools/scene.html).
// Usage: node tools/scene.mjs <out dir or prefix> "biome=biome.forgotten_forest&seed=8919&rooms=start,combat,boss&quality=high" [--port 4320] [--size 1280x720]
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : fallback; };
const [out, query] = process.argv.slice(2);
const [width, height] = arg('size', '1280x720').split('x').map(Number);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: Number(arg('port', '4320')), hmr: false, watch: null } });
await server.listen();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const problem = (m) => { failed = true; console.error(m); };
  page.on('pageerror', (e) => problem(e.stack ?? e.message));
  page.on('console', (m) => { if (m.type() === 'error') problem(m.text()); else if (query.includes('stats') && m.type() === 'log') console.log(m.text()); });
  await page.goto(`${server.resolvedUrls.local[0]}tools/scene.html?${query}`);
  await page.waitForFunction(() => document.title === 'ready', null, { timeout: 25000 });
  const n = await page.evaluate(() => window.__rooms);
  for (let i = 0; i < n; i++) {
    const info = await page.evaluate((k) => new Promise((ok) => requestAnimationFrame(() => ok(window.__shoot(k)))), i);
    await page.screenshot({ path: `${out}-${i}-${info.type}.png` });
    console.log(JSON.stringify(info));
  }
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
