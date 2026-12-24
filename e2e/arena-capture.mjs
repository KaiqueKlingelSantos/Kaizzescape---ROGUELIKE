// The boss of each biome in its arena, one picture per phase (docs/visual-overhaul/BIOME_REDESIGN.md §11).
// Usage: npm run build && node e2e/arena-capture.mjs --out <folder> [--biomes forgotten_forest,void_dimension] [--phases 1,2,3] [--preset low] [--dist folder] [--port n]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(arg('out', path.join(root, 'e2e', 'artifacts', 'arenas')));
const PORT = Number(arg('port', '4190'));
const PHASES = arg('phases', '1,2,3').split(',').map(Number);
const IDS = arg('biomes', 'forgotten_forest,abyssal_catacombs,crimson_citadel,arcane_ruins,void_dimension').split(',');
mkdirSync(OUT, { recursive: true });

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(arg('dist', path.join(root, 'dist')))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const stage = (page, fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);
for (const id of IDS) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${id}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${id}: ${e.message}`));
  await page.goto(`http://localhost:${PORT}/?debug=1&seed=8919&biome=biome.${id}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
  await stage(page, 'start', 'char.kaizz');
  if (arg('preset', '')) await stage(page, 'quality', arg('preset', ''));
  await stage(page, 'freeze', true);
  await stage(page, 'setGod', true);
  for (const phase of PHASES) {
    await stage(page, 'boss', phase);
    // Long enough for the arena change of the phase and one or two attacks.
    await stage(page, 'seconds', phase === 1 ? 2.4 : 3.2);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.screenshot({ path: path.join(OUT, `${id}-${phase}.png`) });
  }
  console.log(`captured ${id}`);
  await page.close();
}
await browser.close();
for (const e of errors) console.error(e);
process.exit(errors.length ? 1 : 0);
