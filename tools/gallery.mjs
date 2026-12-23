// Screenshot of the model gallery (tools/gallery.html) through the Vite dev server.
// Usage: node tools/gallery.mjs out.png "show=enemy.thornling,enemy.barkhide&cell=2.4&view=low" [--port 4300] [--size 1280x720]
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : fallback; };
const [out, query] = process.argv.slice(2);
const [width, height] = arg('size', '1280x720').split('x').map(Number);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: Number(arg('port', '4300')), hmr: false, watch: null } });
await server.listen();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const problem = (m) => { failed = true; console.error(m); };
  page.on('pageerror', (e) => problem(e.message));
  page.on('console', (m) => { if (m.type() === 'error') problem(m.text()); });
  await page.goto(`${server.resolvedUrls.local[0]}tools/gallery.html?${query}`);
  await page.waitForFunction(() => document.title === 'ready', null, { timeout: 30000 });
  await page.screenshot({ path: out });
  console.log(JSON.stringify(await page.evaluate(() => window.__tris)));
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
