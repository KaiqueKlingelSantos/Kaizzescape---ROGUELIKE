// KAIZZESCAPE end-to-end smoke test against the production build (vite preview).
// Usage: npm run build && npm run e2e            (add --fast to skip the full autopilot run)
//   npm run e2e -- --only hearth                 (one flow: keyboard, gamepad, heroes, heroAsset, hearth, expedition, autopilot)
// Requires Playwright (`npm i -D playwright && npx playwright install chromium`, or a global install).
// Software GL (SwiftShader) is used by default so it runs on GPU-less CI; set E2E_GPU=1 to use the GPU.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch {
  console.error('Playwright is not installed. Run: npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const artifacts = path.join(root, 'e2e', 'artifacts');
mkdirSync(artifacts, { recursive: true });
const PORT = Number(process.env.E2E_PORT ?? 4179);
const BASE = `http://localhost:${PORT}/`;
const FAST = process.argv.includes('--fast');
const onlyArg = process.argv.indexOf('--only');
const ONLY = onlyArg >= 0 ? process.argv[onlyArg + 1] : null;
/** True when the flow runs: every flow by default, only the named one with `--only`. */
const runs = (flow) => ONLY === null || ONLY === flow;
const results = [];
/** The gamepad button bound to Interact by default (DEFAULT_BINDINGS.pad.interact). */
const GAMEPAD_INTERACT = 2;
let failed = false;

function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  if (!ok) failed = true;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

async function waitForServer(url, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { const r = await fetch(url); if (r.ok) return true; } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

// Run the Vite CLI directly with node (not through npx) so killing the child really stops the server.
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: root, stdio: ['ignore', 'ignore', 'pipe'] });
let serverErr = '';
server.stderr.on('data', (d) => { serverErr += d; });
const cleanup = () => { try { server.kill(); } catch { /* already gone */ } };
process.on('exit', cleanup);

const gl = process.env.E2E_GPU ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

async function newPage(browser, query, initScript, beforeLoad) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  beforeLoad?.(page);
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(`${e.message}\n${e.stack ?? ''}`));
  if (initScript) await page.addInitScript(initScript);
  await page.goto(BASE + query, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs, null, { timeout: 20000 });
  return { page, errors, state: () => page.evaluate(() => window.__kzs.state()) };
}

async function waitState(state, pred, ms, step = 250) {
  const end = Date.now() + ms;
  let s;
  while (Date.now() < end) {
    s = await state();
    if (pred(s)) return s;
    await new Promise((r) => setTimeout(r, step));
  }
  return s;
}

/** Main menu → Play → the Weavers' Hearth. */
async function playToHearth(page, state) {
  await page.click('#btn-new-run');
  return waitState(state, (x) => x.state === 'run' && x.hub === true, 8000);
}

/** Puts the player on a station's prompt and presses Interact, as walking there would. */
async function station(page, id) {
  await page.evaluate((s) => window.__kzs.stage.station(s), id);
  await page.waitForTimeout(250);
  await page.keyboard.press('KeyE');
}

