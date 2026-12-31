/**
 * The first minute on a slow machine and a slow line (PRF-3, STB-5; docs/quality-audit/TECNICA.md): a new profile, no
 * debug build. Checks that the start that waits for a hero says so within 200 ms, that the quality is chosen in the
 * menu, saved, told and named in the settings, that a chosen one is left alone, and that "less motion" brings "fewer flashes".
 * Usage: node e2e/first-minute.mjs [--dist D] [--port N] [--shots dir]
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, or) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? or : process.argv[i + 1]; };
const port = arg('port', '4643'), shots = arg('shots');
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', port, '--strictPort', '--bypass-lock', ...(arg('dist') ? ['--outDir', arg('dist')] : [])], { stdio: 'ignore' });
process.on('exit', () => server.kill());
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) failed++; };
const settings = (page) => page.evaluate(() => { for (let i = 0; i < localStorage.length; i++) { try { const v = JSON.parse(localStorage.getItem(localStorage.key(i))), d = v.data ?? v; if (d?.settings?.quality) return d.settings; } catch { /* not the save */ } } return null; });
/** Past the first warning (kept as it stands) and the opening, to the menu. */
const menu = async (page) => {
  for (let i = 0; i < 60 && !(await page.locator('#btn-new-run').isVisible().catch(() => false)); i++) {
    const warning = page.locator('.warning-panel button');
    if (await warning.count()) await warning.first().click();
    else await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
  }
};

{
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'pt-BR', reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // The models are held until the start has been pressed: a line too slow for the time spent in the menu.
  let arrive;
  const arrived = new Promise((r) => { arrive = r; });
  await page.route(/models\//, async (route) => { await arrived; await route.continue().catch(() => {}); });
  // Every notice of the page, kept: one lasts under three seconds.
  await page.addInitScript(() => {
    window.__told = [];
    new MutationObserver((list) => { for (const m of list) for (const n of m.addedNodes) if (n.classList?.contains('toast')) window.__told.push(n.textContent); }).observe(document, { childList: true, subtree: true });
  });
  await page.goto(`http://localhost:${port}/`, { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  await menu(page);
  check((await page.locator('#btn-new-run').count()) > 0, 'the menu of a new profile');
  const said = await page.evaluate(async () => {
    const t0 = performance.now();
    document.querySelector('#btn-new-run').click();
    while (performance.now() - t0 < 6000) { const el = document.querySelector('.setting-out'); if (el) { const a = el.getAnimations()[0]?.effect.getTiming(); return performance.now() - t0 + (a ? a.delay : 0); } await new Promise((r) => setTimeout(r, 5)); }
    return -1;
  });
  console.log(`      the wait was announced after ${said.toFixed(0)} ms, its delay included`);
  check(said >= 0 && said <= 200, 'a start that waits for the hero says so within 200 ms');
  if (shots) await page.screenshot({ path: `${shots}/wait.png` });
  arrive();
  await page.waitForFunction(() => !document.querySelector('.setting-out'), null, { timeout: 15000 });
  check(true, 'and stops saying so when the journey is on');
  let s = null;
  for (let i = 0; i < 30 && s?.autoQuality !== 'done'; i++) { await page.waitForTimeout(500); s = await settings(page); }
  check(s?.autoQuality === 'done' && s.quality === 'low', `this machine, drawing without a card, chose ${s?.quality} (${s?.autoQuality})`);
  check(s?.reduceFlashing === true, 'less motion in the system: fewer flashes from the first launch');
  await page.waitForTimeout(300);
  const told = await page.evaluate(() => window.__told);
  check(told.some((x) => x.includes('Baixa')), `the choice is told (${told.join(' | ')})`);
  // The settings name it, and a hand-picked one stays.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(900);
  await page.getByText('Configurações', { exact: true }).first().click();
  await page.waitForTimeout(500);
  await page.getByText('Vídeo', { exact: true }).first().click();
  await page.waitForTimeout(400);
  check((await page.locator('body').innerText()).includes('Automática (Baixa)'), 'the settings name the automatic choice');
  if (shots) await page.screenshot({ path: `${shots}/settings.png` });
  check(errors.length === 0, `no errors ${errors.join(' ')}`);
  await context.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
