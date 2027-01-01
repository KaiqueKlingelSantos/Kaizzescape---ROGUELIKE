// KAIZZESCAPE UI resolution matrix (visual mastering Phase 7, art bible §10).
// Captures every main screen at several resolutions, UI scales and both languages, and audits the DOM:
//   - clipped text (a text box narrower than its text, with overflow hidden or an ellipsis);
//   - spilled text (nowrap text wider than its box);
//   - visible text or controls outside the viewport (scroll containers excepted);
//   - the smallest rendered font size (the Steam Deck guideline asks for at least 9 px);
//   - overlaps between the HUD corner widgets;
//   - a primary action (.btn.primary) hidden by the viewport or a scroll container;
//   - an overflowing detail region ([data-scroll]) that PageDown/PageUp cannot scroll.
// Usage: npm run build && node e2e/uimatrix.mjs [--label phase7] [--only cfg1,cfg2] [--screens menu,hud]
// Output: e2e/artifacts/uimatrix/<label>/ (PNGs + report.json) and docs/visual/<label>/uimatrix-*.jpg (sheets).
// Exit code 1 when any check fails, so it can gate a commit.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const LABEL = arg('label', 'uimatrix');
const ONLY = arg('only', '') ? new Set(arg('only', '').split(',')) : null;
const SCREENS = arg('screens', '') ? new Set(arg('screens', '').split(',')) : null;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'e2e', 'artifacts', 'uimatrix', LABEL);
const sheetDir = path.join(root, 'docs', 'visual', LABEL);
mkdirSync(outDir, { recursive: true });
mkdirSync(sheetDir, { recursive: true });
const PORT = Number(arg('port', '4183'));
const BASE = `http://localhost:${PORT}/`;
/** Smallest acceptable rendered text, in CSS px (Steam Deck legibility guideline: 9 px at 1280×800). */
const MIN_FONT_PX = 9;

/** The matrix: every resolution at 100%, the scale extremes, and PT-BR (longer strings) at its worst. */
const CONFIGS = [
  { id: '1280x800', w: 1280, h: 800, scale: 1, locale: 'en-US' },
  { id: '1920x1080', w: 1920, h: 1080, scale: 1, locale: 'en-US' },
  { id: '2560x1440', w: 2560, h: 1440, scale: 1, locale: 'en-US' },
  { id: '3840x2160', w: 3840, h: 2160, scale: 1, locale: 'en-US' },
  { id: '2560x1080-21x9', w: 2560, h: 1080, scale: 1, locale: 'en-US' },
  { id: '1920x1080-ui80', w: 1920, h: 1080, scale: 0.8, locale: 'en-US' },
  { id: '1920x1080-ui150', w: 1920, h: 1080, scale: 1.5, locale: 'en-US' },
  { id: '1920x1080-ptbr', w: 1920, h: 1080, scale: 1, locale: 'pt-BR' },
  { id: '1280x800-ptbr-ui150', w: 1280, h: 800, scale: 1.5, locale: 'pt-BR' },
  { id: '1280x800-ptbr-text130', w: 1280, h: 800, scale: 1, locale: 'pt-BR', settings: { textScale: 1.3, highContrast: true } },
  { id: '1280x800-ui80', w: 1280, h: 800, scale: 0.8, locale: 'en-US' },
].filter((c) => !ONLY || ONLY.has(c.id));

/** Pieces for the equipment screens: every slot, every rarity, the longest texts. */
const piece = (uid, def, rarity, rolls = [], temper = 0) => ({ uid, def: `gear.${def}`, rarity, temper, rolls: rolls.map((a, i) => ({ affix: `affix.${a}`, q: 0.4 + i * 0.4 })) });
const WORN = [piece('a.1', 'sanguine_edge', 'legendary', ['might', 'edge']), piece('a.2', 'iron_brow', 'rare', ['guard']), piece('a.3', 'colossus_cage', 'legendary', ['health', 'ward']), piece('a.4', 'quick_wraps', 'epic', ['edge', 'ruin'], 2), piece('a.5', 'last_breath', 'legendary', ['mend', 'shuttle']), piece('a.6', 'duelist_band', 'uncommon', ['weave'])];
const PACK = [piece('a.7', 'toll_pike', 'common'), piece('a.8', 'storm_codex', 'legendary', ['weave', 'lightning']), piece('a.9', 'arcanist_mantle', 'epic', ['mana', 'ward']), piece('a.10', 'root_greaves', 'rare', ['guard']), piece('a.11', 'needle_pair', 'uncommon', ['edge']), piece('a.12', 'convergence', 'legendary', ['potency', 'fire'])];