async function keyboardMouseFlow(browser) {
  const { page, errors, state } = await newPage(browser, '?debug=1&seed=8919');
  await page.waitForTimeout(1500);
  check('menu renders with 3D backdrop', (await state()).state === 'menu' && (await page.locator('.logo').isVisible()));
  await page.screenshot({ path: path.join(artifacts, '01-menu.png') });

  // Play lands in the Hearth; the Hall of Weavers there opens the hero select (spec HUB_AND_PROGRESSION D9, D14).
  await playToHearth(page, state);
  await station(page, 'station.hall');
  await page.waitForSelector('.char-card');
  check('character select lists 6 heroes', (await page.locator('.char-card').count()) === 6);
  check('character select shows the hero trait', (await page.locator('.char-detail .char-trait').count()) === 1);
  check('character select shows the hero lore', ((await page.locator('.char-detail .char-lore').textContent()) ?? '').trim().length > 20);
  await page.screenshot({ path: path.join(artifacts, '02-character-select.png') });
  await page.click('#btn-start-run');
  let s = await waitState(state, (x) => x.state === 'run' && x.hub === true, 5000);
  check('choosing a hero returns to the Hearth', s.state === 'run' && s.hub === true && s.hero === 'char.kaizz', `${s.state} · ${s.hero}`);
  // The first visit reads the Forest's chronicle; its last page starts the expedition (docs/chronicles/CHRONICLES_SPEC.md).
  await station(page, 'station.seam.forgotten_forest');
  await page.waitForSelector('.chronicle.opened');
  await page.screenshot({ path: path.join(artifacts, '02b-seam.png') });
  await page.click('#btn-book-skip');
  s = await waitState(state, (x) => x.state === 'run' && x.hub === false, 6000);
  check('the Forest seam starts an expedition', s.state === 'run' && s.expedition === 'biome.forgotten_forest' && s.floors === 1, `room ${s.room} · ${s.expedition}`);

  const start = await state();
  await page.mouse.move(1150, 420);
  await page.keyboard.down('KeyW');
  s = await waitState(state, (x) => x.time - start.time >= 0.5, 8000); // game time, see the gamepad flow
  await page.keyboard.up('KeyW');
  check('WASD moves the player (camera-relative)', Math.hypot(s.px - start.px, s.py - start.py) > 1.5, `moved ${Math.hypot(s.px - start.px, s.py - start.py).toFixed(2)} m`);

  const manaBefore = (await state()).mana;
  await page.mouse.down();
  await page.waitForTimeout(250);
  const mid = await state();
  await page.waitForTimeout(600);
  await page.mouse.up();
  check('holding the mouse casts the Loom (mana spent)', mid.mana < manaBefore - 1, `mana ${manaBefore.toFixed(0)} → ${mid.mana.toFixed(0)}`);
  await page.screenshot({ path: path.join(artifacts, '03-hud-combat.png') });

  // Loom: drag a bag sigil into the first empty slot and verify the compiled weave changed.
  await page.keyboard.press('Tab');
  await page.waitForSelector('.loom-panel');
  const before = await state();
  const emptyIndex = before.loom.findIndex((x) => x === null);
  await page.locator('[data-bag]').first().dragTo(page.locator(`[data-slot="${emptyIndex}"]`));
  await page.waitForTimeout(300);
  const after = await state();
  check('Loom drag-and-drop weaves a bag sigil into a slot', after.loom[emptyIndex] !== null && after.bag.length === before.bag.length - 1, `slot ${emptyIndex + 1} = ${after.loom[emptyIndex]}`);
  // Select-then-place with the keyboard path: click slot 1, then the bag "return" button.
  await page.click('[data-slot="0"]');
  await page.waitForSelector('.slot.held');
  check('Loom select-and-place holds a sigil', (await page.locator('.slot.held').count()) === 1);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  check('Esc releases the held sigil without closing the Loom', (await page.locator('.loom-panel').count()) === 1 && (await page.locator('.slot.held').count()) === 0);
  await page.screenshot({ path: path.join(artifacts, '04-loom.png') });
  await page.keyboard.press('Tab');
  await page.waitForTimeout(400);
  check('Tab closes the Loom and resumes play', (await state()).screens === 0);

  // Fusion Loom (content expansion C2): debug hook grants a matching pair, a set pair and a catalyst.
  await page.evaluate(() => window.__kzs.debugLoot({ sigils: ['sigil.spark_bolt', 'sigil.multishot', 'sigil.coil_bolt'], relics: ['relic.weaver_spindle', 'relic.weaver_shuttle'], catalysts: 1 }));
  await page.waitForSelector('.fusion-panel');
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(artifacts, '04b-fusion.png') });
  const preFuse = await state();
  const fusionOpen = (await page.locator('.fusion-panel').count()) === 1 && preFuse.screens === 1; // class names are minified in builds
  const count = (bag, id) => bag.filter((x) => x === id).length;
  const readyCount = await page.locator('[data-fusion]').count();
  const hintCount = await page.locator('[data-hint]').count();
  await page.locator('[data-fusion="sigil.fusion.spark_volley"]').click();
  await page.waitForTimeout(400);
  const fused = await state();
  check('Fusion Loom screen opens with ready recipes and hints', fusionOpen && readyCount >= 1 && hintCount >= 1, `ready ${readyCount}, hints ${hintCount}`);
  check('fusing with a catalyst turns the pair into the fusion sigil and closes the screen',
    fused.screens === 0 && fused.bag.includes('sigil.fusion.spark_volley') && count(fused.bag, 'sigil.multishot') === count(preFuse.bag, 'sigil.multishot') - 1,
    `bag ${fused.bag.slice(-3).join(', ')}`);

  await page.keyboard.press('KeyM');
  await page.waitForSelector('.map-canvas');
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(artifacts, '05-map.png') });
  await page.keyboard.press('KeyM');
  await page.waitForTimeout(300);
  check('map opens and closes', (await state()).screens === 0);
  // Regression KZS-023: Escape is both UI "back" and the pause key; closing the map with it must not
  // open the pause menu in the same press, and play must resume.
  await page.keyboard.press('KeyM');
  await page.waitForSelector('.map-canvas');
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  const afterEsc = await state();
  await page.waitForTimeout(400);
  check('Esc closes the map without opening pause, and play resumes', afterEsc.screens === 0 && (await state()).time > afterEsc.time, `screens=${afterEsc.screens} top=${afterEsc.top}`);

  await page.keyboard.press('Escape');
  await page.waitForSelector('.pause-panel');
  const t0 = (await state()).time;
  await page.waitForTimeout(700);
  check('pause freezes the simulation', (await state()).time === t0);
  await page.screenshot({ path: path.join(artifacts, '06-pause.png') });
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.waitForSelector('.settings-panel');
  await page.getByRole('tab', { name: 'Gameplay' }).click();
  await page.click('#set-language-next');
  await page.waitForTimeout(300);
  const ptTitle = await page.locator('.settings-panel h2').textContent();
  check('language switch to Português applies immediately', ptTitle === 'Configurações', `title "${ptTitle}"`);
  await page.screenshot({ path: path.join(artifacts, '07-settings-pt.png') });
  await page.click('#set-language-next');
  await page.getByRole('tab', { name: 'Controls' }).click();
  await page.click('#bind-dash-key');
  await page.waitForTimeout(100);
  await page.keyboard.press('KeyQ');
  await page.waitForTimeout(300);
  const dashLabel = await page.locator('#bind-dash-key').textContent();
  check('rebinding a key updates the binding', dashLabel.startsWith('Q'), `dash = "${dashLabel}"`);
  await page.screenshot({ path: path.join(artifacts, '08-settings-controls.png') });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  check('Esc backs out of settings and pause', (await state()).screens === 0);
  // The rebinding must persist in the save.
  const saved = await page.evaluate(() => localStorage.getItem('kaizzescape.profile') ?? '');
  check('settings are saved to the versioned profile', saved.includes('"KeyQ"') && saved.includes('"format":"kzs"'));
  check('no console errors in keyboard/mouse flow', errors.length === 0, errors.slice(0, 3).join(' | '));
  await page.close();
}

