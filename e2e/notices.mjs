// KAIZZESCAPE photosensitivity warning and credits (docs/specs/SAFETY_AND_CREDITS.md), on the production build, as a player
// meets them: no `?debug` in the address, except to see that debug addresses skip the warning.
// Usage: npm run build && node e2e/notices.mjs [--only touch,warning,pad,credits,sizes] [--sizes 0,1,…] [--shots dir] [--port n]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : def; };
const PORT = Number(arg('port', '4197'));
const SHOTS = arg('shots', '');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const BASE = `http://localhost:${PORT}/`;
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: root, stdio: 'ignore' });
process.on('exit', () => { try { server.kill(); } catch { /* gone */ } });
for (let i = 0; i < 100; i++) { try { if ((await fetch(BASE)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let passed = 0;
let failed = 0;
const check = (name, ok, detail = '') => { if (ok) passed++; else failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  (${detail})`}`); };

async function open({ query = '', locale = 'en-US', size = [1280, 800], save = null, init = null, touch = false } = {}) {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, locale, ...(touch ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  if (init) await page.addInitScript(init);
  if (save) await page.addInitScript((s) => { if (!localStorage.length) for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, save);
  await page.goto(BASE + query, { waitUntil: 'load' });
  await page.waitForSelector('#btn-new-run', { state: 'attached', timeout: 30000 });
  await page.waitForTimeout(700);
  return { page, context, errors };
}
/** The opening comes after the warning on a new profile (docs/opening, its own checks in e2e/opening.mjs): past it, to the menu. */
const pastOpening = async (page, leave = () => page.keyboard.press('Escape')) => {
  await page.waitForSelector('.opening', { timeout: 15000 });
  await leave();
  await page.waitForFunction(() => !document.querySelector('.opening') && document.activeElement?.closest('.menu-screen'), null, { timeout: 60000 });
  await page.waitForTimeout(500);
};
const warned = (page) => page.locator('.warning-screen.shown').count().then((n) => n === 1);
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('kaizzescape.profile') ?? 'null')?.data ?? null);
const focus = (page) => page.evaluate(() => document.activeElement?.id || document.activeElement?.textContent);
const storage = (page) => page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));

const FLOWS = {
  /** PRF-5: a phone is told the truth first, can go on by touch, and a computer never sees it. */
  async touch() {
    for (const [id, size, locale] of [['landscape', [844, 390], 'pt-BR'], ['portrait', [390, 844], 'en-US']]) {
      const { page, context, errors } = await open({ touch: true, size, locale });
      const told = () => page.locator('[data-notice="touch"]').count();
      check(`${id}: a phone is told that it cannot play`, (await told()) === 1);
      const seen = await page.evaluate(() => [...document.querySelectorAll('[data-notice="touch"] :is(h2, p, button)')].map((e) => { const r = e.getBoundingClientRect(); return { in: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, px: parseFloat(getComputedStyle(e).fontSize), h: r.height }; }));
      check(`${id}: all of it on the screen, in letters of 11 px or more`, seen.length === 3 && seen.every((s) => s.in && s.px >= 11), JSON.stringify(seen));
      check(`${id}: the answer is a target for a finger`, seen[2].h >= 36, String(seen[2].h));
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `touch-${id}.png`) });
      await page.tap('#btn-notice');
      await page.waitForTimeout(600);
      check(`${id}: a tap goes on, to the warning of a new player`, (await told()) === 0 && await warned(page));
      check(`${id}: no errors`, errors.length === 0, errors.join());
      await context.close();
    }
    const { page, context } = await open();
    check('a computer is not told', (await page.locator('[data-notice="touch"]').count()) === 0);
    await context.close();
  },
  async warning() {
    const { page, context, errors } = await open();
    check('a new player meets the warning before the menu', await warned(page));
    check('Continue has the focus', (await focus(page)) === 'btn-warning-continue', await focus(page));
    check('the menu behind is neither seen nor usable', await page.evaluate(() => { const m = document.querySelector('.menu-screen'); return m.inert && getComputedStyle(m).visibility === 'hidden'; }));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    check('Escape is not an answer', await warned(page));
    check('nothing is saved before an answer', (await saved(page)) === null);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);
    check('Continue closes the warning', !(await warned(page)));
    await pastOpening(page);
    check('then the opening, then the menu, on Play', (await focus(page)) === 'btn-new-run', await focus(page));
    check('and leaves "Reduce flashing" as it was', (await saved(page))?.settings.reduceFlashing === false);
    const save = await storage(page);
    await context.close();

    const again = await open({ save });
    check('a player with a save does not see it again', !(await warned(again.page)));
    await again.context.close();

    const reduce = await open();
    await reduce.page.click('#btn-warning-reduce');
    await reduce.page.waitForTimeout(400);
    check('the other answer turns "Reduce flashing" on, at once and in the save', await reduce.page.evaluate(() => document.documentElement.classList.contains('reduce-flashing')) && (await saved(reduce.page))?.settings.reduceFlashing === true);
    check('no console errors', errors.length + again.errors.length + reduce.errors.length === 0, [...errors, ...again.errors, ...reduce.errors][0]);
    await reduce.context.close();

    const debug = await open({ query: '?debug=1' });
    check('a debug address goes to the menu', !(await warned(debug.page)));
    await debug.context.close();
  },

  async pad() {
    const init = () => {
      const pad = { id: 'E2E Virtual Pad (standard)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })) };
      window.__pad = pad;
      navigator.getGamepads = () => [pad, null, null, null];
    };
    const { page, context } = await open({ init });
    const press = async (b) => { for (const on of [true, false]) { await page.evaluate(([i, v]) => { window.__pad.buttons[i].pressed = v; window.__pad.buttons[i].value = +v; }, [b, on]); await page.waitForTimeout(150); } };
    await press(1);
    check('gamepad: B is not an answer', await warned(page));
    await press(14);
    check('gamepad: left reaches the other answer', (await focus(page)) === 'btn-warning-reduce', await focus(page));
    await press(0);
    await page.waitForTimeout(400);
    check('gamepad: A answers', !(await warned(page)) && (await saved(page))?.settings.reduceFlashing === true);
    await pastOpening(page, () => press(1));
    for (let i = 0; i < 4; i++) await press(13);
    await press(0);
    await page.waitForTimeout(500);
    check('gamepad: the menu opens the credits', await page.locator('.credits-panel').count() === 1, await focus(page));
    await press(13);
    await page.evaluate(() => { window.__pad.axes[3] = 1; });
    await page.waitForTimeout(700);
    await page.evaluate(() => { window.__pad.axes[3] = 0; });
    check('gamepad: the right stick moves the license text', await page.evaluate(() => document.querySelector('.credits-page').scrollTop > 0 || document.querySelector('.credits-page').scrollHeight <= document.querySelector('.credits-page').clientHeight + 1));
    await press(1);
    await page.waitForTimeout(400);
    check('gamepad: B goes back to the menu', await page.locator('.credits-panel').count() === 0);
    await context.close();
  },

  async credits() {
    const { page, context, errors } = await open();
    await page.keyboard.press('Enter');
    await pastOpening(page);
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.credits-panel');
    await page.waitForTimeout(400);
    const requests = [];
    page.on('request', (r) => requests.push(r.url()));
    const seen = [];
    for (const file of ['three.js-MIT.txt', 'Cinzel-OFL-1.1.txt', 'Inter-OFL-1.1.txt', 'EB-Garamond-OFL-1.1.txt']) {
      await page.keyboard.press('ArrowDown');
      seen.push((await page.locator('.license-text').textContent()) === readFileSync(path.join(root, 'public', 'licenses', file), 'utf8'));
    }
    check('credits: the arrows open each license, whole', seen.every(Boolean), seen.join());
    check('credits: without asking the network', requests.filter((u) => /licens/i.test(u)).length === 0, requests.join());
    await page.keyboard.press('PageDown');
    await page.waitForTimeout(300);
    check('credits: Page Down moves the text', await page.evaluate(() => document.querySelector('.credits-page').scrollTop > 0));
    check('credits: the browser version does not list the Windows engine', await page.locator('.credits-tab', { hasText: 'Electron' }).count() === 0);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    check('credits: Escape returns to its menu item', (await focus(page)) === 'Credits', await focus(page));
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    await page.locator('.tab', { hasText: 'Accessibility' }).click();
    await page.click('#set-warning');
    await page.waitForTimeout(400);
    check('settings: the warning can be read again', await page.locator('.warning-panel').count() === 1);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    check('settings: and closed, back on its button', (await focus(page)) === 'set-warning', await focus(page));
    check('credits: no console errors', errors.length === 0, errors[0]);
    await context.close();
  },

  /** Nothing cut, in Portuguese (the longer text), from the smallest to the largest interface. */
  async sizes() {
    const all = [[1280, 800, 1], [1280, 800, 1.5], [1280, 800, 0.8], [1920, 1080, 1.5], [844, 390, 1]];
    // Each size opens the game twice: `--sizes` lets them run side by side.
    for (const [w, h, scale] of arg('sizes', all.map((_, i) => i).join(',')).split(',').map((i) => all[Number(i)])) {
      const { page, context } = await open({ locale: 'pt-BR', size: [w, h], query: '?debug=1' });
      await page.evaluate((k) => { window.__kzs.stage.quality('low'); window.__kzs.stage.uiScale(k); }, scale);
      await page.waitForTimeout(300);
      const cut = (sel) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => { const r = e.getBoundingClientRect(); return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || e.scrollWidth > e.clientWidth + 1; }).map((e) => e.className), sel);
      const id = `${w}x${h} at ${scale * 100} %`;
      const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}-${w}-${scale}.png`) }); };
      const menu = await page.evaluate(() => { const last = [...document.querySelectorAll('.menu-item')].at(-1).getBoundingClientRect(); const foot = document.querySelector('.menu-footer').getBoundingClientRect(); return last.bottom <= Math.min(innerHeight, foot.top) + 1; });
      check(`menu ${id}: the last item clears the footer`, menu);
      await shot('menu');
      await page.locator('.menu-item', { hasText: 'Créditos' }).click();
      await page.waitForTimeout(400);
      await page.locator('.credits-tab', { hasText: 'Garamond' }).click();
      await page.waitForTimeout(150);
      const c = await cut('.credits-panel, .credits-panel .btn, .credits-page, .credits-page > *:not(.license-text)');
      check(`credits ${id}: nothing cut`, c.length === 0, c.join());
      await shot('credits');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      await page.locator('.menu-item', { hasText: 'Configurações' }).click();
      await page.locator('.tab', { hasText: 'Acessibilidade' }).click();
      await page.locator('#set-warning').scrollIntoViewIfNeeded();
      await shot('settings');
      await page.click('#set-warning');
      await page.waitForTimeout(400);
      const k = await cut('.warning-panel, .warning-panel .btn, .warning-text');
      check(`warning ${id}: nothing cut`, k.length === 0, k.join());
      await context.close();
      const first = await open({ locale: 'pt-BR', size: [w, h] });
      const f = await first.page.evaluate(() => [...document.querySelectorAll('.warning-panel .btn')].every((e) => { const r = e.getBoundingClientRect(); return r.bottom <= innerHeight && r.right <= innerWidth; }));
      check(`first warning ${w}x${h}: both answers in sight`, f);
      if (SHOTS) await first.page.screenshot({ path: path.join(SHOTS, `warning-${w}-${scale}.png`) });
      await first.context.close();
    }
  },
};

const only = arg('only', Object.keys(FLOWS).join(',')).split(',');
for (const name of only) await FLOWS[name]();
console.log(`${passed} passed, ${failed} failed`);
await browser.close();
process.exit(failed ? 1 : 0);
