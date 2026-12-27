/**
 * Films a floor's mechanism (docs/world-interaction/ENVIRONMENTAL_MECHANISMS.md) in each world, driven the way the player
 * drives it: asleep, awake, being used, wrong or slipping, solved, and the wall opening.
 *
 *   node e2e/mechanism-tour.mjs --out <folder> [--biomes forgotten_forest,...] [--dist dist] [--port N] [--zoom 1.2] [--quality medium]
 *     [--seeds 1-60] [--shots asleep,solved,...] [--hud] [--scale 1]
 *
 * Prints the seed, what the simulation did and the draw calls with and without the mechanism.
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
const OUT = path.resolve(arg('out', 'mechanism-tour')), PORT = Number(arg('port', 4397));
const BIOMES = arg('biomes', 'forgotten_forest,abyssal_catacombs,crimson_citadel,arcane_ruins,void_dimension').split(',');
const [FIRST, LAST] = arg('seeds', '1-60').split('-').map(Number);
mkdirSync(OUT, { recursive: true });

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(arg('dist', 'dist'))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: Number(arg('scale', 1)) });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
const stage = (fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);

for (const biome of BIOMES) {
  let found = 0;
  for (let seed = FIRST; seed <= LAST && !found; seed++) {
    await page.goto(`http://localhost:${PORT}/?debug=1&seed=${seed}&biome=biome.${biome}`, { waitUntil: 'load' });
    await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
    await stage('start', 'char.kaizz');
    if (await page.evaluate(() => !!window.__kzs.world().floor.mechanism)) found = seed;
  }
  if (!found) { console.log(`${biome}: no mechanism`); process.exitCode = 1; continue; }
  await stage('freeze', true);
  await stage('quality', arg('quality', 'medium'));
  await stage('setGod', true);
  await stage('zoom', Number(arg('zoom', 1.2)));
  if (!process.argv.includes('--hud')) await page.addStyleTag({ content: '#ui, .hud, .toasts, .toast, .banner { display: none !important; }' });
  await page.evaluate(() => {
    const w = window.__kzs.world(), m = w.rooms.mechanism.state;
    window.acts = [];
    w.events.on('mechanism', (e) => window.acts.push(e.act));
    w.events.on('secretRevealed', () => window.acts.push('OPEN'));
    window.go = (x, y) => { const r = w.floor.rooms[m.room]; window.__kzs.stage.teleport(m.room, { quiet: true, dx: x - r.cx - 0.5, dy: y - r.cy - 0.5 }); };
    // A step from a part, toward the middle of its room: where a hand reaches it.
    window.near = (i) => { const r = w.floor.rooms[m.room], p = m.parts[i], dx = r.cx + 0.5 - p.x, dy = r.cy + 0.5 - p.y, d = Math.hypot(dx, dy); window.go(p.x + (dx / d) * 1.3, p.y + (dy / d) * 1.3); };
    window.use = (i) => { w.rooms.interact(w.rooms.interactableById(m.parts[i].id)); };
    window.stage = window.__kzs.stage;
    stage.script({});
  });
  let n = 0;
  const only = arg('shots', '').split(',').filter(Boolean);
  const shot = async (name) => {
    if (only.length && !only.includes(name)) { n++; return; }
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.screenshot({ path: path.join(OUT, `${biome}-${String(n++).padStart(2, '0')}-${name}.png`) });
  };
  const run = (f, ...a) => page.evaluate(`(${f})(...${JSON.stringify(a)})`);
  const { rule, order, count } = await page.evaluate(() => { const m = window.__kzs.world().rooms.mechanism.state; return { rule: m.def.rule, order: [...m.order], count: m.parts.length }; });

  // Asleep: the room is still to be won.
  await run((i) => { const w = window.__kzs.world(), m = w.rooms.mechanism.state; window.near(i); w.rooms.state[m.room].phase = 'dormant'; stage.holdEnemies?.(true); stage.step(1); }, order[0]);
  await shot('asleep');
  await run(() => { const w = window.__kzs.world(); w.rooms.state[w.rooms.mechanism.state.room].phase = 'cleared'; stage.step(3); });
  if (rule === 'together') {
    await run(() => stage.seconds(0.4)); await shot('awake');
    for (let i = 0; i < count - 1; i++) { await run((k) => { window.near(k); stage.step(2); window.use(k); stage.step(24); }, i); await shot(`lit${i}`); }
    await run(() => { window.near(0); stage.seconds(5.6); }); await shot('guttering');
    await run((k) => { window.near(k); stage.seconds(4); for (let i = 0; i < 3; i++) window.use(i); stage.step(14); }, count - 1);
  } else if (rule === 'echo') {
    await run(() => stage.step(8)); await shot('sings');
    await run(() => stage.seconds(0.6)); await shot('sings-next');
    await run((a, b) => { stage.seconds(1.5); window.use(b); stage.step(10); }, order[0], order[2]); await shot('wrong');
    await run((a) => { stage.seconds(0.5); window.use(a); stage.step(10); }, order[0]); await shot('rung');
    await run((b, c) => { window.use(b); stage.step(20); window.use(c); stage.step(14); }, order[1], order[2]);
  } else if (rule === 'haul') {
    await run(() => stage.step(8)); await shot('awake');
    for (let i = 0; i < 4; i++) { await run(() => { window.use(0); stage.step(12); }); if (i % 2) await shot(`turn${i + 1}`); }
    await run(() => stage.seconds(1.4)); await shot('slipping');
    await run(() => { for (let i = 0; i < 6 && !window.__kzs.world().rooms.mechanism.state.done; i++) { window.use(0); stage.step(12); } });
  } else if (rule === 'sequence') {
    await run(() => stage.seconds(0.8)); await shot('awake');
    await run((a) => { const p = window.__kzs.world().rooms.mechanism.state.parts[a]; window.go(p.x, p.y); stage.step(20); }, order[0]); await shot('first');
    await run((a) => { const p = window.__kzs.world().rooms.mechanism.state.parts[a]; window.go(p.x, p.y); stage.step(12); }, order[2]); await shot('wrong');
    await run((o) => { const w = window.__kzs.world(), r = w.floor.rooms[w.rooms.mechanism.state.room]; window.go(r.cx + 0.5, r.cy + 0.5); stage.step(2); for (const i of o) { const p = w.rooms.mechanism.state.parts[i]; window.go(p.x, p.y); stage.step(14); } }, order);
  } else {
    await run(() => stage.seconds(0.8)); await shot('awake');
    await run(() => { const p = window.__kzs.world().rooms.mechanism.state.parts[0]; window.go(p.x, p.y); stage.seconds(1.3); }); await shot('gathering');
    await run(() => stage.seconds(1.35));
  }
  await shot('solved');
  // The wall it opens, seen from the room.
  await run(() => {
    const w = window.__kzs.world(), m = w.rooms.mechanism.state, r = w.floor.rooms[m.room], d = r.doors.find((q) => q.secret).tiles[1], dx = r.cx - d.x, dy = r.cy - d.y, l = Math.hypot(dx, dy);
    window.go(d.x + 0.5 + (dx / l) * 3, d.y + 0.5 + (dy / l) * 3); stage.step(20);
  });
  await shot('opening');
  await run(() => stage.seconds(1.2)); await shot('open');
  const calls = await page.evaluate(() => { const scene = window.__kzs.renderStats(); return scene.calls; });
  console.log(`${biome}: seed ${found}, ${rule}, ${calls} draw calls, ${await page.evaluate(() => window.acts.join(' '))}`);
}
if (errors.length) { console.log('ERRORS', errors.slice(0, 5)); process.exitCode = 1; }
await browser.close();
process.exit();