async function gamepadFlow(browser) {
  // Fake standard-mapping gamepad driven from the test (the Gamepad API cannot be emulated natively).
  const init = () => {
    const pad = { id: 'E2E Virtual Pad (standard)', index: 0, connected: true, mapping: 'standard', timestamp: 0,
      axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })) };
    window.__pad = pad;
    navigator.getGamepads = () => [pad, null, null, null];
  };
  const { page, errors, state } = await newPage(browser, '?debug=1&seed=16838', init);
  await page.waitForTimeout(1200);
  const press = async (i) => {
    await page.evaluate((b) => { window.__pad.buttons[b].pressed = true; window.__pad.buttons[b].value = 1; }, i);
    await page.waitForTimeout(150);
    await page.evaluate((b) => { window.__pad.buttons[b].pressed = false; window.__pad.buttons[b].value = 0; }, i);
    await page.waitForTimeout(150);
  };
  await press(0); // A on "Play" (autofocused)
  let s = await waitState(state, (x) => x.state === 'run' && x.hub === true, 8000);
  await page.evaluate(() => window.__kzs.stage.station('station.hall'));
  await page.waitForTimeout(250);
  await press(GAMEPAD_INTERACT);
  await page.waitForSelector('.char-card');
  await page.waitForTimeout(300);
  await press(0); // A on the focused Kaizz card returns to the Hearth
  s = await waitState(state, (x) => x.state === 'run' && x.hub === true, 8000);
  await page.evaluate(() => window.__kzs.stage.station('station.seam.forgotten_forest'));
  await page.waitForTimeout(250);
  await press(GAMEPAD_INTERACT);
  await page.waitForSelector('.chronicle.opened');
  // A newcomer's first portal shows one page of the chronicle: A begins the expedition from it (R3).
  await page.waitForFunction(() => document.querySelectorAll('.book > .spread').length === 1);
  await press(0);
  s = await waitState(state, (x) => x.state === 'run' && x.hub === false, 8000);
  check('gamepad: A goes menu → Hearth → hero select → Hearth → seam → expedition', s.state === 'run' && s.hub === false, `${s.state} · ${s.expedition}`);
  const start = await state();
  await page.evaluate(() => { window.__pad.axes[1] = -1; });
  // Game time, not wall time: the software renderer draws 2-3 frames a second, and a frame advances the game 0.1 s at most.
  s = await waitState(state, (x) => x.time - start.time >= 0.5, 8000);
  await page.evaluate(() => { window.__pad.axes[1] = 0; });
  check('gamepad: left stick moves the player', Math.hypot(s.px - start.px, s.py - start.py) > 1.5, `moved ${Math.hypot(s.px - start.px, s.py - start.py).toFixed(2)} m in ${(s.time - start.time).toFixed(2)} s of game time`);
  await press(8); // View → Loom
  await page.waitForSelector('.loom-panel');
  await press(13); // d-pad down moves focus into the bag
  await press(0); // pick up the focused sigil
  check('gamepad: d-pad + A select a sigil in the Loom', (await page.locator('.slot.held').count()) === 1);
  await press(1); // B releases
  await press(1); // B closes
  await page.waitForTimeout(300);
  check('gamepad: B backs out of the Loom', (await state()).screens === 0);
  await press(9); // Menu → pause
  await page.waitForSelector('.pause-panel');
  await press(1);
  await page.waitForTimeout(300);
  check('gamepad: Menu pauses and B resumes', (await state()).screens === 0);
  check('no console errors in gamepad flow', errors.length === 0, errors.slice(0, 3).join(' | '));
  await page.close();
}

