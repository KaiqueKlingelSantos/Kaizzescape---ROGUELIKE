// KAIZZESCAPE render workload: draw calls, triangles, particles (points), shader programs and memory
// objects per frame, for each quality preset, in fixed scenes driven by the debug capture stage.
// Usage: npm run build && node e2e/renderstats.mjs [--out path.json] [--biome biome.abyssal_catacombs] [--rift] [--feel] [--check]
//   [--dist folder] (measure another build) [--port n] [--presets low,medium] (parts can run side by side)
//   [--query 'heroAsset=off'] (extra URL parameters for the main page, e.g. to compare the procedural hero)
//   [--hero char.brann] (the hero in the run; default char.kaizz)
// `--check` (Phase 8) fails (exit 1) when a scene draws more than its preset's budget (`DRAW_BUDGET` and `TRIANGLE_BUDGET` in
// src/data/quality.ts, read from the build) or when the debug perf overlay disagrees with the renderer's count.
// `--rift` (with --biome biome.void_dimension) opens the Void rift and adds a Your Echo scene on its own page.
// `--feel` adds the Phase 6 reward scene on its own page: an empty combat room, then the five reward pillars.
// `--hearth` (hub step H3b) adds the Weavers' Hearth on its own page: the arrival, Garrow Vane's forge, Sel Marrow's
//   stall and the arc of seams, each framed from its station's prompt tile.
// These counters are GPU-independent (they describe what is submitted, not how fast it runs), so they
// are meaningful under SwiftShader. Frame time on real hardware is not measured here.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outArg = process.argv.indexOf('--out');
const OUT = outArg >= 0 ? process.argv[outArg + 1] : path.join(root, 'e2e', 'artifacts', 'renderstats.json');
const biomeArg = process.argv.indexOf('--biome');
const BIOME = biomeArg >= 0 ? process.argv[biomeArg + 1] : null;
const HEART = BIOME === 'biome.prison_heart';
const RIFT = process.argv.includes('--rift');
const FEEL = process.argv.includes('--feel');
const HEARTH = process.argv.includes('--hearth');
const CHECK = process.argv.includes('--check');
const queryArg = process.argv.indexOf('--query');
const EXTRA = queryArg >= 0 ? `&${process.argv[queryArg + 1]}` : '';
const heroArg = process.argv.indexOf('--hero');
const HERO = heroArg >= 0 ? process.argv[heroArg + 1] : 'char.kaizz';
/** The 10-enemy scene per biome (the Forest list is the historical baseline; keep it unchanged). */
const CHAOS = {
  default: ['enemy.thornling', 'enemy.thornling', 'enemy.sporecaster', 'enemy.shaman', 'enemy.gloomwing', 'enemy.duskstalker', 'enemy.barkhide', 'enemy.bramblebomb', 'enemy.thornling', 'enemy.sporecaster'],
  'biome.abyssal_catacombs': ['enemy.crawler', 'enemy.crawler', 'enemy.lamplighter', 'enemy.carillon', 'enemy.echo_thief', 'enemy.lamplighter', 'enemy.carillon', 'enemy.crawler_half', 'enemy.echo_thief', 'enemy.crawler'],
  'biome.crimson_citadel': ['enemy.shieldbearer', 'enemy.gargoyle', 'enemy.standard_bearer', 'enemy.executioner', 'enemy.gargoyle', 'enemy.shieldbearer', 'enemy.blood_hound', 'enemy.gargoyle', 'enemy.executioner', 'enemy.blood_hound'],
  'biome.arcane_ruins': ['enemy.wandering_glyph', 'enemy.prism_sentinel', 'enemy.bibliophage', 'enemy.scribe', 'enemy.wandering_glyph', 'enemy.paper_bird', 'enemy.paper_bird', 'enemy.prism_sentinel', 'enemy.scribe', 'enemy.paper_bird'],
  'biome.void_dimension': ['enemy.inverse_shard', 'enemy.light_devourer', 'enemy.unthreaded_weaver', 'enemy.broken_hourglass', 'enemy.inverse_shard', 'enemy.inverse_shard', 'enemy.unthreaded_weaver', 'enemy.light_devourer', 'enemy.broken_hourglass', 'enemy.inverse_shard'],
};
const portArg = process.argv.indexOf('--port');
const PORT = portArg >= 0 ? Number(process.argv[portArg + 1]) : 4182;
/** `--dist <folder>`: measure another build (a before/after comparison). */
const distArg = process.argv.indexOf('--dist');
const DIST = distArg >= 0 ? ['--outDir', path.resolve(process.argv[distArg + 1])] : [];
const BASE = `http://localhost:${PORT}/`;
/** `--presets low,medium`: only these presets, so parts can run side by side. */
const presetArg = process.argv.indexOf('--presets');
const PRESETS = ['low', 'medium', 'high', 'ultra'].filter((q) => presetArg < 0 || process.argv[presetArg + 1].split(',').includes(q));
if (!PRESETS.length) throw new Error('--presets: name at least one of low, medium, high, ultra');

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', ...DIST], { cwd: root, stdio: 'ignore' });
process.on('exit', () => { try { server.kill(); } catch { /* gone */ } });
// Vite 8 refuses a second preview server per project unless --bypass-lock is given (KZS-042).
let up = false;
for (let i = 0; i < 240 && !up; i++) { try { up = (await fetch(BASE)).ok; } catch { /* retry */ } if (!up) await new Promise((r) => setTimeout(r, 250)); }
if (!up) throw new Error(`preview server did not answer on ${BASE}`);

