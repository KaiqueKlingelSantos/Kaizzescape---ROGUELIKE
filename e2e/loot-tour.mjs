/**
 * Films rewards as the player sees them (docs/loot-overhaul/): a chest opening, things dropped on the floor, things
 * collected and an object broken for what it holds.
 *
 *   node e2e/loot-tour.mjs --out <folder> --shots chest:relic,secret:sigil,drops,collect,many,object:gold,fight,offers
 *     (also foe, elite, boss, purse:<gold>)
 *     [--biome forgotten_forest] [--dist dist] [--port N] [--every 6] [--frames 120] [--quality medium] [--zoom 1.8]
 *     [--clip x,y,w,h] [--scale 1] [--hud] [--seed 8919] [--relic <id>]
 *
 * `chest:<sigil|relic|gold|catalyst|echoCache>` opens the treasure room's chest on that reward; `secret:` the hidden one.
 * Prints the most draw calls of each shot.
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
const OUT = path.resolve(arg('out', 'loot-tour'));
const PORT = Number(arg('port', 4395));
const EVERY = Number(arg('every', 6));
const FRAMES = Number(arg('frames', 120));
const CLIP = arg('clip', '').split(',').map(Number);
mkdirSync(OUT, { recursive: true });

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(arg('dist', path.join(root, 'dist')))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: Number(arg('scale', 1)) });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
const stage = (fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);
await page.goto(`http://localhost:${PORT}/?debug=1&seed=${arg('seed', 8919)}&biome=biome.${arg('biome', 'forgotten_forest')}`, { waitUntil: 'load' });
await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
if (!process.argv.includes('--hud')) await page.addStyleTag({ content: '#ui, .hud, .toasts, .toast, .banner { display: none !important; }' });

for (const shot of arg('shots', 'chest:relic').split(',')) {
  const [scene, what] = shot.split(':');
  await stage('start', 'char.kaizz');
  await stage('freeze', true);
  await stage('quality', arg('quality', 'medium'));
  await stage('setGod', true);
  await stage('zoom', Number(arg('zoom', 1.8)));
  const held = await page.evaluate(([scene, what, relic]) => {
    const { stage } = window.__kzs, w = window.__kzs.world(), p = w.player;
    stage.script({});
    if (scene === 'chest' || scene === 'secret') {
      const room = w.floor.rooms.find((r) => r.type === (scene === 'chest' ? 'treasure' : 'secret'));
      if (!room) return `no ${scene} room on this seed`;
      stage.teleport(room.index, { quiet: true });
      stage.seconds(0.6);
      const it = w.interactables.find((i) => i.kind === 'chest' && i.room === room.index);
      if (!it) return 'no chest';
      p.x = it.x + 0.2; p.y = it.y + 1.6;
      stage.seconds(0.8);
      w.run.rollChestReward = () => what;
      if (relic) w.run.rollRelicChoices = () => [relic];
      window.go = () => w.rooms.interact(it);
      return '';
    }
    // `offers`: one pedestal of each rarity, as the stage lays them out.
    if (scene === 'offers') { const n = w.floor.rooms.find((r) => r.type === 'treasure'); stage.teleport(n.index, { quiet: true }); stage.seconds(0.4); window.go = () => stage.feel('rewards'); return ''; }
    // What each tier of foe leaves behind, and gold by the amount (`purse:70`).
    if (scene === 'foe' || scene === 'elite' || scene === 'boss' || scene === 'purse') {
      const n = w.floor.rooms.find((r) => r.type === (scene === 'boss' ? 'boss' : 'treasure'));
      stage.teleport(n.index, { quiet: true });
      stage.seconds(0.6);
      const x = p.x + 1.8, y = p.y - 1.8;
      if (scene === 'purse') { window.go = () => w.dropGold(x, y, Number(what)); return ''; }
      const id = scene === 'boss' ? w.biome.bossId : what || 'enemy.thornling';
      const foe = w.spawnEnemy(id, x, y, { elite: scene === 'elite', room: n.index });
      stage.seconds(0.1);
      window.go = () => w.killActor(foe);
      return '';
    }
    if (scene === 'object') {
      const all = w.props.filter((o) => !o.broken), o = all.find((x) => x.reward.type === (what || 'gold')) ?? all[0];
      stage.teleport(o.room, { quiet: true });
      stage.holdEnemies();
      p.x = o.x - 2.6; p.y = o.y + 2.6;
      stage.seconds(0.5);
      window.go = () => stage.hitObject(o.index);
      return '';
    }
    const room = w.floor.rooms.find((r) => r.type === (scene === 'fight' ? 'combat' : 'treasure'));
    stage.teleport(room.index, { quiet: true });
    stage.seconds(0.6);
    p.hp = p.maxHp * 0.4;
    w.ps.mana = 0;
    const x = p.x + 0.5, y = p.y - 3.4;
    if (scene === 'fight') { stage.spawn('enemy.thornling', 3, -1); stage.spawn('enemy.thornling', -2.5, -3); stage.script({ aimX: x, aimY: y, castHeld: true }); }
    // `drops` lie out of reach; `collect` and `many` are drawn in.
    const far = scene === 'drops' ? 0 : 1;
    if (!far) {
      // As in a fight: the short reach. The row lies just past it, toward the camera.
      Object.defineProperty(w.rooms, 'fighting', { get: () => true });
      p.x = room.x + room.w / 2 - 1.4; p.y = room.y + room.h / 2 - 1.4;
      stage.seconds(0.6);
      const [cx, cy] = [p.x + 2.4, p.y + 2.4];
      window.go = () => {
        w.dropGold(cx - 1.5, cy + 1.5, 24);
        w.dropGold(cx - 2.4, cy + 2.4, 60);
        w.dropPickup('heal', cx - 0.3, cy + 0.3, 12);
        w.dropPickup('mana', cx + 0.9, cy - 0.9, 12);
        w.dropPickup('boon', cx + 2, cy - 2, 0, undefined, 'boon.quick_sap');
      };
      return '';
    }
    window.go = () => {
      if (scene === 'many') { for (let i = 0; i < 6; i++) w.dropGold(x + (i % 3) - 1, y + (i >> 1) * 0.6, 32); for (let i = 0; i < 3; i++) { w.dropPickup('heal', x + i - 1, y, 5); w.dropPickup('mana', x + 1 - i, y, 8); } return; }
      w.dropGold(x - 1.4, y, 24);
      w.dropPickup('heal', x + 0.2, y, 12);
      w.dropPickup('mana', x + 1.4, y, 12);
      w.dropPickup('boon', x + 2.4, y + 0.6, 0, undefined, 'boon.quick_sap');
    };
    return '';
  }, [scene, what, arg('relic', '')]);
  if (held) { console.log(`${shot}: ${held}`); continue; }
  let still = 0, draws = 0;
  for (let f = 0; f <= FRAMES; f += EVERY) {
    await page.evaluate(() => { window.__kzs.stage.look?.(); return new Promise((r) => requestAnimationFrame(r)); });
    draws = Math.max(draws, await page.evaluate(() => window.__kzs.renderStats().calls));
    await page.screenshot({ path: path.join(OUT, `${shot.replace(':', '-')}-${String(still++).padStart(3, '0')}.png`), ...(CLIP.length === 4 ? { clip: { x: CLIP[0], y: CLIP[1], width: CLIP[2], height: CLIP[3] } } : {}) });
    await page.evaluate(([n, first]) => { if (first) window.go(); window.__kzs.stage.step(n); }, [EVERY, f === 0]);
  }
  console.log(`${shot}: ${still} stills, at most ${draws} draw calls`);
}
if (errors.length) { console.log('ERRORS', errors.slice(0, 5)); process.exitCode = 1; }
await browser.close();
server.kill();
