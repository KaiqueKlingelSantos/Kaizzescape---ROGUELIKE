/**
 * The six elite traits in the real game (docs/enemy-boss-overhaul/ELITES.md): the name and rule on screen, and each rule at work.
 *
 *   node e2e/elites.mjs --out <folder> [--only knot,bond] [--dist dist] [--port N] [--lang pt] [--size 1280x800] [--biome crimson_citadel]
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, d) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? d : process.argv[i + 1]; };
const OUT = path.resolve(arg('out', 'elites')), PORT = Number(arg('port', 4670)), ONLY = arg('only', '').split(',').filter(Boolean);
const [width, height] = arg('size', '1280x800').split('x').map(Number);
/** trait: foe, where it stands from the hero, then what is done and when it is shot (steps). */
const SCENES = {
  wick: ['enemy.barkhide', 2.2, -0.6, [['met', 60], ['wound', 2, 25], ['burst', 45]]],
  knot: ['enemy.barkhide', 3.2, -1, [['met', 60], ['wound', 0.03, 3], ['wound', 0.03, 3], ['wound', 0.03, 6]]],
  bond: ['enemy.barkhide', 4, -1.5, [['met', 60]], ['enemy.thornling', 'enemy.sporecaster', 'enemy.thornling']],
  step: ['enemy.duskstalker', 2.5, -1, [['met', 55], ['wound', 0.12, 2], ['wound', 0.14, 14], ['mark', 32], ['there', 30]]],
  trail: ['enemy.barkhide', -6, 2.5, [['met', 170], ['on', 50]]],
  echo: ['enemy.barkhide', 1.8, -0.8, [['met', 120], ['on', 40], ['on2', 30]]],
};
mkdirSync(OUT, { recursive: true });
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(arg('dist', path.join(root, 'dist')))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let failures = 0;
const page = await browser.newPage({ viewport: { width, height }, locale: arg('lang', 'pt') === 'pt' ? 'pt-BR' : 'en-US' });
page.on('pageerror', (e) => { failures++; console.log(`FAIL ${e.message}`); });
await page.goto(`http://localhost:${PORT}/?debug=1&seed=8919&biome=biome.${arg('biome', 'forgotten_forest')}`, { waitUntil: 'load' });
await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
const stage = (fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);
for (const [trait, [foe, dx, dy, beats, allies = []]] of Object.entries(SCENES)) {
  if (ONLY.length && !ONLY.includes(trait)) continue;
  await stage('start', 'char.kaizz');
  await stage('freeze');
  await stage('setGod', true);
  await stage('teleport', 'combat', { quiet: true });
  const id = await stage('spawn', arg('foe', foe), dx, dy, true, trait);
  for (const [i, a] of allies.entries()) await stage('spawn', a, dx - 2 + i * 2.6, dy + 3 - i * 2.4);
  for (const [k, beat] of beats.entries()) {
    const steps = beat[0] === 'wound' ? beat[2] : beat[1];
    if (beat[0] === 'wound') await stage('wound', id, beat[1]);
    await stage('step', steps);
    await page.waitForTimeout(300);
    const file = `${trait}-${k}-${beat[0]}.png`;
    await page.screenshot({ path: path.join(OUT, file) });
    const said = await page.evaluate(() => { const e = document.querySelector('.elite.visible'); return e ? e.innerText.replace('\n', ' — ') : null; });
    if (!said && !(trait === 'wick' && k > 0)) { failures++; console.log(`FAIL ${trait}: nothing on screen says its rule`); }
    if (said && trait === 'wick' && k > 0) { failures++; console.log('FAIL wick: the rule outlives the elite'); }
    console.log(`     ${file.padEnd(22)} ${said ?? ''}`);
  }
}
await browser.close();
console.log(failures ? `${failures} failures` : 'OK');
process.exit(failures ? 1 : 0);