async function waitForServer(url, ms = 30000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { if ((await fetch(url)).ok) return true; } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(root, arg('dist', 'dist'))], { cwd: root, stdio: ['ignore', 'ignore', 'pipe'] });
let serverErr = '';
server.stderr.on('data', (d) => { serverErr += d; });
const cleanup = () => { try { server.kill(); } catch { /* gone */ } };
process.on('exit', cleanup);

const gl = process.env.E2E_GPU ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const stage = (page, fn, ...args) => page.evaluate(([f, a]) => window.__kzs.stage[f](...a), [fn, args]);
const settle = (page, ms = 0) => page.waitForTimeout(ms).then(() => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));

const inHearth = (page) => page.waitForFunction(() => { const s = window.__kzs.state(); return s.state === 'run' && s.hub === true && s.screens === 0; }, null, { timeout: 60000 });
/** Stands at a Hearth station's prompt, presses Interact and waits for its screen. */
async function useStation(page, id, selector) {
  await stage(page, 'station', id);
  await page.waitForTimeout(300);
  await page.keyboard.press('KeyE');
  await page.waitForSelector(selector);
  await page.waitForTimeout(700);
}

/** Runs in the page: audits the visible UI under #ui. */
function audit() {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const ui = document.getElementById('ui');
  const out = { clipped: [], spilled: [], offscreen: [], overlaps: [], minFont: Infinity, minFontEl: '' };
  const hidden = (el) => {
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const c = getComputedStyle(e);
      if (c.display === 'none' || c.visibility === 'hidden' || Number(c.opacity) === 0) return true;
    }
    return false;
  };
  const label = (el) => {
    const cls = typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).join('.')}` : '';
    return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${cls} "${(el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 48)}"`;
  };
  const scroller = (el) => {
    for (let e = el.parentElement; e && e !== ui; e = e.parentElement) {
      const c = getComputedStyle(e);
      if (/(auto|scroll)/.test(`${c.overflowX} ${c.overflowY}`)) return e;
    }
    return null;
  };
  for (const el of ui.querySelectorAll('*')) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || hidden(el)) continue;
    const cs = getComputedStyle(el);
    const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (hasText) {
      const fs = parseFloat(cs.fontSize);
      if (fs < out.minFont) { out.minFont = fs; out.minFontEl = label(el); }
      if (cs.display !== 'inline' && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) {
        if (cs.overflowX !== 'visible' || cs.textOverflow === 'ellipsis') out.clipped.push(label(el));
        else if (cs.whiteSpace === 'nowrap' || cs.whiteSpace === 'pre') out.spilled.push(label(el));
      }
    }
    const control = el.matches('button, input, select, [data-nav]');
    if ((hasText || control) && !scroller(el) && (r.right > W + 1 || r.bottom > H + 1 || r.left < -1 || r.top < -1)) {
      out.offscreen.push(`${label(el)} [${Math.round(r.left)},${Math.round(r.top)} → ${Math.round(r.right)},${Math.round(r.bottom)}]`);
    }
  }
  // HUD corner widgets must never overlap each other.
  const boxes = ['.hud-tl', '.hud-tr', '#hud .boss.visible', '.hud-bottom', '.hints', '.toasts']
    .map((sel) => [sel, document.querySelector(sel)])
    .filter(([, el]) => el && !hidden(el))
    .map(([sel, el]) => [sel, el.getBoundingClientRect()])
    .filter(([, r]) => r.width > 0 && r.height > 0);
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const [a, ra] = boxes[i];
      const [b, rb] = boxes[j];
      const ix = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const iy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (ix > 1 && iy > 1) out.overlaps.push(`${a} × ${b} (${Math.round(ix)}×${Math.round(iy)} px)`);
    }
  }
  // Focus (ART_BIBLE §10.1): the focused control of the top screen draws the shared accent ring, and no
  // tooltip opens by itself when a screen opens.
  out.focus = '';
  const screens = [...ui.querySelectorAll('.screen, .modal-backdrop')].filter((s) => !hidden(s) && !s.inert && !s.classList.contains('leaving'));
  const top = screens[screens.length - 1];
  if (top && top.querySelector('[data-nav]')) {
    const a = document.activeElement;
    if (!a || !top.contains(a) || !a.matches('[data-nav]')) out.focus = 'no focused control on the top screen';
    else {
      const c = getComputedStyle(a);
      const ring = [a, ...a.children].some((e) => /124, 243, 255/.test(getComputedStyle(e).boxShadow)) || (c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) > 0);
      if (!ring) out.focus = `no focus ring on ${label(a)}`;
    }
  }
  // A tooltip under the mouse cursor is hover, not a tooltip that opened by itself.
  const tip = document.querySelector('.tooltip.show');
  const hovered = document.activeElement && document.activeElement.matches(':hover');
  out.tip = tip && !hidden(tip) && !hovered ? label(tip) : '';
  // The top screen's primary action (.btn.primary) must be fully visible without scrolling: inside the
  // viewport and inside the visible box of every scroll container around it (hub spec H2, UI scale 150%).
  out.hiddenPrimary = '';
  const primary = top ? [...top.querySelectorAll('.btn.primary')].find((b) => !hidden(b)) : null;
  if (primary) {
    const r = primary.getBoundingClientRect();
    let box = { left: 0, top: 0, right: W, bottom: H };
    for (let e = primary.parentElement; e && e !== ui; e = e.parentElement) {
      const c = getComputedStyle(e);
      if (!/(auto|scroll|hidden|clip)/.test(`${c.overflowX} ${c.overflowY}`)) continue;
      const q = e.getBoundingClientRect();
      box = { left: Math.max(box.left, q.left), top: Math.max(box.top, q.top), right: Math.min(box.right, q.right), bottom: Math.min(box.bottom, q.bottom) };
    }
    if (r.left < box.left - 1 || r.top < box.top - 1 || r.right > box.right + 1 || r.bottom > box.bottom + 1) out.hiddenPrimary = label(primary);
  }
  if (out.minFont === Infinity) out.minFont = 0;
  return out;
}

