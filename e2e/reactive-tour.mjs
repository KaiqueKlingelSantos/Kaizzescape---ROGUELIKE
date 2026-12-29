/**
 * Films what answers a fight (docs/world-interaction/REACTIVE_ENVIRONMENT.md): a door shutting and opening, and the
 * loose things on the floor when a blast lands among them.
 *
 *   node e2e/reactive-tour.mjs --out <folder> [--only door,gust,fight] [--biomes forgotten_forest,...] [--dist dist] [--port N]
 *     [--zoom 2] [--quality medium] [--bare] [--wall] [--shut 0.03,0.09,0.15,0.4] [--open 0.1,0.25,0.4,0.7] [--gust 0,0.08,0.2,0.4,0.8,1.6]
 *
 * One still per moment (seconds since the door was told, or since the blast). Prints the draw calls.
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
const OUT = path.resolve(arg('out', 'reactive-tour')), PORT = Number(arg('port', 4399));
const times = (name, d) => arg(name, d).split(',').map(Number), ONLY = arg('only', 'door,gust').split(',');
const SHUT = times('shut', '0.03,0.09,0.15,0.4'), OPEN = times('open', '0.1,0.25,0.4,0.7'), GUST = times('gust', '0,0.08,0.2,0.4,0.8,1.6');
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

const steps = async (name, list) => {
  let now = 0;
  for (const [i, at] of list.entries()) {
    const n = Math.round((at - now) * 60);
    if (n > 0) await stage('step', n);
    now = at;
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.screenshot({ path: path.join(OUT, `${name}-${i}.png`) });
  }
  console.log(`${name}: ${await page.evaluate(() => window.__kzs.renderStats().calls)} draw calls`);
};

for (const biome of BIOMES) {
  await page.goto(`http://localhost:${PORT}/?debug=1&seed=${arg('seed', 7)}&biome=biome.${biome}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
  await stage('start', 'char.kaizz');
  await stage('freeze', true);
  await stage('quality', arg('quality', 'medium'));
  await stage('zoom', Number(arg('zoom', 2)));
  await page.addStyleTag({ content: '#ui { visibility: hidden !important; }' });
  if (ONLY.includes('door')) {
    // A door in the wall the camera looks at, with the hero in front of it.
    await page.evaluate(() => {
      const w = window.__kzs.world(), stage = window.__kzs.stage;
      stage.script({});
      for (const r of w.floor.rooms) {
        if (r.type !== 'combat' && r.type !== 'boss') continue;
        const d = r.doors.find((q) => !q.secret && (q.tiles.every((t) => t.y < r.y) || q.tiles.every((t) => t.x < r.x) || r.type === 'boss'));
        if (!d) continue;
        const m = d.tiles[1] ?? d.tiles[0], dx = m.x < r.x ? 3 : m.x >= r.x + r.w ? -3 : 0, dy = m.y < r.y ? 3 : m.y >= r.y + r.h ? -3 : 0;
        stage.teleport(r.index, { quiet: true, dx: m.x + dx - r.cx, dy: m.y + dy - r.cy });
        stage.seconds(1);
        window.fight = r;
        return;
      }
      throw new Error('no such door');
    });
    const tell = (shut) => page.evaluate((s) => {
      const w = window.__kzs.world(), room = window.fight;
      for (const d of room.doors) for (const t of d.tiles) if (w.map.get(t.x, t.y) === (s ? DOORS.open : DOORS.closed)) w.map.set(t.x, t.y, s ? DOORS.closed : DOORS.open);
      w.events.emit('doorsChanged', { room: room.index });
      w.events.emit(s ? 'roomLocked' : 'roomCleared', { room: room.index, reward: room.reward });
    }, shut);
    await page.evaluate(() => { window.DOORS = { open: 3, closed: 4 }; });
    await tell(true);
    await steps(`${biome}-shut`, SHUT);
    await tell(false);
    await steps(`${biome}-open`, OPEN);
  }
  if (ONLY.includes('fight')) {
    // A crowded fight: foes in the middle of their blows, five blasts and a dash among them, and the floor and walls answering.
    await page.evaluate((foes) => {
      const w = window.__kzs.world(), stage = window.__kzs.stage;
      stage.setGod(true);
      stage.script({ aimDx: 3, aimDy: -3 });
      const r = w.floor.rooms.filter((q) => q.type === 'combat').sort((a, b) => b.w * b.h - a.w * a.h)[0];
      stage.teleport(r.index, { quiet: true });
      foes.forEach((id, i) => stage.spawn(id, Math.cos(i * 0.9) * 4, Math.sin(i * 0.9) * 4));
      for (let t = 0; t < 400 && w.actors.filter((a) => a.alive && a.ai?.state === 'windup').length < 2; t++) stage.step(1);
    }, await page.evaluate(() => { const w = window.__kzs.world(); return [...new Set(w.floor.rooms.flatMap((r) => r.waves.flat().map((s) => s.enemyId)))].slice(0, 7); }));
    await page.evaluate(() => {
      const { events, player: p } = window.__kzs.world();
      events.emit('playerDash', { x: p.x, y: p.y, dirX: 1, dirY: 0 });
      for (const [dx, dy, color, element] of [[3, -2, 0xff7a3a, 'fire'], [-3, -2.4, 0x9fd8ff, 'ice'], [1, 3.4, 0xb98aff, 'arcane'], [-3.6, 2, 0x8fe06a, 'poison'], [4.4, 2.6, 0xffe27a, 'lightning']]) events.emit('explosion', { x: p.x + dx, y: p.y + dy, radius: 2, color, element, enemy: false });
    });
    await steps(`${biome}-fight`, GUST);
  }
  if (ONLY.includes('gust')) {
    // Where most of it lies: at the foot of a wall away from the camera, the hero in front.
    await page.evaluate(() => {
      const w = window.__kzs.world(), stage = window.__kzs.stage, FLOOR = 1, WALL = 0, at = (x, y) => w.map.get(x, y);
      let best = null;
      for (const r of w.floor.rooms) if (r.type === 'combat' || r.type === 'boss' && w.floor.rooms.length === 2) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
        let foot = 0, free = 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (at(x + dx, y + dy) === FLOOR) {
          free++;
          if (at(x + dx, y + dy - 1) === WALL || at(x + dx - 1, y + dy) === WALL) foot++;
        }
        if (at(x + 2, y + 2) !== FLOOR || at(x, y) !== FLOOR || free < 14) continue;
        if (!best || foot > best.foot) best = { foot, x, y, room: r };
      }
      stage.script({});
      stage.teleport(best.room.index, { quiet: true });
      stage.shift(best.x + 1.8 - w.player.x, best.y + 1.8 - w.player.y);
      window.blast = { x: best.x - 0.4, y: best.y - 0.4 };
    });
    // `--wall`: right in front of a wall away from the camera, to see what falls from it.
    if (process.argv.includes('--wall')) await page.evaluate(() => {
      const w = window.__kzs.world(), at = (x, y) => w.map.get(x, y);
      for (const r of w.floor.rooms) if (r.type === 'combat') for (let x = r.x + 3; x < r.x + r.w - 3; x++) for (let y = r.y; y < r.y + 4; y++) {
        if (![-2, -1, 0, 1, 2].every((k) => at(x + k, y - 1) === 0 && [0, 1, 2, 3].every((d) => at(x + k, y + d) === 1))) continue;
        window.__kzs.stage.teleport(r.index, { quiet: true });
        window.__kzs.stage.shift(x + 0.5 - w.player.x, y + 3 - w.player.y);
        window.blast = { x: x + 0.5, y: y + 0.6 };
        return;
      }
    });
    // `--bare`: a dash's breath of air in the same place, without the picture of a blast over it.
    await page.evaluate((bare) => {
      const { events } = window.__kzs.world(), { x, y } = window.blast;
      if (bare) for (const [dx, dy] of [[0, 0], [-1.4, 0], [0, -1.4], [1.6, -1.2], [-1.2, 1.6]]) events.emit('playerDash', { x: x + dx, y: y + dy, dirX: 1, dirY: 0 });
      else events.emit('explosion', { x, y, radius: 2.2, color: 0x66e0ff, element: null, enemy: false });
    }, process.argv.includes('--bare'));
    await steps(`${biome}-gust`, GUST);
  }
}
if (errors.length) { console.log('ERRORS', errors.slice(0, 5)); process.exitCode = 1; }
await browser.close();
process.exit();