async function autopilotRun(browser) {
  // Two floors: the first exit portal must continue the run, the second must win it.
  const { page, errors, state } = await newPage(browser, '?debug=1&autopilot=1&god=1&speed=4&seed=8919&floors=2');
  await page.waitForTimeout(1000);
  await page.evaluate(() => window.__kzs.startRun('char.kaizz'));
  const t0 = Date.now();
  let shots = 0;
  let s = await state();
  let maxEnemies = 0;
  let floorBanner = false;
  let maxFloor = 0;
  while (Date.now() - t0 < (Number(process.env.E2E_AUTOPILOT_MINUTES) || 9) * 60 * 1000) { // a slow machine draws fewer frames, not another game
    s = await state();
    maxEnemies = Math.max(maxEnemies, s.enemies);
    if ((s.floor ?? 0) > maxFloor) {
      maxFloor = s.floor;
      floorBanner = await page.locator('.toast', { hasText: /(of|de) 2/ }).count() > 0;
      await page.screenshot({ path: path.join(artifacts, '10b-floor-2.png') });
    }
    if (s.state === 'results') break;
    if (s.enemies > 0 && shots < 3 && (Date.now() - t0) > shots * 20000) {
      await page.screenshot({ path: path.join(artifacts, `09-combat-${shots}.png`) });
      shots++;
    }
    if (s.room !== undefined && s.enemies > 0 && s.top === null && (Date.now() - t0) > 60000 && shots === 3) {
      await page.screenshot({ path: path.join(artifacts, '10-late-combat.png') });
      shots++;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  check('first exit portal continues the run on floor 2 (with a floor banner)', maxFloor === 1 && floorBanner, `floor index ${maxFloor}, banner ${floorBanner}`);
  check('autopilot completes a full two-floor run in the real build (2 bosses + exit portals)', s.state === 'results' && s.victory === true && s.floor === 1, `floor ${s.floor}, rooms ${s.rooms}, kills ${s.kills}, game time ${s.time?.toFixed(0)} s, wall ${(Date.now() - t0) / 1000 | 0} s`);
  check('results show the floor reached', (await page.locator('[data-floor="2"]').count()) === 1);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(artifacts, '11-victory.png') });
  check('victory screen shows Echoes earned', (await page.locator('.result-title.victory').count()) === 1 && (await state()).echoes > 0, `echoes ${(await state()).echoes}`);
  const ach = await state();
  check('debug autopilot run never reports achievements to the platform layer', ach.achievements > 0 && ach.platformAchievements === 0, `profile ${ach.achievements}, platform ${ach.platformAchievements}`);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs);
  await page.waitForTimeout(800);
  const after = await state();
  check('profile persists across reload (runs + Echoes)', after.runs === 1 && after.echoes > 0, `runs ${after.runs}, echoes ${after.echoes}`);
  await page.getByRole('button', { name: 'Sanctum' }).click();
  await page.waitForSelector('.sky');
  await page.screenshot({ path: path.join(artifacts, '12-sanctum.png') });
  const owned0 = await page.locator('.star.owned').count();
  await page.click('[data-node="node.kindled"]');
  await page.waitForTimeout(300);
  check('Sanctum: buying a Constellation node spends Echoes', (await page.locator('.star.owned').count()) === owned0 + 1);
  check('no console errors during the full run', errors.length === 0, errors.slice(0, 3).join(' | '));
  await page.close();
}

