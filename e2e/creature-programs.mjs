/**
 * No creature may make the picture stop to build a shader in the middle of a fight (PRF-2, docs/quality-audit/TECNICA.md).
 * Only the first floor shows the card every creature; later floors show the few that between them need every program.
 * Takes one portal after another, brings every creature of the game onto the floor, bosses and elites included, and lets them attack.
 * Usage: node e2e/creature-programs.mjs [--dist D] [--port N] [--presets medium,high]
 */
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, or) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? or : process.argv[i + 1]; };
const port = arg('port', '4645');
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', port, '--strictPort', '--bypass-lock', ...(arg('dist') ? ['--outDir', arg('dist')] : [])], { stdio: 'ignore' });
process.on('exit', () => server.kill());
await new Promise((r) => setTimeout(r, 2500));
const ids = [...new Set(readFileSync('src/data/enemies.ts', 'utf8').match(/(?<=\bid: ')(enemy|boss)\.[a-z_]+(?=')/g))];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let failed = 0;
for (const quality of arg('presets', 'medium').split(',')) {
  const page = await browser.newPage({ viewport: { width: 480, height: 300 } });
  await page.addInitScript(() => { window.__errors = []; window.addEventListener('error', (e) => window.__errors.push(e.message)); });
  await page.goto(`http://localhost:${port}/?debug=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage);
  await page.evaluate((q) => { const p = window.__kzs.profile(); window.__kzs.patchProfile({ settings: { ...p.settings, quality: q }, biomesCleared: ['forgotten_forest', 'abyssal_catacombs'].map((b) => `biome.${b}`) }); }, quality);
  for (const world of ['biome.forgotten_forest', 'biome.abyssal_catacombs', 'biome.crimson_citadel']) {
    await page.evaluate((b) => window.__kzs.startExpedition('char.kaizz', b), world);
    await page.waitForTimeout(1200);
    const fresh = await page.evaluate(async (list) => {
      const k = window.__kzs, before = new Set(k.renderStats().programKeys), n0 = k.renderStats().programsCreated;
      const next = () => new Promise((r) => requestAnimationFrame(r));
      const skipped = [];
      for (let i = 0; i < list.length; i += 5) {
        list.slice(i, i + 5).forEach((id, j) => { try { k.stage.spawn(id, Math.cos(j * 1.25) * 2.5, Math.sin(j * 1.25) * 2.5, j === 0 && id.startsWith('enemy.')); } catch { skipped.push(id); } });
        for (let f = 0; f < 40; f++) await next();
      }
      const s = k.renderStats();
      return { created: s.programsCreated - n0, keys: s.programKeys.filter((x) => !before.has(x)).map((x) => `${x}: ${JSON.stringify(k.programOwners(x)).slice(0, 160)}`), skipped, errors: window.__errors };
    }, ids);
    const ok = fresh.created === 0 && !fresh.errors.length && !fresh.skipped.length;
    if (!ok) failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${quality.padEnd(6)} ${world.slice(6).padEnd(18)} ${ids.length} creatures, ${fresh.created} programs built after the floor opened${fresh.skipped.length ? `, not spawned: ${fresh.skipped}` : ''}${fresh.errors.length ? `, errors: ${fresh.errors}` : ''}`);
    for (const x of fresh.keys) console.log(`      ${x}`);
  }
  await page.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
