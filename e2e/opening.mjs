// KAIZZESCAPE opening (docs/opening/PROPOSTA.md) on the production build, as a player meets it: no `?debug` in the address,
// except where a count has to be read from the renderer. Windows, full screen and Quit are in e2e/desktop.mjs.
// Usage: npm run build && node e2e/opening.mjs [--only first,skip,replay,saves,input,sizes,slow,stats] [--shots dir] [--port n] [--dist dist]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : def; };
const PORT = Number(arg('port', '4771'));
const SHOTS = arg('shots', '');
/** What changed between two saves, field by field. */
const changed = (a, b) => {
  const [x, y] = [a, b].map((t) => { const env = JSON.parse(t); const { settings, ...rest } = env.data; return { savedAt: env.savedAt, ...rest, ...settings }; });
  return Object.keys(x).filter((k) => JSON.stringify(x[k]) !== JSON.stringify(y[k])).map((k) => `${k}: ${JSON.stringify(x[k])} → ${JSON.stringify(y[k])}`).join(', ');
};
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const BASE = `http://localhost:${PORT}/`;
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', arg('dist', 'dist')], { cwd: root, stdio: 'ignore' });
process.on('exit', () => { try { server.kill(); } catch { /* gone */ } });
for (let i = 0; i < 300; i++) { try { if ((await fetch(BASE)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let passed = 0, failed = 0;
const check = (name, ok, detail = '') => { if (ok) passed++; else failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  (${detail})`}`); };
const KEY = 'kaizzescape.profile';
const LINES = ['Os mundos foram dobrados numa prisão.', 'Nenhum guardião quis sair.', 'Um rei vazio guarda a única porta.', 'Um fogo ficou aceso.'];

async function open({ query = '', size = [800, 450], save = null, init = null, still = false, route = null, answer = true } = {}) {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, locale: 'pt-BR', reducedMotion: still ? 'reduce' : 'no-preference' });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  if (init) await page.addInitScript(init);
  if (save) await page.addInitScript((s) => { if (!localStorage.length) for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, save);
  if (route) await route(page);
  await page.goto(BASE + query, { waitUntil: 'load' });
  await page.waitForSelector('#btn-new-run, .opening', { state: 'attached', timeout: 60000 });
  await page.waitForTimeout(500);
  if (answer && await page.locator('.warning-screen').count()) { await page.click('#btn-warning-continue'); await page.waitForTimeout(200); }
  return { page, context, errors };
}
const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null')?.data ?? null, KEY);
const raw = (page) => page.evaluate((k) => localStorage.getItem(k), KEY);
const playing = (page) => page.locator('.opening:not(.leaving)').count().then((n) => n === 1);
const focus = (page) => page.evaluate(() => document.activeElement?.id || document.activeElement?.textContent);
const line = (page, text, timeout = 60000) => page.waitForFunction((s) => { const l = document.querySelector('.opening-line'); return l?.classList.contains('shown') && l.textContent === s; }, text, { timeout, polling: 50 });
const atMenu = async (page, timeout = 60000) => { await page.waitForFunction(() => !document.querySelector('.opening') && document.querySelector('.menu-screen') && document.activeElement?.closest('.menu-screen'), null, { timeout }); };
const since = async (run) => { const t = Date.now(); await run(); return (Date.now() - t) / 1000; };
const PAD = () => {
  const pad = { id: 'E2E Virtual Pad (standard)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })) };
  window.__pad = pad;
  navigator.getGamepads = () => [pad, null, null, null];
};

const FLOWS = {
  /** 1 first launch, 7 no save, 2 second launch, 5 new game, 10 settings, 11 credits. */
  async first() {
    const { page, context, errors } = await open({ answer: false });
    check('1  the warning comes before the opening', await page.locator('.warning-screen.shown').count() === 1 && !(await playing(page)));
    await page.click('#btn-warning-continue');
    await page.waitForSelector('.opening .sewn', { timeout: 20000 });
    check('1  the name is sewn, and says itself to a screen reader', await page.locator('.opening h1.logo').getAttribute('aria-label') === 'KAIZZESCAPE');
    check('1  it is written down as shown while it still runs', (await saved(page))?.openingSeen === true);
    check('1  "Avançar" has the focus', (await focus(page)) === 'btn-opening-next', await focus(page));
    const seen = [];
    const total = await since(async () => { for (const l of LINES) { await line(page, l); seen.push(l); } await atMenu(page); });
    check('1  the three worlds and the last line pass by themselves, up to the menu', seen.length === 4, seen.join());
    console.log(`      whole sequence on this machine: ${total.toFixed(1)} s`);
    check('7  without a save the menu offers "Novo Jogo" and no "Continuar"', (await page.locator('#btn-new-run').textContent()).includes('Novo Jogo') && await page.locator('#btn-continue').count() === 0);
    check('1  nothing was played, won or counted', await page.evaluate((k) => { const p = JSON.parse(localStorage.getItem(k)).data; return p.runs === 0 && p.wins === 0 && p.echoes === 0 && !p.openRun; }, KEY));
    await page.locator('.menu-item', { hasText: 'Configurações' }).click();
    await page.waitForSelector('.tabs');
    check('10 settings open from the menu', true);
    await page.waitForTimeout(400);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await page.locator('.menu-item', { hasText: 'Créditos' }).click();
    await page.waitForSelector('.credits-panel');
    check('11 credits open from the menu', true);
    await page.waitForTimeout(400);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    const back = await since(async () => { await page.reload({ waitUntil: 'load' }); await atMenu(page); });
    check('2  the second launch goes straight to the menu', !(await playing(page)) && await page.locator('.warning-screen').count() === 0);
    console.log(`      second launch: ${back.toFixed(1)} s to the menu`);
    await page.click('#btn-new-run');
    await page.waitForFunction(() => !document.querySelector('.menu-screen'), null, { timeout: 30000 });
    await page.waitForTimeout(1500);
    check('5  "Novo Jogo" starts the game', await page.locator('.visible > .hud-tl, .hub.visible').count() > 0);
    check('1  no console errors', errors.length === 0, errors[0]);
    await context.close();
  },

  /** 3 skipping, from every kind of moment. */
  async skip() {
    const at = {
      'on the name': async () => {},
      'over a world': async (page) => { await line(page, LINES[0]); },
      'while the cloth closes': async (page) => { await line(page, LINES[0]); await page.keyboard.press('Enter'); await page.waitForTimeout(150); },
    };
    for (const [when, go] of Object.entries(at)) {
      const { page, context, errors } = await open();
      await page.waitForSelector('.opening');
      await go(page);
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      const s = await since(() => atMenu(page));
      check(`3  Esc ${when}: the menu, ready to use (${s.toFixed(1)} s)`, (await focus(page)) === 'btn-new-run' && await page.locator('.menu-screen').count() === 1, await focus(page));
      await page.waitForTimeout(1500);
      check(`3  Esc ${when}: nothing of the opening is left`, await page.locator('.opening').count() === 0 && errors.length === 0, errors[0]);
      await context.close();
    }
  },

  /** 4 watching it again. */
  async replay() {
    const { page, context, errors } = await open();
    await page.waitForSelector('.opening');
    await page.keyboard.press('Escape');
    await atMenu(page);
    // The machine's own quality is measured at the menu and written once; the viewing must add nothing to that.
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('kaizzescape.profile')).data.settings.autoQuality === 'done', null, { timeout: 60000 });
    const before = await raw(page);
    await page.locator('.menu-item', { hasText: 'Configurações' }).click();
    await page.locator('.tab', { hasText: 'Acessibilidade' }).click();
    await page.click('#set-opening');
    await page.waitForSelector('.opening .sewn');
    check('4  "Rever" plays the opening from the menu', true);
    for (const l of LINES) await line(page, l);
    await atMenu(page);
    const after = await raw(page);
    check('4  and the save is the same, byte for byte', after === before, changed(before, after));
    check('4  no console errors', errors.length === 0, errors[0]);
    await page.click('#btn-new-run');
    await page.waitForFunction(() => !document.querySelector('.menu-screen'), null, { timeout: 30000 });
    await page.waitForTimeout(1200);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
    await page.locator('button', { hasText: 'Configurações' }).first().click();
    await page.locator('.tab', { hasText: 'Acessibilidade' }).click();
    check('4  it is not offered in the middle of a game', await page.locator('#set-opening').count() === 0 && await page.locator('#set-warning').count() === 1);
    await context.close();
  },

  /** 6 continue, 8 an existing save, 9 broken and newer saves. */
  async saves() {
    // A run left open, made by the game itself.
    const maker = await open({ query: '?debug=1&seed=11' });
    await maker.page.evaluate(() => { window.__kzs.patchProfile({ echoes: 321, runs: 4 }); window.__kzs.startRun('char.kaizz'); });
    await maker.page.waitForTimeout(1500);
    await maker.page.evaluate(() => { window.__kzs.clear(); });
    await maker.page.waitForFunction((k) => JSON.parse(localStorage.getItem(k) ?? 'null')?.data.openRun, KEY, { timeout: 15000 }).catch(() => {});
    const text = await raw(maker.page);
    await maker.context.close();
    const has = JSON.parse(text).data;
    const { page, context, errors } = await open({ save: { [KEY]: text } });
    check('8  a save from before the opening sees it once, without the warning', await playing(page) && has.openingSeen === false);
    await page.keyboard.press('Escape');
    await atMenu(page);
    const now = await saved(page);
    check('8  and keeps everything it had', now.echoes === has.echoes && now.runs === has.runs && JSON.stringify(now.openRun) === JSON.stringify(has.openRun), `${now.echoes} ${now.runs}`);
    if (has.openRun) {
      check('6  "Continuar" is there, with the focus', (await focus(page)) === 'btn-continue', await focus(page));
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => !document.querySelector('.menu-screen'), null, { timeout: 30000 });
      await page.waitForTimeout(1500);
      check('6  and goes back to the run', await page.locator('.visible > .hud-tl, .hub.visible').count() > 0 && errors.length === 0, errors[0]);
    } else check('6  the test has an open run to continue', false, 'no open run in the save');
    await context.close();

    for (const [name, value, kept, toast] of [
      ['a broken save', text.slice(0, text.length / 2), 'kaizzescape.profile.damaged', /Não foi possível ler/],
      ['a save from a newer version', JSON.stringify({ ...JSON.parse(text), version: 99 }), 'kaizzescape.profile.newer', /nov/i],
    ]) {
      const b = await open({ save: { [KEY]: value } });
      check(`9  ${name}: the opening plays all the same`, await playing(b.page));
      check(`9  ${name}: the message waits for the menu`, await b.page.locator('.toast').count() === 0);
      await b.page.keyboard.press('Escape');
      await atMenu(b.page);
      await b.page.waitForTimeout(900);
      const said = (await b.page.locator('.toast').allTextContents()).join(' ');
      check(`9  ${name}: said at the menu, and the file is kept`, toast.test(said) && await b.page.evaluate((k) => !!localStorage.getItem(k), kept), said);
      check(`9  ${name}: no console errors`, b.errors.length === 0, b.errors[0]);
      await b.context.close();
    }
  },

  /** 13 mouse, 14 keyboard, 15 gamepad. */
  async input() {
    const m = await open();
    await m.page.waitForSelector('.opening');
    await m.page.click('#btn-opening-next');
    await line(m.page, LINES[0]);
    check('13 mouse: "Avançar" goes to the next act', true);
    await m.page.click('#btn-opening-skip');
    await atMenu(m.page);
    check('13 mouse: "Pular" goes to the menu', true);
    await m.page.locator('.menu-item', { hasText: 'Santuário' }).hover();
    await m.context.close();

    const k = await open();
    await k.page.waitForSelector('.opening');
    await k.page.keyboard.press('Space');
    await line(k.page, LINES[0]);
    await k.page.keyboard.press('Enter');
    await line(k.page, LINES[1]);
    check('14 keyboard: Space and Enter go on, one act each', true);
    await k.page.keyboard.press('Tab');
    await k.page.waitForTimeout(100);
    await k.page.keyboard.press('ArrowRight');
    await k.page.waitForTimeout(150);
    const f = await focus(k.page);
    await k.page.keyboard.press('Enter');
    await atMenu(k.page);
    check('14 keyboard: the arrows reach "Pular", and Enter on it goes to the menu', f === 'btn-opening-skip', f);
    await k.page.keyboard.press('ArrowDown');
    await k.page.waitForTimeout(150);
    check('14 keyboard: the menu answers at once', (await focus(k.page)) !== 'btn-new-run', await focus(k.page));
    await k.context.close();

    const p = await open({ init: PAD, answer: false });
    const press = async (b) => { for (const on of [true, false]) { await p.page.evaluate(([i, v]) => { window.__pad.buttons[i].pressed = v; window.__pad.buttons[i].value = +v; }, [b, on]); await p.page.waitForTimeout(180); } };
    await press(0);
    await p.page.waitForSelector('.opening');
    await p.page.waitForTimeout(300);
    const keys = await p.page.locator('.opening-btn kbd').allTextContents();
    check('15 gamepad: the buttons show A and B', keys.join() === 'A,B', keys.join());
    await press(0);
    await line(p.page, LINES[0]);
    check('15 gamepad: A goes on', true);
    await press(1);
    await atMenu(p.page);
    check('15 gamepad: B goes to the menu', true);
    await press(13);
    check('15 gamepad: the menu answers', (await focus(p.page)) !== 'btn-new-run', await focus(p.page));
    await p.context.close();
  },

  /** 16 resolutions, and the window changing size on the way. */
  async sizes() {
    const inside = (page) => page.evaluate(() => {
      const r = (q) => document.querySelector(q)?.getBoundingClientRect();
      const W = innerWidth, H = innerHeight, out = [];
      const mark = r('.opening .logo-mark'), next = r('#btn-opening-next'), skip = r('#btn-opening-skip');
      const text = document.querySelector('.opening-line');
      const range = document.createRange(); range.selectNodeContents(text);
      const l = range.getBoundingClientRect();
      for (const [n, b] of Object.entries({ mark, next, skip, line: l.width ? l : null })) if (b && (b.left < -1 || b.top < -1 || b.right > W + 1 || b.bottom > H + 1)) out.push(`${n} ${Math.round(b.left)},${Math.round(b.top)},${Math.round(b.right)},${Math.round(b.bottom)}`);
      if (l.width && next && l.right > next.left && l.bottom > next.top && l.top < next.bottom) out.push('line over the buttons');
      if (mark && next && mark.bottom > next.top) out.push('name over the buttons');
      return out;
    });
    for (const size of [[1280, 800], [1920, 1080], [2560, 1080], [1024, 576], [844, 390], [390, 844]]) {
      const { page, context } = await open({ size });
      await page.waitForSelector('.opening .sewn');
      await page.waitForTimeout(1200);
      const a = await inside(page);
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `name-${size.join('x')}.png`) });
      await page.keyboard.press('Enter');
      await line(page, LINES[0]);
      const b = await inside(page);
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `world-${size.join('x')}.png`) });
      check(`16 ${size.join(' × ')}: name, line and buttons inside the window, apart from each other`, a.length + b.length === 0, [...a, ...b].join(' | '));
      if (size[0] === 1024) {
        await page.setViewportSize({ width: 1500, height: 640 });
        await page.waitForTimeout(500);
        const c = await inside(page);
        check('16 the window changes size in the middle: still in place', c.length === 0, c.join(' | '));
      }
      await context.close();
    }
    const { page, context } = await open({ still: true });
    await page.waitForSelector('.opening.still');
    await page.keyboard.press('Enter');
    await line(page, LINES[0]);
    check('16 reduced motion: the cloth fades and does not travel', await page.evaluate(() => getComputedStyle(document.querySelector('.fold-top')).transform === 'none'));
    await page.keyboard.press('Escape');
    await atMenu(page);
    check('16 reduced motion: and the menu comes', true);
    await context.close();
  },

  /** 19 slow and missing files. */
  async slow() {
    const late = await open({ route: (page) => page.route(/char.*kaizz.*\.glb|kaizz.*\.glb/i, async (r) => { await new Promise((ok) => setTimeout(ok, 5000)); await r.continue(); }) });
    await late.page.waitForSelector('.opening');
    await late.page.keyboard.press('Enter');
    await line(late.page, LINES[0], 60000);
    check('19 the hero arrives late: the needle waits, then the world opens', true);
    await late.context.close();
    const gone = await open({ route: (page) => page.route(/kaizz.*\.glb/i, (r) => r.abort()) });
    await gone.page.waitForSelector('.opening');
    for (const l of LINES) await line(gone.page, l, 60000);
    await atMenu(gone.page);
    check('19 the hero never arrives: the opening still goes to its end', true);
    await gone.context.close();
  },

  /** 20 the work per frame in each shot, and what three viewings leave behind. */
  async stats() {
    for (const preset of ['low', 'medium', 'high']) {
      const { page, context, errors } = await open({ query: '?debug=1&seed=11', size: [1280, 720] });
      await page.evaluate((q) => { window.__kzs.stage.quality(q); window.__kzs.patchProfile({ openingSeen: true }); window.__kzs.save(); }, preset);
      const budget = await page.evaluate((q) => window.__kzs.renderBudget()[q], preset);
      const memory = [];
      for (let view = 0; view < (preset === 'low' ? 3 : 1); view++) {
        await page.locator('.menu-item', { hasText: 'Configurações' }).click();
        await page.locator('.tab', { hasText: 'Acessibilidade' }).click();
        await page.click('#set-opening');
        await page.waitForSelector('.opening');
        const worst = {};
        while (await page.locator('.opening').count()) {
          const s = await page.evaluate(() => ({ o: window.__kzs.state().opening, r: window.__kzs.renderStats() }));
          if (s.o?.phase === 'playing' && s.o.beat !== 'title') { const w = worst[s.o.beat] ??= { calls: 0, triangles: 0, points: 0 }; for (const k of Object.keys(w)) w[k] = Math.max(w[k], s.r[k] ?? 0); }
          await page.waitForTimeout(120);
        }
        await atMenu(page);
        await page.waitForTimeout(800);
        memory.push(await page.evaluate(() => { const r = window.__kzs.renderStats(); return { geometries: r.geometries, textures: r.textures }; }));
        if (view === 0) for (const [beat, w] of Object.entries(worst)) {
          console.log(`      ${preset} · ${beat}: ${w.calls} draws of ${budget}, ${w.triangles} triangles, ${w.points} particles`);
          check(`20 ${preset} · ${beat}: within the draw budget`, w.calls > 0 && w.calls <= budget, `${w.calls} > ${budget}`);
        }
      }
      if (memory.length > 1) {
        console.log(`      memory after each viewing: ${JSON.stringify(memory)}`);
        check('20 three viewings leave nothing behind', memory[2].geometries <= memory[0].geometries + 2 && memory[2].textures <= memory[0].textures + 2, JSON.stringify(memory));
      }
      if (preset === 'low') {
        await page.evaluate(() => window.__kzs.startRun('char.kaizz'));
        await page.waitForTimeout(500);
        check('20 a game started afterwards has its damage numbers back', (await page.evaluate(() => window.__kzs.state())).numbers === true);
      }
      check(`20 ${preset}: no console errors`, errors.length === 0, errors[0]);
      await context.close();
    }
  },
};

const only = arg('only', '').split(',').filter(Boolean);
for (const [name, run] of Object.entries(FLOWS)) {
  if (only.length && !only.includes(name)) continue;
  console.log(`— ${name}`);
  try { await run(); } catch (e) { check(`${name}: ran to the end`, false, String(e.message).split('\n')[0]); }
}
await browser.close();
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
