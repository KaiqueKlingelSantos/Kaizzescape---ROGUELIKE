/**
 * Films what is left along the way in each world (docs/world-interaction/NARRATIVE_DISCOVERIES.md): waiting, read, and
 * for an echo its question and both ways of leaving.
 *
 *   node e2e/trace-tour.mjs --out <folder> [--biomes forgotten_forest,...] [--only tally,echo] [--dist dist] [--port N]
 *     [--zoom 2.4] [--quality medium] [--hero char.kaizz] [--lang pt-BR] [--size 960x600] [--ui] [--scale 1]
 *
 * `--flow` films nothing: with real keys it reads a find, answers an echo, reloads the page and looks for both.
 * `--ui` keeps the HUD: the prompt, the slip and the echo's screen are filmed and their words printed.
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, d) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? d : process.argv[i + 1]; };
const OUT = path.resolve(arg('out', 'trace-tour')), PORT = Number(arg('port', 4396)), UI = process.argv.includes('--ui');
const [width, height] = arg('size', '960x600').split('x').map(Number);
const ALL = { forgotten_forest: 'forest tally ledger lamp echo chips', abyssal_catacombs: 'crypt step metal register echo rope', crimson_citadel: 'citadel names lots bowl echo cups', arcane_ruins: 'ruins margin overdue drawer echo gloves', void_dimension: 'void arrows slip spool echo buttons' };
const BIOMES = arg('biomes', Object.keys(ALL).join(',')).split(','), ONLY = arg('only', '').split(',').filter(Boolean);
mkdirSync(OUT, { recursive: true });

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(arg('dist', 'dist'))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: Number(arg('scale', 1)), locale: arg('lang', 'pt-BR') });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
const stage = (fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);
const shot = async (name) => {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
};
const words = (sel) => page.evaluate((q) => [...document.querySelectorAll(q)].map((e) => e.innerText.replace(/\n+/g, ' | ')).join(' || '), sel);
const press = () => page.evaluate((id) => { const w = window.__kzs.world(); w.rooms.interact(w.interactables.find((i) => i.id === id)); }, window_id);
let window_id = 0;

if (process.argv.includes('--flow')) {
  let failed = 0;
  const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`); if (!ok) failed++; };
  const kept = () => page.evaluate(() => Object.keys(localStorage).map((k) => localStorage.getItem(k)).join(' ').match(/trace\.[a-z]+\.[a-z:]+/g) ?? []);
  await page.goto(`http://localhost:${PORT}/?debug=1&seed=7&biome=biome.forgotten_forest`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
  await stage('start', 'char.kaizz');
  for (const id of ['trace.forest.tally', 'trace.forest.echo']) {
    await stage('trace', id);
    await page.waitForSelector('.prompt.visible', { timeout: 20000 });
    check(`${id}: the key is offered`, true, await words('.prompt.visible'));
    const echo = id.endsWith('echo'), asked = echo ? '.event-option' : '.slip.visible';
    for (let i = 0; i < 20 && (await page.locator(asked).count()) === 0; i++) { await page.keyboard.press('KeyE', { delay: 120 }); await page.waitForTimeout(200); }
    if (echo) {
      check('leaving an echo costs nothing and it stays', await (async () => { await page.waitForTimeout(400); await page.keyboard.press('Escape'); await page.waitForTimeout(500); return !(await kept()).some((k) => k.includes('echo')); })());
      for (let i = 0; i < 20 && (await page.locator(asked).count()) === 0; i++) { await page.keyboard.press('KeyE', { delay: 120 }); await page.waitForTimeout(200); }
      await page.waitForTimeout(400);
      await page.locator(asked).nth(1).focus();
      await page.keyboard.press('Enter');
    }
    await page.waitForSelector('.slip.visible', { timeout: 20000 });
    check(`${id}: its words come, and the game is not paused`, await page.evaluate(() => window.__kzs.state().screens === 0), (await words('.slip.visible')).slice(0, 60));
  }
  await page.waitForTimeout(500);
  await page.reload({ waitUntil: 'load' });
  const after = await kept();
  check('both are still written after the page reloads', after.includes('trace.forest.tally') && after.includes('trace.forest.echo:knot'), [...new Set(after)].join(', '));
  check('no console error', errors.length === 0, errors.join(' | '));
  await browser.close();
  process.exit(failed ? 1 : 0);
}

for (const biome of BIOMES) {
  const [ns, ...ids] = ALL[biome].split(' ');
  await page.goto(`http://localhost:${PORT}/?debug=1&seed=${arg('seed', 7)}&biome=biome.${biome}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
  await stage('start', arg('hero', 'char.kaizz'));
  await stage('freeze', true);
  await stage('quality', arg('quality', 'medium'));
  await stage('zoom', Number(arg('zoom', 2.4)));
  if (!UI) await page.addStyleTag({ content: '#ui, #ui * { visibility: hidden !important; }' });
  await stage('script', {});
  for (const id of ids.filter((x) => !ONLY.length || ONLY.includes(x))) {
    window_id = (await stage('trace', `trace.${ns}.${id}`)).id;
    await stage('seconds', 1.2);
    await shot(`${ns}-${id}-0`);
    if (UI) console.log(`${id}: ${await words('.prompt.visible')}`);
    await press();
    if (id === 'echo') {
      await page.waitForTimeout(500);
      if (UI) { await shot(`${ns}-${id}-ask`); console.log(`  asks: ${await words('.event-screen, .modal')}`); }
      await page.evaluate((n) => document.querySelectorAll('.event-option')[n].click(), Number(arg('answer', 0)));
      await page.waitForTimeout(300);
    }
    await stage('seconds', 0.7);
    await shot(`${ns}-${id}-1`);
    if (UI) console.log(`  slip: ${await words('.slip.visible')}`);
    await stage('seconds', 1.6);
  }
  console.log(`${biome}: ${await page.evaluate(() => window.__kzs.renderStats().calls)} draw calls`);
}
if (errors.length) { console.log('ERRORS', errors.slice(0, 5)); process.exitCode = 1; }
await browser.close();
process.exit();
