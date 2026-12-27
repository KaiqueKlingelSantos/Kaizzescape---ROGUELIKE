// Exploration in the real game (docs/biome-exploration/VERTICAL_SLICE_PLAN.md, steps 5 and 6): each event and the root
// gate met with the keyboard, its price on screen checked against what is really paid.
// Usage: npm run build && node e2e/explore.mjs [--only lamp,voice,stone,shrine,gate,fire] [--shots folder] [--lang pt] [--dist folder] [--port n]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = arg('shots', '');
const PORT = Number(arg('port', '4196'));
const LANG = arg('lang', 'en');
/** A run seed whose first Forest floor holds the event (new profile, nothing seen yet). */
const SEEDS = { lamp: 7, voice: 3, stone: 4, shrine: 5, gate: 13, fire: 13 };
const ONLY = arg('only', Object.keys(SEEDS).join(',')).split(',');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(arg('dist', path.join(root, 'dist')))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const SCREEN = { event: '.event-panel', choice: '.choice-screen', map: '.map-screen' };
let failed = 0;
let passed = 0;
const check = (name, ok, detail = '') => { if (ok) passed++; else failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  (${detail})`}`); };

async function open(name) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: LANG === 'pt' ? 'pt-BR' : 'en-US' });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/?debug=1&explore=1&seed=${SEEDS[name]}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
  const stage = (fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);
  const state = () => page.evaluate(() => window.__kzs.state());
  await stage('start', 'char.kaizz');
  await stage('setGod', true);
  if (!SHOTS) await stage('quality', 'low');
  let n = 0;
  const shot = async (what) => {
    if (!SHOTS) return;
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SHOTS, `${name}-${LANG}-${n++}-${what}.png`) });
  };
  /** Waits for a screen (null: none left) and says whether it came. */
  const top = (screen) => page.waitForFunction(([sel]) => (sel ? !!document.querySelector(`.shown${sel}, .shown ${sel}`) : window.__kzs.state().screens === 0), [SCREEN[screen]], { timeout: 5000 }).then(() => true, () => false);
  /** Stands before the event and opens its screen with the interact key. */
  const meet = async (id) => {
    const at = await stage('feature', id);
    await page.waitForTimeout(400);
    await shot('place');
    await page.keyboard.press('KeyE');
    await top('event');
    return at;
  };
  const focus = () => page.evaluate(() => document.activeElement?.id || document.activeElement?.getAttribute('data-option') || document.activeElement?.getAttribute('data-pick'));
  /** Walks the focus to an option with the arrow keys and confirms it. */
  const choose = async (option) => {
    for (let i = 0; i < 6 && (await focus()) !== option; i++) await page.keyboard.press('ArrowUp');
    const reached = (await focus()) === option;
    await page.keyboard.press('Enter');
    return reached;
  };
  const lines = (option) => page.evaluate((o) => [...document.querySelectorAll(`[data-option="${o}"] .event-line`)].map((e) => e.textContent), option);
  return { page, stage, state, shot, top, meet, focus, choose, lines, end: async () => { check(`${name}: no console errors`, errors.length === 0, errors.slice(0, 2).join(' | ')); await context.close(); } };
}

