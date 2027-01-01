// The accessibility options (docs/specs/ACCESSIBILITY_OPTIONS.md) on the production build, with real keys.
// Usage: npm run build && node e2e/access.mjs [--shots dir] [--dist dir] [--port n]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : def; };
const PORT = Number(arg('port', '4207'));
const SHOTS = arg('shots', '');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const BASE = `http://localhost:${PORT}/`;
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(root, arg('dist', 'dist'))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => { try { server.kill(); } catch { /* gone */ } });
for (let i = 0; i < 100; i++) { try { if ((await fetch(BASE)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let passed = 0, failed = 0;
const check = (name, ok, detail = '') => { if (ok) passed++; else failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  (${detail})`}`); };
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'pt-BR' });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`) }); };
const stage = (fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);
const held = () => page.evaluate(() => window.__kzs.world().castHeld);
const until = (fn) => page.waitForFunction(fn, null, { timeout: 20000 }).then(() => true, () => false);

await page.goto(`${BASE}?debug=1&seed=8919&biome=biome.forgotten_forest`, { waitUntil: 'load' });
await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });

// The five rows, through the screen itself.
await page.locator('.menu-screen button', { hasText: 'Configurações' }).click();
await page.click('.tabs .tab:nth-child(4)');
for (const id of ['highContrast', 'castToggle', 'soundCaptions']) await page.click(`#set-${id}`);
await page.click('#set-textScale-inc');
await page.click('#set-textScale-inc');
await page.waitForTimeout(400);
check('the choices reach the page', await page.evaluate(() => document.documentElement.classList.contains('high-contrast') && document.documentElement.style.getPropertyValue('--fs-body') === '1.300rem'));
check('and the save', await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('kaizzescape.profile')).data.settings; return s.castToggle && s.soundCaptions && s.highContrast && s.textScale === 1.3; }));
await shot('settings');
const nameless = [];
for (let i = 1; i <= 5; i++) {
  await page.click(`.tabs .tab:nth-child(${i})`);
  nameless.push(...await page.evaluate(() => [...document.querySelectorAll('.setting')].flatMap((row) => {
    const name = row.querySelector('.setting-name').textContent;
    return [...row.querySelectorAll('button')].filter((b) => !(b.getAttribute('aria-label') ?? '').startsWith(name)).map((b) => `${name}: ${b.textContent}`);
  })));
}
check('every control of Settings says which row it belongs to', nameless.length === 0, nameless.join());

await page.evaluate(() => window.__kzs.stage.start('char.kaizz'));
await stage('setGod', true);
await page.waitForTimeout(500);
await page.mouse.move(800, 300);
check('nothing is cast before the tap', !(await held()));
await page.mouse.click(800, 300);
check('one tap starts casting, and it goes on with the button up', (await until(() => window.__kzs.world().castHeld)) && (await page.waitForTimeout(700), await held()));
check('the Loom shows it', (await page.locator('.loom-bar.casting').count()) === 1);
await shot('casting');
await page.mouse.click(800, 300);
check('the next tap stops it', await until(() => !window.__kzs.world().castHeld));
check('and the Loom says so', (await page.locator('.loom-bar.casting').count()) === 0);
await page.mouse.click(800, 300);
await until(() => window.__kzs.world().castHeld);
await page.keyboard.press('Escape');
await page.waitForSelector('.screen.shown, .dim.shown');
await page.waitForTimeout(400);
await shot('pause');
await page.keyboard.press('Escape');
await page.waitForTimeout(900);
check('a pause stops it: it does not come back by itself', !(await held()));

await stage('teleport', 'combat', { quiet: false });
check('a sound is written', await until(() => document.querySelectorAll('.caption').length > 0));
await shot('captions');
console.log(`      ${await page.evaluate(() => [...document.querySelectorAll('.caption')].map((e) => e.textContent).join(' | '))}`);
check('at most three at once', (await page.locator('.caption').count()) <= 3);
await stage('settings', { soundCaptions: false, castToggle: false });
await page.mouse.move(800, 300);
await page.mouse.down();
const down = await until(() => window.__kzs.world().castHeld);
await page.mouse.up();
check('without the option, holding casts and letting go stops', down && await until(() => !window.__kzs.world().castHeld));
check('no errors', errors.length === 0, errors.join());
await browser.close();
server.kill();
console.log(`${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