const stage = (page, fn, ...args) => page.evaluate(([f, a]) => window.__kzs.stage[f](...a), [fn, args]);
const frame = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
// Each result names the hero model it measured: a run start falls back to the procedural model when the hero's
// file is not ready within HERO_ASSETS.loadTimeout, which SwiftShader can exceed at Medium and above.
const stats = (page) => page.evaluate(() => ({ ...window.__kzs.renderStats(), heroModel: window.__kzs.state().heroModel }));
/** The hero model the pages should measure: the procedural one only when the query turns the hero file off. */
const EXPECTED_MODEL = /heroAsset=(off|fail)/.test(EXTRA) ? 'procedural' : 'authored';

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const results = [];
const overlay = [];
let budget = null;
for (const q of PRESETS) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  // The debug perf overlay is DOM only (it draws nothing in WebGL), so it is on for every page and cross-checked.
  await page.goto(`${BASE}?debug=1&perf=1&seed=8919${BIOME ? `&biome=${BIOME}` : ''}${RIFT ? '&rift=1' : ''}${EXTRA}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage);
  await stage(page, 'quality', q);
  await stage(page, 'heroReady', HERO);
  await stage(page, 'start', HERO);
  await stage(page, 'freeze', true);
  await stage(page, 'setGod', true);
  // The Prison Heart is boss-only (antechamber + throne arena): its "busy" scene is the boss fight itself.
  await stage(page, 'teleport', HEART ? 'start' : 'combat', { quiet: true });
  await frame(page);
  results.push({ preset: q, scene: HEART ? 'empty antechamber' : 'empty combat room', ...(await stats(page)) });
  await stage(page, 'loom', ['sigil.twin_cast', 'sigil.multishot', 'sigil.element.fire', 'sigil.spark_bolt', 'sigil.element.lightning', 'sigil.orbit_shards']);
  if (HEART) {
    await stage(page, 'boss', 1);
    await stage(page, 'seconds', 1.4);
  } else {
    const chaos = CHAOS[BIOME] ?? CHAOS.default;
    for (let i = 0; i < chaos.length; i++) await stage(page, 'spawn', chaos[i], Math.cos(i * 0.628) * 7, Math.sin(i * 0.628) * 6, false);
    await stage(page, 'seconds', 1.4);
  }
  await stage(page, 'script', { castHeld: true, aimDx: HEART ? 0 : 6, aimDy: HEART ? -6 : 0 });
  await stage(page, 'seconds', 2);
  await frame(page);
  results.push({ preset: q, scene: HEART ? 'boss phase 1 + twin multishot' : '10 enemies + twin multishot', ...(await stats(page)) });
  await stage(page, 'script', null);
  await stage(page, 'boss', 3);
  if (HEART) {
    // Worst case: every ring of the hand closed and a reel running.
    await stage(page, 'sovereign', 'close', 5);
    await stage(page, 'sovereign', 'reel');
  }
  await stage(page, 'seconds', 1.5);
  await frame(page);
  results.push({ preset: q, scene: HEART ? 'boss phase 3 (5 rings, reel)' : 'boss phase 3', ...(await stats(page)) });
  budget ??= await page.evaluate(() => window.__kzs.renderBudget());
  // The overlay refreshes four times a second from the frame just drawn; the frozen scene redraws the same frame.
  await page.waitForTimeout(600);
  const text = await page.evaluate(() => window.__kzs.perfText());
  const m = /draws (\d+) \/ (\d+)/.exec(text ?? '');
  overlay.push({ preset: q, text, draws: m ? Number(m[1]) : null, budget: m ? Number(m[2]) : null, calls: results[results.length - 1].calls });
  await page.close();
  if (RIFT) {
    // Your Echo in its last phase (both Looms) against the same multishot Loom, mid-dash.
    const ep = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
    await ep.goto(`${BASE}?debug=1&seed=8919&biome=${BIOME}&rift=1`, { waitUntil: 'load' });
    await ep.waitForFunction(() => !!window.__kzs?.stage);
    await stage(ep, 'quality', q);
    await stage(ep, 'heroReady', HERO);
    await stage(ep, 'start', HERO);
    await stage(ep, 'freeze', true);
    await stage(ep, 'setGod', true);
    await stage(ep, 'loom', ['sigil.twin_cast', 'sigil.multishot', 'sigil.element.fire', 'sigil.spark_bolt', 'sigil.element.lightning', 'sigil.orbit_shards']);
    await stage(ep, 'echo', 'enter', 3);
    await stage(ep, 'seconds', 1.5);
    await stage(ep, 'script', { castHeld: true, aimDx: 0, aimDy: -6 });
    await stage(ep, 'seconds', 2);
    await stage(ep, 'echo', 'dash');
    await stage(ep, 'step', 6);
    await frame(ep);
    results.push({ preset: q, scene: 'Your Echo phase 3 + twin multishot (dash)', ...(await stats(ep)) });
    await ep.close();
  }
  if (FEEL) {
    // Reward pillars (art bible §8.2): one prop per rarity, common to legendary, after the legendary gather.
    const fp = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
    await fp.goto(`${BASE}?debug=1&seed=8919${BIOME ? `&biome=${BIOME}` : ''}`, { waitUntil: 'load' });
    await fp.waitForFunction(() => !!window.__kzs?.stage);
    await stage(fp, 'quality', q);
    await stage(fp, 'heroReady', HERO);
    await stage(fp, 'start', HERO);
    await stage(fp, 'freeze', true);
    await stage(fp, 'setGod', true);
    await stage(fp, 'teleport', 'combat', { quiet: true });
    await frame(fp);
    results.push({ preset: q, scene: 'empty combat room (feel page)', ...(await stats(fp)) });
    await stage(fp, 'feel', 'rewards');
    await frame(fp);
    results.push({ preset: q, scene: 'five reward pillars', ...(await stats(fp)) });
    await fp.close();
  }
  if (HEARTH) {
    const hp = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
    await hp.goto(`${BASE}?debug=1&perf=1&seed=8919${EXTRA}`, { waitUntil: 'load' });
    await hp.waitForFunction(() => !!window.__kzs?.stage);
    await stage(hp, 'quality', q);
    await stage(hp, 'heroReady', HERO);
    await stage(hp, 'hearth', HERO);
    await stage(hp, 'freeze', true);
    await stage(hp, 'step', 1);
    await frame(hp);
    results.push({ preset: q, scene: 'Hearth arrival', ...(await stats(hp)) });
    for (const [id, scene] of [['station.forge', 'Hearth forge (Garrow Vane)'], ['station.peddler', 'Hearth stall (Sel Marrow)'], ['station.seam.arcane_ruins', 'Hearth seam arc']]) {
      await stage(hp, 'station', id);
      await frame(hp);
      results.push({ preset: q, scene, ...(await stats(hp)) });
    }
    await hp.waitForTimeout(600);
    const htext = await hp.evaluate(() => window.__kzs.perfText());
    const hm = /draws (\d+) \/ (\d+)/.exec(htext ?? '');
    overlay.push({ preset: `${q} (Hearth)`, quality: q, text: htext, draws: hm ? Number(hm[1]) : null, budget: hm ? Number(hm[2]) : null, calls: results[results.length - 1].calls });
    await hp.close();
  }
}
await browser.close();
mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(results, null, 2));
console.log(`Hero: ${HERO}`);
console.log('| Preset | Scene | Hero model | Draw calls | Budget | Triangles | Particles | Programs | Pixel ratio |');
console.log('|---|---|---|---|---|---|---|---|---|');
for (const r of results) console.log(`| ${r.preset} | ${r.scene} | ${r.heroModel} | ${r.calls} | ${budget?.[r.preset] ?? '?'} | ${r.triangles} | ${r.points} | ${r.programs} | ${r.pixelRatio} |`);
for (const o of overlay) console.log(`overlay ${o.preset}: ${(o.text ?? '(none)').replace(/\n/g, ' | ')}`);
if (CHECK) {
  const failures = [];
  for (const r of results) if (budget && r.calls > budget[r.preset]) failures.push(`${r.preset} · ${r.scene}: ${r.calls} draw calls > budget ${budget[r.preset]}`);
  for (const r of results) if (budget?.triangles && r.triangles > budget.triangles[r.preset]) failures.push(`${r.preset} · ${r.scene}: ${r.triangles} triangles > budget ${budget.triangles[r.preset]}`);
  for (const r of results) if (r.heroModel !== EXPECTED_MODEL) failures.push(`${r.preset} · ${r.scene}: measured the ${r.heroModel} hero, expected ${EXPECTED_MODEL}`);
  for (const o of overlay) {
    if (o.draws !== o.calls) failures.push(`${o.preset}: overlay shows ${o.draws} draws, renderer counted ${o.calls}`);
    if (budget && o.budget !== budget[o.quality ?? o.preset]) failures.push(`${o.preset}: overlay budget ${o.budget} != ${budget[o.quality ?? o.preset]}`);
  }
  console.log(failures.length ? `RENDER CHECK FAIL\n  ${failures.join('\n  ')}` : `RENDER CHECK OK: ${results.length} scenes within budget, overlay matches the renderer`);
  process.exit(failures.length ? 1 : 0);
}
process.exit(0);
