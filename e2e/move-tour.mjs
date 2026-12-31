/**
 * Films how a hero (or a foe) moves in the real game, one scene per move, always the same input: stills at a fixed
 * pace for a strip, and a video when asked. Used for the before and after of docs/character-movement/.
 *
 *   node e2e/move-tour.mjs --out <folder> [--dist <folder>] [--hero kaizz] [--only walk,turn,…] [--port N] [--every 3] [--zoom 3] [--scale 2] [--film | --half]
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, d) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? d : process.argv[i + 1]; };
const has = (name) => process.argv.includes(`--${name}`);
const OUT = path.resolve(arg('out', 'move-tour'));
const PORT = Number(arg('port', 4381));
const HERO = arg('hero', 'kaizz');
const EVERY = Number(arg('every', 3));
const ZOOM = Number(arg('zoom', 3));

/**
 * `run`: [frames, input] in order; `skip` frames pass before the first still. Directions are world axes: +x is the lower
 * right of the screen, +y the lower left. `half`: a stick pushed half way.
 */
const E = { moveX: 1, moveY: 0 };
const SCENES = {
  idle: { run: [[240, { aimDx: 4, aimDy: 4 }]], every: 30 },
  start: { run: [[8, { aimDx: 5, aimDy: 0 }], [28, { ...E, aimDx: 5, aimDy: 0 }]] },
  run: { skip: 24, run: [[36, { ...E, aimDx: 5, aimDy: 0 }]] },
  walk: { skip: 30, run: [[60, { moveX: 0.35, moveY: 0, aimDx: 5, aimDy: 0 }]], every: 5 },
  strafe: { skip: 24, run: [[36, { ...E, aimDx: 0, aimDy: 5 }]] },
  back: { skip: 24, run: [[36, { ...E, aimDx: -5, aimDy: 0 }]] },
  stop: { skip: 24, run: [[4, { ...E, aimDx: 5, aimDy: 0 }], [32, { aimDx: 5, aimDy: 0 }]] },
  turn: { skip: 20, run: [[4, { ...E, aimDx: 5, aimDy: 0 }], [32, { moveX: -1, moveY: 0, aimDx: -5, aimDy: 0 }]] },
  corner: { skip: 20, run: [[4, { ...E, aimDx: 5, aimDy: 0 }], [32, { moveX: 0, moveY: -1, aimDx: 0, aimDy: -5 }]] },
  cast: { skip: 20, run: [[36, { ...E, aimDx: 2, aimDy: 5, castHeld: true }]] },
  strike: { skip: 20, run: [[36, { ...E, aimDx: 5, aimDy: 0, strikePressed: true }]] },
  standstrike: { run: [[2, { aimDx: 5, aimDy: 0 }], [34, { aimDx: 5, aimDy: 0, strikePressed: true }]] },
  standcast: { run: [[2, { aimDx: 5, aimDy: 0 }], [34, { aimDx: 5, aimDy: 0, castHeld: true }]] },
  spin: { run: [[4, { aimDx: 5, aimDy: 0 }], [44, { aimDx: -5, aimDy: 1 }]], every: 4 },
  dash: { skip: 20, run: [[4, { ...E, aimDx: 5, aimDy: 0 }], [1, { ...E, aimDx: 5, aimDy: 0, dashPressed: true }], [31, { ...E, aimDx: 5, aimDy: 0 }]] },
  // Struck from the front while standing, from behind while running, and struck down.
  hurt: { run: [[36, { aimDx: 5, aimDy: 0 }]], at: { 6: ['hurt', 0.2, 2, 0] } },
  hurtRun: { skip: 20, run: [[36, { ...E, aimDx: 5, aimDy: 0 }]], at: { 6: ['hurt', 0.2, -2, 0] } },
  fall: { run: [[90, { aimDx: 5, aimDy: 0 }]], every: 6, at: { 6: ['hurt', 9, 2, 0] } },
  // Many at once: they walk in from both sides, strike, and get in each other's way.
  crowd: { crowd: ['thornling', 'thornling', 'thornling', 'duskstalker', 'duskstalker', 'barkhide', 'sporecaster', 'shaman', 'gloomwing', 'bramblebomb'], run: [[240, {}]], every: 20, zoom: 1.5 },
  // Foes walking to the hero, from the side so their steps show.
  thornling: { foe: 'enemy.thornling', run: [[48, {}]], every: 4 },
  barkhide: { foe: 'enemy.barkhide', run: [[72, {}]], every: 6 },
  sporecaster: { foe: 'enemy.sporecaster', run: [[72, {}]], every: 6 },
  duskstalker: { foe: 'enemy.duskstalker', run: [[60, {}]], every: 4 },
  shaman: { foe: 'enemy.shaman', run: [[72, {}]], every: 6 },
  gloomwing: { foe: 'enemy.gloomwing', run: [[60, {}]], every: 4 },
  bramblebomb: { foe: 'enemy.bramblebomb', run: [[48, {}]], every: 4 },
  lanternStag: { foe: 'enemy.lantern_stag', run: [[72, {}]], every: 6 },
  lamplighter: { foe: 'enemy.lamplighter', run: [[60, {}]], every: 5 },
  carillon: { foe: 'enemy.carillon', run: [[60, {}]], every: 5 },
  crawler: { foe: 'enemy.crawler', run: [[60, {}]], every: 5 },
  crawlerHalf: { foe: 'enemy.crawler_half', run: [[60, {}]], every: 5 },
  echoThief: { foe: 'enemy.echo_thief', run: [[60, {}]], every: 5 },
  standardBearer: { foe: 'enemy.standard_bearer', run: [[60, {}]], every: 5 },
  shieldbearer: { foe: 'enemy.shieldbearer', run: [[60, {}]], every: 5 },
  executioner: { foe: 'enemy.executioner', run: [[60, {}]], every: 5 },
  gargoyle: { foe: 'enemy.gargoyle', run: [[60, {}]], every: 5 },
  bloodHound: { foe: 'enemy.blood_hound', run: [[60, {}]], every: 5 },
  wanderingGlyph: { foe: 'enemy.wandering_glyph', run: [[60, {}]], every: 5 },
  prismSentinel: { foe: 'enemy.prism_sentinel', run: [[60, {}]], every: 5 },
  bibliophage: { foe: 'enemy.bibliophage', run: [[60, {}]], every: 5 },
  paperBird: { foe: 'enemy.paper_bird', run: [[60, {}]], every: 5 },
  scribe: { foe: 'enemy.scribe', run: [[60, {}]], every: 5 },
  inverseShard: { foe: 'enemy.inverse_shard', run: [[60, {}]], every: 5 },
  lightDevourer: { foe: 'enemy.light_devourer', run: [[60, {}]], every: 5 },
  unthreadedWeaver: { foe: 'enemy.unthreaded_weaver', run: [[60, {}]], every: 5 },
  brokenHourglass: { foe: 'enemy.broken_hourglass', run: [[60, {}]], every: 5 },
  // The charge: much faster than its walk.
  charge: { foe: 'enemy.executioner', skip: 150, run: [[60, {}]], every: 5 },
  // Bosses, each in its own hall: they walk up, strike and gather themselves.
  thornveil: { boss: 1, run: [[240, {}]], every: 10, zoom: 1.6 },
  uprooted: { boss: 3, run: [[240, {}]], every: 10, zoom: 1.6 },
  morvane: { boss: 1, biome: 'abyssal_catacombs', run: [[240, {}]], every: 10, zoom: 1.6 },
  hemora: { boss: 1, biome: 'crimson_citadel', run: [[240, {}]], every: 10, zoom: 2 },
  archivist: { boss: 1, biome: 'arcane_ruins', run: [[240, {}]], every: 10, zoom: 1.7 },
  unraveler: { boss: 1, biome: 'void_dimension', run: [[240, {}]], every: 10, zoom: 1.6 },
  sovereign: { boss: 1, who: 'enemy.sovereign', biome: 'prison_heart', run: [[240, {}]], every: 10, zoom: 1.6 },
  mantle: { boss: 1, biome: 'prison_heart', who: 'enemy.sovereign_mantle', run: [[240, {}]], every: 10, zoom: 1.6 },
  ember: { who: 'enemy.wax_ember', pair: ['enemy.wax_ember', 'enemy.wax_tallow'], boss: 1, biome: 'abyssal_catacombs', run: [[240, {}]], every: 10, zoom: 1.8 },
  tallow: { pair: ['enemy.wax_ember', 'enemy.wax_tallow'], who: 'enemy.wax_tallow', boss: 1, biome: 'abyssal_catacombs', run: [[240, {}]], every: 10, zoom: 1.8 },
  echo: { echo: 1, boss: 1, biome: 'void_dimension', run: [[240, {}]], every: 10 },
};
// The same bosses broken into their second phase (frame 10), then killed (frame 140).
for (const id of ['thornveil', 'morvane', 'hemora', 'archivist', 'unraveler', 'sovereign', 'echo']) SCENES[`${id}Falls`] = { ...SCENES[id], run: [[210, {}]], at: { 10: 'phase', 140: 'kill' } };
const ONLY = arg('only', Object.keys(SCENES).join(',')).split(',');
mkdirSync(OUT, { recursive: true });

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(arg('dist', path.join(root, 'dist')))], { cwd: root, stdio: 'ignore' });
// Every common enemy struck down from the side it came to (frame 12).
for (const [id, s] of Object.entries(SCENES)) if (s.foe) SCENES[`${id}Dies`] = { ...s, run: [[44, {}]], every: 4, at: { 12: 'slay' } };
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const page = await browser.newPage({ viewport: { width: 640, height: 400 }, deviceScaleFactor: Number(arg('scale', 1)) });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
const stage = (fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);
let world = null;
/** Opens the game on a biome (with the Void's rift open when a scene needs it). */
async function visit(biome, rift) {
  const at = `biome=biome.${biome}${rift ? '&rift=1' : ''}`;
  if (at === world) return;
  world = at;
  await page.goto(`http://localhost:${PORT}/?debug=1&seed=${arg('seed', 8919)}&${at}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
  await page.addStyleTag({ content: '#ui, .hud, .toasts, .toast, .banner { display: none !important; }' });
}
const report = {};
for (const id of ONLY) {
  const s = SCENES[id];
  await visit(s.biome ?? 'forgotten_forest', s.echo);
  // Not the simple stand-in that plays while the file loads.
  if (await stage('heroReady', `char.${HERO}`) !== 'authored') errors.push(`${id}: ${HERO} is the stand-in`);
  await stage('start', `char.${HERO}`);
  await stage('freeze', true);
  await stage('quality', 'low');
  await stage('setGod', !Object.values(s.at ?? {}).some((a) => a[0] === 'hurt'));
  await stage('zoom', s.zoom ?? ZOOM);
  const foe = s.foe || s.boss;
  const from = s.from ?? [s.skip ? -3.4 : -1.6, 0];
  if (s.echo) await stage('echo', 'enter', s.echo);
  else if (s.pair) { await stage('shift', 3, 0); await stage('spawn', s.pair[0], -4.5, -1.8); await stage('spawn', s.pair[1], -4.5, 1.8); await stage('step', 70); }
  else if (s.boss) await stage('boss', s.boss);
  if (s.foe) { await stage('shift', 3, 0); await stage('spawn', s.foe, -6.5, 0); await stage('step', s.skip ?? 70); }
  if (s.crowd) for (const [i, who] of s.crowd.entries()) await stage('spawn', `enemy.${who}`, i % 2 ? 5 : -5, (i >> 1) * 1.4 - 2.8);
  if (!foe) {
  await stage('script', { aimDx: s.run[0][1].aimDx, aimDy: s.run[0][1].aimDy });
  await stage('shift', ...from);
  await stage('script', s.run[0][1]);
  await stage('step', s.skip ?? 0);
  }
  let still = 0;
  await page.evaluate(() => { delete window.at; });
  const every = has('film') ? 1 : has('half') ? 2 : +arg('step', s.every ?? EVERY);
  let left = 0;
  const feet = [];
  for (const [frames, input] of s.run) {
    await stage('script', input);
    for (let f = 0; f < Math.min(frames, +arg('frames', frames)); f++) {
      if (left === 0) {
        // The camera follows the foe instead of the hero, and stays where a boss fell.
        if (s.boss) await page.evaluate((who) => {
          const { actors } = window.__kzs.world(), a = actors.find((x) => x.alive && (who ? x.def?.id === who : x.def?.archetype === 'boss'));
          if (a) window.at = [a.x, a.y];
          window.__kzs.stage.host.lookAt(...window.at);
        }, s.who);
        else if (foe) await page.evaluate(() => (window.at ? window.__kzs.stage.host.lookAt(...window.at) : window.__kzs.stage.look()));
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
        await page.screenshot({ path: path.join(OUT, `${id}-${String(still++).padStart(3, '0')}.png`), clip: { x: 200, y: 60, width: 240, height: 240 } });
        left = every;
      }
      left--;
      if (Array.isArray(s.at?.[f])) await stage(...s.at[f]);
      else if (s.at?.[f]) await page.evaluate((what) => {
        const w = window.__kzs.world(), boss = w.actors.find((a) => a.alive && a.def?.archetype === 'boss');
        if (what === 'slay') {
          const foe = w.actors.find((a) => a.alive && a.def);
          window.at = [foe.x, foe.y];
          w.killActor(foe);
          return;
        }
        if (what === 'phase') { boss.hp = boss.maxHp * 0.66; w.rooms.beginBossPhase(boss); } else w.killActor(boss);
      }, s.at[f]);
      await stage('step', 1, true);
      if (!foe) feet.push(await page.evaluate(() => { const p = window.__kzs.world().player; return { x: p.x, y: p.y, facing: p.facing, bones: window.__kzs.stage.body() }; }));
    }
  }
  report[id] = feet;
  // How fast a foot that rests on the floor slides over it (every toe within 4 cm of its lowest point: at a run the heel never comes down), m/s.
  let slid = 0, n = 0;
  for (const side of ['L', 'R']) {
    const at = feet.map((k) => Object.entries(k.bones ?? {}).find(([b]) => b === `toe_${side}`)?.[1]);
    if (!at.every(Boolean)) continue;
    const low = Math.min(...at.map((p) => p[1]));
    for (let k = 1; k < at.length; k++) if (at[k][1] < low + 0.04 && at[k - 1][1] < low + 0.04) { slid += Math.hypot(at[k][0] - at[k - 1][0], at[k][2] - at[k - 1][2]) * 60; n++; }
  }
  console.log(`${id}: ${still} stills${n ? `, a resting foot slides ${(slid / n).toFixed(2)} m/s` : ''}`);
}
writeFileSync(path.join(OUT, 'feet.json'), JSON.stringify(report));
if (errors.length) { console.log('ERRORS', errors.slice(0, 5)); process.exitCode = 1; }
await browser.close();
server.kill();
