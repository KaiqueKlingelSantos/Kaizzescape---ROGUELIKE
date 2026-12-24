// Each synergy that shows itself, at the moment it works (docs/specs/LOOM_2.md §3).
// Usage: npm run build && node e2e/synergies.mjs --out <folder> [--only briar_conduit,…] [--after 4,14] [--dist folder] [--port n]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(arg('out', path.join(root, 'e2e', 'artifacts', 'synergies')));
const PORT = Number(arg('port', '4192'));
const AFTER = arg('after', '4,14').split(',').map(Number);
/** Loom of each synergy. */
const LOOMS = {
  briar_conduit: ['element.nature', 'element.lightning', 'multishot', 'rune_burst'],
  gilded_blight: ['element.poison', 'element.light', 'spark_bolt'],
  nightfall_anchor: ['element.shadow', 'element.gravity', 'rune_burst'],
  winter_briar: ['element.ice', 'element.nature', 'rune_burst'],
  debt_current: ['element.blood', 'element.lightning', 'arc_chain'],
  ashen_mirror: ['element.fire', 'element.light', 'prism_lance'],
  silent_command: ['element.arcane', 'wisp_familiar'],
};
const ONLY = arg('only', Object.keys(LOOMS).join(',')).split(',');
mkdirSync(OUT, { recursive: true });

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(arg('dist', path.join(root, 'dist')))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const stage = (page, fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);
/** Pages at once: more would starve the software renderer. */
const LANES = 3;
const queue = [...ONLY];
async function capture(id) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${id}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${id}: ${e.message}`));
  await page.goto(`http://localhost:${PORT}/?debug=1&seed=8919&biome=biome.forgotten_forest`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
  await stage(page, 'start', 'char.kaizz');
  await stage(page, 'freeze', true);
  await stage(page, 'setGod', true);
  await stage(page, 'loom', LOOMS[id].map((s) => `sigil.${s}`));
  for (const [dx, dy] of [[3.4, 0], [4.6, 0.9], [4.4, -1.1], [5.6, 0.1]]) await stage(page, 'spawn', 'enemy.thornling', dx, dy);
  await stage(page, 'seconds', 1.2);
  await stage(page, 'dummies');
  if (id === 'nightfall_anchor') await stage(page, 'shots', 7, 3.4, 0);
  await stage(page, 'script', { castHeld: true, aimDx: 4.4, aimDy: 0 });
  let taken = 0;
  for (const after of AFTER) {
    const n = taken === 0 ? await stage(page, 'untilSynergy', `syn.${id}`, after) : await stage(page, 'step', after - taken);
    if (n === -1) errors.push(`${id}: never worked`);
    taken = after;
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.screenshot({ path: path.join(OUT, `${id}-${after}.png`), clip: { x: 340, y: 110, width: 760, height: 430 } });
  }
  console.log(`captured ${id}`);
  await page.close();
}
await Promise.all(Array.from({ length: LANES }, async () => { for (let id = queue.shift(); id; id = queue.shift()) await capture(id); }));
await browser.close();
for (const e of errors) console.error(e);
process.exit(errors.length ? 1 : 0);