const report = [];
const shots = [];
let failures = 0;

/** A screen's overflowing detail region ([data-scroll]) must scroll from the keyboard (PageDown/PageUp, the
 *  same path as the gamepad's right stick), since its text has no focusable control. Returns '' when fine. */
async function scrollCheck(page) {
  const region = () => {
    const screens = [...document.querySelectorAll('#ui .screen')].filter((s) => !s.inert && !s.classList.contains('leaving'));
    const r = screens[screens.length - 1]?.querySelector('[data-scroll]');
    return r && r.scrollHeight > r.clientHeight + 1 ? r.scrollTop : null;
  };
  const before = await page.evaluate(region);
  if (before === null) return '';
  await page.keyboard.press('PageDown');
  const down = await page.evaluate(region);
  await page.keyboard.press('PageUp');
  const up = await page.evaluate(region);
  if (!(down > before)) return `PageDown did not scroll the detail region (${before} → ${down})`;
  if (!(up < down)) return `PageUp did not scroll back (${down} → ${up})`;
  return '';
}

async function shot(page, cfg, screen) {
  if (SCREENS && !SCREENS.has(screen)) return;
  await settle(page, 350);
  const file = path.join(outDir, `${cfg.id}--${screen}.png`);
  await page.screenshot({ path: file });
  const a = await page.evaluate(audit);
  a.scroll = await scrollCheck(page);
  const fail = a.clipped.length + a.spilled.length + a.offscreen.length + a.overlaps.length + (a.minFont && a.minFont < MIN_FONT_PX ? 1 : 0)
    + (a.focus ? 1 : 0) + (a.tip ? 1 : 0) + (a.hiddenPrimary ? 1 : 0) + (a.scroll ? 1 : 0);
  failures += fail ? 1 : 0;
  report.push({ config: cfg.id, screen, ...a });
  shots.push({ cfg: cfg.id, screen, file, fail });
  const issues = [
    ...a.clipped.map((x) => `clipped ${x}`),
    ...a.spilled.map((x) => `spilled ${x}`),
    ...a.offscreen.map((x) => `offscreen ${x}`),
    ...a.overlaps.map((x) => `overlap ${x}`),
    ...(a.minFont && a.minFont < MIN_FONT_PX ? [`font ${a.minFont.toFixed(1)} px < ${MIN_FONT_PX} px: ${a.minFontEl}`] : []),
    ...(a.focus ? [`focus: ${a.focus}`] : []),
    ...(a.tip ? [`tooltip open by itself: ${a.tip}`] : []),
    ...(a.hiddenPrimary ? [`primary action not fully visible: ${a.hiddenPrimary}`] : []),
    ...(a.scroll ? [`scroll: ${a.scroll}`] : []),
  ];
  console.log(`${fail ? 'FAIL' : 'ok  '} ${cfg.id.padEnd(20)} ${screen.padEnd(10)} min font ${a.minFont.toFixed(1)} px${issues.length ? `\n       ${issues.slice(0, 8).join('\n       ')}` : ''}`);
}

