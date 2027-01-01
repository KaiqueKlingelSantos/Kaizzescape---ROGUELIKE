// Flashes in the brightest fights, counted by WCAG 2.3.1 (src/dev/flashMeter.ts): at most three in any second, light or red.
// The game is stepped at 30 pictures a second of its own time, so a slow machine measures the same film.
// The picture is the game's canvas. What the interface lays over it is not in it, but for the scene `edge`: the red edge of a
// wounded hero, lit as often as FlashGate lets it, over the pulse of low health.
// It finds scenes that need work. It is no medical opinion, and it passes no legal requirement by itself.
// Usage: npm run build && node e2e/flashes.mjs [--only storm,boss-prison_heart,…] [--seconds 8] [--mode full,reduced] [--shake 0..1] [--keep dir] [--dist dir] [--port n]
//        node e2e/flashes.mjs --film file.mp4      a film already made, such as the opening
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { FlashGate } from '../src/core/flashGate.ts';
import { FlashMeter } from '../src/dev/flashMeter.ts';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : def; };
const W = 96, H = 54, FPS = 30, LIMIT = 3;
let failed = 0;
const tell = (name, f) => {
  const ok = f.general <= LIMIT && f.red <= LIMIT;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${f.general} flashes in the worst second (at ${f.generalAt} s), ${f.red} of red (at ${f.redAt} s)`);
};

const film = arg('film', '');
if (film) {
  const raw = spawnSync('ffmpeg', ['-loglevel', 'error', '-i', film, '-vf', `fps=${FPS},scale=${W}:${H}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1 << 30 });
  if (raw.status !== 0) throw new Error(raw.stderr.toString());
  const meter = new FlashMeter(W, H, FPS), size = W * H * 4;
  for (let i = 0; i + size <= raw.stdout.length; i += size) meter.push(raw.stdout.subarray(i, i + size));
  tell(path.basename(film), meter.worst());
  process.exit(failed ? 1 : 0);
}

const CROWD = [[3, 0], [3.6, 1.2], [3.8, -1.2], [4.8, 0.4], [5, -0.6], [2.6, 2], [2.8, -2.1], [5.8, 1.3], [5.9, -1.5], [6.6, 0]];
const FAST = ['element.lightning', 'element.light', 'rune_burst', 'arc_chain', 'spark_bolt'];
const SCENES = {
  storm: { loom: ['element.fire', 'multishot', 'rune_burst', 'mire_field', 'heavy_orb'] },
  lightning: { loom: ['element.lightning', 'arc_chain', 'element.lightning', 'crown_of_sparks'] },
  light: { loom: ['element.light', 'rune_burst', 'element.light', 'prism_lance'] },
  blood: { loom: ['element.blood', 'rune_burst', 'element.blood', 'multishot', 'spark_bolt'] },
  reactions: { loom: ['element.ice', 'rune_burst', 'element.fire', 'rune_burst', 'element.lightning', 'arc_chain'] },
  meteor: { loom: ['element.fire', 'meteor_rune', 'element.arcane', 'rune_burst'] },
  edge: { edge: true, biome: 'crimson_citadel' },
  hurt: { loom: FAST, hp: 0.1, biome: 'crimson_citadel' },
  ...Object.fromEntries(['forgotten_forest', 'abyssal_catacombs', 'crimson_citadel', 'arcane_ruins', 'void_dimension', 'prison_heart'].map((b) => [`boss-${b}`, { loom: FAST, boss: true, biome: b }])),
};
const ONLY = arg('only', Object.keys(SCENES).join(',')).split(',');
const MODES = arg('mode', 'full,reduced').split(',');
const SECONDS = Number(arg('seconds', '8'));
const KEEP = arg('keep', '');
const SHAKE = arg('shake', '');
const PORT = Number(arg('port', '4209'));
if (KEEP) mkdirSync(KEEP, { recursive: true });

