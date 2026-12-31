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
const STRUCK = arg('struck', '0,3,7,14,26').split(',').map(Number);
/** Loom, foes, where the hero aims, and the event the strip is counted from. */
/** The same foes farther away: a shot is in the air long enough to be seen. */
const FAR = FOES.map(([x, y]) => [x + 2.5, y]);
const SCENES = {
  strike: { loom: ['spark_bolt'], foes: [[1.5, 0], [1.6, 0.9]], aim: 1.6, strike: true, on: 'playerStrike' },
  field: { loom: ['element.poison', 'mire_field'], foes: FOES, aim: 4.4, on: 'cast' },
  bolt: { loom: ['element.lightning', 'spark_bolt'], foes: FOES, aim: 4.4, on: 'cast' },
  heavy: { loom: ['element.ice', 'heavy_orb'], foes: FOES, aim: 4.4, on: 'cast' },
  fused: { loom: ['element.ice', 'element.fire', 'spark_bolt'], foes: FAR, aim: 7, on: 'cast' },
  swarm: { loom: ['element.nature', 'multishot', 'homing', 'spark_bolt'], foes: FAR, aim: 7, on: 'cast' },
  coil: { loom: ['element.poison', 'coil_bolt'], foes: FAR, aim: 7, on: 'cast' },
  glaive: { loom: ['element.blood', 'boomerang_blade'], foes: FAR, aim: 7, on: 'cast' },
  orbit: { loom: ['element.light', 'orbit_shards'], foes: FAR, aim: 7, on: 'cast' },
  well: { loom: ['element.gravity', 'gravity_well'], foes: FOES, aim: 4.4, on: 'cast' },
  snare: { loom: ['element.arcane', 'thread_snare'], foes: FAR, aim: 3, on: 'cast' },
  pyre: { loom: ['element.fire', 'mire_field'], foes: FOES, aim: 4.4, on: 'cast' },
  blast: { loom: ['element.fire', 'rune_burst'], foes: FOES, aim: 4.4, on: 'explosion' },
  rawblast: { loom: ['rune_burst'], foes: FOES, aim: 4.4, on: 'explosion' },
  meteor: { loom: ['element.fire', 'meteor_rune'], foes: FOES, aim: 4.4, on: 'explosion' },
  // The three sigils with a rule of their own (docs/specs/LOOM_2.md §7).
  fall: { loom: ['element.fire', 'meteor_rune'], foes: FOES, aim: 4.4, on: 'blastFalls' },
  rawfall: { loom: ['meteor_rune'], foes: FOES, aim: 4.4, on: 'blastFalls' },
  crown: { loom: ['element.lightning', 'crown_of_sparks'], foes: [[3.6, 0], [3.8, 1.2], [4.2, -1]], aim: 4.4, on: 'sparkLeap' },
  lash: { loom: ['element.nature', 'weave_lash'], foes: [[3, -1.6], [3, 1.4], [4.6, 0.2], [4, -2.2]], aim: 3, on: 'gathered' },
  arcane: { loom: ['element.arcane', 'rune_burst'], foes: FOES, aim: 4.4, on: 'explosion' },
  ice: { loom: ['element.ice', 'rune_burst'], foes: FOES, aim: 4.4, on: 'explosion' },
  lance: { loom: ['element.fire', 'prism_lance'], foes: FOES, aim: 4.4, on: 'beam' },
  kill: { loom: ['element.fire', 'rune_burst'], foes: FOES, aim: 4.4, on: 'explosion', weak: true },
  boss: { loom: ['element.fire', 'rune_burst'], boss: true, aim: 4, on: 'explosion' },
  crowd: { loom: ['element.fire', 'rune_burst', 'element.lightning', 'arc_chain'], foes: CROWD, aim: 4.4, on: 'explosion' },
  storm: { loom: ['element.fire', 'multishot', 'rune_burst', 'mire_field', 'heavy_orb'], foes: CROWD, aim: 4.4, on: 'explosion', live: true },
  // The enemies' blows (they attack by themselves; the strip starts as the blow lands).
  claw: { biome: 'forgotten_forest', foe: ['enemy.thornling', 3], want: 'swipe' },
  leap: { biome: 'forgotten_forest', foe: ['enemy.duskstalker', 2], want: 'lunge' },
  slam: { biome: 'forgotten_forest', foe: ['enemy.barkhide', 1], want: 'floor' },
  spores: { biome: 'forgotten_forest', foe: ['enemy.sporecaster', 2], want: 'volley', later: 24 },
  lantern: { biome: 'abyssal_catacombs', foe: ['enemy.lamplighter', 2], want: 'beamSweep' },
  spine: { biome: 'abyssal_catacombs', foe: ['enemy.crawler', 3], want: 'swipe' },
  axe: { biome: 'crimson_citadel', foe: ['enemy.executioner', 1], want: 'charge' },
  hounds: { biome: 'crimson_citadel', foe: ['enemy.blood_hound', 3], want: 'lunge' },
  pages: { biome: 'arcane_ruins', foe: ['enemy.scribe', 2], want: 'volley', later: 10 },
  shard: { biome: 'void_dimension', foe: ['enemy.inverse_shard', 1], want: 'floor' },
  thornveil: { biome: 'forgotten_forest', boss: true, want: 'floor' },
  morvane: { biome: 'abyssal_catacombs', boss: true, want: 'floor' },
  hemora: { biome: 'crimson_citadel', boss: true, want: 'lunge' },
  archivist: { biome: 'arcane_ruins', boss: true, want: 'floor' },
  unraveler: { biome: 'void_dimension', boss: true, want: 'cut' },
  sovereign: { biome: 'prison_heart', boss: true, want: 'swipe' },
};
const ONLY = arg('only', Object.keys(SCENES).join(',')).split(',');
// Any pair in any world: `mix-ice-fire-rune_burst-abyssal_catacombs` (the second element leads).
for (const id of ONLY) {
  const [, a, b, cast, biome] = /^mix-(\w+)-(\w+)-(\w+)-(\w+)$/.exec(id) ?? [];
  if (cast) SCENES[id] = { loom: [`element.${a}`, `element.${b}`, cast], foes: /bolt|orb|blade/.test(cast) ? FAR : FOES, aim: /bolt|orb|blade/.test(cast) ? 7 : 4.4, on: { rune_burst: 'explosion', prism_lance: 'beam', arc_chain: 'chainArc' }[cast] ?? 'cast', biome };
}
// The next spell gathering in the hand while the Loom rewinds: `ready-fire`, `ready-raw` (docs/combat-overhaul, CA-3).
for (const id of ONLY) {
  const [, el] = /^ready-(\w+)$/.exec(id) ?? [];
  if (el) SCENES[id] = { loom: [...(el === 'raw' ? [] : [`element.${el}`]), 'heavy_orb'], foes: FAR, aim: 7, on: 'loomRecharge' };
}
// How a body comes undone: `end-fire`, `end-raw`, or `end-fire-crawler-abyssal_catacombs` for another body.
for (const id of ONLY) {
  // The open weave of a boss that was struck: `opened-fire-forgotten_forest`.
  const [, ink, where] = /^opened-(\w+?)-(\w+)$/.exec(id) ?? [];
  if (ink) SCENES[id] = { loom: [`element.${ink}`, 'spark_bolt'], boss: true, biome: where, on: 'hit' };
  const [all, body, world] = /^endings(?:-(\w+)-(\w+))?$/.exec(id) ?? [];
  if (all) SCENES[id] = { endings: `enemy.${body ?? 'barkhide'}`, biome: world };
  const [, el, foe, biome] = /^end-(\w+?)(?:-(\w+)-(\w+))?$/.exec(id) ?? [];
  if (el) SCENES[id] = { loom: [...(el === 'raw' ? [] : [`element.${el}`]), 'spark_bolt'], ends: `enemy.${foe ?? 'barkhide'}`, biome };
}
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