/**
 * Heroes with an authored file (the entries of HERO_ASSETS in src/data/heroAssets.ts, read from the source so this
 * list cannot drift from the data; CHARACTER_ASSET_PIPELINE.md §13.4 S4).
 */
const AUTHORED_HEROES = [...readFileSync(path.join(root, 'src/data/heroAssets.ts'), 'utf8').matchAll(/characterId: '(char\.\w+)'/g)].map((m) => m[1]);

/**
 * Every hero starts a run under the real renderer: model, trait chip and casting, with no console error. Heroes with
 * an authored file run in it; the others in their procedural model.
 */
async function heroFlow(browser) {
  const heroes = ['char.kaizz', 'char.brann', 'char.vessa', 'char.orin', 'char.sefa', 'char.ilune'];
  check('the authored hero list is read from the data', AUTHORED_HEROES.length > 0 && AUTHORED_HEROES.every((id) => heroes.includes(id)), AUTHORED_HEROES.join(', '));
  const { page, errors, state } = await newPage(browser, '?debug=1&seed=8919');
  await page.waitForTimeout(800);
  for (const id of heroes) {
    const want = AUTHORED_HEROES.includes(id) ? 'authored' : 'procedural';
    // The file is loaded first: under SwiftShader the run start's own wait (HERO_ASSETS.loadTimeout) can run out
    // on the menu's slow frames (KZS-049). The real lazy path is checked with Kaizz in heroAssetFlow.
    if (want === 'authored') await page.evaluate((h) => window.__kzs.stage.heroReady(h), id);
    await page.evaluate((h) => window.__kzs.startRun(h), id);
    const s = await waitState(state, (x) => x.state === 'run' && x.heroModel !== null, 6000);
    check(`${id}: runs in its ${want} model`, s.heroModel === want, String(s.heroModel));
    await page.mouse.move(1150, 420);
    await page.mouse.down();
    await page.waitForTimeout(700);
    await page.mouse.up();
    const trait = (await page.locator('#hud .trait-chip b').textContent()) ?? '';
    const stats = await page.evaluate(() => window.__kzs.renderStats());
    check(`${id}: run starts, renders and shows its trait`, s.state === 'run' && trait.length > 0 && stats.calls > 0, `${trait} · ${stats.calls} draws`);
    await page.screenshot({ path: path.join(artifacts, `hero-${id.slice(5)}.png`) });
  }
  check('no console errors across the six heroes', errors.length === 0, errors.slice(0, 3).join(' | '));
  await page.close();
}

/**
 * Authored hero files (CHARACTER_ASSET_PIPELINE.md §10): Kaizz runs in its skinned model and its clips play on
 * casts; with `?heroAsset=fail` the file fails for real and the run starts anyway with the procedural hero, a
 * warning for each try and no error.
 */
async function heroAssetFlow(browser) {
  {
    // Resource timing keeps every request since navigation (the buffer is raised before the page loads).
    const { page, errors, state } = await newPage(browser, '?debug=1&seed=8919', () => performance.setResourceTimingBufferSize(5000));
    const heroRequests = () => page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /models\/heroes\/|heroAssetParse/.test(n)));
    await page.waitForTimeout(1500);
    // Since STB-5 the hero who would set out is fetched under the open menu; the other five are not.
    const atMenu = (await heroRequests()).filter((n) => /\/heroes\/\w+\.glb/.test(n));
    check('lazy loading: the menu fetches the file of the hero who would set out, and no other', atMenu.length === 1 && /kaizz\.glb/.test(atMenu[0]), atMenu.join(', '));
    await page.evaluate(() => window.__kzs.startRun('char.kaizz'));
    // A software renderer can need longer than the start's time limit (KZS-049), which then plays that run with the
    // procedural model. So wait for this same load and start again: that run must use the file, without a new request.
    await page.evaluate(() => window.__kzs.stage.heroReady('char.kaizz'));
    await page.evaluate(() => window.__kzs.startRun('char.kaizz'));
    const s = await waitState(state, (x) => x.state === 'run' && x.heroModel !== null, 6000);
    const glbs = (await heroRequests()).filter((n) => /kaizz\.glb/.test(n));
    check('lazy loading: kaizz.glb is fetched only once', glbs.length === 1, glbs.join(', '));
    await page.mouse.move(1150, 420);
    await page.mouse.down();
    await page.waitForTimeout(600);
    await page.mouse.up();
    check('Kaizz runs in the authored model', s.heroModel === 'authored', String(s.heroModel));
    check('no console errors with the authored hero', errors.length === 0, errors.slice(0, 3).join(' | '));
    await page.screenshot({ path: path.join(artifacts, 'hero-kaizz-authored.png') });
    await page.close();
  }
  {
    // Every console message from the first one on: the file is asked for (and fails) under the menu already.
    const warnings = [];
    const heard = (page) => page.on('console', (m) => { if (m.type() === 'warning' && /hero file/.test(m.text())) warnings.push(m.text()); });
    const { page, errors, state } = await newPage(browser, '?debug=1&seed=8919&heroAsset=fail', null, heard);
    await page.evaluate(() => window.__kzs.startRun('char.kaizz'));
    const s = await waitState(state, (x) => x.state === 'run' && x.heroModel !== null, 6000);
    check('?heroAsset=fail: the run starts with the procedural hero', s.state === 'run' && s.heroModel === 'procedural', String(s.heroModel));
    check('?heroAsset=fail: each try warns and names the file, no error', warnings.length >= 1 && warnings.every((w) => /kaizz/.test(w)) && errors.length === 0, `${warnings.length} warnings · ${errors.slice(0, 2).join(' | ')}`);
    await page.close();
  }
}

