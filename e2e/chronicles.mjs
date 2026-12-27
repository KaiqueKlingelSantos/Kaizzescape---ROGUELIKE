// The Chronicles in the real build (docs/chronicles/CHRONICLES_SPEC.md §7): what the portal, the book, the lectern and the
// hero reveal do, and a picture of every page.
// Usage: npm run build && node e2e/chronicles.mjs [--flow [book|journey|worlds]] [--shots] [--only cfg,…] [--chapters id,…] [--no-pictures] [--dist folder] [--port n] [--out folder]
// `worlds` opens every portal and presents every hero. `--shots` walks every chapter's pages in every window and looks for
// words cut, covered or scrolled; `--no-pictures` keeps the look and skips the files. Without --flow or --shots both run. Exit code 1 when a check fails.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const has = (name) => process.argv.includes(`--${name}`);
const both = !has('flow') && !has('shots');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(arg('out', path.join(root, 'e2e', 'artifacts', 'chronicles')));
const PORT = Number(arg('port', '4201'));
const BASE = `http://localhost:${PORT}/`;
mkdirSync(OUT, { recursive: true });
let passed = 0, failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`); ok ? passed++ : failed++; };

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', arg('dist', 'dist')], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE)).ok) break; } catch { /* starting */ } await new Promise((r) => setTimeout(r, 250)); }

/** Everything found: the book as a player sees it after a long time. */
const WORLDS = ['forgotten_forest', 'abyssal_catacombs', 'crimson_citadel', 'arcane_ruins', 'void_dimension', 'prison_heart'];
const { TRACES } = await import('../src/data/traces.ts');
const HEROES = ['kaizz', 'brann', 'vessa', 'orin', 'sefa', 'ilune'];
const FULL = {
  unlockedCharacters: HEROES.map((h) => `char.${h}`), biomesCleared: WORLDS.map((w) => `biome.${w}`),
  discoveredRelics: ['relic.void_compass', 'relic.debtors_chain', 'relic.loomkeeper_seal', 'relic.weaver_thimble', 'relic.hungering_crown', 'relic.phase_anklet', 'relic.crimson_grail'],
  chronicles: {
    read: [], seen: [], heroesRevealed: HEROES.map((h) => `char.${h}`), secrets: WORLDS.map((w) => `biome.${w}`), heroRuns: Object.fromEntries(HEROES.map((h) => [`char.${h}`, 8])),
    traces: TRACES.map((t) => (t.answers ? `${t.id}:${t.answers[1]}` : t.hero ? `${t.id}:own` : t.id)),
    bosses: ['warden', 'morvane', 'hemora', 'archivist', 'unraveler', 'sovereign', 'echo'].map((n) => `enemy.${n}`), creatures: ['inverse_shard', 'light_devourer', 'unthreaded_weaver', 'broken_hourglass', 'crawler', 'lamplighter', 'echo_thief', 'carillon', 'thornling', 'sporecaster', 'duskstalker', 'barkhide', 'shaman', 'gloomwing', 'bramblebomb', 'lantern_stag', 'shieldbearer', 'gargoyle', 'standard_bearer', 'executioner', 'wandering_glyph', 'prism_sentinel', 'bibliophage', 'scribe'].map((n) => `enemy.${n}`),
  },
};

async function open(browser, o = {}) {
  const page = await browser.newPage({ viewport: { width: o.w ?? 1280, height: o.h ?? 720 }, locale: o.locale ?? 'en-US', hasTouch: !!o.touch, reducedMotion: o.still ? 'reduce' : 'no-preference' });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('requestfailed', (r) => errors.push(`request failed: ${r.url()}`));
  await page.goto(`${BASE}?debug=1&seed=8919`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs);
  // A player who has fought once: a newcomer's very first portal shows one page (R3, checked by lessons.mjs).
  await page.evaluate((p) => window.__kzs.patchProfile({ runs: 1, ...p }), o.patch ?? {});
  if (o.scale) await page.evaluate((k) => window.__kzs.stage.uiScale(k), o.scale);
  const state = () => page.evaluate(() => window.__kzs.state());
  const profile = () => page.evaluate(() => window.__kzs.profile());
  const until = (fn, a, ms = 20000) => page.waitForFunction(fn, a, { timeout: ms, polling: 50 });
  const hearth = async () => { await page.evaluate(() => window.__kzs.startHearth('char.kaizz')); await until(() => window.__kzs.state().hub === true); };
  const station = async (id) => {
    await page.evaluate((s) => window.__kzs.stage.station(s), id);
    for (let i = 0; i < 12 && (await state()).screens === 0; i++) { await page.keyboard.press('KeyE'); await page.waitForTimeout(150); }
  };
  /** The book, open and at rest. */
  const openedBook = (sel = '.chronicle') => page.waitForSelector(`${sel}.opened .book`);
  /** Which page is open once the leaf has settled. */
  const pageId = async () => { await until(() => !document.querySelector('.leaf') && document.querySelectorAll('.book > .spread').length === 1); return page.locator('.book > .spread').getAttribute('data-page'); };
  return { page, errors, state, profile, until, hearth, station, openedBook, pageId };
}

const gl = process.env.E2E_GPU ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await chromium.launch({ args: [...gl, '--autoplay-policy=no-user-gesture-required'] });

/** The book itself: opening, turning, closing, and what it leaves behind. */
async function bookFlow() {
  const g = await open(browser, { w: 960, h: 540 });
  const { page } = g;
  await g.hearth();
  const before = await g.profile();
  await g.station('station.seam.forgotten_forest');
  await g.openedBook();
  check('an unread portal opens its chronicle', (await g.pageId()) === 'discovery');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight'); // a second press cuts the turn short and starts the next one
  check('keys turn pages, and a press during a turn is not lost', (await g.pageId()) === 'corruption', await g.pageId());
  await page.keyboard.press('ArrowLeft');
  check('the previous page comes back', (await g.pageId()) === 'past');
  await page.click('#btn-book-next');
  check('the button turns the page', (await g.pageId()) === 'corruption');
  const box = await page.locator('.book').boundingBox();
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height / 2);
  await page.mouse.down(); await page.mouse.move(box.x + box.width * 0.4, box.y + box.height / 2, { steps: 4 }); await page.mouse.up();
  check('a drag turns the page', (await g.pageId()) === 'inhabitants', await g.pageId());
  await page.keyboard.press('Escape');
  await g.until(() => window.__kzs.state().screens === 0);
  const after = await g.profile();
  check('closing the book changes nothing', JSON.stringify(after) === JSON.stringify(before) && (await g.state()).hub === true);

  // Twenty openings leave nothing behind.
  const count = () => page.evaluate(() => ({ nodes: document.querySelectorAll('*').length, anims: document.getAnimations().filter((a) => a.playState === 'running').length }));
  await page.waitForTimeout(500);
  const n0 = await count();
  for (let i = 0; i < 20; i++) {
    await g.station('station.seam.forgotten_forest');
    await page.waitForSelector('.chronicle .book');
    if (i % 2) await g.openedBook(); else await page.keyboard.press('ArrowRight'); // half of them cut the opening short
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('Escape');
    if (await page.evaluate(() => window.__kzs.state().screens)) await page.keyboard.press('Escape');
    await g.until(() => window.__kzs.state().screens === 0 && !document.querySelector('.chronicle'));
  }
  await page.waitForTimeout(400);
  const n1 = await count();
  check('opening and closing it 20 times leaves nothing behind', n1.nodes <= n0.nodes + 2 && n1.anims <= n0.anims + 1, `${n0.nodes} → ${n1.nodes} nodes, ${n0.anims} → ${n1.anims} animations`);

  check('no console error (book)', g.errors.length === 0, g.errors.slice(0, 3).join(' | '));
  await page.close();
}

async function journey() {
  const g = await open(browser, { w: 960, h: 540 });
  const { page } = g;
  await g.hearth();
  await page.evaluate(() => window.__kzs.stage.station('station.codex'));
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(OUT, 'lectern.png') });
  // To the last page and into the Forest. Any frame of the way shows a picture or the world.
  await g.station('station.seam.forgotten_forest');
  await g.openedBook();
  for (let i = 0; i < 5; i++) { await page.keyboard.press('ArrowRight'); await g.pageId(); }
  check('the last page is the boss', (await g.pageId()) === 'omen', (await page.locator('.book > .spread .boss-name').first().textContent()) ?? '');
  check('the last button starts the expedition', (await page.locator('#btn-book-next').getAttribute('data-last')) === 'true');
  // The way in is held twice for a picture: while the plate grows, and while it lets the world through.
  await page.evaluate(() => {
    const hold = (el, ms, name) => requestAnimationFrame(() => { for (const a of el.getAnimations({ subtree: name === 'grow' })) { a.pause(); a.currentTime = ms; } window.__held = name; });
    new MutationObserver(() => {
      const p = document.querySelector('.passage');
      if (!p) return;
      if (!window.__held) { window.__held = 'soon'; hold(p, 330, 'grow'); }
      if (p.classList.contains('leaving') && window.__held === 'resumed') { window.__held = 'soon'; hold(p, 330, 'fade'); }
    }).observe(document.body, { childList: true, subtree: true, attributes: true });
  });
  await page.keyboard.press('Enter');
  await g.until(() => window.__held === 'grow');
  await page.screenshot({ path: path.join(OUT, 'passage-1.png') });
  await page.evaluate(() => { window.__held = 'resumed'; for (const a of document.querySelector('.passage').getAnimations({ subtree: true })) a.play(); });
  await g.until(() => window.__held === 'fade');
  await page.screenshot({ path: path.join(OUT, 'passage-2.png') });
  check('the floor is already there when the picture fades', (await g.state()).hub === false);
  await page.evaluate(() => { for (const a of document.querySelector('.passage').getAnimations()) a.play(); });
  await g.until(() => !document.querySelector('.passage'));
  const s = await g.state();
  check('the expedition is the portal\'s world, and the picture is gone', s.state === 'run' && s.biome === 'biome.forgotten_forest' && s.screens === 0, `${s.biome}`);
  check('the chapter counts as read', (await g.profile()).chronicles.read.includes('biome.forgotten_forest'));
  await page.evaluate(() => window.__kzs.clear(true));
  await g.until(() => window.__kzs.state().state === 'results', null, 40000);
  const won = await g.profile();
  check('the first clear unlocks Orin and records the boss', won.unlockedCharacters.includes('char.orin') && won.chronicles.bosses.includes('enemy.warden'));
  await page.waitForTimeout(700);
  await page.click('#btn-result-hearth');
  await page.waitForSelector('.reveal');
  await page.waitForTimeout(1900);
  await page.screenshot({ path: path.join(OUT, 'reveal.png') });
  check('back in the Hearth, Orin is revealed', (await page.locator('.reveal-name').textContent()) === 'Orin');
  await page.click('#btn-reveal-read');
  await g.openedBook('.mode-hero');
  check('the reveal opens the hero\'s chapter', (await g.pageId()) === 'origin');
  await page.click('#btn-book-skip');
  await g.until(() => window.__kzs.state().screens === 0);
  const met = await g.profile();
  check('skipping keeps the hero and closes the reveal for good', met.unlockedCharacters.includes('char.orin') && met.chronicles.heroesRevealed.includes('char.orin'));
  const at = await g.state();
  await page.keyboard.down('KeyS');
  await g.until((from) => { const now = window.__kzs.state(); return Math.hypot(now.px - from.px, now.py - from.py) > 0.4; }, at, 8000).catch(() => {});
  await page.keyboard.up('KeyS');
  const walked = await g.state();
  check('the controls come back', Math.hypot(walked.px - at.px, walked.py - at.py) > 0.4);

  await g.station('station.seam.forgotten_forest');
  await page.waitForSelector('.seam-panel');
  check('a read portal shows its panel, with a way back to the chronicle', (await page.locator('#btn-read-chronicle').count()) === 1 && (await page.locator('#btn-enter-seam').count()) === 1);
  await page.keyboard.press('Escape');
  await g.until(() => window.__kzs.state().screens === 0);
  await g.station('station.codex');
  await page.waitForSelector('.codex-card');
  check('the lectern lists the worlds with what was found', /\d+ of \d+/.test((await page.locator('.codex-count').first().textContent()) ?? ''), (await page.locator('.codex-count').first().textContent()) ?? '');
  await page.keyboard.press('Enter');
  await g.openedBook('.mode-codex');
  let sealed = 0, seen = 0;
  for (let i = 0; i < 12; i++) {
    await g.pageId(); seen++;
    const text = await page.locator('.book > .spread.sealed .page-text').allTextContents();
    if (text.length) { sealed++; if (!text[0].trim()) check('a sealed page names its condition', false); }
    if ((await page.locator('#btn-book-next').getAttribute('data-last')) === 'true') break;
    await page.keyboard.press('ArrowRight');
  }
  check('the codex binds the whole chapter, sealed pages with their condition', sealed >= 1 && seen === 10, `${seen} spreads, ${sealed} sealed`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await g.until(() => window.__kzs.state().screens === 0);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs);
  const kept = await g.profile();
  check('the codex survives a reload', kept.chronicles.read.includes('biome.forgotten_forest') && kept.chronicles.heroesRevealed.includes('char.orin'));
  check('no console error (journey)', g.errors.length === 0, g.errors.slice(0, 3).join(' | '));
  await page.close();
}

const CONFIGS = [
  { id: '1920x1080', w: 1920, h: 1080 },
  { id: '1280x720-pt', w: 1280, h: 720, locale: 'pt-BR' },
  { id: '1280x800-pt-150', w: 1280, h: 800, locale: 'pt-BR', scale: 1.5 },
  { id: '2560x1080', w: 2560, h: 1080 },
  { id: 'phone-pt', w: 390, h: 844, locale: 'pt-BR', touch: true },
  { id: 'phone-side-pt', w: 844, h: 390, locale: 'pt-BR', touch: true },
];

/** What a page gets wrong: words cut by their box, outside the window, or text that needs scrolling. */
const audit = () => {
  const out = [];
  for (const el of document.querySelectorAll('.chronicle :is(p, h2, h3, dt, dd, .btn, .folio, b)')) {
    if (el.closest('.leaf') || !el.textContent.trim()) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || getComputedStyle(el).visibility === 'hidden') continue;
    if (el.closest('[data-scroll]')) continue;
    if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) out.push(`outside: ${el.textContent.trim().slice(0, 40)}`);
    if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).display !== 'inline') out.push(`wide: ${el.textContent.trim().slice(0, 40)}`);
  }
  // The index is a list and may scroll; a page may not.
  for (const el of document.querySelectorAll('.chronicle [data-scroll]:not(.codex-shelf)')) if (!el.closest('.leaf') && el.scrollHeight > el.clientHeight + 1) out.push(`scrolls by ${el.scrollHeight - el.clientHeight}px: ${el.textContent.trim().slice(0, 30)}`);
  for (const img of document.querySelectorAll('.chronicle img')) if (img.complete && !img.naturalWidth) out.push(`picture missing: ${img.src}`);
  const small = Math.min(...[...document.querySelectorAll('.book > .spread :is(p, h3, dt)')].map((e) => parseFloat(getComputedStyle(e).fontSize)));
  if (small < 11) out.push(`small text ${small.toFixed(1)}px`);
  return out;
};

async function shots(c) {
  const g = await open(browser, { ...c, still: true, patch: FULL });
  const { page } = g;
  await g.hearth();
  const problems = [];
  const shot = async (name) => {
    await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.querySelectorAll('.chronicle img')].map((i) => i.decode().catch(() => {}))]));
    await page.waitForTimeout(120);
    for (const p of await page.evaluate(audit)) problems.push(`${name}: ${p}`);
    if (!has('no-pictures')) await page.screenshot({ path: path.join(OUT, `${c.id}-${name}.jpg`), quality: 88, type: 'jpeg' });
  };
  const book = async (prefix) => {
    for (let i = 0; i < 16; i++) {
      await shot(`${prefix}-${String(i + 1).padStart(2, '0')}-${await g.pageId()}`);
      if ((await page.locator('#btn-book-next').getAttribute('data-last')) === 'true') break;
      await page.click('#btn-book-next');
    }
  };
  await g.station('station.seam.forgotten_forest');
  await page.waitForSelector('.chronicle .book');
  await page.waitForTimeout(300);
  await shot('portal-discovery');
  await page.click('#btn-book-close');
  await g.until(() => window.__kzs.state().screens === 0);
  await g.station('station.codex');
  await page.waitForSelector('.codex-card');
  await page.waitForTimeout(300);
  await shot('codex');
  const wanted = arg('chapters', '') ? arg('chapters', '').split(',') : [...WORLDS, ...HEROES];
  let tab = 'biome', walked = 0;
  for (const id of [...WORLDS, ...HEROES].filter((x) => wanted.includes(x))) {
    const kind = WORLDS.includes(id) ? 'biome' : 'hero';
    if (kind !== tab) { await page.click(`#codex-tab-${kind}`); await shot(`codex-${kind}`); tab = kind; }
    await page.click(`[data-chapter="${kind === 'hero' ? 'char' : 'biome'}.${id}"]`);
    await page.waitForSelector('.mode-codex .book');
    await page.waitForTimeout(250);
    await book(id);
    walked++;
    await page.click('#btn-book-close');
    await g.until(() => !document.querySelector('.mode-codex'));
  }
  await page.evaluate(() => { const c = window.__kzs.profile().chronicles; window.__kzs.patchProfile({ chronicles: { ...c, heroesRevealed: c.heroesRevealed.filter((x) => x !== 'char.vessa') } }); });
  await page.evaluate(() => window.__kzs.startHearth('char.kaizz'));
  await page.waitForSelector('.reveal');
  await page.waitForTimeout(300);
  await shot('reveal');
  check(`${c.id}: nothing cut, covered or missing in ${walked} chapters`, problems.length === 0 && g.errors.length === 0, [...problems, ...g.errors].join(' | '));
  await page.close();
}