/** An enemy's blow: steps until it lands (second time, so nothing in the strip is a first use), then the stills after it. */
async function struck(id, s, page, stage) {
  if (s.boss) await stage('boss', 1);
  else for (let i = 0; i < s.foe[1]; i++) await stage('spawn', s.foe[0], 3.2 + i * 0.4, (i - (s.foe[1] - 1) / 2) * 1.6);
  await page.evaluate((want) => {
    window.__seen = 0;
    const ev = window.__kzs.world().events;
    if (want === 'floor') ev.on('explosion', (e) => { if (e.by && e.radius >= 1.2) window.__seen++; });
    else ev.on('enemyStrike', (e) => { if (e.kind === want) window.__seen++; });
  }, s.want);
  const come = () => page.evaluate(() => { const n0 = window.__seen; let n = 0; while (window.__seen === n0 && n < 3600) { window.__kzs.stage.step(1); n++; } return window.__seen > n0; });
  for (let k = 0; k < 2; k++) if (!(await come())) { errors.push(`${id}: ${s.want} never came`); return; }
  if (s.later) await stage('step', s.later);
  const values = [];
  for (const [i, at] of STRUCK.entries()) {
    await stage('step', at - (STRUCK[i - 1] ?? 0));
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
    values.push(await burnt(page, await page.screenshot({ path: path.join(OUT, `${id}-${i}.png`), clip: CLIP })));
  }
  report[id] = { burntPercent: values, worst: Math.max(...values), renderStats: await page.evaluate(() => window.__kzs.renderStats()) };
  console.log(`${id}: burnt ${values.join(' ')} %`);
}

