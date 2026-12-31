// Permanent purchases in the real build (docs/specs/HUB_AND_PROGRESSION.md §4.4): bought at the Forge, told as the next journey starts.
// Usage: npm run build && node e2e/purchases.mjs [--dist folder] [--port n] [--out folder] [--locale pt-BR]. Exit code 1 when a check fails.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(arg('out', path.join(root, 'e2e', 'artifacts', 'purchases')));
const PORT = Number(arg('port', '4206'));
const BASE = `http://localhost:${PORT}/`;
mkdirSync(OUT, { recursive: true });
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`); if (!ok) failed++; };
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', arg('dist', 'dist')], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE)).ok) break; } catch { /* starting */ } await new Promise((r) => setTimeout(r, 250)); }

const FOREST = 'biome.forgotten_forest';
const gl = process.env.E2E_GPU ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await chromium.launch({ args: gl });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale: arg('locale', 'en-US') });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
// No `&seed=`: the seeds asked for below must come from the screen.
await page.goto(`${BASE}?debug=1`, { waitUntil: 'load' });
await page.waitForFunction(() => !!window.__kzs);
await page.evaluate((p) => window.__kzs.patchProfile(p), { runs: 3, echoes: 400, echoesReturned: 90, newlyBought: ['node.kindled'], constellation: ['node.kindled'], biomesCleared: [FOREST], seamsEntered: [FOREST], chronicles: { read: [FOREST], seen: [], heroesRevealed: ['char.kaizz'], secrets: [], heroRuns: {}, traces: [], bosses: [], creatures: [] } });
const until = (fn, a) => page.waitForFunction(fn, a, { timeout: 30000, polling: 50 });
const profile = () => page.evaluate(() => window.__kzs.profile());
const said = () => page.locator('.toast.bought').allTextContents();

await page.evaluate(() => window.__kzs.startHearth('char.kaizz'));
await until(() => window.__kzs.state().hub === true);
await page.waitForSelector('.toast.bought');
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(OUT, 'returned.png') });
check('the Hearth says once what the save gave back', (await said()).join().includes('90') && (await profile()).echoesReturned === 0, (await said()).join());
await page.evaluate(() => window.__kzs.stage.station('station.forge'));
for (let i = 0; i < 12 && (await page.evaluate(() => window.__kzs.state().screens)) === 0; i++) { await page.keyboard.press('KeyE'); await page.waitForTimeout(150); }
await page.waitForSelector('.upgrade-card');
for (let i = 0; i < 2; i++) { await page.click('[data-upgrade="forge.honed_needle"]'); await page.waitForTimeout(150); }
await page.click('[data-upgrade="forge.thread_mail"]');
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(OUT, 'forge.png') });
const p = await profile();
check('the Forge sells its joined levels at their prices', p.echoes === 400 - 35 - 120 - 190 && p.hearth['forge.honed_needle'] === 2 && p.hearth['forge.thread_mail'] === 1, `${p.echoes} Echoes left`);
await page.evaluate((b) => window.__kzs.startExpedition('char.kaizz', b), FOREST);
await until(() => window.__kzs.state().state === 'run' && !window.__kzs.state().hub);
await page.waitForSelector('.toast.bought');
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(OUT, 'journey.png') });
const lines = (await said()).join('').split('\n');
check('the next journey tells each purchase in a line of its own', lines.length === 3 && lines.every((l) => /\d/.test(l)), lines.join(' | '));
check('with the value before and after', lines.filter((l) => l.includes('→')).length === 2);
check('it is told once', (await profile()).newlyBought.length === 0);
await page.waitForFunction(() => !document.querySelector('.toast.bought'), null, { timeout: 60000 });
check('and leaves the screen by itself', true);
check('no errors in the console', errors.length === 0, errors.join(' | ').slice(0, 300));
await browser.close();
server.kill();
console.log(failed ? `${failed} FAILED` : 'PURCHASES OK');
process.exit(failed ? 1 : 0);
