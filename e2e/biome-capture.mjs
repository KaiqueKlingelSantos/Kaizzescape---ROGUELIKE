// KAIZZESCAPE biome capture: fixed scenes of one biome (environment kit, enemy lineup, a live fight, the boss
// in every phase and, when the biome has one, the secret boss), in color and grayscale.
// Usage: npm run build && node e2e/biome-capture.mjs --biome biome.abyssal_catacombs [--label c4]
//        node e2e/biome-capture.mjs --hearth [--label h3]   (the Weavers' Hearth hub, step H3b: its stations, NPCs and
//        set pieces at High, the arrival at Low, and a station prompt with the HUD on)
// Drives the production bundle with ?debug=1&biome=<id> through window.__kzs.stage (src/dev/stage.ts).
// Output: e2e/artifacts/capture/<label>/*.png and contact sheets (JPEG) in docs/visual/<label>/.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch {
  console.error('Playwright is not installed. Run: npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
/** `--hearth`: capture the Weavers' Hearth (opened through the debug stage) instead of a run biome. */
const HEARTH = process.argv.includes('--hearth');
const BIOME = HEARTH ? 'biome.hearth' : arg('biome', 'biome.abyssal_catacombs');
const LABEL = arg('label', HEARTH ? 'h3' : BIOME.replace('biome.', ''));
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'e2e', 'artifacts', 'capture', LABEL);
const sheetDir = path.join(root, 'docs', 'visual', LABEL);
mkdirSync(outDir, { recursive: true });
mkdirSync(sheetDir, { recursive: true });
const PORT = Number(arg('port', '4183'));
const BASE = `http://localhost:${PORT}/`;
const SEED = Number(arg('seed', '8919'));
/** `--rift`: open the Void rift (debug `rift=1`) and capture the rift and Your Echo instead of the biome tour. */
const RIFT = process.argv.includes('--rift');
const VIEW = { width: 1280, height: 720 };

/** Per-biome cast: the regular enemies for the lineup and fight, in encounter order. */
const CAST = {
  'biome.forgotten_forest': ['enemy.thornling', 'enemy.sporecaster', 'enemy.duskstalker', 'enemy.barkhide', 'enemy.shaman', 'enemy.lantern_stag', 'enemy.gloomwing', 'enemy.bramblebomb'],
  'biome.abyssal_catacombs': ['enemy.lamplighter', 'enemy.carillon', 'enemy.crawler', 'enemy.echo_thief', 'enemy.crawler_half'],
  'biome.crimson_citadel': ['enemy.shieldbearer', 'enemy.gargoyle', 'enemy.standard_bearer', 'enemy.executioner', 'enemy.blood_hound'],
  'biome.arcane_ruins': ['enemy.wandering_glyph', 'enemy.prism_sentinel', 'enemy.bibliophage', 'enemy.scribe', 'enemy.paper_bird'],
  'biome.void_dimension': ['enemy.inverse_shard', 'enemy.light_devourer', 'enemy.unthreaded_weaver', 'enemy.broken_hourglass'],
};

