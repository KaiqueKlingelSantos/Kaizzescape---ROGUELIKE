// What the Loom and the fight tell the player (docs/specs/LOOM_2.md §5, §6), one picture per answer.
// Usage: npm run build && node e2e/loom-ux.mjs --out <folder> [--only statuses,boss,…] [--dist folder] [--port n] [--locale pt-BR] [--scale 1.5] [--colorblind]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(arg('out', path.join(root, 'e2e', 'artifacts', 'loom-ux')));
const PORT = Number(arg('port', '4193'));
mkdirSync(OUT, { recursive: true });
const S = (...ids) => ids.map((s) => (s ? `sigil.${s}` : null));

/** Each scene prepares its moment; the picture is taken after it. */
const SCENES = {
  async statuses(p) {
    await p.stage('loom', S('element.fire', 'element.ice', 'rune_burst', 'element.arcane', 'element.nature', 'rune_burst'));
    for (const [dx, dy] of [[3, 0], [4.6, 1.4], [4.4, -1.6], [6, 0.1]]) await p.stage('spawn', 'enemy.thornling', dx, dy);
    await p.stage('seconds', 1.2);
    await p.stage('dummies');
    await p.stage('script', { castHeld: true, aimDx: 4.4, aimDy: 0 });
    await p.stage('seconds', 2.5);
    await p.stage('script', null);
  },
  async boss(p) {
    await p.stage('loom', S('element.poison', 'element.blood', 'prism_lance'));
    await p.stage('boss', 1);
    await p.stage('seconds', 3);
    const [b] = await p.stage('enemies');
    const s = await p.page.evaluate(() => window.__kzs.state());
    await p.stage('script', { castHeld: true, aimDx: b.x - s.px, aimDy: b.y - s.py });
    await p.stage('seconds', 2.5);
    await p.stage('script', null);
  },
  /** An attack begun outside the screen: the mark on its edge (docs/specs/FAIR_COMBAT.md §3). A boss is always in view. */
  async threat(p) {
    await p.stage('teleport', 'combat', { quiet: true });
    await p.stage('zoom', 2.6);
    for (const [dx, dy] of [[-5, 5], [5, -5], [4.5, 4.5], [-4.5, -4.5]]) await p.stage('spawn', 'enemy.sporecaster', dx, dy);
    const filled = () => p.page.evaluate(() => { const b = document.querySelector('.threat.on b'); return b ? new DOMMatrix(getComputedStyle(b).transform).a : 0; });
    for (let i = 0; i < 90 && (await filled()) < 0.5; i++) await p.stage('step', 6);
    if ((await filled()) < 0.5) throw new Error('no attack from outside the screen in 9 s');
    await p.page.waitForTimeout(400);
  },
  /** A slam beside a pillar: the ground is marked only where it can hit (FAIR_COMBAT.md §2). */
  async pillar(p) {
    await p.stage('besidePillar', 'enemy.barkhide');
    for (let i = 0; i < 200; i++) {
      await p.stage('step', 3);
      if ((await p.stage('enemies')).some((e) => e.state === 'windup')) break;
    }
    await p.stage('step', 30);
  },
  async knot(p) {
    await p.page.evaluate(() => window.__kzs.debugLoot({ open: false, offer: { kind: 'pathKnot', choices: [] } }));
    await p.stage('seconds', 1);
  },
  async loom(p) {
    await p.page.evaluate((o) => window.__kzs.debugLoot(o), { open: false, sigils: S('element.ice', 'element.gravity', 'arc_chain', 'multishot') });
    await p.stage('loom', S('blood_tithe', 'element.fire', 'prism_lance', '', 'element.nature', 'rune_burst'));
    await p.stage('open', 'loom');
    await p.page.waitForTimeout(700);
  },
};
const ONLY = arg('only', Object.keys(SCENES).join(',')).split(',');

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(arg('dist', path.join(root, 'dist')))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
async function capture(id) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: arg('locale', 'en-US') });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${id}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${id}: ${e.message}`));
  const stage = (fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);
  await page.goto(`http://localhost:${PORT}/?debug=1&seed=8919&biome=biome.forgotten_forest`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
  await stage('start', 'char.kaizz');
  await stage('freeze', true);
  await stage('setGod', true);
  if (process.argv.includes('--colorblind')) await page.evaluate(() => document.documentElement.classList.add('colorblind'));
  if (arg('scale', '')) await stage('uiScale', Number(arg('scale', '')));
  await SCENES[id]({ page, stage });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.screenshot({ path: path.join(OUT, `${id}.png`) });
  await page.close();
}
const queue = [...ONLY];
await Promise.all([0, 1].map(async () => { while (queue.length) await capture(queue.shift()); }));
await browser.close();
server.kill();
if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
else console.log(`${ONLY.length} pictures → ${OUT}`);
