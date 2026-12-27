/**
 * Films each world's shrine (docs/world-interaction/BIOME_INTERACTIONS.md): waiting, answering, spent, and its screen.
 *
 *   node e2e/shrine-tour.mjs --out <folder> [--biomes forgotten_forest,...] [--dist dist] [--port N] [--zoom 2.2] [--quality medium]
 *     [--at 0,0.3,0.6,1.1] [--screen] [--scale 1]
 *
 * `--screen` also takes the offer's screen, in the browser's language (Portuguese here).
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, d) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? d : process.argv[i + 1]; };
const OUT = path.resolve(arg('out', 'shrine-tour')), PORT = Number(arg('port', 4398)), AT = arg('at', '0,0.3,0.6,1.1').split(',').map(Number);
const BIOMES = arg('biomes', 'forgotten_forest,abyssal_catacombs,crimson_citadel,arcane_ruins,void_dimension').split(',');
mkdirSync(OUT, { recursive: true });

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(arg('dist', 'dist'))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: Number(arg('scale', 1)), locale: 'pt-BR' });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
const stage = (fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);

for (const biome of BIOMES) {
  await page.goto(`http://localhost:${PORT}/?debug=1&seed=${arg('seed', 7)}&biome=biome.${biome}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
  await stage('start', 'char.kaizz');
  await stage('freeze', true);
  await stage('quality', arg('quality', 'medium'));
  await stage('zoom', Number(arg('zoom', 2.2)));
  const style = await page.addStyleTag({ content: '.hud, .toasts, .toast, .banner { display: none !important; }' });
  await page.evaluate(() => {
    const w = window.__kzs.world(), it = window.shrine = w.interactables.find((i) => i.kind === 'shrine'), r = w.floor.rooms[it.room], stage = window.__kzs.stage;
    stage.script({});
    // Beside it on the screen, so that neither hides the other.
    stage.teleport(it.room, { quiet: true, dx: it.x - r.cx - 0.5 - 1.1, dy: it.y - r.cy - 0.5 + 1.1 });
    stage.seconds(1.2);
  });
  if (process.argv.includes('--screen')) {
    await page.evaluate(() => window.__kzs.world().rooms.interact(window.shrine));
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(OUT, `${biome}-screen.png`) });
    console.log(await page.evaluate(() => document.querySelector('.modal, #ui > .center')?.innerText.replace(/\n+/g, ' | ') ?? 'no screen'));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }
  let now = -1;
  for (const [i, at] of AT.entries()) {
    await page.evaluate(([to, was]) => {
      const w = window.__kzs.world(), stage = window.__kzs.stage;
      if (to > 0 && !window.shrine.paid) w.rooms.acceptShrine(window.shrine.id);
      stage.step(Math.max(1, Math.round((to - Math.max(0, was)) * 60)));
      // Once it has answered, the relics are chosen, which is when it is spent.
      if (to > 1) { w.rooms.choose(window.shrine.id, window.shrine.choices[0]); stage.step(2); }
    }, [at, now]);
    now = at;
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.addStyleTag({ content: '#ui { visibility: hidden !important; }' });
    await page.screenshot({ path: path.join(OUT, `${biome}-${i}.png`) });
  }
  const calls = await page.evaluate(() => window.__kzs.renderStats().calls);
  await style.evaluate((e) => e.remove());
  console.log(`${biome}: ${calls} draw calls, relics ${await page.evaluate(() => window.__kzs.world().run.relics.length)}`);
}
if (errors.length) { console.log('ERRORS', errors.slice(0, 5)); process.exitCode = 1; }
await browser.close();
process.exit();
