// The fight, frame by frame (docs/combat-overhaul): staged scenes, each a strip of stills around the moment it
// lands, the share of the picture burnt to white in every still and, with --video, a clip at 30 fps.
// Usage: npm run build && node e2e/combat-tour.mjs --out <folder> [--only blast,bolt,…] [--dist folder] [--port n] [--video] [--preset high] [--reduce]
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(arg('out', path.join(root, 'e2e', 'artifacts', 'combat')));
const PORT = Number(arg('port', '4193'));
const VIDEO = process.argv.includes('--video');
const REDUCE = process.argv.includes('--reduce');
const PRESET = arg('preset', 'medium');
const FOES = [[3.4, 0], [4.6, 0.9], [4.4, -1.1], [5.6, 0.1]];
const CROWD = [[3, 0], [3.6, 1.2], [3.8, -1.2], [4.8, 0.4], [5, -0.6], [2.6, 2], [2.8, -2.1], [5.8, 1.3], [5.9, -1.5], [6.6, 0]];
const AT = arg('at', '-2,1,3,6,10,16,26,44').split(',').map(Number);
/** Loom, foes, where the hero aims, and the event the strip is counted from. */
const SCENES = {
  strike: { loom: ['spark_bolt'], foes: [[1.5, 0], [1.6, 0.9]], aim: 1.6, strike: true, on: 'playerStrike' },
  field: { loom: ['element.poison', 'mire_field'], foes: FOES, aim: 4.4, on: 'cast' },
  bolt: { loom: ['element.lightning', 'spark_bolt'], foes: FOES, aim: 4.4, on: 'cast' },
  heavy: { loom: ['element.ice', 'heavy_orb'], foes: FOES, aim: 4.4, on: 'cast' },
  blast: { loom: ['element.fire', 'rune_burst'], foes: FOES, aim: 4.4, on: 'explosion' },
  rawblast: { loom: ['rune_burst'], foes: FOES, aim: 4.4, on: 'explosion' },
  meteor: { loom: ['element.fire', 'meteor_rune'], foes: FOES, aim: 4.4, on: 'explosion' },
  arcane: { loom: ['element.arcane', 'rune_burst'], foes: FOES, aim: 4.4, on: 'explosion' },
  ice: { loom: ['element.ice', 'rune_burst'], foes: FOES, aim: 4.4, on: 'explosion' },
  lance: { loom: ['element.fire', 'prism_lance'], foes: FOES, aim: 4.4, on: 'beam' },
  kill: { loom: ['element.fire', 'rune_burst'], foes: FOES, aim: 4.4, on: 'explosion', weak: true },
  boss: { loom: ['element.fire', 'rune_burst'], boss: true, aim: 4, on: 'explosion' },
  crowd: { loom: ['element.fire', 'rune_burst', 'element.lightning', 'arc_chain'], foes: CROWD, aim: 4.4, on: 'explosion' },
  storm: { loom: ['element.fire', 'multishot', 'rune_burst', 'mire_field', 'heavy_orb'], foes: CROWD, aim: 4.4, on: 'explosion', live: true },
};
const ONLY = arg('only', Object.keys(SCENES).join(',')).split(',');
mkdirSync(OUT, { recursive: true });

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(arg('dist', path.join(root, 'dist')))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const report = {};
const CLIP = { x: 215, y: 60, width: 590, height: 370 };

/** Share of the still that is burnt (every channel above 235), in percent. */
const burnt = (page, png) => page.evaluate(async (b64) => {
  const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
  const c = new OffscreenCanvas(img.width, img.height).getContext('2d');
  c.drawImage(img, 0, 0);
  const d = c.getImageData(0, 0, img.width, img.height).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235) n++;
  return Math.round((n / (d.length / 4)) * 10000) / 100;
}, png.toString('base64'));