/** Every ending side by side (`endings`, `endings-crawler-abyssal_catacombs`): the raw weave first, then the ten elements. */
const ENDINGS = [null, 'fire', 'ice', 'lightning', 'poison', 'arcane', 'shadow', 'light', 'gravity', 'blood', 'nature'];
async function endings(id, s, page, stage) {
  for (let i = 0; i < ENDINGS.length; i++) await stage('spawn', s.endings, -5 + (i % 6) * 2, i < 6 ? -2 : 1.6);
  await stage('seconds', 1.2);
  await page.evaluate((els) => {
    const w = window.__kzs.world(), p = w.player, foes = w.actors.filter((a) => a.def && a.alive && a !== p);
    foes.forEach((a, i) => {
      w.events.emit('hit', { x: a.x, y: a.y, amount: 9, crit: false, element: els[i], element2: null, resist: 1, srcX: a.x - 1, srcY: a.y, targetId: a.id, toPlayer: false, dot: false });
      w.killActor(a);
    });
  }, ENDINGS);
  for (const [i, at] of STRUCK.entries()) {
    await stage('step', at - (STRUCK[i - 1] ?? 0));
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
    await page.screenshot({ path: path.join(OUT, `${id}-${i}.png`), clip: { x: 200, y: 20, width: 460, height: 350 } });
  }
  report[id] = { renderStats: await page.evaluate(() => window.__kzs.renderStats()) };
  console.log(`${id}: done`);
}

/** One body, one bolt of the element, and the stills after it falls. */
async function ends(id, s, page, stage) {
  await stage('spawn', s.ends, 3.4, 0);
  await stage('seconds', 1.2);
  await stage('dummies', 4);
  await stage('script', { castHeld: true, aimDx: 3.4, aimDy: 0 });
  const fell = await page.evaluate(() => {
    let down = false;
    window.__kzs.world().events.on('kill', () => { down = true; });
    for (let n = 0; n < 400 && !down; n++) window.__kzs.stage.step(1);
    return down;
  });
  if (!fell) { errors.push(`${id}: it never fell`); return; }
  await stage('script', { castHeld: false, aimDx: 3.4, aimDy: 0 });
  const values = [];
  for (const [i, at] of STRUCK.entries()) {
    await stage('step', at - (STRUCK[i - 1] ?? 0));
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
    values.push(await burnt(page, await page.screenshot({ path: path.join(OUT, `${id}-${i}.png`), clip: { x: 430, y: 120, width: 300, height: 220 } })));
  }
  report[id] = { burntPercent: values, worst: Math.max(...values), renderStats: await page.evaluate(() => window.__kzs.renderStats()) };
  console.log(`${id}: burnt ${values.join(' ')} %`);
}

async function capture(id, page) {
  const s = SCENES[id];
  const stage = (fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${id}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${id}: ${e.message}`));
  await page.goto(`http://localhost:${PORT}/?debug=1&seed=8919&biome=biome.${s.biome ?? 'forgotten_forest'}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
  await page.addStyleTag({ content: '.toasts, .toast, .banner { display: none !important; }' });
  if (REDUCE) await page.evaluate(() => { const p = window.__kzs.profile(); window.__kzs.patchProfile({ settings: { ...p.settings, reduceFlashing: true } }); });
  await stage('start', 'char.kaizz');
  await stage('freeze', true);
  await stage('quality', PRESET);
  await stage('setGod', true);
  if (s.loom) await stage('loom', s.loom.map((x) => `sigil.${x}`));
  if (s.want) return struck(id, s, page, stage);
  if (s.endings) return endings(id, s, page, stage);
  if (s.ends) return ends(id, s, page, stage);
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
