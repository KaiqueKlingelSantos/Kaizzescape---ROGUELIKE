// Weapons and equipment at work (docs/equipment): each class striking, how the weapon is carried, and what lies on the floor.
// Usage: npm run build && node e2e/gear-tour.mjs --out <folder> [--only strikes,carried,ground] [--weapons turnkey_blade,…] [--hero kaizz] [--dist folder] [--port n] [--reduce]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(arg('out', path.join(root, 'e2e', 'artifacts', 'gear')));
const PORT = Number(arg('port', '4197'));
const ONLY = arg('only', 'strikes,carried,ground').split(',');
const HERO = arg('hero', 'kaizz');
const WEAPONS = arg('weapons', 'none,turnkey_blade,needle_pair,ashwood_crook,copyist_ledger,toll_pike').split(',');
const AT = [0, 2, 4, 7, 11];
const PIECES = arg('pieces', '') ? arg('pieces', '').split(',').map((p) => p.split(':')) : [['turnkey_blade', 'common'], ['needle_pair', 'uncommon'], ['void_catalyst', 'legendary'], ['storm_codex', 'legendary'], ['heron_lance', 'rare'], ['iron_brow', 'common'], ['colossus_cage', 'legendary'], ['harvest_hands', 'legendary'], ['hunter_boots', 'uncommon'], ['ember_locket', 'rare'], ['convergence', 'legendary'], ['arcanist_mantle', 'epic']];
mkdirSync(OUT, { recursive: true });

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(arg('dist', path.join(root, 'dist')))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];

const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 2 });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
const stage = (fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);
const still = async (name, clip) => {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.screenshot({ path: path.join(OUT, `${name}.png`), clip });
};
const item = (def, rarity, i) => ({ uid: `t.${i}`, def: `gear.${def}`, rarity, temper: 0, rolls: [] });

async function open() {
  await page.goto(`http://localhost:${PORT}/?debug=1&seed=8919&biome=biome.forgotten_forest`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
  await page.addStyleTag({ content: '.toasts, .toast, .banner, .prompt { display: none !important; }' });
  if (process.argv.includes('--reduce')) await page.evaluate(() => { const p = window.__kzs.profile(); window.__kzs.patchProfile({ settings: { ...p.settings, reduceFlashing: true } }); });
  // The authored body has to be there: the stand-in carries nothing.
  await stage('heroReady', `char.${HERO}`);
  await stage('start', `char.${HERO}`);
  await stage('freeze', true);
  await stage('quality', arg('preset', 'medium'));
  await stage('setGod', true);
}
let held = 0;
const hold = (def) => page.evaluate((it) => { const r = window.__kzs.world().run; if (it) { r.findGear(it); r.equip(it); } else if (r.worn.weapon) r.unequip('weapon'); }, def === 'none' ? null : item(def, 'rare', 100 + held++));

if (ONLY.includes('carried')) {
  await open();
  await stage('zoom', 4);
  for (const id of WEAPONS) {
    await hold(id);
    for (const [i, [dx, dy]] of [[3, 3], [-3, -3]].entries()) {
      await stage('script', { aimDx: dx, aimDy: dy });
      await stage('seconds', 0.4);
      await still(`carried-${id}-${i}`, { x: 330, y: 60, width: 300, height: 340 });
    }
  }
}
if (ONLY.includes('strikes')) {
  await open();
  for (const [dx, dy] of [[1.6, 0], [1.7, 1], [3, -0.2]]) await stage('spawn', 'enemy.thornling', dx, dy);
  await stage('seconds', 1.2);
  await stage('dummies', 1e6);
  await page.evaluate(() => { window.__hit = 0; window.__kzs.world().events.on('playerStrike', () => { window.__hit++; }); });
  for (const id of WEAPONS) {
    await stage('script', { aimDx: 3, aimDy: 0 });
    await hold(id);
    await stage('seconds', 0.7);
    await stage('script', { strikePressed: true, aimDx: 3, aimDy: 0 });
    await page.evaluate(() => { const n0 = window.__hit + 1; for (let n = 0; window.__hit < n0 && n < 200; n++) window.__kzs.stage.step(1); });
    for (const [i, at] of AT.entries()) {
      await stage('step', at - (AT[i - 1] ?? 0));
      await still(`strike-${id}-${i}`, { x: 330, y: 110, width: 400, height: 260 });
    }
  }
}
if (ONLY.includes('ground')) {
  await open();
  await page.evaluate((list) => {
    const w = window.__kzs.world(), room = w.floor.startRoom;
    list.forEach((it, i) => w.interactables.push({ id: w.nextId(), kind: 'gearDrop', x: w.player.x + ((i % 4) - 1.5) * 2.4, y: w.player.y + (Math.floor(i / 4) - 1) * 2.6, room, used: false, price: 0, itemId: null, choices: [], paid: false, gear: [it] }));
  }, PIECES.map(([d, r], i) => item(d, r, i)));
  await stage('seconds', 2.2);
  await still('ground', { x: 60, y: 0, width: 840, height: 540 });
  await stage('seconds', 1);
  await still('ground-turned', { x: 60, y: 0, width: 840, height: 540 });
}
await browser.close();
for (const e of errors) console.error(e);
process.exit(errors.length ? 1 : 0);