/**
 * The Weavers' Hearth (spec HUB_AND_PROGRESSION H3, step H3b), opened by the debug entry until H5 wires Play: the hub
 * floor renders within its preset's draw budget, the HUD hides every combat widget, a station's prompt names it,
 * holding cast fires nothing, and leaving through the pause menu returns to the menu without counting a run.
 */
async function hearthFlow(browser) {
  const { page, errors, state } = await newPage(browser, '?debug=1&seed=8919');
  await page.waitForTimeout(800);
  const before = await state();
  // Spec H3 / D14: the menu's live backdrop is the Hearth itself, so the stations and seams show at boot.
  check('Hearth: the menu backdrop is the Hearth', before.state === 'menu' && before.demo === true && before.biome === 'biome.hearth' && before.hub === true, `${before.state} · demo ${before.demo} · ${before.biome}`);
  await page.screenshot({ path: path.join(artifacts, 'hearth-menu.png') });
  await page.evaluate(() => window.__kzs.stage.heroReady('char.kaizz'));
  await page.evaluate(() => window.__kzs.stage.hearth('char.kaizz'));
  const s = await waitState(state, (x) => x.state === 'run' && x.hub === true && x.heroModel !== null, 6000);
  check('Hearth: the debug entry lands on the hub floor', s.hub === true && s.biome === 'biome.hearth', `${s.state} · ${s.biome}`);
  await page.waitForTimeout(500);
  const hud = await page.evaluate(() => {
    const r = document.getElementById('hud');
    const shown = (sel) => { const e = r.querySelector(sel); return !!e && getComputedStyle(e).display !== 'none'; };
    return { hub: r.classList.contains('hub'), tl: shown('.hud-tl'), tr: shown('.hud-tr'), bottom: shown('.hud-bottom'), gear: shown('.hints [data-action="loom"]'), map: shown('.hints [data-action="map"]'), pause: shown('.hints [data-action="pause"]') };
  });
  check('Hearth: the HUD hides the combat widgets and the map, and keeps the equipment and pause hints', hud.hub && !hud.tl && !hud.tr && !hud.bottom && hud.gear && !hud.map && hud.pause, JSON.stringify(hud));
  const stats = await page.evaluate(() => ({ ...window.__kzs.renderStats(), budget: window.__kzs.renderBudget() }));
  check('Hearth: renders within the draw budget', stats.calls > 0 && stats.calls <= stats.budget.high, `${stats.calls} draws (High budget ${stats.budget.high})`);
  await page.mouse.move(1150, 420);
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.up();
  const cast = await state();
  check('Hearth: holding cast fires nothing', cast.projectiles === 0 && cast.mana === s.mana, `${cast.projectiles} projectiles · mana ${s.mana} → ${cast.mana}`);
  await page.keyboard.press('m');
  await page.waitForTimeout(200);
  const map = await state();
  check('Hearth: the map stays closed', map.screens === 0, `${map.screens} screens · ${map.top}`);
  // Between runs there is no Loom to thread: its key opens the equipment (docs/equipment/PROJETO.md).
  await page.keyboard.press('Tab');
  await page.waitForTimeout(400);
  const arsenal = { open: await page.locator('.arsenal').count(), loom: await page.locator('.loom-panel').count() };
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  const closed = await state();
  check('Hearth: the Loom key opens the equipment, and Escape closes it', arsenal.open === 1 && arsenal.loom === 0 && closed.screens === 0, `${JSON.stringify(arsenal)} · ${closed.screens} screens after`);
  await page.evaluate(() => window.__kzs.stage.station('station.forge'));
  await page.waitForTimeout(400);
  const prompt = await page.evaluate(() => document.querySelector('#hud .prompt.visible')?.textContent ?? '');
  check('Hearth: the forge prompt names Garrow Vane', /Garrow Vane/.test(prompt), prompt);
  await page.screenshot({ path: path.join(artifacts, 'hearth-forge.png') });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  const leave = page.locator('.pause-panel button', { hasText: 'Return to the menu' });
  check('Hearth: the pause menu offers a return to the menu', (await leave.count()) === 1, `${await leave.count()} buttons`);
  await leave.click();
  const back = await waitState(state, (x) => x.state === 'menu', 4000);
  check('Hearth: leaving returns to the menu without counting a run', back.state === 'menu' && back.runs === before.runs && back.echoes === before.echoes, `runs ${before.runs} → ${back.runs} · echoes ${before.echoes} → ${back.echoes}`);
  check('no console errors in the Hearth', errors.length === 0, errors.slice(0, 3).join(' | '));
  await page.close();
}

