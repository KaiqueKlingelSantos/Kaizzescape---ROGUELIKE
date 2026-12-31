// What interrupts the game must not cost the player anything (Phase 2C): closing mid-journey, an error that repeats,
// a lost graphics context and a second window, each in the real build.
// Usage: npm run build && node e2e/recover.mjs [--only journey,fault,video,tabs] [--shots folder] [--lang pt] [--port n]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(arg('port', '4197'));
const SHOTS = arg('shots', '');
const ONLY = arg('only', 'journey,fault,video,tabs').split(',');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.join(root, 'dist')], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

let failed = 0;
let passed = 0;
const check = (name, ok, detail = '') => { if (ok) passed++; else failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  (${detail})`}`); };
const near = (a, b) => Math.abs(a - b) < 1;

const context = () => browser.newContext({ viewport: { width: 1280, height: 720 }, locale: arg('lang', 'en') === 'pt' ? 'pt-BR' : 'en-US' });
async function open(ctx) {
  const page = await ctx.newPage();
  // Without a graphics card two windows share one software renderer: the second takes about 30 s to open beside the first.
  await page.goto(`http://localhost:${PORT}/?debug=1&seed=11`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 60000 });
  const stage = (fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);
  const state = () => page.evaluate(() => window.__kzs.state());
  const profile = () => page.evaluate(() => window.__kzs.profile());
  const wait = (fn, ...a) => page.waitForFunction(fn, a, { timeout: 15000 }).then(() => true, () => false);
  const shot = async (name) => { if (SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: path.join(SHOTS, `recover-${name}.png`) }); } };
  return { page, stage, state, profile, wait, shot };
}
/** A run with something to lose. */
async function begin(g) {
  await g.stage('start', 'char.kaizz');
  await g.stage('quality', 'low');
  await g.page.evaluate(() => window.__kzs.debugLoot({ sigils: ['sigil.heavy_orb'], relics: ['relic.ember_heart'], open: false }));
}

