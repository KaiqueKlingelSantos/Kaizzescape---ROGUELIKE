/**
 * Films Your Echo repeating the player (docs/enemy-boss-overhaul/SEU_ECO.md): the player walks and throws by script first, so there is
 * something to repeat.
 *
 *   node e2e/echo-tour.mjs --out <folder> [--shots weapon,steps,hands,kill,look] [--hero kaizz] [--gear turnkey_blade,...] [--dist dist]
 *     [--port N] [--every 8] [--frames 150] [--zoom 1.5] [--hud] [--quality high]
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, d) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? d : process.argv[i + 1]; };
const OUT = path.resolve(arg('out', 'echo-tour')), PORT = Number(arg('port', 4396)), EVERY = Number(arg('every', 8)), FRAMES = Number(arg('frames', 150));
mkdirSync(OUT, { recursive: true });
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(arg('dist', path.join(root, 'dist')))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 } }), errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
const stage = (fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);
await page.goto(`http://localhost:${PORT}/?debug=1&rift=1&seed=8919&biome=biome.void_dimension`, { waitUntil: 'load' });
await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
if (!process.argv.includes('--hud')) await page.addStyleTag({ content: '#ui, .hud, .toasts, .toast, .banner { display: none !important; }' });

for (const shot of arg('shots', 'weapon,steps,hands,kill').split(',')) {
  await stage('heroReady', `char.${arg('hero', 'kaizz')}`);
  await stage('start', `char.${arg('hero', 'kaizz')}`);
  await stage('freeze', true);
  await stage('quality', arg('quality', 'high'));
  await stage('setGod', true);
  if (arg('zoom')) await stage('zoom', Number(arg('zoom')));
  await page.evaluate((defs) => {
    const r = window.__kzs.world().run;
    defs.forEach((d, i) => { const it = { uid: `t.${900 + i}`, def: `gear.${d}`, rarity: 'rare', temper: 0, rolls: [] }; r.findGear(it); r.equip(it); });
  }, arg('gear', 'turnkey_blade,vigil_hood,guardian_plate').split(',').filter(Boolean));
  await stage('echo', 'enter', shot === 'hands' ? 2 : shot === 'kill' ? 3 : 1);
  await stage('script', {});
  const began = await page.evaluate((what) => {
    const { stage: s, world } = window.__kzs, w = world(), e = w.actors.find((a) => a.alive && a.def?.id === 'enemy.echo'), room = w.floor.rooms[e.roomIndex];
    const hold = (id) => { for (const atk of e.def.attacks) e.ai.cooldowns.set(atk.id, atk.id === id ? 0 : w.time + 99); };
    window.hold = hold;
    const go = (x, y, n) => { const p = w.player, sx = (room.cx + x - p.x) / n, sy = (room.cy + y - p.y) / n; for (let i = 0; i < n; i++) { hold(''); p.x += sx; p.y += sy; s.step(1); } };
    e.x = room.cx - 2; e.y = room.cy - 3;
    e.speedMul = 0;
    if (what === 'kill') { go(2, 2, 30); w.killActor(e); return true; }
    if (what === 'look') { go(1, 0, 30); return true; }
    if (what === 'weapon') go(3, 1, 30);
    if (what === 'steps') { go(-5, 3, 20); s.step(1); go(-5, 5, 20); go(3, 5, 80); go(5, 0, 50); }
    if (what === 'hands') { const cast = () => { w.ps.actSerial++; w.ps.actElement = ['fire', 'ice', 'nature'][w.ps.actSerial % 3]; }; go(4, -4, 20); cast(); go(5, 1, 30); cast(); go(1, 5, 30); cast(); go(-3, 2, 25); }
    for (let i = 0; i < 400; i++) { hold(`atk.echo_${what}`); s.step(1); if (e.ai.state === 'windup') { e.speedMul = 1; return true; } }
    return false;
  }, shot);
  if (!began) console.log(`${shot}: never started`);
  let still = 0, draws = 0;
  for (let f = 0; f < FRAMES; f += EVERY) {
    await page.evaluate(() => { window.__kzs.stage.look?.(); return new Promise((r) => requestAnimationFrame(r)); });
    draws = Math.max(draws, await page.evaluate(() => window.__kzs.renderStats().calls));
    await page.screenshot({ path: path.join(OUT, `${shot}-${String(still++).padStart(3, '0')}.png`) });
    await page.evaluate((n) => { for (let i = 0; i < n; i++) { window.hold(''); window.__kzs.stage.step(1); } }, EVERY);
  }
  console.log(`${shot}: ${still} stills, at most ${draws} draw calls`);
}
if (errors.length) { console.log('ERRORS', errors.slice(0, 5)); process.exitCode = 1; }
await browser.close();
server.kill();