/** Every portal opens its own chapter and starts its own world; every hero who arrives is presented once. */
async function worlds() {
  const names = new Set();
  for (const w of WORLDS) {
    const g = await open(browser, { w: 960, h: 540, still: true, patch: { biomesCleared: WORLDS.slice(0, WORLDS.indexOf(w)).map((x) => `biome.${x}`), chronicles: { ...FULL.chronicles, read: [] } } });
    await g.hearth();
    await g.station(`station.seam.${w}`);
    await g.page.waitForSelector('.chronicle .book');
    const seen = [];
    for (let i = 0; i < 10; i++) {
      seen.push(await g.pageId());
      if ((await g.page.locator('#btn-book-next').getAttribute('data-last')) === 'true') break;
      await g.page.click('#btn-book-next');
    }
    const boss = (await g.page.locator('.book > .spread .boss-name').first().textContent()) ?? '';
    names.add(boss);
    await g.page.click('#btn-book-next');
    await g.until(() => window.__kzs.state().hub === false && window.__kzs.state().screens === 0 && !document.querySelector('.passage'), null, 40000);
    const s = await g.state();
    check(`${w}: six pages, then its own world`, seen.length === 6 && seen[5] === 'omen' && s.biome === `biome.${w}` && (await g.profile()).chronicles.read.includes(`biome.${w}`) && g.errors.length === 0, `${boss} → ${s.biome} ${g.errors.slice(0, 2).join(' | ')}`);
    await g.page.close();
  }
  check('six different bosses close the chapters', names.size === 6);

  const g = await open(browser, { w: 960, h: 540, still: true, patch: { ...FULL, chronicles: { ...FULL.chronicles, heroesRevealed: [] } } });
  await g.page.evaluate(() => window.__kzs.startHearth('char.kaizz'));
  const met = [];
  for (let i = 0; i < 8; i++) {
    const at = await g.page.waitForSelector('.reveal', { timeout: 6000 }).catch(() => null);
    if (!at) break;
    met.push((await g.page.locator('.reveal-name').textContent()) ?? '');
    if (i % 2) { await g.page.click('#btn-reveal-read'); await g.page.waitForSelector('.mode-hero .book'); await g.page.click('#btn-book-skip'); }
    else await g.page.click('#btn-reveal-skip');
    await g.until((n) => (document.querySelector('.reveal-name')?.textContent ?? '') !== n && !document.querySelector('.mode-hero'), met.at(-1));
  }
  await g.until(() => window.__kzs.state().screens === 0);
  check('five heroes are presented once each, in order, and the Hearth comes back', met.join() === 'Brann,Vessa,Orin,Sefa,Ilunë' && (await g.profile()).chronicles.heroesRevealed.length === 5, met.join());
  check('no console error (heroes)', g.errors.length === 0, g.errors.slice(0, 3).join(' | '));
  await g.page.close();
}

const part = arg('flow', '');
const only = arg('only', '') ? new Set(arg('only', '').split(',')) : null;
try {
  if (both || has('flow')) { if (!part || part === 'book') await bookFlow(); if (!part || part === 'journey') await journey(); if (!part || part === 'worlds') await worlds(); }
  if (both || has('shots')) for (const c of CONFIGS.filter((x) => !only || only.has(x.id))) await shots(c);
} catch (e) {
  check('the script reached its end', false, e.message.split('\n')[0]);
}
await browser.close();
console.log(`\n${passed}/${passed + failed} checks passed. Pictures: ${OUT}`);
process.exit(failed ? 1 : 0);
