// The playtest recorder inside the real game (docs/playtest/SPEC.md §4): consent, a run walked to on foot, leaving, a killed
// page, export, new participant, turning off, erasing. No debug hook is used: `?debug` would mark the session as automated.
// The browser hides that it is driven, so what it records looks like a person's; it lives in a throwaway profile and dies with it.
// Usage: VITE_PLAYTEST_NAME=Teste VITE_PLAYTEST_CONTACT=teste@exemplo.invalid npm run build:playtest
//        node e2e/playtest-game.mjs [--only refuse|play] [--dist dist-playtest] [--port n] [--out folder]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(arg('out', path.join(root, 'e2e', 'artifacts', 'playtest-game')));
const PORT = Number(arg('port', '4231'));
const BASE = `http://localhost:${PORT}/`;
mkdirSync(OUT, { recursive: true });
let passed = 0, failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`); ok ? passed++ : failed++; };

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', arg('dist', 'dist-playtest')], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE)).ok) break; } catch { /* starting */ } await new Promise((r) => setTimeout(r, 250)); }

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
async function context() {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, locale: 'pt-BR', acceptDownloads: true });
  await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
  return ctx;
}
/** The photosensitivity warning always comes before the consent question; the opening is between them, once per person. */
let early = 0;
async function answerWarning(page) {
  if (await page.locator('#playtest-yes').count()) early++;
  await page.click('#btn-warning-continue');
  await page.waitForSelector('.opening', { timeout: 15000 });
  if (await page.locator('#playtest-yes').count()) early++;
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.opening'), null, { timeout: 60000 });
}
async function open(ctx, query = '') {
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + query, { waitUntil: 'load' });
  await page.waitForSelector('#btn-new-run', { state: 'attached' });
  if (await page.locator('.warning-screen').count()) await answerWarning(page);
  return page;
}
const keys = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('kaizzescape.playtest.')));
const sessions = async (page) => (await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('kaizzescape.playtest.')).map((k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }))).filter((s) => s?.runs);
const runs = async (page) => (await sessions(page)).sort((a, b) => a.startedAt.localeCompare(b.startedAt)).flatMap((s) => s.runs);

/** On foot from the arrival to the Forest's portal, through its chronicle or its panel, into the expedition. */
async function walkIntoForest(page) {
  await page.click('#btn-new-run');
  await page.waitForFunction(() => !document.querySelector('.menu-root, .main-menu'), null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(1200);
  await page.keyboard.down('KeyW'); await page.keyboard.down('KeyA');
  const found = await page.waitForFunction(() => /Floresta/.test(document.querySelector('.prompt.visible')?.textContent ?? ''), null, { timeout: 30000, polling: 30 }).then(() => true, () => false);
  await page.keyboard.up('KeyW'); await page.keyboard.up('KeyA');
  if (!found) { await page.screenshot({ path: path.join(OUT, 'lost.png') }); return false; }
  await page.keyboard.press('KeyE');
  await page.waitForSelector('.chronicle.opened, .seam-panel', { timeout: 20000 });
  await page.click(await page.locator('.seam-panel').count() ? '#btn-enter-seam' : '#btn-book-skip');
  await page.waitForFunction(() => !document.querySelector('.chronicle, .seam-panel, .passage'), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  return true;
}
const toSettings = async (page) => {
  await page.locator('button', { hasText: /^Configurações$/ }).first().click();
  const tab = page.locator('button', { hasText: /^Jogabilidade$/ }).first();
  if (await tab.count()) await tab.click();
  await page.waitForSelector('#playtest-toggle');
};
const confirm = (page, text) => page.locator('.modal-backdrop').last().locator('button', { hasText: text }).click();

const only = arg('only', '');

// ---- refusing
if (only !== 'play') {
  const ctx = await context();
  const page = await open(ctx);
  await page.waitForSelector('#playtest-no');
  check('both answers are in sight in a low window', await page.evaluate(() => ['playtest-no', 'playtest-yes'].every((id) => document.getElementById(id).getBoundingClientRect().bottom < innerHeight - 10)));
  check('the game asks at the first boot and has stored nothing', (await keys(page)).length === 0);
  check('focus opens on "no"', await page.evaluate(() => document.activeElement?.id === 'playtest-no'));
  await page.keyboard.press('Escape');
  check('Back is not an answer', await page.locator('#playtest-yes').isVisible() && (await keys(page)).length === 0);
  await page.screenshot({ path: path.join(OUT, 'consent.png') });
  await page.click('#playtest-no');
  await page.reload(); await page.waitForSelector('#btn-new-run'); await page.waitForTimeout(400);
  check('refusing keeps only the answer and the game does not ask again', (await sessions(page)).length === 0 && await page.locator('#playtest-yes').count() === 0);
  const debug = await open(await context(), '?debug=1');
  await debug.waitForTimeout(400);
  check('a debug session is never asked', await debug.locator('#playtest-yes').count() === 0);
  await debug.context().close();
  await ctx.close();
}

if (only === 'refuse') await finish();

async function finish() {
  check('the warning came before the consent question every time', early === 0);
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(`\n${passed}/${passed + failed} checks passed. Pictures: ${OUT}`);
  process.exit(failed ? 1 : 0);
}

// ---- agreeing and playing
const ctx = await context();
let page = await open(ctx, '?grupo=B');
await page.click('#playtest-yes');
await page.waitForTimeout(300);
check('the badge shows in the menu', await page.locator('.playtest-badge').isVisible());
check('the hero reaches the portal on foot and the expedition starts', await walkIntoForest(page));
check('the badge leaves the fight alone', !(await page.locator('.playtest-badge').isVisible()));
await page.waitForFunction(() => Object.keys(localStorage).some((k) => { try { return JSON.parse(localStorage.getItem(k)).runs?.length === 1; } catch { return false; } }), null, { timeout: 15000 }).catch(() => {});
let r = await runs(page);
check('the run is on record while it is played', r.length === 1 && r[0].result === 'running' && r[0].biome === 'biome.forgotten_forest', JSON.stringify(r[0] ?? null).slice(0, 140));
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
check('the badge shows in the pause menu', await page.locator('.playtest-badge').isVisible());
await page.locator('button', { hasText: /^Abandonar/ }).first().click();
await confirm(page, /^Abandonar/);
await page.waitForSelector('#btn-result-hearth', { timeout: 20000 });
r = await runs(page);
check('leaving from the pause menu reads as abandoned by the player', r[0]?.result === 'abandoned' && JSON.stringify(r[0]).includes('"menu"'), `${r[0]?.result}`);

// ---- a page that dies in the middle of a run
await page.reload(); await page.waitForSelector('#btn-new-run');
check('a second walk starts a second run, now from the portal panel', await walkIntoForest(page));
await page.waitForTimeout(6500); // one checkpoint
const cdp = await ctx.newCDPSession(page);
const died = new Promise((res) => page.once('crash', res));
cdp.send('Page.crash').catch(() => {}); // never answers: the page is gone
await died;
page = await open(ctx);
await page.waitForTimeout(500);
r = await runs(page);
check('a killed page keeps its run, closed at the next boot', r.length === 2 && r[1].result === 'abandoned' && JSON.stringify(r[1]).includes('"closed"'), r.map((x) => x.result).join(', '));

// ---- the player's own controls
await toSettings(page);
await page.screenshot({ path: path.join(OUT, 'settings.png') });
const [file] = await Promise.all([page.waitForEvent('download'), page.click('#playtest-export')]);
const saved = path.join(OUT, 'export.json');
await file.saveAs(saved);
const text = readFileSync(saved, 'utf8');
const data = JSON.parse(text);
check('the export holds both runs and the group', data.sessions.flatMap((s) => s.runs).length === 2 && data.sessions.every((s) => s.group === 'B'));
check('the export names nobody: no user agent, no organizer, no address', !/Mozilla|Chrome|exemplo\.invalid|localhost/i.test(text));
check('it counts as a person\'s session only because this test hid the driver', data.sessions.every((s) => s.build === 'human'));
const first = data.sessions[0].participant;
await page.click('#playtest-new');
await confirm(page, /^Novo participante/);
await page.waitForSelector('.warning-screen');
check('the next person reads the photosensitivity warning', true);
await answerWarning(page);
await page.waitForSelector('#playtest-no');
check('the next person is asked, and nothing of theirs is recorded before the answer', (await sessions(page)).every((s) => s.participant === first) && !(await page.locator('.playtest-badge').isVisible()));
await page.click('#playtest-yes');
await page.waitForFunction(() => document.querySelectorAll('.modal-backdrop, #playtest-toggle').length === 0);
const after = await sessions(page);
check('a new participant gets a new code and the old sessions stay', new Set(after.map((s) => s.participant)).size === 2 && after.some((s) => s.participant === first));
await toSettings(page);
const kept = (await sessions(page)).length;
await page.click('#playtest-toggle');
await page.waitForTimeout(300);
check('turning it off keeps what was recorded', (await sessions(page)).length === kept && !(await page.locator('.playtest-badge').isVisible()));
const save = await page.evaluate(() => localStorage.getItem('kaizzescape.profile'));
await page.click('#playtest-erase');
await confirm(page, /^Apagar/);
await page.waitForTimeout(300);
check('erasing removes the sessions and leaves the save alone', (await sessions(page)).length === 0 && (await page.evaluate(() => localStorage.getItem('kaizzescape.profile'))) === save && save !== null);
await finish();