async function capture(id, page) {
  const s = SCENES[id];
  const stage = (fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${id}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${id}: ${e.message}`));
  await page.goto(`http://localhost:${PORT}/?debug=1&seed=8919&biome=biome.forgotten_forest`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
  await page.addStyleTag({ content: '.toasts, .toast, .banner { display: none !important; }' });
  if (REDUCE) await page.evaluate(() => { const p = window.__kzs.profile(); window.__kzs.patchProfile({ settings: { ...p.settings, reduceFlashing: true } }); });
  await stage('start', 'char.kaizz');
  await stage('freeze', true);
  await stage('quality', PRESET);
  await stage('setGod', true);
  await stage('loom', s.loom.map((x) => `sigil.${x}`));
  if (s.boss) await stage('boss', 1);
  else {
    for (const [dx, dy] of s.foes) await stage('spawn', 'enemy.thornling', dx, dy);
    await stage('seconds', 1.2);
    if (!s.live) await stage('dummies', s.weak ? 4 : 1e6);
  }
  const aim = await page.evaluate((s) => {
    const w = window.__kzs.world();
    const boss = s.boss && w.actors.find((a) => a.def?.archetype === 'boss');
    return boss ? { aimDx: boss.x - w.player.x, aimDy: boss.y - w.player.y } : { aimDx: s.aim, aimDy: 0 };
  }, s);
  await stage('script', { castHeld: !s.strike, strikePressed: !!s.strike, ...aim });
  await page.evaluate((on) => { window.__seen = 0; const w = window.__kzs.world(); w.events.on(on, (e) => { if (!e || !e.enemy) window.__seen++; }); }, s.on);
  const shot = async (file) => {
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
    return page.screenshot({ path: file, clip: CLIP });
  };
  // One full cycle first (nothing in the strip is a first use), then up to the next moment.
  const next = (max = 400) => page.evaluate((m) => { const n0 = window.__seen; let n = 0; while (window.__seen === n0 && n < m) { window.__kzs.stage.step(1); n++; } return window.__seen > n0 ? n : -1; }, max);
  if ((s.weak ? 0 : await next()) === -1) errors.push(`${id}: ${s.on} never came`);
  const values = [];
  const frames = path.join(OUT, `.frames-${id}`);
  // The steps to the moment are counted on a twin run of the same length, so the strip can start before it.
  const wait = s.weak ? 0 : await next();
  if (wait === -1) errors.push(`${id}: ${s.on} came once`);
  if (!s.weak) await stage('step', Math.max(0, wait + AT[0]));
  if (VIDEO) mkdirSync(frames, { recursive: true });
  let at = s.weak ? 0 : AT[0];
  const until = AT[AT.length - 1];
  let k = 0;
  for (; at <= until; at++) {
    const still = AT.indexOf(at) >= 0;
    if (still || (VIDEO && (at - AT[0]) % 2 === 0)) {
      const file = still ? path.join(OUT, `${id}-${AT.indexOf(at)}.png`) : path.join(frames, 'tmp.png');
      const png = await shot(file);
      if (still) values.push(await burnt(page, png));
      if (VIDEO && (at - AT[0]) % 2 === 0) writeFileSync(path.join(frames, `${String(k++).padStart(3, '0')}.png`), png);
    }
    await stage('step', 1);
  }
  report[id] = { burntPercent: values, worst: Math.max(...values), renderStats: await page.evaluate(() => window.__kzs.renderStats()) };
  if (VIDEO) {
    spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', path.join(frames, '%03d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', path.join(OUT, `${id}.mp4`)]);
    rmSync(frames, { recursive: true, force: true });
  }
  console.log(`${id}: burnt ${values.join(' ')} %`);
}
const queue = [...ONLY];
await Promise.all(Array.from({ length: 3 }, async () => { for (let id = queue.shift(); id; id = queue.shift()) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  await capture(id, page).catch((e) => errors.push(`${id}: ${e.message}`));
  await page.close().catch(() => {});
} }));
await browser.close();
writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
for (const e of errors) console.error(e);
process.exit(errors.length ? 1 : 0);
