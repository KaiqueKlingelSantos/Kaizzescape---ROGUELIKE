// The soundtrack in the real game: the theme of the Hearth at the menu, each world's own theme, the fight's layers when a
// room closes and the boss's when a boss wakes (docs/specs/SOUNDTRACK.md).
// Usage: npm run build && node e2e/music.mjs [--dist dist] [--port 4199] [--worlds forgotten_forest,...]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(arg('port', '4199'));
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(root, arg('dist', 'dist'))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => { try { server.kill(); } catch { /* gone */ } });
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
let failed = 0;
const check = (ok, what, seen) => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : ` ${JSON.stringify(seen)}`}`); };
for (const world of arg('worlds', 'forgotten_forest,abyssal_catacombs,crimson_citadel,arcane_ruins,void_dimension,prison_heart').split(',')) {
  const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
  page.on('pageerror', (e) => check(false, 'no page error', e.message));
  await page.goto(`http://localhost:${PORT}/?debug=1&floors=1&seed=8919&biome=biome.${world}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 60000 });
  const stage = (fn, ...args) => page.evaluate(([f, a]) => window.__kzs.stage[f](...a), [fn, args]);
  const music = () => page.evaluate(() => window.__kzs.music());
  const until = async (what, test) => {
    let m = null;
    for (let i = 0; i < 60; i++) { m = await music(); if (m && test(m)) break; await page.waitForTimeout(250); }
    check(!!m && test(m), `${world}: ${what}`, m);
    return m;
  };
  await page.keyboard.press('Escape');
  await stage('quality', 'low');
  if (world === 'forgotten_forest') await until('the menu plays the Hearth', (m) => m.world === 'biome.hearth');
  await stage('heroReady', 'char.kaizz');
  await stage('start', 'char.kaizz');
  await stage('setGod', true);
  await until('its own theme, calm, nothing of the fight', (m) => m.world === `biome.${world}` && m.state === 'explore' && m.layers.drums < 0.02 && m.layers.pad > 0.1);
  const rooms = await stage('rooms');
  await stage('teleport', rooms.find((r) => r.type === 'combat')?.index ?? rooms.find((r) => r.type === 'boss').index);
  await until('a closed room brings drums and bass', (m) => m.state !== 'explore' && m.layers.drums > 0.3 && m.layers.bass > 0.3);
  if (world !== 'prison_heart') {
    await page.evaluate(() => window.__kzs.toMenu());
    await stage('start', 'char.kaizz');
    await stage('setGod', true);
    await stage('teleport', rooms.find((r) => r.type === 'boss').index);
  }
  const m = await until("the boss's part", (x) => x.state === 'boss' && x.layers.lead > 0.4);
  check(!!m && m.buffers < 80, `${world}: only the instruments it needs are in memory (${m?.buffers})`, m);
  await page.close();
}
await browser.close();
server.kill();
console.log(failed ? `${failed} FAILED` : 'All music checks passed');
process.exit(failed ? 1 : 0);
