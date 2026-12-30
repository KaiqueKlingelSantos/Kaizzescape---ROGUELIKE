// Weapons and equipment at work (docs/equipment): each class striking, how the weapon is carried, and what lies on the floor.
// Usage: npm run build && node e2e/gear-tour.mjs --out <folder> [--only strikes,carried,ground] [--weapons turnkey_blade,…] [--hero kaizz] [--dist folder] [--port n] [--reduce] [--zoom 2] [--alone] [--blows 0,1,2,3,h] [--after 0.2,0.3] [--draft] [--dpr 2]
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
const AFTER = arg('after', '') ? arg('after', '').split(',').map(Number) : [];
const BLOWS = arg('blows', '0,1,2,3,h').split(',');
const ONLY = arg('only', 'strikes,carried,ground').split(',');
const HERO = arg('hero', 'kaizz');
const WEAPONS = arg('weapons', 'turnkey_blade,needle_pair,woodward_axe,toll_pike,ashwood_crook,copyist_ledger').split(',');
const PIECES = arg('pieces', '') ? arg('pieces', '').split(',').map((p) => p.split(':')) : [['turnkey_blade', 'common'], ['needle_pair', 'uncommon'], ['void_catalyst', 'legendary'], ['storm_codex', 'legendary'], ['heron_lance', 'rare'], ['iron_brow', 'common'], ['colossus_cage', 'legendary'], ['harvest_hands', 'legendary'], ['hunter_boots', 'uncommon'], ['ember_locket', 'rare'], ['convergence', 'legendary'], ['arcanist_mantle', 'epic']];
mkdirSync(OUT, { recursive: true });

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(arg('dist', path.join(root, 'dist')))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];

// `--draft`: small and quick, for looking at poses while working on them.
const DRAFT = process.argv.includes('--draft');
const page = await browser.newPage(DRAFT ? { viewport: { width: 480, height: 408 }, deviceScaleFactor: 1 } : { viewport: { width: 960, height: 540 }, deviceScaleFactor: Number(arg('dpr', '2')) });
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
  // Weapons are put away in the Hearth.
  await open();
  await stage('hearth', `char.${HERO}`);
  await stage('quality', arg('preset', 'medium'));
  await stage('hud', false);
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
  await stage('zoom', Number(arg('zoom', '2')));
  if (DRAFT) await stage('hud', false);
  if (!process.argv.includes('--alone')) for (const [dx, dy] of [[1.6, 0], [1.7, 1], [3, -0.2]]) await stage('spawn', 'enemy.thornling', dx, dy);
  await stage('seconds', 1.2);
  await stage('dummies', 1e6);
  const aim = { aimDx: Number(arg('dx', '3')), aimDy: Number(arg('dy', '0')) };
  // Foes go back to where they stood, so that every blow finds the same ones.
  await page.evaluate(() => { const w = window.__kzs.world(); window.__spots = w.actors.map((a) => [a, a.x, a.y]); });
  for (const id of WEAPONS) {
    await stage('script', aim);
    await hold(id);
    await stage('seconds', 0.7);
    const n = await page.evaluate(() => window.__kzs.world().run.moves?.combo.length ?? 0);
    for (let blow = 0; blow <= n; blow++) {
      const heavy = blow === n;
      // A blow left out is still struck, so that the sequence goes on.
      const seen = BLOWS.includes(heavy ? 'h' : String(blow));
      await page.evaluate(() => { for (const [a, x, y] of window.__spots) Object.assign(a, { x, y, kx: 0, ky: 0 }); });
      await stage('script', { ...aim, strikePressed: true, strikeHeld: heavy });
      await stage('step', 1);
      await stage('script', { ...aim, strikeHeld: heavy });
      // Frame by frame to a place in the blow; a gathered one is let go when it is full.
      for (const [i, [phase, part]] of [...(heavy ? [['gather', 1]] : [['wind', 0.6]]), ['active', 0.3], ['active', 0.8], ['recover', 0.35]].entries()) {
        await page.evaluate(([phase, part, heavy]) => {
          const { stage, world } = window.__kzs, s = world().swing;
          const order = ['gather', 'wind', 'active', 'recover', 'idle'];
          for (let k = 0; k < 240; k++) {
            if (s.phase === phase && (phase === 'gather' ? s.gathered : s.part) >= part) break;
            // A blow goes by in a few frames: past the place is near enough.
            if (phase !== 'gather' && order.indexOf(s.phase) > order.indexOf(phase)) break;
            stage.step(1);
          }
        }, [phase, part, heavy]);
        if (heavy && phase === 'gather') await stage('script', aim);
        if (seen) await still(`strike-${id}-${heavy ? 'h' : blow}-${i}`, DRAFT ? undefined : { x: 280, y: 60, width: 400, height: 340 });
      }
      // `--after 0.2,0.3`: what a blow leaves behind, that many seconds later (each counted from the last).
      if (seen) for (const [i, s] of AFTER.entries()) {
        await stage('script', aim);
        await stage('seconds', s);
        await still(`strike-${id}-${heavy ? 'h' : blow}-after${i}`, { x: 280, y: 60, width: 400, height: 340 });
      }
      await page.evaluate(() => { const { stage, world } = window.__kzs; for (let k = 0; k < 60 && world().swing.phase !== 'idle'; k++) stage.step(1); });
    }
    await stage('seconds', 0.8);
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
