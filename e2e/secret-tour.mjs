/**
 * Films a hidden wall as the player meets it (docs/world-interaction/): standing before it, striking it, and walking
 * through.
 *
 *   node e2e/secret-tour.mjs --out <folder> --biome forgotten_forest --dirs w,n,e,s [--dist dist] [--port N]
 *     [--every 6] [--frames 90] [--quality medium] [--zoom 1.5] [--back 3.5] [--seeds 1-40] [--closed] [--scale 1] [--rift] [--fight] [--light] [--way]
 *
 * `--dirs`: the side of the room the wall stands on; seeds are tried in turn until one has it. `--closed` never strikes; `--fight` strikes while
 * the room is still fought over, when the wall must hold; `--light` casts light along the wall, which must shine and hold;
 * `--way` stands a few steps inside, to see what was left along the corridor.
 * Prints the seed and the most draw calls of each shot.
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
const flag = (name) => process.argv.includes(`--${name}`);
const OUT = path.resolve(arg('out', 'secret-tour')), PORT = Number(arg('port', 4396)), EVERY = Number(arg('every', 6)), FRAMES = Number(arg('frames', 90));
const BIOME = arg('biome', 'forgotten_forest'), [FIRST, LAST] = arg('seeds', '1-40').split('-').map(Number);
mkdirSync(OUT, { recursive: true });

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(arg('dist', path.join(root, 'dist')))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: Number(arg('scale', 1)) });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
const stage = (fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);

// `--scenes a,b`: instead, one still of each staged secret room, opened and seen from its way in.
const scenes = new Set(arg('scenes', '').split(',').filter(Boolean));
for (let seed = FIRST; seed <= LAST && scenes.size; seed++) {
  await page.goto(`http://localhost:${PORT}/?debug=1&seed=${seed}&biome=biome.${BIOME}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
  await stage('start', 'char.kaizz');
  const id = await page.evaluate(() => window.__kzs.world().floor.rooms.find((r) => r.scene)?.scene.id);
  if (!scenes.delete(id)) continue;
  await stage('freeze', true);
  await stage('quality', arg('quality', 'medium'));
  await stage('zoom', Number(arg('zoom', 1.15)));
  if (!flag('hud')) await page.addStyleTag({ content: '#ui, .hud, .toasts, .toast, .banner { display: none !important; }' });
  await page.evaluate(() => {
    const { stage } = window.__kzs, w = window.__kzs.world(), room = w.floor.rooms.find((r) => r.scene), outer = w.floor.rooms.find((r) => r !== room && r.doors.some((d) => d.toRoom === room.index));
    const t = outer.doors.find((d) => d.toRoom === room.index).tiles[1], [ix, iy] = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] }[room.doors[0].dir];
    w.rooms.state[outer.index].phase = 'cleared';
    w.rooms.tryRevealSecret(t.x + 0.5, t.y + 0.5, 0.6);
    stage.script({});
    stage.teleport(room.index, { quiet: true, dx: 0.5 - ix * 2.4, dy: 0.5 - iy * 2.4 });
    stage.seconds(1.5);
  });
  await page.evaluate(() => { window.__kzs.stage.look?.(); return new Promise((r) => requestAnimationFrame(r)); });
  await page.screenshot({ path: path.join(OUT, `${id}.png`) });
  console.log(`${id}: seed ${seed}, ${await page.evaluate(() => window.__kzs.renderStats().calls)} draw calls`);
}
const want = new Set(arg('scenes', '') ? [] : arg('dirs', 'w,n,e,s').split(','));
for (let seed = FIRST; seed <= LAST && want.size; seed++) {
  await page.goto(`http://localhost:${PORT}/?debug=1&seed=${seed}&biome=biome.${BIOME}${flag('rift') ? '&rift=1' : ''}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
  await stage('start', 'char.kaizz');
  const dir = await page.evaluate(() => {
    const w = window.__kzs.world();
    for (const r of w.floor.rooms) for (const d of r.doors) if (d.secret && w.floor.rooms[d.toRoom].type === 'secret') { window.wall = { room: r, door: d }; return d.dir; }
    return '';
  });
  if (!want.has(dir)) continue;
  want.delete(dir);
  await stage('freeze', true);
  await stage('quality', arg('quality', 'medium'));
  await stage('setGod', true);
  await stage('zoom', Number(arg('zoom', 1.5)));
  if (!flag('hud')) await page.addStyleTag({ content: '#ui, .hud, .toasts, .toast, .banner { display: none !important; }' });
  await page.evaluate(([back, fight, light, way]) => {
    const { stage } = window.__kzs, w = window.__kzs.world(), { room, door } = window.wall, t = door.tiles[1];
    const [ox, oy] = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[door.dir];
    stage.script({});
    w.rooms.state[room.index].phase = 'cleared';
    stage.teleport(room.index, { quiet: true, dx: t.x + 0.5 - ox * back - room.cx, dy: t.y + 0.5 - oy * back - room.cy });
    stage.seconds(1.2);
    window.go = () => stage.script({ aimDx: ox * back, aimDy: oy * back, castHeld: true });
    window.stop = () => stage.script({ aimDx: ox * back, aimDy: oy * back });
    if (light) {
      // Along the wall, never at it.
      stage.loom(['sigil.element.light', 'sigil.spark_bolt']);
      window.go = () => stage.script({ aimDx: oy * 6, aimDy: ox * 6, castHeld: true });
      window.stop = () => stage.script({ aimDx: oy * 6, aimDy: ox * 6 });
    }
    window.stop();
    if (way) { w.rooms.openSecretWall(); stage.teleport(room.index, { quiet: true, dx: t.x + 0.5 + ox * way - room.cx, dy: t.y + 0.5 + oy * way - room.cy }); window.go = window.stop; stage.seconds(2.5); }
    if (fight) { w.rooms.state[room.index].phase = 'active'; w.spawnEnemy('enemy.thornling', room.cx, room.cy, { room: room.index }); w.events.on('secretStruck', () => { window.struck = (window.struck ?? 0) + 1; }); }
  }, [Number(arg('back', 3.5)), flag('fight'), flag('light'), Number(arg('way', 0))]);
  let still = 0, draws = 0;
  for (let f = 0; f <= FRAMES; f += EVERY) {
    await page.evaluate(() => { window.__kzs.stage.look?.(); return new Promise((r) => requestAnimationFrame(r)); });
    draws = Math.max(draws, await page.evaluate(() => window.__kzs.renderStats().calls));
    await page.screenshot({ path: path.join(OUT, `${dir}-${String(still++).padStart(3, '0')}.png`) });
    if (flag('closed') && f > 0) break;
    await page.evaluate(([n, k, closed]) => { if (!closed && k === 0) window.go(); if (k === 1) window.stop(); window.__kzs.stage.step(n); }, [EVERY, still - 1, flag('closed')]);
  }
  console.log(`${BIOME} ${dir}: seed ${seed}, ${still} stills, at most ${draws} draw calls${flag('fight') ? `, struck ${await page.evaluate(() => window.struck ?? 0)} times, ${await page.evaluate(() => window.__kzs.world().map.get(window.wall.door.tiles[1].x, window.wall.door.tiles[1].y))} is the tile` : ''}`);
}
if (want.size) console.log(`not found: ${[...want]}`);
if (errors.length) { console.log('ERRORS', errors.slice(0, 5)); process.exitCode = 1; }
await browser.close();
server.kill();
