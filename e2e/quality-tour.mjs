// The visual review of the 10/10 audit (docs/quality-transformation): the game as a player meets it, biome by biome, on one
// seed at High. Quiet rooms with the HUD off, then a fight as it comes (the room's own wave, a hero who moves and casts), then the
// boss in each phase. Run it before and after a change and compare.
// Usage: npm run build && node e2e/quality-tour.mjs --out <folder> [--biome forgotten_forest] [--parts rooms,fight,boss] [--hero char.kaizz] [--seed n] [--dist folder] [--port n]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(arg('out', path.join(root, 'e2e', 'artifacts', 'quality')));
const PORT = Number(arg('port', '4198'));
const BIOME = arg('biome', 'forgotten_forest').replace(/^biome\./, '');
const PARTS = arg('parts', 'rooms,fight,boss').split(',');
const HERO = arg('hero', 'char.kaizz');
mkdirSync(OUT, { recursive: true });
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(root, arg('dist', 'dist'))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => { try { server.kill(); } catch { /* gone */ } });
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await page.goto(`http://localhost:${PORT}/?debug=1&floors=1&seed=${arg('seed', '8919')}&biome=biome.${BIOME}`, { waitUntil: 'load' });
await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 60000 });
const stage = (fn, ...args) => page.evaluate(([f, a]) => window.__kzs.stage[f](...a), [fn, args]);
await stage('quality', 'low');
await stage('heroReady', HERO);
/** The simulation runs in fixed steps on the cheapest preset; only the pictures are drawn at High. */
const shot = async (name) => {
  await stage('quality', 'high');
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, `${BIOME}-${name}.png`) });
  await stage('quality', 'low');
  console.log(name);
};
const begin = async () => { await stage('start', HERO); await stage('freeze', true); await stage('setGod', true); };
const aim = () => page.evaluate(() => {
  const s = window.__kzs.stage, { px, py } = window.__kzs.state();
  const near = s.enemies().map((e) => ({ dx: e.x - px, dy: e.y - py })).sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy))[0];
  if (!near) { s.script(null); return false; }
  const d = Math.hypot(near.dx, near.dy) || 1;
  // Circles the nearest foe at about five metres while casting, as a player does.
  const away = d < 5 ? -0.6 : 0.4;
  s.script({ aimDx: near.dx, aimDy: near.dy, castHeld: true, moveX: (near.dx / d) * away - (near.dy / d) * 0.8, moveY: (near.dy / d) * away + (near.dx / d) * 0.8 });
  return true;
});

if (PARTS.includes('rooms')) {
  await begin();
  await stage('hud', false);
  const rooms = await stage('rooms');
  let fights = 0;
  for (const r of rooms) {
    if (r.type === 'boss' || (r.type === 'combat' && ++fights > 3)) continue;
    await stage('teleport', r.index, { quiet: true });
    await stage('seconds', 0.6);
    await shot(`room-${r.type}${r.type === 'combat' ? `-${fights}` : ''}`);
  }
}
if (PARTS.includes('fight')) {
  await begin();
  const combat = (await stage('rooms')).filter((r) => r.type === 'combat').at(-1);
  if (!combat) console.log('no fight room in this biome');
  else {
    await stage('teleport', combat.index);
    await stage('seconds', 1.8);
    for (let k = 0; k < 4; k++) {
      for (let i = 0; i < 6; i++) { await aim(); await stage('step', 10); }
      await shot(`fight-${k}`);
    }
  }
}
if (PARTS.includes('boss')) {
  for (const phase of [1, 2, 3]) {
    await begin();
    await stage('boss', phase);
    for (let i = 0; i < 16; i++) { await aim(); await stage('step', 10); }
    await shot(`boss-${phase}`);
  }
}
await browser.close();
process.exit(0);
