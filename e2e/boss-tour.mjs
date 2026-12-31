/**
 * Films single boss attacks as the player sees them: the boss is allowed one attack only, and the stills run from its
 * warning to the end of its recovery. Used by docs/enemy-boss-overhaul/.
 *
 *   node e2e/boss-tour.mjs --out <folder> --biome forgotten_forest [--boss enemy.warden] --shots 1:root_slam,3:thorn_ring
 *     [--dist dist] [--port N] [--every 8] [--frames 180] [--quality high] [--scale 1] [--away 6] [--walk]
 *     [--skip 60] [--clip x,y,w,h] [--zoom 1.6] [--word stay|come|go] [--hud]
 *
 * A shot is `phase:attack`; `phase:!phase` films the change into that phase, `3:!kill` the fall.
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
const OUT = path.resolve(arg('out', 'boss-tour'));
const PORT = Number(arg('port', 4395));
const EVERY = Number(arg('every', 8));
const FRAMES = Number(arg('frames', 180));
const WHO = arg('boss', '');
/** Frames after the warning starts before the first still, and a `x,y,w,h` crop. */
const SKIP = Number(arg('skip', 0));
const CLIP = arg('clip', '').split(',').map(Number);
/** The pair behind the secret wall: both are left where the fight puts them. */
const SECRET = process.argv.includes('--secret');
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

for (const shot of arg('shots', '1:root_slam').split(',')) {
  const [phase, attack] = shot.split(':');
  const name = `${phase}-${attack.replace('!', '')}`;
  const change = attack === '!phase';
  await stage('start', 'char.kaizz');
  await stage('freeze', true);
  await stage('quality', arg('quality', 'high'));
  await stage('setGod', true);
  if (arg('zoom')) await stage('zoom', Number(arg('zoom')));
  await stage('boss', change ? Math.max(1, phase - 1) : Number(phase), SECRET ? 'secret' : 'boss');
  await stage('script', {});
  // The Archivist reads page by page: open the book at the one to film.
  if (arg('word')) await page.evaluate((word) => { window.__kzs.world().heart.nextWord = word; }, arg('word'));
  const school = ['school_fire', 'school_ice', 'school_storm'].indexOf(attack);
  if (school >= 0) await stage('readFrom', school);
  // Only the chosen attack is ever ready; the hero stands `away` meters off. All in the page: one call a still.
  await page.evaluate(() => {
    window.only = (want, who) => {
      const w = window.__kzs.world();
      for (const a of w.actors) {
        if (!a.alive || a.def?.archetype !== 'boss') continue;
        const mine = !who || a.def.id === who;
        for (const atk of a.def.attacks) a.ai.cooldowns.set(atk.id, atk.id === want && mine && !window.shot ? 0 : w.time + 99);
        if (mine) window.foe = a.id;
      }
    };
  });
  await page.evaluate(([away, secret]) => {
    window.shot = 0;
    const w = window.__kzs.world(), b = w.actors.find((a) => a.alive && a.def?.archetype === 'boss'), room = w.floor.rooms[w.floor.bossRoom];
    if (secret) { window.__kzs.stage.seconds?.(1.5); w.player.x = b.x + away * 0.7; w.player.y = b.y + away * 0.7; return; }
    b.x = room.cx + 0.5; b.y = room.cy - 1.5; b.vx = b.vy = 0;
    w.player.x = b.x + away * 0.45; w.player.y = b.y + away * 0.9;
  }, [Number(arg('away', 6)), SECRET]);
  if (!change && attack !== '!kill' && attack !== '!out') {
    const began = await page.evaluate(([id, who, first]) => {
      const { stage, world } = window.__kzs;
      for (let i = 0; i < 900; i++) {
        // `--first`: an attack the wanted one needs before it (the cuts a stitch draws shut).
        window.only(first && (world().actors.find((x) => x.id === window.foe)?.rule?.seams.length ?? 0) < 2 ? first : id, who);
        stage.step(1);
        const a = world().actors.find((x) => x.id === window.foe);
        if (a?.ai.state === 'windup' && a.ai.attack.id === id) { window.shot = 1; return true; }
      }
      window.shot = 1;
      return false;
    }, [`atk.${attack}`, WHO, arg('first', '') && `atk.${arg('first', '')}`]);
    if (!began) console.log(`${shot}: never started`);
  } else await page.evaluate((what) => {
    const w = window.__kzs.world(), b = w.actors.find((a) => a.alive && a.def?.archetype === 'boss');
    if (what === '!out') w.killActor(b); else if (what === '!kill') for (const a of [...w.actors]) { if (a.alive && a.def?.archetype === 'boss') w.killActor(a); } else { b.hp = b.maxHp * (b.phase === 1 ? 0.66 : 0.33); w.rooms.beginBossPhase(b); }
  }, attack);
  let still = 0, draws = 0, tear = Number(arg('tear', 0));
  if (SKIP) await page.evaluate(([n, who]) => { for (let i = 0; i < n; i++) { window.only('', who); window.__kzs.stage.step(1); } }, [SKIP, WHO]);
  for (let f = 0; f < FRAMES; f += EVERY) {
    if (tear && f >= tear) { tear = 0; await stage('tear'); }
    await page.evaluate(() => { window.__kzs.stage.look?.(); return new Promise((r) => requestAnimationFrame(r)); });
    draws = Math.max(draws, await page.evaluate(() => window.__kzs.renderStats().calls));
    await page.screenshot({ path: path.join(OUT, `${name}-${String(still++).padStart(3, '0')}.png`), ...(CLIP.length === 4 ? { clip: { x: CLIP[0], y: CLIP[1], width: CLIP[2], height: CLIP[3] } } : {}) });
    await page.evaluate(([n, f, who, walk]) => {
      for (let i = 0; i < n; i++) {
        window.only('', who);
        if (walk) window.__kzs.stage.script({ moveX: Math.sin((f + i) / 40), moveY: Math.cos((f + i) / 40) });
        window.__kzs.stage.step(1);
      }
    }, [EVERY, f, WHO, process.argv.includes('--walk')]);
  }
  console.log(`${shot}: ${still} stills, at most ${draws} draw calls`);
}
if (errors.length) { console.log('ERRORS', errors.slice(0, 5)); process.exitCode = 1; }
await browser.close();
server.kill();