async function waitForServer(url, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { const r = await fetch(url); if (r.ok) return true; } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', ...(arg('dist', '') ? ['--outDir', path.resolve(arg('dist', ''))] : [])], { cwd: root, stdio: ['ignore', 'ignore', 'pipe'] });
let serverErr = '';
server.stderr.on('data', (d) => { serverErr += d; });
const cleanup = () => { try { server.kill(); } catch { /* already gone */ } };
process.on('exit', cleanup);

const gl = process.env.E2E_GPU ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const captures = [];
const errors = [];

async function openGame(browser) {
  const page = await browser.newPage({ viewport: VIEW, deviceScaleFactor: 2 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(`${e.message}\n${e.stack ?? ''}`));
  await page.goto(`${BASE}?debug=1&seed=${SEED}${HEARTH ? '' : `&biome=${BIOME}`}${RIFT ? '&rift=1' : ''}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
  return page;
}

async function settle(page) {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/** `clip`: a region of the 1280×720 view (CSS pixels), for close-ups at the capture's pixel ratio. */
async function shot(page, name, title, clip = undefined) {
  await settle(page);
  const file = path.join(outDir, `${name}.png`);
  await page.screenshot({ path: file, clip });
  captures.push({ name, title, file });
  console.log(`captured ${name}`);
}

const stage = (page, fn, ...args) => page.evaluate(([f, a]) => window.__kzs.stage[f](...a), [fn, args]);

async function castAtNearest(page) {
  return page.evaluate(() => {
    const s = window.__kzs.stage;
    const st = window.__kzs.state();
    let best = null; let bd = Infinity;
    for (const e of s.enemies()) { const d = Math.hypot(e.x - st.px, e.y - st.py); if (d < bd) { bd = d; best = e; } }
    s.script({ castHeld: true, ...(best ? { aimDx: best.x - st.px, aimDy: best.y - st.py } : { aimDx: 0, aimDy: 6 }) });
  });
}

async function begin(browser, hero = 'char.kaizz') {
  const page = await openGame(browser);
  await stage(page, 'start', hero);
  await stage(page, 'freeze', true);
  await stage(page, 'setGod', true);
  const biome = (await page.evaluate(() => window.__kzs.state())).biome;
  if (biome && biome !== BIOME) throw new Error(`run started in ${biome}, expected ${BIOME}`);
  return page;
}

/**
 * The Prison Heart is boss-only: the antechamber, the throne arena, then the Hollow Sovereign through its rules
 * (the Crown guarded and open, the throne and its reel, the hand closing the arena).
 */
async function heartScenes(browser) {
  let page = await begin(browser);
  await stage(page, 'teleport', 'start', { quiet: true });
  await stage(page, 'hud', false);
  await stage(page, 'seconds', 0.6);
  await shot(page, '01-environment', 'Antechamber (healing thread, spool ring)');
  await page.close();

  const fight = async (phase, name, title, setup, after = 0.7) => {
    page = await begin(browser);
    await stage(page, 'boss', phase);
    await stage(page, 'seconds', phase === 1 ? 1.2 : 2.0);
    await setup(page);
    await castAtNearest(page);
    await stage(page, 'seconds', after);
    await shot(page, name, title);
    await page.close();
  };
  await fight(1, '21-boss-phase1', 'Phase 1: the Mantle guards the Crown (immune ripple)', async () => {});
  await fight(1, '22-mantle-open', 'Phase 1: the Mantle falls open, the Crown core exposed', async (p) => { await stage(p, 'sovereign', 'open'); });
  await fight(2, '23-boss-phase2', 'Phase 2: the throne of threads lowered', async () => {});
  await fight(2, '24-reel', 'Phase 2: the reel steering spells into the throne', async (p) => { await stage(p, 'sovereign', 'reel'); await stage(p, 'seconds', 0.4); });
  await fight(3, '25-hand-warning', 'Phase 3: the hand closing (next ring warned)', async (p) => { await stage(p, 'sovereign', 'warn'); }, 0.2);
  await fight(3, '26-hand-closed', 'Phase 3: five rings closed, 12×12 center', async (p) => { await stage(p, 'sovereign', 'close', 5); });
}

/**
 * The Void rift (C7c): the seamed wall, the tear, then Your Echo through its rules (its copies of the Loom, the dash
 * and its afterimage, the hesitation with the core open, the last phase) and drawn from a second hero.
 */
async function riftScenes(browser) {
  let page = await begin(browser);
  await stage(page, 'echo', 'wall');
  await stage(page, 'hud', false);
  await stage(page, 'seconds', 0.6);
  await shot(page, '40-rift-wall', 'The rift wall, closed (violet seam)');
  await stage(page, 'echo', 'open');
  await stage(page, 'seconds', 0.15);
  await shot(page, '41-rift-tear', 'The rift tears open (violet burst)');
  await page.close();

  const fight = async (hero, phase, name, title, setup, after = 0.7) => {
    page = await begin(browser, hero);
    await stage(page, 'echo', 'enter', phase);
    await stage(page, 'seconds', phase === 1 ? 1.2 : 2.0);
    await castAtNearest(page);
    await stage(page, 'seconds', after);
    await setup(page);
    await shot(page, name, title);
    await page.close();
  };
  await fight('char.kaizz', 1, '42-echo-phase1', 'Your Echo, phase 1: copies of your Loom', async () => {});
  await fight('char.kaizz', 1, '43-echo-dash', 'Its dash and afterimage', async (p) => { await stage(p, 'script', null); await stage(p, 'echo', 'dash'); await stage(p, 'step', 6); });
  await fight('char.kaizz', 2, '44-echo-hesitate', 'Phase 2: the hesitation, core open (1.6× damage)', async (p) => { await stage(p, 'script', null); await stage(p, 'echo', 'hesitate'); });
  await fight('char.kaizz', 3, '45-echo-phase3', 'Phase 3: both Looms, copying your dashes', async () => {});
  await fight('char.vessa', 1, '46-echo-vessa', 'Drawn from the hero: Vessa\'s Echo', async () => {});
}

/**
 * The Forest's C8 rules: the Lantern Stag mid-Mend (pale-green support ring over a wounded pack), then Thornveil's
 * Rootwall (telegraph, then standing), its cage open on the heart while it casts, and the phase-3 thorn trail.
 */
async function forestScenes(browser) {
  let page = await begin(browser);
  const rooms = await stage(page, 'rooms');
  const combat = rooms.find((r) => r.type === 'combat');
  await stage(page, 'teleport', combat.index, { quiet: true });
  await stage(page, 'forest', 'mend');
  await shot(page, '11-mend', 'Lantern Stag mid-Mend: pale-green support ring, wounded thornlings');
  await page.close();

  const boss = async (phase, action, name, title) => {
    page = await begin(browser);
    await stage(page, 'boss', phase);
    await stage(page, 'seconds', 1.2);
    await stage(page, 'forest', action);
    await shot(page, name, title);
    await page.close();
  };
  await boss(1, 'wallWarn', '24-rootwall-warn', 'Rootwall telegraph: one line, a 3-tile gap');
  await boss(1, 'wall', '25-rootwall', 'Rootwall standing (gnarled roots, 7 s)');
  await boss(2, 'cage', '26-cage-open', 'Cage open on the heart while it casts (the brood is called)');
  await boss(3, 'trail', '27-thorn-trail', 'Phase 3: uprooted, a trail of thorn patches');
}

/**
 * The Weavers' Hearth (spec HUB_AND_PROGRESSION H3b): each station framed from its prompt tile with the HUD off, the
 * NPCs caught mid-idle (Garrow's hammer up, Sel's jars swinging), the arrival at Low, and the forge prompt with the HUD.
 */
async function hearthScenes(browser) {
  const page = await openGame(browser);
  await stage(page, 'quality', 'high');
  await stage(page, 'heroReady', 'char.kaizz');
  await stage(page, 'hearth', 'char.kaizz');
  await stage(page, 'freeze', true);
  await stage(page, 'hud', false);
  await stage(page, 'seconds', 1.0);
  await shot(page, '01-arrival', 'Arrival: plaza and hearth fire (High)');
  const tour = [
    ['station.forge', '02-forge', 'Forge: Garrow Vane at the anvil, cabin', 1.45],
    ['station.peddler', '03-stall', 'Stall: Sel Marrow, lantern and jars', 1.1],
    ['station.star_table', '04-star-table', 'The Star Table', 0.5],
    ['station.hall', '05-hall', 'The Hall of Weavers (arch, banner, sigil)', 0.5],
    ['station.seam.forgotten_forest', '06-seam-forest', 'Seam to the Forest (lens veil, posts)', 0.5],
    ['station.seam.arcane_ruins', '07-seam-arc', 'The arc of seams', 0.5],
    ['station.seam.traversal', '08-seam-traversal', 'Seam of the Traversal', 0.5],
  ];
  // Close-ups: the player stands at the view's center; each crop is centered between the player and the NPC.
  const closeForge = { x: 450, y: 250, width: 400, height: 225 };
  const closeStall = { x: 500, y: 218, width: 400, height: 225 };
  for (const [id, name, title, wait] of tour) {
    await stage(page, 'station', id);
    await stage(page, 'seconds', wait);
    await shot(page, name, title);
    if (id === 'station.forge') await shot(page, `${name}-close`, 'Close-up: Garrow Vane, hammer raised (crop of the same frame)', closeForge);
    if (id === 'station.peddler') await shot(page, `${name}-close`, 'Close-up: Sel Marrow at the stall (crop of the same frame)', closeStall);
  }
  await stage(page, 'station', 'station.forge');
  await stage(page, 'hud', true);
  await stage(page, 'freeze', false);
  await page.waitForTimeout(600);
  await stage(page, 'freeze', true);
  await shot(page, '09-forge-prompt', 'Forge prompt, HUD on (no combat widget)');
  await stage(page, 'hud', false);
  await stage(page, 'quality', 'low');
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
  await stage(page, 'quality', 'low');
  await stage(page, 'heroReady', 'char.kaizz');
  await stage(page, 'hearth', 'char.kaizz');
  await stage(page, 'freeze', true);
  await stage(page, 'hud', false);
  await stage(page, 'seconds', 1.0);
  await shot(page, '10-arrival-low', 'Arrival (Low preset)');
  await page.close();
}

async function scenes(browser) {
  if (HEARTH) return hearthScenes(browser);
  if (RIFT) return riftScenes(browser);
  if (BIOME === 'biome.prison_heart') return heartScenes(browser);
  const cast = CAST[BIOME] ?? [];

  // Environment kit: a cleared combat room, HUD off.
  let page = await begin(browser);
  await stage(page, 'teleport', 'combat', { quiet: true });
  await stage(page, 'hud', false);
  await stage(page, 'seconds', 0.6);
  await shot(page, '01-environment', 'Environment kit (combat room, cleared)');
  await page.close();

  // Lineup, held in place.
  page = await begin(browser);
  await stage(page, 'teleport', 'combat', { quiet: true });
  await stage(page, 'hud', false);
  // Centered row: 3 m apart, 2.4 m when the cast is long (the Forest's eight).
  const gap = cast.length > 7 ? 2.4 : 3;
  for (let i = 0; i < cast.length; i++) await stage(page, 'spawn', cast[i], -((cast.length - 1) * gap) / 2 + i * gap, 4, false);
  await stage(page, 'seconds', 1.3);
  await stage(page, 'holdEnemies');
  await shot(page, '02-lineup', `Enemy lineup: ${cast.map((c) => c.replace('enemy.', '')).join(', ')}`);
  await page.close();

  // A live fight with the HUD: attacks, telegraphs, beams and ring waves.
  page = await begin(browser);
  const rooms = await stage(page, 'rooms');
  const combat = rooms.find((r) => r.type === 'combat');
  await stage(page, 'teleport', combat.index, { dx: 0, dy: -Math.floor(combat.h / 2) + 4 });
  for (let i = 0; i < cast.length; i++) await stage(page, 'spawn', cast[i], -4 + i * 2, 5, false);
  await stage(page, 'seconds', 1.6);
  for (let k = 0; k < 4; k++) {
    await castAtNearest(page);
    await stage(page, 'seconds', 0.8);
    await shot(page, `10-fight-${k}`, `Live fight, HUD on (t+${(k * 0.8).toFixed(1)} s)`);
  }
  await page.close();

  // The floor boss in each phase.
  for (const phase of [1, 2, 3]) {
    page = await begin(browser);
    await stage(page, 'boss', phase);
    await stage(page, 'seconds', phase === 1 ? 1.2 : 2.4);
    await castAtNearest(page);
    await stage(page, 'seconds', 0.7);
    await shot(page, `2${phase}-boss-phase${phase}`, `Boss, phase ${phase}`);
    await page.close();
  }

  if (BIOME === 'biome.forgotten_forest') await forestScenes(browser);

  // The secret boss, if the biome has one: walk into the secret room so it seals and spawns.
  page = await begin(browser);
  const secret = (await stage(page, 'rooms')).find((r) => r.type === 'secret');
  if (secret) {
    await stage(page, 'teleport', secret.index, { dy: 4 });
    await stage(page, 'seconds', 2.6);
    await castAtNearest(page);
    await stage(page, 'seconds', 1.2);
    await shot(page, '30-secret-boss', 'Secret boss room');
  } else console.log('no secret room on this seed');
  await page.close();
}

function sheetHtml(title, cells, cols) {
  const items = cells.map((c) => `<figure><img src="${pathToFileURL(c.file).href}" style="filter:${c.filter ?? 'none'}"><figcaption>${c.caption}</figcaption></figure>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    body{margin:0;padding:24px;background:#101216;color:#e8e6e1;font:14px/1.35 system-ui,sans-serif}
    h1{font-size:20px;margin:0 0 16px;font-weight:600}
    .grid{display:grid;grid-template-columns:repeat(${cols},1fr);gap:14px}
    figure{margin:0;background:#1a1d23;border-radius:6px;overflow:hidden}
    img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover}
    figcaption{padding:6px 10px;font-size:12px;color:#c9c6bf}
  </style></head><body><h1>${title}</h1><div class="grid">${items}</div></body></html>`;
}

async function renderSheet(browser, name, title, cells, cols) {
  const html = path.join(outDir, `${name}.html`);
  writeFileSync(html, sheetHtml(title, cells, cols));
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
  await page.goto(pathToFileURL(html).href, { waitUntil: 'load' });
  const out = path.join(sheetDir, `${name}.jpg`);
  await page.screenshot({ path: out, fullPage: true, type: 'jpeg', quality: 82 });
  await page.close();
  console.log(`sheet ${path.relative(root, out)}`);
}

(async () => {
  if (!(await waitForServer(BASE))) {
    console.error('vite preview did not start (did you run npm run build?)\n' + serverErr);
    process.exit(1);
  }
  const browser = await chromium.launch({ args: gl });
  try {
    await scenes(browser);
    const cap = (c) => `${c.name} — ${c.title}`;
    await renderSheet(browser, 'sheet-color', `KAIZZESCAPE — ${BIOME} — color`, captures.map((c) => ({ file: c.file, caption: cap(c) })), 3);
    await renderSheet(browser, 'sheet-grayscale', `KAIZZESCAPE — ${BIOME} — grayscale (value structure)`, captures.map((c) => ({ file: c.file, caption: cap(c), filter: 'grayscale(1)' })), 3);
  } finally {
    await browser.close();
    cleanup();
  }
  if (errors.length) {
    console.error(`console errors during capture (${errors.length}):\n${errors.slice(0, 5).join('\n---\n')}`);
    process.exit(1);
  }
  console.log(`${captures.length} captures, no console errors`);
})();
