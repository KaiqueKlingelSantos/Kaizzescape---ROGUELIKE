// A new player's first minutes, in the real build (docs/specs/ONBOARDING.md): one hint at a time, in the words of the
// device in hand, gone once done, and one page of story before the first fight. This proves the hints work, not that
// people learn from them: that takes people.
// Usage: npm run build && node e2e/lessons.mjs [--only play,pad,again] [--shots folder] [--lang pt] [--port n]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(arg('port', '4198'));
const SHOTS = arg('shots', '');
const ONLY = arg('only', 'play,pad,again').split(',');
const PT = arg('lang', 'en') === 'pt';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.join(root, 'dist')], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

let failed = 0;
let passed = 0;
const errors = [];
const check = (name, ok, detail = '') => { if (ok) passed++; else failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  (${detail})`}`); };

async function open() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: PT ? 'pt-BR' : 'en-US' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/?debug=1&seed=7&lessons=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
  const stage = (fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);
  const text = () => page.evaluate(() => { const el = document.querySelector('.lesson'); return el?.classList.contains('visible') ? el.textContent : ''; });
  /** Waits for a hint whose words match; answers with what is on screen. */
  const hint = async (re, timeout = 15000) => { const end = Date.now() + timeout; let now = ''; while (Date.now() < end) { now = await text(); if (re.test(now)) return now; await page.waitForTimeout(100); } return `?? ${now}`; };
  const learned = () => page.evaluate(() => window.__kzs.profile().lessons);
  const until = (id) => page.waitForFunction((x) => window.__kzs.profile().lessons.includes(x), id, { timeout: 15000 }).then(() => true, () => false);
  const shot = async (name) => { if (SHOTS) { await page.waitForTimeout(450); await page.screenshot({ path: path.join(SHOTS, `lesson-${name}.png`) }); } };
  return { page, stage, hint, learned, until, shot, text };
}
const ok = (s) => !s.startsWith('??');

const FLOWS = {
  async play() {
    const { page, stage, hint, learned, until, shot, text } = await open();
    await stage('quality', 'low');
    await page.click('#btn-new-run');
    const move = await hint(PT ? /Ande com/ : /Walk with/);
    check('the first world opens on how to walk, naming the four keys', ok(move) && /W.*A.*S.*D/.test(move), move);
    await shot('move');
    await page.keyboard.down('KeyS');
    check('walking teaches it', await until('move'));
    await page.keyboard.up('KeyS');
    const seam = await hint(PT ? /Costura da Floresta/ : /Forest seam/);
    check('then it shows the way out of the Hearth', ok(seam) && /E/.test(seam), seam);
    await shot('seam');

    await stage('station', 'station.seam.forgotten_forest');
    await page.waitForTimeout(300);
    await page.keyboard.press('KeyE');
    await page.waitForSelector('.chronicle.opened', { timeout: 15000 });
    await page.waitForTimeout(700);
    check('a newcomer’s first portal opens on a single page', (await page.locator('.book-marks > i').count()) === 1);
    check('no hint shows behind a screen', (await text()) === '');
    await shot('book');
    for (let i = 0; i < 3 && (await page.locator('.chronicle').count()); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(700); }
    await page.waitForFunction(() => window.__kzs.state().state === 'run' && !window.__kzs.state().hub, null, { timeout: 20000 });
    check('leaving through it is learned', await until('seam'));

    await stage('setGod', true);
    const room = (await stage('rooms')).find((r) => r.type === 'combat');
    await stage('teleport', room.index);
    const cast = await hint(PT ? /para lançar o seu Tear/ : /cast your Loom/);
    check('the first foes bring how to cast', ok(cast), cast);
    await shot('cast');
    await page.mouse.move(700, 250);
    await page.mouse.down();
    check('three casts teach it', await until('cast'));
    await page.mouse.up();

    // The foes come to the hero: one gets close, or announces an attack, and the hint for it shows.
    const next = await hint(PT ? /golpeia|avança/ : /strikes|dashes/, 25000);
    check('then what the moment asks for: a strike up close, or a dash from an attack', ok(next), next);
    await shot('fight');
    await page.keyboard.press('Space');
    check('a dash is learned by dashing', await until('dash'));
    await page.evaluate(() => { const w = window.__kzs.world(); const f = w.actors.find((a) => a.alive && a.team !== w.player.team); if (f) { w.player.x = f.x - 1; w.player.y = f.y; } });

    await stage('clearRoom').catch(() => {});
    await page.waitForTimeout(300);
    const seen = await learned();
    check('what was done is saved, each once', new Set(seen).size === seen.length && ['move', 'seam', 'cast', 'dash'].every((l) => seen.includes(l)), seen.join());
    await page.context().close();
  },

  async pad() {
    const { page, stage, hint, shot } = await open();
    await stage('quality', 'low');
    await page.evaluate(() => {
      const pad = { id: 'e2e pad', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), timestamp: 0 };
      window.__pad = pad;
      navigator.getGamepads = () => [pad, null, null, null];
      window.dispatchEvent(new Event('gamepadconnected'));
    });
    await page.click('#btn-new-run');
    await hint(PT ? /Ande com/ : /Walk with/);
    await page.evaluate(() => { window.__pad.axes[0] = 0.6; });
    const move = await hint(PT ? /analógico esquerdo/ : /left stick/);
    check('touching the pad rewrites the hint for it', ok(move), move);
    await page.waitForFunction(() => window.__kzs.profile().lessons.includes('move'), null, { timeout: 15000 });
    await page.evaluate(() => { window.__pad.axes[0] = 0; });
    const seam = await hint(PT ? /Costura da Floresta/ : /Forest seam/);
    check('and the next one names its buttons', ok(seam) && !/ E$/.test(seam), seam);
    await shot('pad');
    await page.context().close();
  },

  async again() {
    const { page, stage, hint, learned, shot } = await open();
    await stage('quality', 'low');
    await page.click('#btn-new-run');
    await hint(PT ? /Ande com/ : /Walk with/);
    await page.keyboard.down('KeyS');
    await page.waitForFunction(() => window.__kzs.profile().lessons.includes('move'), null, { timeout: 15000 });
    await page.keyboard.up('KeyS');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.pause-panel');
    await page.locator('.pause-panel .btn', { hasText: PT ? 'Configurações' : 'Settings' }).click();
    await page.locator('.settings-panel .tab', { hasText: PT ? 'Jogabilidade' : 'Gameplay' }).click();
    await shot('settings');
    await page.click('#set-lessons');
    check('Settings starts the hints over', (await learned()).length === 0, (await learned()).join());
    check('and says so', /Hints will|hints will|dicas vão/.test(await page.locator('.settings-body').textContent()));
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    const move = await hint(PT ? /Ande com/ : /Walk with/);
    check('the first one is back', ok(move), move);
    await page.context().close();
  },
};

for (const name of ONLY) {
  try { await FLOWS[name](); } catch (e) { check(`${name}: runs to the end`, false, String(e).split('\n')[0]); }
}
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`\n${passed}/${passed + failed} checks passed`);
await browser.close();
process.exit(failed ? 1 : 0);