async function runConfig(browser, cfg) {
  const context = await browser.newContext({ viewport: { width: cfg.w, height: cfg.h }, deviceScaleFactor: 1, locale: cfg.locale });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}?debug=1&seed=8919&floors=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 60000 });
  // The UI is DOM: the 3D backdrop stays on the cheapest preset so 4K frames stay fast under SwiftShader.
  await stage(page, 'quality', 'low');
  await stage(page, 'uiScale', cfg.scale);
  if (cfg.settings) await stage(page, 'settings', cfg.settings);
  // A portal whose chronicle was never read opens the codex in place of its panel (CHRONICLES_SPEC R3): this script checks the panel.
  await page.evaluate(() => { const c = window.__kzs.profile().chronicles; window.__kzs.patchProfile({ chronicles: { ...c, read: ['biome.forgotten_forest'] } }); });
  await page.waitForTimeout(1500);
  await shot(page, cfg, 'menu');
  // Play lands in the Hearth; its stations open the screens (spec HUB_AND_PROGRESSION D9, D14).
  await page.click('#btn-new-run');
  await inHearth(page);
  for (const [id, sel, name] of [['station.seam.forgotten_forest', '.seam-panel', 'seam'], ['station.seam.traversal', '.seam-panel', 'seam-sealed'], ['station.forge', '.upgrade-card', 'forge'], ['station.peddler', '.upgrade-card', 'peddler']]) {
    await useStation(page, id, sel);
    await shot(page, cfg, name);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
  }
  // The arsenal: pieces brought home, some worn, one chosen.
  if (!SCREENS || SCREENS.has('arsenal') || SCREENS.has('arsenal-piece')) {
    await page.evaluate((items) => window.__kzs.patchProfile({ arsenal: { items, filings: 40, serial: 20, loadouts: { 'char.kaizz': { weapon: 'a.1', head: 'a.2', body: 'a.3', hands: 'a.4', neck: 'a.5', ring: 'a.6' } } } }), [...WORN, ...PACK]);
    await page.keyboard.press('Tab');
    await page.waitForSelector('.wardrobe');
    await page.waitForTimeout(700);
    await shot(page, cfg, 'arsenal');
    await page.click('.gear-pack [data-uid="a.9"]');
    await shot(page, cfg, 'arsenal-piece');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
  }
  await useStation(page, 'station.hall', '.char-card');
  await shot(page, cfg, 'chars');
  await page.keyboard.press('Escape');
  await inHearth(page);
  await page.evaluate(() => window.__kzs.toMenu());
  await page.waitForSelector('#btn-new-run');
  await page.waitForTimeout(500);
  const items = page.locator('.menu-item');
  await items.nth(1).click();
  await page.waitForTimeout(700);
  await shot(page, cfg, 'sanctum');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await items.nth(3).click();
  await page.waitForTimeout(700);
  await shot(page, cfg, 'settings');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);

  await stage(page, 'start');
  await stage(page, 'freeze', true);
  await stage(page, 'setGod', true);
  await stage(page, 'loom', ['sigil.twin_cast', 'sigil.element.fire', 'sigil.spark_bolt', 'sigil.homing', 'sigil.element.ice', 'sigil.prism_lance']);
  await stage(page, 'teleport', 'combat', { quiet: true });
  await stage(page, 'seconds', 0.5);
  await shot(page, cfg, 'hud');
  await stage(page, 'boss', 1);
  await stage(page, 'seconds', 3);
  await shot(page, cfg, 'hud-boss');
  // Reward cards: one painting per rarity frame, then relics.
  for (const [name, offer] of [['choice', { kind: 'sigilChoice', choices: ['sigil.gravity_well', 'sigil.multishot', 'sigil.fusion.starfall'] }], ['choice-relic', { kind: 'relicChoice', choices: [] }]]) {
    offer.choices = await page.evaluate((o) => (o.kind === 'relicChoice' ? window.__kzs.relicIds().filter((_, i) => i % 13 === 0).slice(0, 3) : o.choices), offer);
    await page.evaluate((o) => window.__kzs.debugLoot({ offer: o }), offer);
    await page.waitForSelector('.choice-card');
    await page.waitForTimeout(700);
    await shot(page, cfg, name);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
  }
  for (const [name, offer] of [['find', { kind: 'gearDrop', gear: [PACK[1]] }], ['find-boss', { kind: 'gearDrop', gear: [PACK[2], PACK[5]] }], ['find-shop', { kind: 'shopGear', gear: [PACK[0]], price: 9999 }]]) {
    if (SCREENS && !SCREENS.has(name)) continue;
    await page.evaluate((o) => window.__kzs.debugLoot({ offer: o }), offer);
    await page.waitForSelector('.gear-find');
    await page.waitForTimeout(700);
    await shot(page, cfg, name);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
  }
  if (!SCREENS || SCREENS.has('gear')) {
    await page.evaluate((gear) => window.__kzs.debugLoot({ gear }), PACK);
    await stage(page, 'open', 'loom');
    await page.waitForTimeout(500);
    await page.keyboard.press('KeyE');
    await page.click('.tabs .tab:nth-child(2)');
    await page.waitForSelector('.wardrobe');
    await page.focus('.gear-pack .gear-chip');
    await shot(page, cfg, 'gear');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
  }
  // The knot of paths: three cards for a sigil of this Loom, then the Loom with the marked sigil (LOOM_2 §6).
  await page.evaluate(() => window.__kzs.debugLoot({ offer: { kind: 'pathKnot', choices: [] } }));
  await page.waitForSelector('.path-card');
  await page.waitForTimeout(700);
  await shot(page, cfg, 'path');
  await page.click('[data-choice="path.spark_bolt.chain_reaction"]');
  await page.waitForTimeout(700);
  await stage(page, 'open', 'loom');
  await page.waitForTimeout(700);
  await shot(page, cfg, 'loom');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await stage(page, 'open', 'map');
  await page.waitForTimeout(700);
  await shot(page, cfg, 'map');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  // A long journey's bag: the pause must show what every relic does (UX-7).
  await page.evaluate(() => { const run = window.__kzs.world().run; for (const id of window.__kzs.relicIds().filter((_, i) => i % 3 === 0).slice(0, 12)) if (!run.relics.includes(id)) run.relics.push(id); });
  await stage(page, 'open', 'pause');
  await page.waitForTimeout(700);
  await shot(page, cfg, 'pause');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await stage(page, 'freeze', false);
  await stage(page, 'finish', true);
  await page.waitForFunction(() => window.__kzs.state().state === 'results', null, { timeout: 20000 });
  await page.waitForTimeout(2600);
  await shot(page, cfg, 'victory');
  // A real death, by a real blow: the panel must name both (UX-6).
  if (!SCREENS || SCREENS.has('defeat')) {
    await stage(page, 'start');
    await stage(page, 'teleport', 'combat', { quiet: true });
    await page.evaluate(() => { const run = window.__kzs.world().run; for (const id of window.__kzs.relicIds().filter((_, i) => i % 5 === 0).slice(0, 8)) if (!run.relics.includes(id)) run.relics.push(id); });
    await stage(page, 'spawn', 'enemy.thornling', 1.6, 0);
    await stage(page, 'setGod', false);
    await page.evaluate(() => { const w = window.__kzs.world(); w.player.revives = 0; w.player.hp = 1; });
    await page.waitForFunction(() => window.__kzs.state().state === 'results', null, { timeout: 60000 });
    await page.waitForTimeout(2600);
    const cause = await page.evaluate(() => { const c = document.querySelector('.defeat-card'); return c && { ...c.dataset, text: c.innerText }; });
    if (!cause?.by?.startsWith('enemy.') || !cause.attack || !cause.text.trim()) { failures++; console.log(`FAIL ${cfg.id} defeat does not say what killed the hero: ${JSON.stringify(cause)}`); }
    const over = await page.evaluate(() => document.querySelectorAll('.toast').length);
    if (over) { failures++; console.log(`FAIL ${cfg.id} ${over} old notices over the results`); }
    await shot(page, cfg, 'defeat');
  }
  await context.close();
  if (errors.length) { failures++; console.log(`FAIL ${cfg.id} page errors:\n       ${errors.slice(0, 5).join('\n       ')}`); }
}