/**
 * The meta loop (spec HUB_AND_PROGRESSION H5): a fresh profile sees only the Forest open; clearing it pays the first
 * clear, opens the Catacombs and returns to the Hearth; the Forge and the Peddler spend Echoes and save at once; the
 * Star Table opens the Constellation; and all of it is still there after a reload.
 */
async function expeditionFlow(browser) {
  const { page, errors, state } = await newPage(browser, '?debug=1&seed=8919');
  const profile = () => page.evaluate(() => window.__kzs.profile());
  const seam = async (id) => {
    await station(page, `station.seam.${id}`);
    await page.waitForSelector('.seam-panel, .chronicle.opened');
    await page.waitForTimeout(300);
    // An open world whose chronicle was never read opens the codex in place of its panel (CHRONICLES_SPEC R3).
    if (await page.locator('.chronicle.opened').count()) return 'chronicle';
    return page.locator('[data-seam-state]').getAttribute('data-seam-state');
  };
  const close = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(350); await page.waitForFunction(() => !document.querySelector('.chronicle, .seam-panel')); }; // a book takes a moment to shut
  await page.waitForTimeout(800);
  await playToHearth(page, state);
  const forest = await seam('forgotten_forest');
  await close();
  const catacombs = await seam('abyssal_catacombs');
  const enter = await page.locator('#btn-enter-seam').count();
  await page.screenshot({ path: path.join(artifacts, '20-seam-sealed.png') });
  await close();
  const traversal = await seam('traversal');
  await close();
  check('fresh profile: only the Forest seam is open', forest === 'chronicle' && catacombs === 'sealed' && traversal === 'sealed' && enter === 0, `${forest}, ${catacombs}, ${traversal}`);
  await seam('forgotten_forest');
  await page.click('#btn-book-skip');
  await waitState(state, (x) => x.state === 'run' && x.hub === false, 8000);
  await page.evaluate(() => window.__kzs.clear());
  let s = await waitState(state, (x) => x.state === 'results', 20000);
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(artifacts, '21-first-clear.png') });
  check('clearing the Forest shows the seam it opens', s.state === 'results' && (await page.locator('[data-opened="biome.abyssal_catacombs"]').count()) === 1);
  const paid = (await profile()).echoes;
  check('the first clear pays its bonus and the floor', paid >= 37, `${paid} Echoes`);
  await page.click('#btn-result-hearth');
  s = await waitState(state, (x) => x.state === 'run' && x.hub === true, 8000);
  check('results return to the Hearth', s.hub === true, `${s.state} · ${s.biome}`);
  // The first visit showed one page: the whole chapter opens now, and the panel once it has been read (R3).
  const whole = await seam('forgotten_forest');
  const pages = await page.locator('.book-marks > i').count();
  await page.evaluate(() => { const c = window.__kzs.profile().chronicles; window.__kzs.patchProfile({ chronicles: { ...c, read: ['biome.forgotten_forest'] } }); });
  await close();
  const cleared = await seam('forgotten_forest');
  await close();
  const next = await seam('abyssal_catacombs');
  await close();
  check('back from the first fight, the Forest tells its whole chapter', whole === 'chronicle' && pages > 1, `${whole}, ${pages} pages`);
  check('the Forest seam shows its panel, and the Catacombs open with their own chronicle', cleared === 'cleared' && next === 'chronicle', `${cleared}, ${next}`);

  await station(page, 'station.forge');
  await page.waitForSelector('.upgrade-card');
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(artifacts, '22-forge.png') });
  await page.click('[data-upgrade="forge.honed_needle"]');
  await page.waitForTimeout(200);
  const level = await page.locator('[data-upgrade="forge.honed_needle"]').getAttribute('data-level');
  const after = await profile();
  check('the Forge sells a level at its price', level === '1' && after.echoes === paid - 35, `level ${level}, ${paid} → ${after.echoes} Echoes`);
  await page.click('[data-upgrade="forge.loom_brace"]', { force: true });
  await page.waitForTimeout(200);
  const kept0 = await profile();
  check('an upgrade that costs too much is refused', kept0.echoes === after.echoes && !kept0.hearth['forge.loom_brace'], `${after.echoes} Echoes`);
  await close();
  await station(page, 'station.peddler');
  await page.waitForSelector('[data-upgrade="shop.purse"]');
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(artifacts, '23-peddler.png') });
  await close();
  await station(page, 'station.star_table');
  await page.waitForSelector('.sky');
  await close();
  const at = await state();
  // Held until the hero has walked, not for a fixed time: the software renderer may draw one frame in 0.6 s.
  await page.keyboard.down('KeyS');
  await page.waitForFunction((from) => { const now = window.__kzs.state(); return Math.hypot(now.px - from.px, now.py - from.py) > 0.5; }, at, { timeout: 8000 }).catch(() => {});
  await page.keyboard.up('KeyS');
  const moved = await state();
  check('closing the Star Table hands the controls back', moved.screens === 0 && Math.hypot(moved.px - at.px, moved.py - at.py) > 0.5, `moved ${Math.hypot(moved.px - at.px, moved.py - at.py).toFixed(2)} m`);

  // Leaving the page mid-run keeps the journey open; starting anew from the menu ends it, counted and paid (UX-2).
  await seam('abyssal_catacombs');
  await page.click('#btn-book-skip');
  s = await waitState(state, (x) => x.state === 'run' && x.hub === false, 8000);
  check('the Catacombs expedition starts with its catch-up gold', s.biome === 'biome.abyssal_catacombs' && s.gold === 40, `${s.biome} · ${s.gold} gold`);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs);
  await page.waitForTimeout(800);
  const kept = await profile();
  check('after a reload the clears and the gear are kept, and the interrupted run is open', kept.biomesCleared.join() === 'biome.forgotten_forest' && kept.hearth['forge.honed_needle'] === 1 && kept.runs === 1 && kept.openRun?.start.plan[0].biomeId === 'biome.abyssal_catacombs', `runs ${kept.runs} · ${JSON.stringify(kept.hearth)}`);
  await page.click('#btn-new-run');
  await page.click('.modal .btn.danger');
  await waitState(state, (x) => x.state === 'run' && x.hub === true, 15000);
  const ended = await profile();
  check('starting anew ends it: counted as a defeat, nothing left open', ended.runs === 2 && ended.history.at(-1).victory === false && ended.openRun === null, `runs ${ended.runs}`);
  check('after a reload the Catacombs seam is still open', (await seam('abyssal_catacombs')) === 'open');
  check('no console errors in the expedition loop', errors.length === 0, errors.slice(0, 3).join(' | '));
  await page.close();
}

try {
  if (!(await waitForServer(BASE))) { console.error(`vite preview did not start (did you run \`npm run build\`?)\n${serverErr}`); process.exit(2); }
  const browser = await chromium.launch({ args: gl });
  if (runs('keyboard')) await keyboardMouseFlow(browser);
  if (runs('gamepad')) await gamepadFlow(browser);
  if (runs('heroes')) await heroFlow(browser);
  if (runs('heroAsset')) await heroAssetFlow(browser);
  if (runs('hearth')) await hearthFlow(browser);
  if (runs('expedition')) await expeditionFlow(browser);
  if (runs('autopilot') && (!FAST || ONLY === 'autopilot')) await autopilotRun(browser);
  await browser.close();
} catch (e) {
  check('e2e harness', false, e.stack ?? String(e));
} finally {
  cleanup();
}
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} checks passed. Screenshots: ${artifacts}`);
process.exit(failed ? 1 : 0);
