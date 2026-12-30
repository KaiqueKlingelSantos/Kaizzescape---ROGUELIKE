// The hero viewer (tools/wear.html), one picture per hero, through the Vite dev server.
// Usage: node tools/wear.mjs <prefix> "<query>" kaizz,brann,… [--port 4390] [--size 1200x700]
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : fallback; };
const [prefix, query, heroes] = process.argv.slice(2);
const [width, height] = arg('size', '1200x700').split('x').map(Number);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: Number(arg('port', '4390')), hmr: false, watch: null } });
await server.listen();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let failed = false;
try {
  for (const hero of heroes.split(',')) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    const problem = (m) => { failed = true; console.error(hero, m); };
    page.on('pageerror', (e) => problem(e.message));
    page.on('console', (m) => { if (m.type() === 'error') problem(m.text()); });
    await page.goto(`${server.resolvedUrls.local[0]}tools/wear.html?hero=${hero}&${query}`);
    await page.waitForFunction(() => document.title === 'ready', null, { timeout: 40000 });
    await page.screenshot({ path: `${prefix}-${hero}.png` });
    console.log(hero);
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