async function sheets(browser) {
  const byScreen = new Map();
  for (const s of shots) {
    if (!byScreen.has(s.screen)) byScreen.set(s.screen, []);
    byScreen.get(s.screen).push(s);
  }
  for (const [screen, list] of byScreen) {
    const items = list.map((s) => `<figure class="${s.fail ? 'fail' : ''}"><img src="${pathToFileURL(s.file).href}"><figcaption>${s.cfg}${s.fail ? ' — FAIL' : ''}</figcaption></figure>`).join('');
    const html = path.join(outDir, `sheet-${screen}.html`);
    writeFileSync(html, `<!doctype html><html><head><meta charset="utf-8"><style>
      body{margin:0;padding:20px;background:#101216;color:#e8e6e1;font:14px/1.35 system-ui,sans-serif}
      h1{font-size:18px;margin:0 0 14px;font-weight:600}
      .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;align-items:start}
      figure{margin:0;background:#1a1d23;border-radius:6px;overflow:hidden;border:2px solid transparent}
      figure.fail{border-color:#ff4d6d}
      img{display:block;width:100%;height:auto}
      figcaption{padding:5px 9px;font-size:12px;color:#c9c6bf}
    </style></head><body><h1>KAIZZESCAPE — ${LABEL} — UI matrix: ${screen}</h1><div class="grid">${items}</div></body></html>`);
    const page = await browser.newPage({ viewport: { width: 1800, height: 1000 }, deviceScaleFactor: 1 });
    await page.goto(pathToFileURL(html).href, { waitUntil: 'load' });
    await page.screenshot({ path: path.join(sheetDir, `uimatrix-${screen}.jpg`), fullPage: true, type: 'jpeg', quality: 80 });
    await page.close();
  }
}

(async () => {
  if (!(await waitForServer(BASE))) { console.error(`vite preview did not start (run npm run build)\n${serverErr}`); process.exit(2); }
  const browser = await chromium.launch({ args: gl });
  const t0 = Date.now();
  try {
    for (const cfg of CONFIGS) await runConfig(browser, cfg);
    await sheets(browser);
  } finally {
    await browser.close();
    cleanup();
  }
  writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  console.log(`\n${shots.length} screens, ${failures} failing, in ${((Date.now() - t0) / 1000).toFixed(0)} s → ${path.relative(root, outDir)}; sheets in ${path.relative(root, sheetDir)}`);
  process.exit(failures ? 1 : 0);
})();
