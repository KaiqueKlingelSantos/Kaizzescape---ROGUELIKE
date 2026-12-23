// KAIZZESCAPE visual capture: fixed scenes for the art audit and before/after comparisons.
// Usage: npm run build && node e2e/capture.mjs [--label baseline] [--only name1,name2] [--quality low|medium|high|ultra]
// Drives the production bundle with ?debug=1 through window.__kzs.stage (src/dev/stage.ts): same seed,
// same fixed steps and same scripted input every time, so the composition of each scene is reproducible.
// Cosmetic particle jitter (spawn spread, sparks) is not seeded and can differ slightly between runs.
// Output: e2e/artifacts/capture/<label>/*.png plus contact sheets (color, grayscale, color-vision
// deficiency simulation) written as JPEG to docs/visual/<label>/.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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
const LABEL = arg('label', 'baseline');
const ONLY = arg('only', '') ? new Set(arg('only', '').split(',')) : null;
/** `--only` takes scene names or their beginnings (`3x` is every element). Groups without a wanted scene are skipped. */
const wanted = (name) => !ONLY || [...ONLY].some((o) => name.startsWith(o));
const wants = (...groups) => !ONLY || [...ONLY].some((o) => groups.some((g) => o.startsWith(g) || g.startsWith(o)));
const QUALITY = arg('quality', '');
// The results screen comes about 16 frames after the run ends. Under SwiftShader a High or Ultra frame takes about
// a second, so the wait is generous (KZS-045); the frame count, not wall time, is what the game controls.
const RESULTS_TIMEOUT_MS = 60000;
/** `--sheets-only`: rebuild the contact sheets from the PNGs and captures.json already in the label folder. */
const SHEETS_ONLY = process.argv.includes('--sheets-only');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'e2e', 'artifacts', 'capture', LABEL);
const sheetDir = path.join(root, 'docs', 'visual', LABEL);
mkdirSync(outDir, { recursive: true });
mkdirSync(sheetDir, { recursive: true });
// `--port`, `--dpr 1` and `--no-sheets` let independent parts of a review run side by side.
const PORT = Number(arg('port', '4181'));
const DPR = Number(arg('dpr', '2'));
const BASE = `http://localhost:${PORT}/`;
const SEED = 8919;
const VIEW = { width: 1280, height: 720 };

async function waitForServer(url, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { const r = await fetch(url); if (r.ok) return true; } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

const server = SHEETS_ONLY ? null : spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: root, stdio: ['ignore', 'ignore', 'pipe'] });
let serverErr = '';
server?.stderr.on('data', (d) => { serverErr += d; });
const cleanup = () => { try { server?.kill(); } catch { /* already gone */ } };
process.on('exit', cleanup);

const gl = process.env.E2E_GPU ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const captures = [];
const errors = [];

