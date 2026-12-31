/**
 * How long the picture stands still when a portal is taken (PRF-2, docs/quality-audit/TECNICA.md): the player walks up
 * to each portal of the Hearth, reads for `--read` ms and goes in. Reports the game's own work on the new floor, the
 * longest frame of the change (drawing included), and the longest while the screen was open. Software rendering: compare runs with each other, never with a real machine.
 * Usage: node e2e/floor-hitch.mjs [--dist D] [--port N] [--read 1500] [--worlds crimson_citadel,void_dimension]
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');

const arg = (name, or) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? or : process.argv[i + 1]; };
const port = arg('port', '4641'), read = +arg('read', '1500');
const worlds = arg('worlds', 'forgotten_forest,abyssal_catacombs,crimson_citadel,arcane_ruins,void_dimension,prison_heart').split(',');
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', port, '--strictPort', '--bypass-lock', ...(arg('dist') ? ['--outDir', arg('dist')] : [])], { stdio: 'ignore' });
process.on('exit', () => server.kill());
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${port}/?debug=1`, { waitUntil: 'load' });
await page.waitForFunction(() => !!window.__kzs?.stage);
await page.evaluate((ids) => {
  window.__kzs.patchProfile({ biomesCleared: ids });
  window.__long = 0;
  let last = performance.now();
  const f = (now) => { window.__long = Math.max(window.__long, now - last); last = now; requestAnimationFrame(f); };
  requestAnimationFrame(f);
}, worlds.map((w) => `biome.${w}`));
const longest = () => page.evaluate(() => { const v = window.__long; window.__long = 0; return v; });
for (const world of worlds) {
  await page.evaluate(() => window.__kzs.startHearth('char.kaizz'));
  await page.waitForTimeout(2500);
  await longest();
  await page.evaluate((id) => window.__kzs.stage.station(id), `station.seam.${world}`);
  await page.waitForTimeout(400);
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(read);
  const reading = await longest();
  const build = await page.evaluate(async (id) => { const a = performance.now(); await window.__kzs.startExpedition('char.kaizz', id); return performance.now() - a; }, `biome.${world}`);
  await page.waitForTimeout(1800);
  console.log(`${world.padEnd(18)} floor built in ${build.toFixed(0).padStart(4)} ms   longest frame ${(await longest()).toFixed(0).padStart(5)} ms   longest while reading ${reading.toFixed(0)} ms`);
}
if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
await browser.close();
process.exit();