const BASE = `http://localhost:${PORT}/`;
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(root, arg('dist', 'dist'))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => { try { server.kill(); } catch { /* gone */ } });
for (let i = 0; i < 100; i++) { try { if ((await fetch(BASE)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

/** The two red signals at the edge of the screen, their own animations moved by hand over a still world. */
async function edge(id, reduced, page, stage) {
  await stage('setPlayerHp', 0.1);
  await stage('hud', true);
  await page.waitForSelector('.vignette.low', { state: 'attached', timeout: 20000 });
  const shots = [], count = 2 * FPS;
  for (let f = 0; f < count; f++) {
    await page.evaluate(([t, rest]) => {
      const low = document.querySelector('.vignette'), hurt = document.querySelector('.hurt-flash');
      if (!low?.classList.contains('low') || !hurt) throw new Error('the red edge is not on the screen');
      hurt.classList.add('on');
      for (const a of low.getAnimations()) { a.pause(); a.currentTime = t; }
      for (const a of hurt.getAnimations()) { a.pause(); a.currentTime = t % (rest * 1000); }
    }, [(f / FPS) * 1000, FlashGate.REST]);
    shots.push(await page.screenshot({ type: 'jpeg', quality: 90 }));
  }
  const raw = spawnSync('ffmpeg', ['-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-vf', `scale=${W}:${H}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { input: Buffer.concat(shots), maxBuffer: 1 << 30 });
  const meter = new FlashMeter(W, H, FPS), size = W * H * 4;
  if (raw.stdout.length !== count * size) throw new Error(`${id}: ${raw.stderr}`);
  for (let i = 0; i < raw.stdout.length; i += size) meter.push(raw.stdout.subarray(i, i + size));
  if (KEEP) spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-pix_fmt', 'yuv420p', path.join(KEEP, `${id}-${reduced ? 'reduced' : 'full'}.mp4`)], { input: Buffer.concat(shots) });
  tell(`${id}, ${reduced ? '"Reduce flashing" on' : 'as it comes'} (${count} pictures)`, meter.worst());
  await page.close();
}

async function scene(id, reduced) {
  const s = SCENES[id];
  const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
  const stage = (fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);
  await page.goto(`${BASE}?debug=1&seed=8919&biome=biome.${s.biome ?? 'forgotten_forest'}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
  await stage('settings', { reduceFlashing: reduced, ...(SHAKE ? { shake: Number(SHAKE) } : {}) });
  await stage('start', 'char.kaizz');
  await stage('freeze', true);
  await stage('quality', 'medium');
  await stage('setGod', true);
  if (s.edge) return edge(id, reduced, page, stage);
  await stage('loom', s.loom.map((x) => `sigil.${x}`));
  if (s.boss) await stage('boss', 3);
  else {
    for (const [dx, dy] of CROWD) await stage('spawn', 'enemy.thornling', dx, dy);
    await stage('seconds', 1.2);
    await stage('dummies', 1e6);
  }
  if (s.hp) await stage('setPlayerHp', s.hp);
  const meter = new FlashMeter(W, H, FPS), frames = SECONDS * FPS, size = W * H * 4;
  const kept = [];
  for (let from = 0; from < frames; from += 30) {
    const got = await page.evaluate(async ({ boss, n, W, H }) => {
      const canvas = document.getElementById('game'), stage = window.__kzs.stage, out = new Uint8Array(n * W * H * 4);
      // Halved step by step, so each cell is the average of its whole area.
      const steps = [];
      for (let w = canvas.width >> 1, h = canvas.height >> 1; ; w >>= 1, h >>= 1) { const last = w <= W * 2; steps.push(new OffscreenCanvas(last ? W : w, last ? H : h)); if (last) break; }
      for (let f = 0; f < n; f++) {
        // The hand follows the boss and never lets go: the most light a player can ask for.
        const w = window.__kzs.world(), b = boss && w.actors.find((a) => a.alive && a.def?.archetype === 'boss');
        stage.script({ castHeld: true, aimDx: b ? b.x - w.player.x : 4.4, aimDy: b ? b.y - w.player.y : 0 });
        w.player.mana = Math.max(w.player.mana, 100);
        stage.step(2);
        // Asked for after the game's own frame, so it runs right after it, while the picture is still in the canvas.
        await new Promise((r) => requestAnimationFrame(() => {
          let from = canvas, ctx;
          for (const c of steps) { ctx = c.getContext('2d', { willReadFrequently: true }); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(from, 0, 0, c.width, c.height); from = c; }
          out.set(ctx.getImageData(0, 0, W, H).data, f * W * H * 4);
          r();
        }));
      }
      let text = '';
      for (let i = 0; i < out.length; i += 32768) text += String.fromCharCode(...out.subarray(i, i + 32768));
      return btoa(text);
    }, { boss: !!s.boss, n: Math.min(30, frames - from), W, H });
    const raw = Buffer.from(got, 'base64');
    kept.push(raw);
    for (let i = 0; i + size <= raw.length; i += size) meter.push(raw.subarray(i, i + size));
  }
  const all = Buffer.concat(kept);
  if (!all.some((v, i) => i % 4 !== 3 && v > 60)) throw new Error(`${id}: the pictures are black`);
  // The cells themselves, drawn large: to look at what was counted.
  if (KEEP) spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-framerate', String(FPS), '-i', '-', '-vf', 'scale=960:540:flags=neighbor', '-pix_fmt', 'yuv420p', path.join(KEEP, `${id}-${reduced ? 'reduced' : 'full'}.mp4`)], { input: all });
  tell(`${id}, ${reduced ? '"Reduce flashing" on' : 'as it comes'} (${frames} pictures)`, meter.worst());
  await page.close();
}

const queue = ONLY.flatMap((id) => MODES.map((m) => [id, m === 'reduced']));
await Promise.all(Array.from({ length: Number(arg('jobs', '2')) }, async () => { for (let q = queue.shift(); q; q = queue.shift()) await scene(...q); }));
await browser.close();
console.log(`\n${failed} over the limit of ${LIMIT} a second`);
process.exit(failed ? 1 : 0);