const FLOWS = {
  async journey() {
    const ctx = await context();
    let g = await open(ctx);
    await begin(g);
    const room = (await g.stage('rooms')).find((r) => r.type === 'combat');
    await g.stage('setGod', true);
    await g.stage('teleport', room.index);
    await g.page.waitForTimeout(600);
    const before = await g.state();
    await g.page.close({ runBeforeUnload: true });
    g = await open(ctx);
    check('closing mid-journey keeps it open, unpaid', !!(await g.profile()).openRun && (await g.profile()).runs === 0);
    check('the menu offers to continue it, chosen first', (await g.page.evaluate(() => document.activeElement?.id)) === 'btn-continue');
    await g.shot('menu');
    await g.page.keyboard.press('Enter');
    check('Continue starts it', await g.wait(() => { const s = window.__kzs.state(); return s.state === 'run' && s.demo === false && !s.hub; }));
    const now = await g.state();
    check('same floor, health and starting Loom', now.floor === before.floor && now.biome === before.biome && near(now.maxHp, now.hp) && JSON.stringify(now.loom) === JSON.stringify(before.loom), JSON.stringify([now.floor, now.hp, now.loom]));
    // Leaving on purpose, from the pause.
    await g.page.waitForTimeout(500);
    await g.page.keyboard.press('Escape');
    await g.wait(() => !!document.querySelector('.shown #btn-save-leave'));
    await g.shot('pause');
    await g.page.click('#btn-save-leave');
    check('the pause can put the journey away', await g.wait(() => window.__kzs.state().state === 'menu' && !!document.querySelector('.shown #btn-continue')));
    await g.page.waitForTimeout(400);
    await g.page.click('#btn-new-run');
    await g.wait(() => !!document.querySelector('.shown .modal'));
    await g.shot('give-up');
    check('starting anew asks first', (await g.profile()).openRun !== null);
    await g.page.click('.modal .btn.danger');
    check('and then pays it and goes to the Hearth', await g.wait(() => window.__kzs.state().hub === true) && (await g.profile()).openRun === null && (await g.profile()).runs === 1);
    await ctx.close();
  },
  async fault() {
    const ctx = await context();
    const g = await open(ctx);
    await begin(g);
    const t0 = Date.now();
    // Every frame of the fight fails from now on.
    await g.page.evaluate(() => { window.__kzs.breakWorld(); });
    const told = await g.wait(() => !!document.querySelector('[data-notice="trouble"].shown'));
    check('an error that repeats is told, not frozen', told && (await g.state()).state === 'menu', `${Date.now() - t0} ms`);
    await g.shot('trouble');
    const p = await g.profile();
    const stored = await g.page.evaluate(() => JSON.parse(localStorage.getItem('kaizzescape.profile')).data.openRun !== null);
    check('the journey is saved and offered again', !!p.openRun && stored);
    await g.page.click('#btn-notice');
    await g.wait(() => !!document.querySelector('.shown #btn-continue'));
    await g.page.waitForTimeout(400);
    await g.page.click('#btn-continue');
    check('and it can be continued', await g.wait(() => { const s = window.__kzs.state(); return s.state === 'run' && s.demo === false; }));
    await ctx.close();
  },
  async video() {
    const ctx = await context();
    const g = await open(ctx);
    await begin(g);
    const room = (await g.stage('rooms')).find((r) => r.type === 'combat');
    await g.stage('teleport', room.index);
    await g.page.waitForTimeout(1200);
    const hp = (await g.state()).hp;
    await g.shot('video-before');
    await g.page.evaluate(() => { const gl = document.getElementById('game').getContext('webgl2'); window.__lose = gl.getExtension('WEBGL_lose_context'); window.__lose.loseContext(); });
    check('a lost picture pauses the fight and says so', await g.wait(() => !!document.querySelector('[data-notice="video"].shown')));
    await g.page.waitForTimeout(2500);
    check('no health lost behind it', (await g.state()).hp === hp, `${hp} → ${(await g.state()).hp}`);
    await g.page.evaluate(() => window.__lose.restoreContext());
    check('it comes back into the pause menu', await g.wait(() => !!document.querySelector('.shown .pause-panel')));
    await g.page.waitForTimeout(500);
    await g.page.keyboard.press('Escape');
    await g.page.waitForTimeout(1500);
    const drawn = await g.page.evaluate(() => window.__kzs.renderStats());
    check('and the world is drawn again', drawn.calls > 20 && drawn.triangles > 10000, JSON.stringify({ c: drawn.calls, t: drawn.triangles }));
    await g.shot('video-after');
    await ctx.close();
  },
  async tabs() {
    const ctx = await context();
    const a = await open(ctx);
    await a.page.evaluate(() => window.__kzs.startHearth('char.kaizz'));
    await a.wait(() => window.__kzs.state().hub === true);
    const b = await open(ctx);
    check('the second window says the game is open', await b.wait(() => !!document.querySelector('[data-notice="open"].shown')));
    await b.shot('open');
    await b.page.click('#btn-notice');
    check('playing there stops the first', await a.wait(() => !!document.querySelector('[data-notice="elsewhere"].shown')));
    await a.shot('elsewhere');
    await b.page.evaluate(() => { window.__kzs.patchProfile({ echoes: 500 }); window.__kzs.save(); });
    await a.page.evaluate(() => { window.__kzs.save(); window.__kzs.save(); });
    const echoes = await b.page.evaluate(() => JSON.parse(localStorage.getItem('kaizzescape.profile')).data.echoes);
    check('500 Echoes survive the older window saving twice', echoes === 500, String(echoes));
    await a.page.click('#btn-notice');
    await a.page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
    check('reloaded, it has them', (await a.profile()).echoes === 500);
    await ctx.close();
  },
};
for (const name of ONLY) { try { await FLOWS[name](); } catch (e) { check(`${name} finished`, false, e.message.split('\n')[0]); } }
await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