async function openGame(browser, query = '') {
  const page = await browser.newPage({ viewport: VIEW, deviceScaleFactor: DPR });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(`${e.message}\n${e.stack ?? ''}`));
  await page.goto(`${BASE}?debug=1&seed=${SEED}${query}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
  if (QUALITY) await page.evaluate((q) => window.__kzs.stage.quality(q), QUALITY);
  return page;
}

/** Waits for two real animation frames so the frozen scene is rendered before the screenshot. */
async function settle(page, ms = 0) {
  if (ms) await page.waitForTimeout(ms);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function shot(page, name, title, group) {
  if (!wanted(name)) return;
  await settle(page);
  const file = path.join(outDir, `${name}.png`);
  await page.screenshot({ path: file });
  captures.push({ name, title, group, file });
  console.log(`captured ${name}`);
}

const stage = (page, fn, ...args) => page.evaluate(([f, a]) => {
  const s = window.__kzs.stage;
  return s[f](...a);
}, [fn, args]);

/** Aims the scripted cast at the nearest enemy (relative offset) and holds cast. */
async function castAtNearest(page, extra = {}) {
  return page.evaluate((ex) => {
    const s = window.__kzs.stage;
    const st = window.__kzs.state();
    const list = s.enemies();
    let best = null; let bd = Infinity;
    for (const e of list) { const d = Math.hypot(e.x - st.px, e.y - st.py); if (d < bd) { bd = d; best = e; } }
    const aim = best ? { aimDx: best.x - st.px, aimDy: best.y - st.py } : { aimDx: 0, aimDy: 6 };
    s.script({ castHeld: true, ...aim, ...ex });
    return best?.def ?? null;
  }, extra);
}

const ELEMENTS = ['fire', 'ice', 'lightning', 'poison', 'arcane', 'shadow', 'light', 'nature', 'blood', 'gravity'];
const ENEMIES = ['enemy.thornling', 'enemy.sporecaster', 'enemy.duskstalker', 'enemy.barkhide', 'enemy.shaman', 'enemy.gloomwing', 'enemy.bramblebomb'];

async function scenes(browser) {
  let page;
  // ---------------------------------------------------------------- menus
  if (wants('01', '02', '03', '04')) {
    page = await openGame(browser);
    await page.waitForTimeout(2500);
    await shot(page, '01-menu', 'Main menu (live 3D backdrop)', 'ui');
    // Play lands in the Hearth; the Hall of Weavers there opens the hero select (spec HUB_AND_PROGRESSION D9, D14).
    const inHearth = () => page.waitForFunction(() => { const s = window.__kzs.state(); return s.state === 'run' && s.hub === true && s.screens === 0; }, null, { timeout: 60000 });
    await page.click('#btn-new-run');
    await inHearth();
    await stage(page, 'station', 'station.hall');
    await page.waitForTimeout(400);
    await page.keyboard.press('KeyE');
    await page.waitForSelector('.char-card');
    await page.waitForTimeout(900);
    await shot(page, '02-character-select', 'Character select', 'ui');
    await page.keyboard.press('Escape');
    await inHearth();
    await page.evaluate(() => window.__kzs.toMenu());
    await page.waitForSelector('#btn-new-run');
    await page.waitForTimeout(700);
    const menuItems = page.locator('.menu-item');
    {
      await menuItems.nth(1).click();
      await page.waitForTimeout(900);
      await shot(page, '03-sanctum', 'Sanctum (meta progression)', 'ui');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(700);
    }
    {
      await menuItems.nth(3).click();
      await page.waitForTimeout(900);
      await shot(page, '04-settings', 'Settings', 'ui');
    }
    await page.close();
  }

  // ---------------------------------------------------------------- combat with HUD
  if (wants('10', '11', '12')) {
    page = await openGame(browser);
    await stage(page, 'start');
    await stage(page, 'freeze', true);
    await stage(page, 'setGod', true);
    const rooms = await stage(page, 'rooms');
    const combat = rooms.find((r) => r.type === 'combat');
    await stage(page, 'teleport', combat.index, { dx: 0, dy: -Math.floor(combat.h / 2) + 4 });
    await stage(page, 'seconds', 1.6);
    await castAtNearest(page);
    await stage(page, 'seconds', 0.9);
    await shot(page, '10-combat-hud', 'First combat room, HUD on, casting', 'combat');
    await stage(page, 'setPlayerHp', 0.2);
    await stage(page, 'seconds', 0.5);
    await shot(page, '11-low-hp', 'Low health state (20%)', 'combat');
    await stage(page, 'setPlayerHp', 1);
    // Explore view: same room after a few seconds of fighting.
    for (let i = 0; i < 6; i++) { await castAtNearest(page); await stage(page, 'seconds', 0.5); }
    await stage(page, 'hud', false);
    await shot(page, '12-combat-nohud', 'Same fight without HUD (pure scene readability)', 'combat');
    await page.close();
  }

  // ---------------------------------------------------------------- enemy lineup
  if (wants('20', '21')) {
    page = await openGame(browser);
    await stage(page, 'start');
    await stage(page, 'freeze', true);
    await stage(page, 'setGod', true);
    await stage(page, 'teleport', 'combat', { quiet: true });
    await stage(page, 'hud', false);
    for (let i = 0; i < ENEMIES.length; i++) await stage(page, 'spawn', ENEMIES[i], -9 + i * 3, 4.5, false);
    await stage(page, 'seconds', 1.3);
    await stage(page, 'holdEnemies');
    await shot(page, '20-enemy-lineup', 'Enemy lineup: thornling, sporecaster, duskstalker, barkhide, shaman, gloomwing, bramblebomb', 'enemies');
    await stage(page, 'spawn', 'enemy.thornling', -3, -3.5, true);
    await stage(page, 'spawn', 'enemy.barkhide', 3, -3.5, true);
    await stage(page, 'seconds', 1.3);
    await stage(page, 'holdEnemies');
    await shot(page, '21-elites', 'Elite variants (front row) vs regular (back row)', 'enemies');
    await page.close();
  }

  // ---------------------------------------------------------------- procedural animation poses (art bible §9)
  if (wants('22', '23', '24', '25', '26')) {
    // The camera follows the player, so the player sits near the screen center; the enemy is spawned close
    // by so the pose sheet's center crop holds both.
    page = await openGame(browser);
    await stage(page, 'start');
    await stage(page, 'freeze', true);
    await stage(page, 'setGod', true);
    await stage(page, 'teleport', 'combat', { quiet: true });
    await stage(page, 'hud', false);
    await stage(page, 'script', { castHeld: false });
    await stage(page, 'seconds', 1);
    await shot(page, '22-pose-rest', 'Pose: player at rest (breathing only)', 'poses');
    await stage(page, 'script', { castHeld: true, aimDx: 0, aimDy: 6 });
    await stage(page, 'step', 3);
    await shot(page, '23-pose-cast', 'Pose: cast, 3 steps after the press (hands raised, recoil)', 'poses');
    await stage(page, 'script', { castHeld: false });
    await stage(page, 'seconds', 0.5);
    await stage(page, 'script', { moveX: 1, moveY: 0 });
    await stage(page, 'step', 14);
    await shot(page, '24-pose-lean', 'Pose: running lean, 14 steps after starting to move', 'poses');
    await stage(page, 'script', { castHeld: false });
    await stage(page, 'seconds', 0.6);
    await stage(page, 'spawn', 'enemy.thornling', 2.2, 1.6, false);
    const reached = (state) => page.evaluate((want) => {
      const s = window.__kzs.stage;
      for (let i = 0; i < 300; i++) {
        if (s.enemies().some((e) => e.state === want)) return true;
        s.step(1);
      }
      return false;
    }, state);
    if (await reached('windup')) {
      await stage(page, 'step', 8);
      await shot(page, '25-pose-windup', 'Pose: thornling attack windup (anticipation crouch)', 'poses');
    }
    if (await reached('active')) await shot(page, '26-pose-strike', 'Pose: thornling strike (stretch)', 'poses');
    await page.close();
  }

  // ---------------------------------------------------------------- one cast per element
  if (wants('3x')) {
    page = await openGame(browser);
    await stage(page, 'start');
    await stage(page, 'freeze', true);
    await stage(page, 'setGod', true);
    await stage(page, 'teleport', 'combat', { quiet: true });
    await stage(page, 'hud', false);
    for (const el of ELEMENTS) {
      if (!wanted(`3x-${el}`)) continue;
      await stage(page, 'loom', [`sigil.element.${el}`, 'sigil.spark_bolt', `sigil.element.${el}`, 'sigil.rune_burst']);
      const target = await stage(page, 'spawn', 'enemy.barkhide', 0, 6, false);
      await stage(page, 'seconds', 1.2);
      await stage(page, 'holdEnemies');
      await page.evaluate(() => window.__kzs.stage.script({ castHeld: true, aimDx: 0, aimDy: 6 }));
      await stage(page, 'seconds', 1.1);
      await shot(page, `3x-${el}`, `Element: ${el} (spark bolt + rune burst on a barkhide)`, 'elements');
      await stage(page, 'script', null);
      // Clear the target before the next element: kill it through the regular path.
      await page.evaluate((id) => { const s = window.__kzs.stage; const w = s.bound; const a = w?.actorById(id); if (a) w.killActor(a); }, target);
      await stage(page, 'seconds', 1.5);
    }
    await page.close();
  }

  // ---------------------------------------------------------------- reactions
  if (wants('40', '41', '42')) {
    page = await openGame(browser);
    await stage(page, 'start');
    await stage(page, 'freeze', true);
    await stage(page, 'setGod', true);
    await stage(page, 'teleport', 'combat', { quiet: true });
    await stage(page, 'hud', false);
    const reactionLooms = [
      ['40-reaction-steam', 'Reaction: Steam Burst (fire then ice)', ['sigil.element.fire', 'sigil.spark_bolt', 'sigil.element.ice', 'sigil.spark_bolt']],
      ['41-reaction-toxic', 'Reaction: Toxic Blaze (poison then fire)', ['sigil.element.poison', 'sigil.spark_bolt', 'sigil.element.fire', 'sigil.rune_burst']],
      ['42-reaction-arcane', 'Reaction: Arcane Detonation (arcane then lightning)', ['sigil.element.arcane', 'sigil.spark_bolt', 'sigil.element.lightning', 'sigil.arc_chain']],
    ];
    for (const [name, title, loom] of reactionLooms) {
      if (!wanted(name)) continue;
      await stage(page, 'loom', loom);
      for (let i = -1; i <= 1; i++) await stage(page, 'spawn', 'enemy.barkhide', i * 2.5, 6, false);
      await stage(page, 'seconds', 1.2);
      await stage(page, 'holdEnemies');
      await stage(page, 'resetCounters');
      await page.evaluate(() => window.__kzs.stage.script({ castHeld: true, aimDx: 0, aimDy: 6 }));
      // Step until the first reaction fires (max 6 s), then a few frames so the burst is visible.
      let fired = false;
      for (let i = 0; i < 60 && !fired; i++) {
        await stage(page, 'step', 6);
        fired = (await stage(page, 'counters')).reactions.length > 0;
      }
      await stage(page, 'step', 4);
      const c = await stage(page, 'counters');
      await shot(page, name, `${title}${fired ? '' : ' — NO REACTION FIRED'} [${c.reactions.join(', ')}]`, 'reactions');
      await stage(page, 'script', null);
      await page.evaluate(() => { const s = window.__kzs.stage; const w = s.bound; for (const a of w.actors) if (a.alive && a !== w.player) w.killActor(a); });
      await stage(page, 'seconds', 1.5);
    }
    await page.close();
  }

  // ---------------------------------------------------------------- chaos (readability worst case)
  if (wants('50')) {
    page = await openGame(browser);
    await stage(page, 'start');
    await stage(page, 'freeze', true);
    await stage(page, 'setGod', true);
    await stage(page, 'teleport', 'combat', { quiet: true });
    await stage(page, 'loom', ['sigil.twin_cast', 'sigil.multishot', 'sigil.element.fire', 'sigil.spark_bolt', 'sigil.element.lightning', 'sigil.orbit_shards']);
    const chaos = ['enemy.thornling', 'enemy.thornling', 'enemy.sporecaster', 'enemy.shaman', 'enemy.gloomwing', 'enemy.duskstalker', 'enemy.barkhide', 'enemy.bramblebomb', 'enemy.thornling', 'enemy.sporecaster'];
    for (let i = 0; i < chaos.length; i++) {
      const ang = (i / chaos.length) * Math.PI * 2;
      await stage(page, 'spawn', chaos[i], Math.cos(ang) * 7, Math.sin(ang) * 6, false);
    }
    await stage(page, 'seconds', 1.4);
    for (let i = 0; i < 5; i++) { await castAtNearest(page); await stage(page, 'seconds', 0.45); }
    await shot(page, '50-chaos', 'Worst case: 10 enemies + twin cast multishot fire bolt / lightning orbit shards, HUD on', 'combat');
    await page.close();
  }

  // ---------------------------------------------------------------- boss phases
  if (wants('61', '62', '63')) {
    page = await openGame(browser);
    await stage(page, 'start');
    await stage(page, 'freeze', true);
    await stage(page, 'setGod', true);
    await stage(page, 'loom', ['sigil.element.fire', 'sigil.spark_bolt', 'sigil.element.ice', 'sigil.heavy_orb']);
    for (const phase of [1, 2, 3]) {
      await stage(page, 'boss', phase);
      await castAtNearest(page);
      await stage(page, 'seconds', phase === 1 ? 2.2 : 1.6);
      await shot(page, `6${phase}-boss-phase${phase}`, `Boss phase ${phase}`, 'boss');
      await stage(page, 'script', null);
    }
    await page.close();
  }

  // ---------------------------------------------------------------- feedback tiers (Phase 6, art bible §8.2)
  if (wants('80', '81', '82', '83', '84', '85')) {
    const feelPage = async () => {
      const pg = await openGame(browser);
      await stage(pg, 'start');
      await stage(pg, 'freeze', true);
      await stage(pg, 'setGod', true);
      return pg;
    };
    page = await feelPage();
    await stage(page, 'teleport', 'combat', { quiet: true });
    await stage(page, 'feel', 'kill');
    await shot(page, '80-feel-kill', 'Kill: death pop along the blow, sparks and soul motes (4 steps in)', 'feel');
    await stage(page, 'seconds', 1.2);
    await stage(page, 'feel', 'eliteKill');
    await shot(page, '81-feel-elite-kill', 'Elite kill: bigger pop, ground ring, camera kick (4 steps in)', 'feel');
    await stage(page, 'seconds', 1.2);
    await stage(page, 'feel', 'rewards');
    await shot(page, '82-feel-rewards', 'Reward pillars by rarity, left to right: common, uncommon, rare, epic, legendary', 'feel');
    await page.close();
    page = await feelPage();
    await stage(page, 'feel', 'cleared');
    await shot(page, '83-feel-cleared', 'Room cleared: relief motes and door puffs (0.35 s after the clear)', 'feel');
    await page.close();
    page = await feelPage();
    await stage(page, 'feel', 'intro');
    await shot(page, '84-feel-boss-intro', 'Boss intro card, 0.6 s in (the camera eases toward the boss room)', 'feel');
    await page.close();
    page = await feelPage();
    await stage(page, 'feel', 'phase');
    await shot(page, '85-feel-boss-phase', 'Boss phase card (phase II, 0.5 s in)', 'feel');
    await page.close();
  }

  // ---------------------------------------------------------------- run screens
  if (wants('70', '71', '72', '73', '74')) {
    // A one-floor run (debug floors=1): the boss portal then wins the run (since C1 a normal run has six floors).
    page = await openGame(browser, '&floors=1');
    await stage(page, 'start');
    await stage(page, 'freeze', true);
    await stage(page, 'loom', ['sigil.twin_cast', 'sigil.element.fire', 'sigil.spark_bolt', 'sigil.homing', 'sigil.element.ice', 'sigil.prism_lance']);
    await stage(page, 'teleport', 'combat', { quiet: true });
    await stage(page, 'open', 'loom');
    await page.waitForTimeout(900);
    await shot(page, '70-loom', 'Loom (spell crafting)', 'ui');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(700);
    await stage(page, 'open', 'map');
    await page.waitForTimeout(900);
    await shot(page, '71-map', 'Floor map', 'ui');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(700);
    await stage(page, 'open', 'pause');
    await page.waitForTimeout(900);
    await shot(page, '72-pause', 'Pause', 'ui');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(700);
    await stage(page, 'freeze', false);
    await stage(page, 'finish', true);
    await page.waitForFunction(() => window.__kzs.state().state === 'results', null, { timeout: RESULTS_TIMEOUT_MS });
    await page.waitForTimeout(2600);
    await shot(page, '73-victory', 'Victory screen', 'ui');
    await page.close();

    page = await openGame(browser);
    await stage(page, 'start');
    await stage(page, 'teleport', 'combat', { quiet: true });
    await stage(page, 'finish', false);
    await page.waitForFunction(() => window.__kzs.state().state === 'results', null, { timeout: RESULTS_TIMEOUT_MS });
    await page.waitForTimeout(2600);
    await shot(page, '74-defeat', 'Defeat screen', 'ui');
    await page.close();
  }
}

// ---------------------------------------------------------------- contact sheets
// Color-vision deficiency simulation: Machado, Oliveira & Fernandes (2009), severity 1.0, applied in
// linear RGB (SVG filters interpolate in linearRGB by default).
const CVD = {
  deuteranopia: '0.367322 0.860646 -0.227968 0 0  0.280085 0.672501 0.047413 0 0  -0.011820 0.042940 0.968881 0 0  0 0 0 1 0',
  protanopia: '0.152286 1.052583 -0.204868 0 0  0.114503 0.786281 0.099216 0 0  -0.003882 -0.048116 1.051998 0 0  0 0 0 1 0',
  tritanopia: '1.255528 -0.076749 -0.178779 0 0  -0.078411 0.930809 0.147602 0 0  0.004733 0.691367 0.303900 0 0  0 0 0 1 0',
};

function sheetHtml(title, cells, cols) {
  const svg = `<svg width="0" height="0" style="position:absolute">${Object.entries(CVD).map(([k, m]) => `<filter id="${k}"><feColorMatrix type="matrix" values="${m}"/></filter>`).join('')}</svg>`;
  const items = cells.map((c) => `<figure><img src="${pathToFileURL(c.file).href}" style="filter:${c.filter ?? 'none'}"><figcaption>${c.caption}</figcaption></figure>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    body{margin:0;padding:24px;background:#101216;color:#e8e6e1;font:14px/1.35 system-ui,sans-serif}
    h1{font-size:20px;margin:0 0 16px;font-weight:600}
    .grid{display:grid;grid-template-columns:repeat(${cols},1fr);gap:14px}
    figure{margin:0;background:#1a1d23;border-radius:6px;overflow:hidden}
    img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover}
    figcaption{padding:6px 10px;font-size:12px;color:#c9c6bf}
  </style></head><body>${svg}<h1>${title}</h1><div class="grid">${items}</div></body></html>`;
}

async function renderSheet(browser, name, title, cells, cols) {
  if (!cells.length) return null;
  const html = path.join(outDir, `${name}.html`);
  writeFileSync(html, sheetHtml(title, cells, cols));
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
  await page.goto(pathToFileURL(html).href, { waitUntil: 'load' });
  const out = path.join(sheetDir, `${name}.jpg`);
  await page.screenshot({ path: out, fullPage: true, type: 'jpeg', quality: 82 });
  await page.close();
  console.log(`sheet ${path.relative(root, out)}`);
  return out;
}

async function sheets(browser) {
  const cap = (c) => `${c.name} — ${c.title}`;
  await renderSheet(browser, 'sheet-color', `KAIZZESCAPE — ${LABEL} — all captures`, captures.map((c) => ({ file: c.file, caption: cap(c) })), 3);
  await renderSheet(browser, 'sheet-grayscale', `KAIZZESCAPE — ${LABEL} — grayscale (value structure)`, captures.filter((c) => c.group !== 'ui').map((c) => ({ file: c.file, caption: cap(c), filter: 'grayscale(1)' })), 3);
  const cvdPick = captures.filter((c) => ['10-combat-hud', '20-enemy-lineup', '50-chaos', '62-boss-phase2', '63-boss-phase3', '40-reaction-steam', '81-feel-elite-kill', '82-feel-rewards'].includes(c.name));
  const cells = [];
  for (const c of cvdPick) {
    cells.push({ file: c.file, caption: `${c.name} — normal` });
    for (const k of Object.keys(CVD)) cells.push({ file: c.file, caption: `${c.name} — ${k}`, filter: `url(#${k})` });
  }
  await renderSheet(browser, 'sheet-cvd', `KAIZZESCAPE — ${LABEL} — color-vision deficiency simulation (Machado 2009)`, cells, 4);
  // Pose sheet: crops around the player (the follow camera's look-ahead puts it slightly right of and
  // above the center) at 2.5× so small procedural poses are visible.
  const POSE_FOCUS = { dx: 22, dy: -22 };
  const poses = captures.filter((c) => c.group === 'poses');
  if (poses.length) {
    const html = path.join(outDir, 'sheet-poses.html');
    const crop = (c) => `<figure><div style="width:400px;height:400px;background:url('${pathToFileURL(c.file).href}') no-repeat;background-size:${VIEW.width * 2.5}px ${VIEW.height * 2.5}px;background-position:${200 - (VIEW.width / 2 + POSE_FOCUS.dx) * 2.5}px ${200 - (VIEW.height / 2 + POSE_FOCUS.dy) * 2.5}px"></div><figcaption>${c.name} — ${c.title}</figcaption></figure>`;
    const gray = (c) => crop(c).replace('no-repeat;', 'no-repeat;filter:grayscale(1);');
    writeFileSync(html, `<!doctype html><html><head><meta charset="utf-8"><style>
      body{margin:0;padding:24px;background:#101216;color:#e8e6e1;font:14px/1.35 system-ui,sans-serif;width:max-content}
      h1{font-size:20px;margin:0 0 16px;font-weight:600}.row{display:flex;gap:14px;margin-bottom:14px}
      figure{margin:0;background:#1a1d23;border-radius:6px;overflow:hidden;width:400px}
      figcaption{padding:6px 10px;font-size:12px;color:#c9c6bf}
    </style></head><body><h1>KAIZZESCAPE — ${LABEL} — procedural animation poses (center crop 2.5×, color and grayscale)</h1>
      <div class="row">${poses.map(crop).join('')}</div><div class="row">${poses.map(gray).join('')}</div></body></html>`);
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
    await page.goto(pathToFileURL(html).href, { waitUntil: 'load' });
    const out = path.join(sheetDir, 'sheet-poses.jpg');
    await page.screenshot({ path: out, fullPage: true, type: 'jpeg', quality: 85 });
    await page.close();
    console.log(`sheet ${path.relative(root, out)}`);
  }
  writeFileSync(path.join(outDir, 'captures.json'), JSON.stringify(captures.map(({ name, title, group }) => ({ name, title, group })), null, 2));
}

(async () => {
  if (SHEETS_ONLY) {
    const list = JSON.parse(readFileSync(path.join(outDir, 'captures.json'), 'utf8'));
    for (const c of list) captures.push({ ...c, file: path.join(outDir, `${c.name}.png`) });
    const browser = await chromium.launch({ args: gl });
    try { await sheets(browser); } finally { await browser.close(); }
    console.log(`\nsheets rebuilt from ${captures.length} captures in ${path.relative(root, outDir)}`);
    return;
  }
  if (!(await waitForServer(BASE))) {
    console.error('vite preview did not start (did you run npm run build?)\n' + serverErr);
    process.exit(1);
  }
  const browser = await chromium.launch({ args: gl });
  const t0 = Date.now();
  try {
    await scenes(browser);
    if (!process.argv.includes('--no-sheets')) await sheets(browser);
  } finally {
    await browser.close();
    cleanup();
  }
  const relevant = errors.filter((e) => !/focus-without-user-activation/.test(e));
  console.log(`\n${captures.length} captures in ${((Date.now() - t0) / 1000).toFixed(0)} s → ${path.relative(root, outDir)}`);
  if (relevant.length) {
    console.log(`\n${relevant.length} page error(s):\n${relevant.slice(0, 10).join('\n')}`);
    process.exit(1);
  }
})();
