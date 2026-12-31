/**
 * What the bosses say, in real fights: greeting, each phase, the fall, and the words on the defeat screen
 * (docs/quality-audit/VOZES.md). Fails when a moment is silent, when a line stays, or when it lies over the hero.
 *
 *   node e2e/voices.mjs --out <folder> [--only hemora,twins] [--dist dist] [--port N] [--lang pt]
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, d) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? d : process.argv[i + 1]; };
const OUT = path.resolve(arg('out', 'voices'));
const PORT = Number(arg('port', 4660));
const ONLY = arg('only', '').split(',').filter(Boolean);
/** name: biome, hero, room of the fight, extra address, dies to it at the end, seed. */
const FIGHTS = {
  thornveil: ['forgotten_forest', 'char.orin', 'boss', ''],
  morvane: ['abyssal_catacombs', 'char.kaizz', 'boss', ''],
  twins: ['abyssal_catacombs', 'char.kaizz', 'secret', '', false, 5],
  hemora: ['crimson_citadel', 'char.vessa', 'boss', '', true],
  archivist: ['arcane_ruins', 'char.kaizz', 'boss', ''],
  unraveler: ['void_dimension', 'char.kaizz', 'boss', ''],
  sovereign: ['prison_heart', 'char.ilune', 'boss', ''],
  echo: ['void_dimension', 'char.kaizz', 'echo', '&rift=1'],
};
mkdirSync(OUT, { recursive: true });
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(arg('dist', path.join(root, 'dist')))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let failures = 0;
const fail = (s) => { failures++; console.log(`FAIL ${s}`); };

for (const [name, [biome, hero, where, extra, dies, seed = 8919]] of Object.entries(FIGHTS)) {
  if (ONLY.length && !ONLY.includes(name)) continue;
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale: arg('lang', 'pt') === 'pt' ? 'pt-BR' : 'en-US' });
  page.on('pageerror', (e) => fail(`${name}: ${e.message}`));
  await page.goto(`http://localhost:${PORT}/?debug=1&seed=${seed}&biome=biome.${biome}${extra}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
  const stage = (fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);
  /** Steps until a new line shows, up to `n` steps; returns it, then shoots it. */
  const hear = async (moment, n = 330) => {
    const said = await page.evaluate((n) => {
      const el = document.querySelector('.voice'), { stage } = window.__kzs;
      for (let i = 0; i < n; i++) { stage.step(1); if (el.classList.contains('visible') && el.textContent !== window.heard) { window.heard = el.textContent; return window.heard; } }
      return null;
    }, n);
    if (!said) { fail(`${name}: silent at ${moment}`); return; }
    await page.evaluate(() => { for (let i = 0; i < 20; i++) window.__kzs.stage.step(1); window.__kzs.stage.look?.(); });
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT, `${name}-${moment}.png`) });
    const left = await page.evaluate(() => { let i = 0; const el = document.querySelector('.voice'); while (el.classList.contains('visible') && i < 600) { window.__kzs.stage.step(1); i++; } return i; });
    if (left >= 600) fail(`${name}: the line of ${moment} stays`);
    console.log(`     ${name.padEnd(10)} ${moment.padEnd(8)} ${said}`);
  };
  await stage('start', hero);
  await stage('freeze', true);
  await stage('setGod', true);
  if (where === 'echo') await stage('echo', 'enter', 1); else await stage('boss', 1, where);
  await stage('script', {});
  await hear('greeting');
  for (const phase of [2, 3]) {
    await page.evaluate(() => { const w = window.__kzs.world(), b = w.actors.find((a) => a.alive && a.def?.archetype === 'boss'); b.hp = b.maxHp * (b.phase === 1 ? 0.66 : 0.33); w.rooms.beginBossPhase(b); });
    await hear(`phase${phase}`);
  }
  if (dies) {
    await stage('freeze', false);
    await stage('setGod', false);
    await page.evaluate(() => { const w = window.__kzs.world(); const t = setInterval(() => { if (w.gameOver) return clearInterval(t); w.player.revives = 0; w.player.hp = Math.min(w.player.hp, 1); const b = w.actors.find((a) => a.alive && a.def?.archetype === 'boss'); if (b) { w.player.x = b.x + 1.8; w.player.y = b.y; } }, 100); });
    await page.waitForFunction(() => window.__kzs.state().state === 'results', null, { timeout: 90000 });
    await page.waitForTimeout(2600);
    const said = await page.evaluate(() => document.querySelector('.defeat-said')?.textContent);
    if (!said) fail(`${name}: silent over the hero it undid`); else console.log(`     ${name.padEnd(10)} defeat   ${said}`);
    await page.screenshot({ path: path.join(OUT, `${name}-defeat.png`) });
  } else {
    await page.evaluate(() => { const w = window.__kzs.world(); for (const a of [...w.actors]) if (a.alive && a.def?.archetype === 'boss') w.killActor(a); });
    await hear('fall');
  }
  await page.close();
}
await browser.close();
server.kill();
console.log(failures ? `${failures} failing` : 'every moment has its words');
process.exitCode = failures ? 1 : 0;
