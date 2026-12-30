// A hero in the real game (docs/hero-overhaul): at rest, running, dodging, casting, striking, hurt and beaten, in every world.
// Usage: npm run build && node e2e/hero-tour.mjs --out <folder> [--hero kaizz] [--biomes forgotten_forest,…] [--shots rest,run,…] [--weapon turnkey_blade|none] [--wear iron_brow:epic,smith_grips] [--dist folder] [--port n] [--preset medium] [--zoom 2]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(arg('out', path.join(root, 'e2e', 'artifacts', 'hero')));
const PORT = Number(arg('port', '4198'));
const HERO = arg('hero', 'kaizz');
const WEAPON = arg('weapon', 'none');
const WEAR = arg('wear', '').split(',').filter(Boolean).map((p) => p.split(':'));
const BIOMES = arg('biomes', 'forgotten_forest,abyssal_catacombs,crimson_citadel,arcane_ruins,void_dimension,prison_heart').split(',');
const SHOTS = arg('shots', 'rest,run,dash,cast,strike,hurt,death').split(',');
mkdirSync(OUT, { recursive: true });

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(arg('dist', path.join(root, 'dist')))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: Number(arg('dpr', '1.5')) });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
const stage = (fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);

const untilHurt = (mortal) => page.evaluate((mortal) => {
  const { stage, world } = window.__kzs, p = world().player, hp = p.hp;
  if (mortal) p.hp = 1;
  for (let k = 0; k < 900 && (mortal ? p.alive : p.hp >= hp); k++) { if (!mortal) p.hp = Math.max(p.hp, hp); stage.step(1); }
}, mortal);

/** What the player does and for how long before the picture. */
const ACTS = {
  rest: async () => { await stage('script', { aimDx: 3, aimDy: 3 }); await stage('seconds', 0.8); },
  run: async () => { await stage('script', { moveX: 1, moveY: 0.2, aimDx: 3, aimDy: 0.6 }); await stage('seconds', 0.42); },
  dash: async () => { await stage('script', { moveX: 0.4, moveY: 1, aimDx: 3, aimDy: 0, dashPressed: true }); await stage('step', 1); await stage('script', { moveX: 0.4, moveY: 1, aimDx: 3, aimDy: 0 }); await stage('step', 7); },
  cast: async () => { await stage('script', { aimDx: 3, aimDy: 0.4, castHeld: true }); await stage('seconds', 0.5); },
  strike: async () => { await stage('script', { aimDx: 3, aimDy: 0, strikePressed: true }); await stage('step', 1); await stage('script', { aimDx: 3, aimDy: 0 }); await stage('step', 9); },
  // A real foe does it, so that the blow is the game's own.
  hurt: async () => { await stage('setGod', false); await stage('spawn', 'enemy.thornling', -1.3, -1.3); await untilHurt(false); await stage('step', 4); },
  // The stage stops with the run: the fall itself is played by the game's own clock, before the results come up.
  death: async () => { await untilHurt(true); await stage('freeze', false); await page.waitForTimeout(1300); await stage('freeze', true); },
};

for (const biome of BIOMES) {
  await page.goto(`http://localhost:${PORT}/?debug=1&seed=8919&biome=biome.${biome}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
  await page.addStyleTag({ content: '.toasts, .toast, .banner, .prompt { display: none !important; }' });
  await stage('heroReady', `char.${HERO}`);
  await stage('start', `char.${HERO}`);
  await stage('freeze', true);
  await stage('quality', arg('preset', 'medium'));
  await stage('setGod', true);
  await stage('zoom', Number(arg('zoom', '2')));
  if (WEAPON !== 'none') await page.evaluate((def) => { const r = window.__kzs.world().run, it = { uid: 't.1', def: `gear.${def}`, rarity: 'rare', temper: 0, rolls: [] }; r.findGear(it); r.equip(it); }, WEAPON);
  for (const [i, [def, rarity]] of WEAR.entries()) await page.evaluate((it) => { const r = window.__kzs.world().run; r.findGear(it); r.equip(it); }, { uid: `t.w${i}`, def: `gear.${def}`, rarity: rarity ?? 'common', temper: 0, rolls: [] });
  await stage('seconds', 1);
  for (const shot of SHOTS) {
    await ACTS[shot]();
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.screenshot({ path: path.join(OUT, `${biome}-${shot}.png`) });
    if (shot !== 'death') { await stage('script', {}); await stage('seconds', 0.5); }
  }
}
await browser.close();
for (const e of errors) console.error(e);
process.exit(errors.length ? 1 : 0);
