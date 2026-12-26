/**
 * Films the ground that hurts answering the hero's magic (docs/world-interaction/MAGICAL_INTERACTIONS.md): as it lies, a
 * bolt of the world's element flying over it, calm, giving way, and back.
 *
 *   node e2e/ground-tour.mjs --out <folder> --biome forgotten_forest [--dist dist] [--port N] [--quality medium]
 *     [--zoom 1.7] [--seeds 1-30] [--sigils a,b] [--at 0,0.2,0.4,1.2,…]
 *
 * One still per moment (seconds since the cast). Prints the seed, the tiles calm and the draw calls at each.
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
const BIOME = arg('biome', 'forgotten_forest'), OUT = path.resolve(arg('out', 'ground-tour')), PORT = Number(arg('port', 4397));
const [FIRST, LAST] = arg('seeds', '1-30').split('-').map(Number);
const ELEMENT = { forgotten_forest: 'fire', abyssal_catacombs: 'ice', crimson_citadel: 'blood', arcane_ruins: 'arcane', void_dimension: 'gravity' }[BIOME];
const SIGILS = arg('sigils', `sigil.element.${ELEMENT},sigil.spark_bolt`).split(',');
const AT = arg('at', '0,0.25,0.5,1.5,6.2,7.6,9').split(',').map(Number);
mkdirSync(OUT, { recursive: true });

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(arg('dist', path.join(root, 'dist')))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
const stage = (fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);

let done = false;
for (let seed = FIRST; seed <= LAST && !done; seed++) {
  await page.goto(`http://localhost:${PORT}/?debug=1&seed=${seed}&biome=biome.${BIOME}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
  await stage('start', 'char.kaizz');
  // A patch with clear floor on its camera-left side, where the hero stands and casts across it.
  const spot = await page.evaluate(() => {
    const { map, rooms } = window.__kzs.world().floor, HAZARD = 6, FLOOR = 1;
    for (const r of rooms) {
      if (r.type === 'boss' || r.type === 'secret') continue;
      const cells = [];
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (map.get(x, y) === HAZARD) cells.push([x, y]);
      if (cells.length < 6) continue;
      const cx = cells.reduce((s, c) => s + c[0], 0) / cells.length + 0.5, cy = cells.reduce((s, c) => s + c[1], 0) / cells.length + 0.5;
      const near = cells.reduce((a, c) => (Math.hypot(c[0] + 0.5 - cx, c[1] + 0.5 - cy) < Math.hypot(a[0] + 0.5 - cx, a[1] + 0.5 - cy) ? c : a));
      const y = near[1];
      let x = near[0];
      while (map.get(x, y) === HAZARD) x--;
      if ([0, 1].every((k) => map.get(x - k, y) === map.get(r.cx, r.cy)) && x - 1 > r.x) return { room: r.index, x: x - 0.5, y: y + 0.5, n: cells.length };
    }
    return null;
  });
  if (!spot) continue;
  done = true;
  await stage('freeze', true);
  await stage('quality', arg('quality', 'medium'));
  await stage('zoom', Number(arg('zoom', 1.7)));
  await page.addStyleTag({ content: '#ui, .hud, .toasts, .toast, .banner { display: none !important; }' });
  await page.evaluate(([s, sigils]) => {
    const { stage } = window.__kzs, r = window.__kzs.world().floor.rooms[s.room];
    stage.loom(sigils); stage.setGod(true); stage.script({ aimDx: 6, aimDy: 0 });
    stage.teleport(s.room, { quiet: true, dx: s.x - r.cx, dy: s.y - r.cy });
    stage.seconds(1);
  }, [spot, SIGILS]);
  let now = 0;
  for (const [i, t] of AT.entries()) {
    if (t > 0) await page.evaluate(([dt, cast]) => {
      const { stage } = window.__kzs;
      if (cast) { stage.script({ aimDx: 6, aimDy: 0, castHeld: true }); stage.step(4); stage.script({ aimDx: 6, aimDy: 0 }); }
      stage.step(Math.max(1, Math.round(dt * 60) - (cast ? 4 : 0)));
    }, [t - now, now === 0]);
    now = t;
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
    await page.screenshot({ path: path.join(OUT, `${BIOME}-${i}.png`) });
    const s = await page.evaluate(() => ({ calm: window.__kzs.world().ground.calm.length, calls: window.__kzs.renderStats().calls }));
    console.log(`${BIOME} seed ${seed}, patch of ${spot.n}, ${t} s: ${s.calm} calm, ${s.calls} draw calls`);
  }
}
if (!done) console.log('no patch found');
if (errors.length) console.log('CONSOLE ERRORS', errors.slice(0, 5));
await browser.close();
server.kill();
process.exit(done && !errors.length ? 0 : 1);
