// Seeds in the real build (docs/specs/HUB_AND_PROGRESSION.md §6b): typed, pasted, pressed; the floor comes back and nothing is paid.
// Usage: npm run build && node e2e/seeds.mjs [--dist folder] [--port n] [--out folder] [--locale pt-BR]. Exit code 1 when a check fails.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(arg('out', path.join(root, 'e2e', 'artifacts', 'seeds')));
const PORT = Number(arg('port', '4205'));
const BASE = `http://localhost:${PORT}/`;
mkdirSync(OUT, { recursive: true });
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`); if (!ok) failed++; };
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', arg('dist', 'dist')], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE)).ok) break; } catch { /* starting */ } await new Promise((r) => setTimeout(r, 250)); }

const FOREST = 'biome.forgotten_forest';
const SEED = 1234567;
const gl = process.env.E2E_GPU ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await chromium.launch({ args: gl });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale: arg('locale', 'en-US') });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
// No `&seed=`: the seeds asked for below must come from the screen.
await page.goto(`${BASE}?debug=1`, { waitUntil: 'load' });
await page.waitForFunction(() => !!window.__kzs);
const record = (seed) => ({ character: 'char.kaizz', victory: true, time: 200, kills: 40, rooms: 9, echoes: 80, seed, floor: 1, loom: [], biome: 'biome.forgotten_forest' });
await page.evaluate((p) => window.__kzs.patchProfile(p), { runs: 3, biomesCleared: [FOREST], seamsEntered: [FOREST], history: [record(SEED), record(4242)], chronicles: { read: [FOREST, 'biome.abyssal_catacombs'], seen: [], heroesRevealed: ['char.kaizz'], secrets: [], heroRuns: {}, traces: [], bosses: [], creatures: [] } });
const until = (fn, a) => page.waitForFunction(fn, a, { timeout: 30000, polling: 50 });
const profile = () => page.evaluate(() => window.__kzs.profile());
const value = () => page.locator('#seed-value').textContent();
const station = async (id) => {
  await page.evaluate((s) => window.__kzs.stage.station(s), id);
  for (let i = 0; i < 12 && (await page.evaluate(() => window.__kzs.state().screens)) === 0; i++) { await page.keyboard.press('KeyE'); await page.waitForTimeout(150); }
};
const floor = () => page.evaluate(() => { const f = window.__kzs.world().floor; return { biome: f.biomeId, seed: window.__kzs.world().run.seed, rooms: JSON.stringify(f.rooms.map((r) => [r.type, r.x, r.y, r.w, r.h, r.waves])) }; });

await page.evaluate(() => window.__kzs.startHearth('char.kaizz'));
await until(() => window.__kzs.state().hub === true);
await station('station.seam.abyssal_catacombs');
check('a seam not cleared yet offers no seed', (await page.locator('.seam-panel').count()) === 1 && (await page.locator('#btn-seam-seed').count()) === 0);
await page.keyboard.press('Escape');
await until(() => window.__kzs.state().screens === 0);
await station('station.seam.forgotten_forest');
await page.waitForSelector('#btn-seam-seed');
await page.screenshot({ path: path.join(OUT, 'seam.png') });
await page.click('#btn-seam-seed');
await page.waitForSelector('.seed-modal');
check('nothing typed: it cannot begin', (await page.getAttribute('#btn-seed-start', 'aria-disabled')) === 'true');
await page.waitForTimeout(400);
// The arrows are what a pad's stick does: 1 → 5 → 6, pressed.
for (const k of ['ArrowDown', 'ArrowRight', 'Enter', 'ArrowRight', 'Enter']) { await page.keyboard.press(k); await page.waitForTimeout(40); }
check('arrows and confirm press the keys', (await value()) === '56', await value());
await page.keyboard.press('Backspace'); await page.keyboard.press('Backspace');
await page.keyboard.type('4294967296');
check('too big a number is refused with its reason', (await page.getAttribute('#btn-seed-start', 'aria-disabled')) === 'true' && (await page.locator('.seed-why.warn').count()) === 1);
await page.click('#btn-seed-clear');
await page.evaluate(() => { const d = new DataTransfer(); d.setData('text', 'Seed 987 654'); window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d })); });
check('a pasted seed is read', (await value()) === '987654', await value());
await page.click(`.seed-again[data-seed="${SEED}"]`);
check('a seed played before is one press away', (await value()) === String(SEED));
await page.screenshot({ path: path.join(OUT, 'seed.png') });
const cut = await page.evaluate(() => { const m = document.querySelector('.seed-modal').getBoundingClientRect(); return m.top < 0 || m.bottom > innerHeight || [...document.querySelectorAll('.seed-modal .btn')].some((b) => b.scrollWidth > b.clientWidth + 1); });
check('the panel fits the window and no label is cut', !cut);
const before = await profile();
await page.keyboard.press('Enter');
await until(() => window.__kzs.state().hub === false && window.__kzs.state().state === 'run');
const one = await floor();
check('Enter begins the run on that seed', one.seed === SEED, String(one.seed));

const giveUp = async () => {
  await page.evaluate(() => { const w = window.__kzs.world(); w.run.roomsCleared = 7; w.run.kills = 50; });
  await page.keyboard.press('Escape');
  await page.click('.pause-actions .btn.danger');
  await page.click('.modal .btn.danger');
  await page.waitForSelector('.result-screen');
};
await giveUp();
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, 'result.png') });
const after = await profile();
check('the results say it pays nothing', (await page.locator('.result-retraced').count()) === 1 && (await page.locator('.echo-total').count()) === 0);
check('and nothing was paid', after.echoes === before.echoes && after.runs === before.runs && after.history.length === before.history.length && after.openRun === null);
await page.click('#btn-result-new');
await until(() => window.__kzs.state().state === 'run');
const two = await floor();
check('the same seed again is the same floor, foe for foe', two.seed === SEED && two.rooms === one.rooms);
// Left and continued, it stays what it is.
await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => !!window.__kzs);
const open = (await profile()).openRun;
if (open) {
  await page.click('#btn-continue');
  await until(() => window.__kzs.state().state === 'run');
  check('continued after a reload, it still pays nothing', await page.evaluate(() => window.__kzs.world().run.retraced === true));
} else check('continued after a reload, it still pays nothing', false, 'no open journey');
check('no errors in the console', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
server.kill();
console.log(failed ? `SEEDS: ${failed} FAILED` : 'SEEDS OK');
process.exit(failed ? 1 : 0);