const FLOWS = {
  async lamp() {
    const g = await open('lamp');
    await g.meet('event.forest.lamp');
    check('lamp: the event opens and Walk away has the focus', (await g.focus()) === 'btn-event-leave', await g.focus());
    await g.shot('screen');
    const before = await g.state();
    await g.choose('hang');
    check('lamp: an option that costs more gold than the hero has stays shut', (await g.top('event')) && (await g.state()).gold === before.gold);
    check('lamp: and says why', (await g.lines('hang')).length === 3, JSON.stringify(await g.lines('hang')));
    await g.page.keyboard.press('Escape');
    check('lamp: Escape walks away and play goes on', await g.top(null));
    await g.stage('give', 200);
    await g.meet('event.forest.lamp');
    const rich = await g.state();
    const price = Number((await g.lines('hang'))[0].match(/\d+/)[0]);
    await g.choose('hang');
    await g.top(null);
    check('lamp: hanging it costs exactly the price on screen', (await g.state()).gold === rich.gold - price, `${rich.gold} - ${price} = ${(await g.state()).gold}`);
    await g.shot('hung');
    await g.page.keyboard.press('KeyM');
    check('lamp: the map opens', await g.top('map'));
    await g.shot('map');
    await g.end();
  },
  async voice() {
    const g = await open('voice');
    await g.meet('event.forest.voice');
    await g.shot('screen');
    const all = await g.lines('answer');
    check('voice: the answer shows what comes later before it is taken', all.length === 2, JSON.stringify(all));
    await g.choose('answer');
    check('voice: answering opens the choice it promised', await g.top('choice'));
    await g.shot('choice');
    await g.end();
  },
  async stone() {
    const g = await open('stone');
    await g.meet('event.forest.stone');
    await g.shot('poor');
    check('stone: without the gold, resting is shut with its reason', (await g.lines('rest')).length === 3, JSON.stringify(await g.lines('rest')));
    await g.page.keyboard.press('Escape');
    await g.top(null);
    await g.stage('give', 0, ['sigil.heavy_orb', 'sigil.element.fire']);
    const bag = (await g.state()).bag;
    await g.meet('event.forest.stone');
    await g.shot('screen');
    await g.choose('leave');
    await g.page.waitForTimeout(150);
    await g.shot('bag');
    const pick = await g.focus();
    check('stone: it asks which sigil, focus on the first', bag.includes(pick), `${pick} of ${bag}`);
    await g.page.keyboard.press('Escape');
    check('stone: Escape goes back to the options, not out', (await g.top('event')) && (await g.focus()) === 'btn-event-leave');
    await g.choose('leave');
    await g.page.waitForTimeout(150);
    await g.page.keyboard.press('Enter');
    check('stone: the sigil leaves the bag and a choice opens', (await g.top('choice')) && (await g.state()).bag.length === bag.length - 1, JSON.stringify((await g.state()).bag));
    await g.page.keyboard.press('Escape');
    await g.top(null);
    await g.shot('left');
    await g.end();
  },
  async shrine() {
    const g = await open('shrine');
    await g.meet('event.shrine');
    await g.shot('screen');
    const before = await g.state();
    const cost = Number((await g.lines('offer'))[0].match(/\d+/)[0]);
    // The place answers before the relics open, and god mode would fill the health again meanwhile.
    await g.stage('setGod', false);
    await g.choose('offer');
    check('shrine: the relic choice opens', await g.top('choice'));
    check('shrine: it took exactly the health on screen', Math.abs(before.hp - cost - (await g.state()).hp) < 0.01, `${before.hp} - ${cost} vs ${(await g.state()).hp}`);
    await g.end();
  },
  async gate() {
    const g = await open('gate');
    await g.meet('event.gate.forest');
    await g.shot('screen');
    const before = await g.state();
    const cost = Number((await g.lines('blood'))[0].match(/\d+/)[0]);
    // God mode would fill the health again on the next step.
    await g.stage('setGod', false);
    await g.choose('blood');
    const paid = (await g.state()).hp;
    await g.top(null);
    await g.page.waitForTimeout(250);
    if (SHOTS) await g.page.screenshot({ path: path.join(SHOTS, `gate-${LANG}-sinking.png`) });
    check('gate: the roots took exactly the health on screen', Math.abs(before.hp - cost - paid) < 0.01, `${before.hp} - ${cost} vs ${paid}`);
    await g.page.waitForTimeout(1500);
    await g.shot('open');
    await g.end();
  },
  async fire() {
    const g = await open('fire');
    await g.stage('loom', ['sigil.spark_bolt']);
    await g.meet('event.gate.forest');
    const shut = await g.lines('fire');
    check('fire: burning needs fire in the Loom, and says so', shut.length === 4, JSON.stringify(shut));
    await g.page.keyboard.press('Escape');
    await g.top(null);
    await g.stage('loom', ['sigil.element.fire', 'sigil.spark_bolt']);
    await g.meet('event.gate.forest');
    const hp = (await g.state()).hp;
    await g.choose('fire');
    await g.top(null);
    await g.page.waitForTimeout(350);
    if (SHOTS) await g.page.screenshot({ path: path.join(SHOTS, `fire-${LANG}-burning.png`) });
    check('fire: burning costs no health', (await g.state()).hp >= hp);
    await g.end();
  },
};
const queue = [...ONLY];
await Promise.all([0, 1].map(async () => { for (let id = queue.shift(); id; id = queue.shift()) await FLOWS[id]().catch((e) => check(`${id}: ran to the end`, false, e.message.split('\n')[0])); }));
await browser.close();
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
