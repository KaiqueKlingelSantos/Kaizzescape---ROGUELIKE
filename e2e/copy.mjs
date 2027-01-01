// The copy of the progress and the page's content policy (docs/specs/PROGRESS_COPY_AND_PAGE_SAFETY.md), on the production build.
// Usage: npm run build && npm run build:public && node e2e/copy.mjs [--dist dir] [--public dir] [--shots dir] [--port n]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : def; };
const PORT = Number(arg('port', '4208'));
const SHOTS = arg('shots', '');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const files = mkdtempSync(path.join(tmpdir(), 'kzs-copy-'));
const servers = [];
process.on('exit', () => { for (const s of servers) { try { s.kill(); } catch { /* gone */ } } rmSync(files, { recursive: true, force: true }); });

/** Serves a build and gives its address. */
async function serve(dist, port) {
  const base = `http://localhost:${port}/`;
  servers.push(spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(port), '--strictPort', '--bypass-lock', '--outDir', path.resolve(root, dist)], { cwd: root, stdio: 'ignore' }));
  for (let i = 0; i < 100; i++) { try { if ((await fetch(base)).ok) return base; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
  throw new Error(`no answer from ${dist}`);
}

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let passed = 0, failed = 0;
const check = (name, ok, detail = '') => { if (ok) passed++; else failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  (${detail})`}`); };
const errors = [];
/** A browser of its own: its own storage, as on another computer. */
async function player(address) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'pt-BR', acceptDownloads: true })).newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(address, { waitUntil: 'load' });
  return page;
}
const ready = (page) => page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
const settings = async (page) => {
  await page.locator('.menu-screen button', { hasText: 'Configurações' }).click();
  await page.click('.tabs .tab:nth-child(2)');
};
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('kaizzescape.profile')).data);
const differs = (a, b) => Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map((k) => `${k}: ${JSON.stringify(a[k])} → ${JSON.stringify(b[k])}`).join('; ');
const said = (page) => page.textContent('#set-copy-said');
async function use(page, file) {
  await page.evaluate(() => { document.getElementById('set-copy-said').textContent = ''; });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#set-copyUse')]);
  await chooser.setFiles(file);
  await page.waitForFunction(() => document.querySelector('.modal') || document.getElementById('set-copy-said').textContent);
}

const base = await serve(arg('dist', 'dist'), PORT);
const first = await player(`${base}?debug=1`);
await ready(first);
await first.evaluate(() => { window.__kzs.patchProfile({ echoes: 432, runs: 7 }); window.__kzs.save(); });
await settings(first);
const [download] = await Promise.all([first.waitForEvent('download'), first.click('#set-copySave')]);
const copy = path.join(files, 'copy.json');
await download.saveAs(copy);
check('the copy comes out as a dated file', /^kaizzescape-\d{4}-\d{2}-\d{2}\.json$/.test(download.suggestedFilename()), download.suggestedFilename());
check('with the whole progress inside', JSON.parse(readFileSync(copy, 'utf8')).data.echoes === 432);
check('and the screen says where it went', /downloads/.test(await said(first)), await said(first));
if (SHOTS) await first.screenshot({ path: path.join(SHOTS, 'saved.png') });

await first.context().close(); // one game at a time: each draws without a card

const second = await player(`${base}?debug=1`);
await ready(second);
await settings(second);
await second.click('.tabs .tab:nth-child(1)');
await second.click('#set-master-dec');
await second.click('.tabs .tab:nth-child(2)');
const before = await saved(second);
const bad = { changed: readFileSync(copy, 'utf8').replace('"echoes":432', '"echoes":99999'), foreign: '{"hello":1}', large: 'x'.repeat(1_000_001) };
for (const [name, text] of Object.entries(bad)) {
  const file = path.join(files, `${name}.json`);
  writeFileSync(file, text);
  await use(second, file);
  check(`a ${name} file is refused in words, and nothing changes`, /Nada mudou/.test(await said(second)) && JSON.stringify(await saved(second)) === JSON.stringify(before), `${await said(second)} ${differs(before, await saved(second))}`);
}
await use(second, copy);
const words = await second.textContent('.modal');
check('a good one asks first, with what is inside', /432 Ecos/.test(words) && /7 jornadas/.test(words) && (await saved(second)).echoes === 0, words);
if (SHOTS) await second.screenshot({ path: path.join(SHOTS, 'asks.png') });
await second.click('.modal .btn.danger');
await second.waitForSelector('.menu-screen');
const after = await saved(second);
check('then the progress is there', after.echoes === 432 && after.runs === 7, JSON.stringify([after.echoes, after.runs]));
check('and the volume of this computer stayed', after.settings.master === before.settings.master, `${after.settings.master}`);

// What the page may load: a fight with a hero's file, sounds and pictures, then an address from outside.
await second.evaluate(() => window.__kzs.stage.start('char.vessa'));
await second.waitForTimeout(4000);
check('from the menu to a journey, nothing the policy refuses', errors.length === 0, errors.slice(0, 3).join(' | '));
check('an outside address is refused', await second.evaluate(() => fetch('https://example.com/').then(() => false, () => true)));
check('and by the policy itself', errors.some((e) => /Content Security Policy/.test(e)), errors.join(' | '));

await second.context().close();

const open = await player(`${await serve(arg('public', 'dist-public'), PORT + 1)}?debug=1`);
await open.waitForSelector('.menu-screen', { state: 'attached', timeout: 30000 });
check('the public build gives no test tools', await open.evaluate(() => window.__kzs === undefined));

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
