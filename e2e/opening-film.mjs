// The opening as a new player sees it (docs/opening): photographs it every few tenths of a second, in the real build.
// Usage: npm run build && node e2e/opening-film.mjs --out <folder> [--size 1280x720] [--every 0.5] [--lang pt] [--still] [--port 4741] [--dist dist]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(arg('out', path.join(root, 'e2e', 'artifacts', 'opening')));
const PORT = Number(arg('port', '4741'));
const [width, height] = arg('size', '1280x720').split('x').map(Number);
const EVERY = Number(arg('every', '0.5'));
mkdirSync(OUT, { recursive: true });

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', arg('dist', 'dist')], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const page = await browser.newPage({ viewport: { width, height }, locale: arg('lang', 'pt') === 'pt' ? 'pt-BR' : 'en-US', reducedMotion: process.argv.includes('--still') ? 'reduce' : 'no-preference' });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
// The game's clock is ours: each picture is exactly `EVERY` s after the last, however slow this machine draws.
await page.clock.install({ time: 0 });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'load' });
await page.clock.pauseAt(60000); // from here on it only moves when told to
await page.clock.runFor(1500);
await page.locator('#btn-warning-continue').click();
let n = 0;
const step = Math.min(50, EVERY * 1000);
// `--skip N`: go past the first N acts with Enter (0 = the title), and `--seconds S`: stop after S seconds.
for (let k = 0; k < Number(arg('skip', '0')); k++) { await page.keyboard.press('Enter'); for (let ms = 0; ms < 1500; ms += step) await page.clock.runFor(step); }
for (let t = 0; t < Number(arg('seconds', '60')); t += EVERY) {
  for (let ms = 0; ms < EVERY * 1000; ms += step) await page.clock.runFor(step);
  // CSS runs on the browser's own clock: put every animation where ours is.
  await page.evaluate((ms) => {
    window.__t = (window.__t ?? 0) + ms;
    for (const a of document.getAnimations()) { a.__from ??= window.__t - ms; a.pause(); a.currentTime = Math.min(window.__t - a.__from, a.effect.getComputedTiming().endTime === Infinity ? Infinity : a.effect.getComputedTiming().endTime); if (a.currentTime >= a.effect.getComputedTiming().endTime) a.finish(); }
  }, EVERY * 1000);
  await page.screenshot({ path: path.join(OUT, `${String(n++).padStart(3, '0')}.jpg`), type: 'jpeg', quality: 86 });
  if (await page.locator('.menu-screen').count() && !(await page.locator('.opening').count())) { if (page.__after) break; page.__after = true; if (n > 200) break; for (let k = 0; k < Math.ceil(2.8 / EVERY); k++) { for (let ms = 0; ms < EVERY * 1000; ms += step) await page.clock.runFor(step); await page.evaluate((ms) => { window.__t += ms; for (const a of document.getAnimations()) { a.__from ??= window.__t - ms; a.pause(); const end = a.effect.getComputedTiming().endTime; a.currentTime = Math.min(window.__t - a.__from, end); } }, EVERY * 1000); await page.screenshot({ path: path.join(OUT, `${String(n++).padStart(3, '0')}.jpg`), type: 'jpeg', quality: 86 }); } break; }
}
await browser.close();
for (const e of errors) console.error(e);
console.log(`${n} pictures in ${OUT}, ${errors.length} errors`);
process.exit(errors.length ? 1 : 0);
