// KAIZZESCAPE soak test (KZS-032): plays the whole floor sequence several times in one page and samples GPU
// resources (three.js geometries, textures, shader programs) and the JS heap after a forced GC at the start
// of every floor. Shared caches (enemy and prop models built once) fill during the first run, so the check
// compares the last run with the one before it: in steady state the same floor must hold the same number of
// geometries and textures every time it is visited. A leak shows as growth from run to run.
// Usage: npm run build && node e2e/soak.mjs [--runs 3] [--out path.json] [--hearth] [--port n]
//   [--query 'explore=1'] (extra URL parameters, e.g. the Forest with forks, gates and events)
// `--hearth` (hub step H3b) opens the Weavers' Hearth before every run (debug entry; H5 makes the seams start the
// expeditions), so the Hearth ↔ run change is soaked too: the Hearth visit is sampled and compared like a floor.
// The floors are cleared by the debug stage (`stage.finish(true)`: the boss dies by the regular kill path and
// the player steps through the exit portal), so every floor change takes the game's own path.
// Your Echo's door stands in the Void on every run (`rift=1`): it is there by chance, and a run with it compared
// with one without read as growth (its programs compile once, while that floor loads).
// `--dist <folder>` plays another build than `dist` (while another test is using that one).
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : def; };
const RUNS = Math.max(2, Number(arg('runs', '3')) | 0);
const HEARTH = process.argv.includes('--hearth');
const OUT = arg('out', path.join(root, 'e2e', 'artifacts', 'soak.json'));
/** Allowed JS heap growth between the first and the last run, per floor (after GC). */
const HEAP_TOLERANCE_MB = 8;
/**
 * Shader programs compiled during the last run, at most one per floor on average. A floor change used to delete
 * and recompile most programs (about 26 of 43 per change on High) when the old floor was released before the new
 * one was built; the count is the highest live program id + 1, so it can read one low when the newest program is
 * deleted.
 */
const PROGRAMS_PER_FLOOR_MAX = 1;
/**
 * `--hearth`: programs compiled when the Hearth opens after a run (measured 6 in H3b). They belong to pieces no run
 * floor shares (the Hearth's props, NPCs and unlit glows, its pillar ring and candles): a run floor that replaces the
 * Hearth releases them, and the next visit compiles them again inside the view's prewarm, during the change.
 */
const HEARTH_ENTRY_PROGRAMS_MAX = 8;
const PORT = Number(arg('port', '4184'));
const QUERY = arg('query', '');
const BASE = `http://localhost:${PORT}/`;

const DIST = process.argv.includes('--dist') ? process.argv[process.argv.indexOf('--dist') + 1] : '';
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', ...(DIST ? ['--outDir', DIST] : [])], { cwd: root, stdio: 'ignore' });
process.on('exit', () => { try { server.kill(); } catch { /* gone */ } });
let up = false;
for (let i = 0; i < 240 && !up; i++) { try { up = (await fetch(BASE)).ok; } catch { /* retry */ } if (!up) await new Promise((r) => setTimeout(r, 250)); }
if (!up) throw new Error(`preview server did not answer on ${BASE}`);

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${BASE}?debug=1&seed=8919&rift=1${QUERY && `&${QUERY}`}`, { waitUntil: 'load' });
await page.waitForFunction(() => !!window.__kzs?.stage);

const stage = (fn, ...args) => page.evaluate(([f, a]) => window.__kzs.stage[f](...a), [fn, args]);
const state = () => page.evaluate(() => window.__kzs.state());
const sample = () => page.evaluate(async () => {
  window.gc?.();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  window.gc?.();
  const s = window.__kzs.renderStats();
  const heap = performance.memory ? performance.memory.usedJSHeapSize / (1024 * 1024) : null;
  return { geometries: s.geometries, textures: s.textures, programs: s.programs, programsCreated: s.programsCreated, heapMb: heap };
});

const samples = [];
for (let run = 1; run <= RUNS; run++) {
  await stage('quality', 'low');
  // The authored Kaizz is soaked: wait for its file (a run start alone gives up after HERO_ASSETS.loadTimeout).
  await stage('heroReady', 'char.kaizz');
  if (HEARTH) {
    await stage('hearth', 'char.kaizz');
    await page.waitForFunction(() => window.__kzs.state().hub === true && window.__kzs.state().heroModel !== null);
    await page.waitForTimeout(600);
    const m = await sample();
    const heroModel = (await state()).heroModel;
    samples.push({ run, floor: 'hearth', biome: 'biome.hearth', heroModel, ...m });
    console.log(`run ${run} Hearth ${''.padEnd(29)} geometries ${m.geometries} textures ${m.textures} programs ${m.programs} (compiled since boot ${m.programsCreated}) heap ${m.heapMb?.toFixed(1)} MB`);
  }
  await stage('start', 'char.kaizz');
  await page.waitForFunction(() => window.__kzs.state().state === 'run' && window.__kzs.state().demo === false);
  let floors = 0;
  for (;;) {
    const st = await state();
    await page.waitForTimeout(600);
    const m = await sample();
    // The model is read after the floor has drawn (sample() waits two frames), not from `st`, taken at the switch.
    const heroModel = (await state()).heroModel;
    samples.push({ run, floor: st.floor, biome: st.biome, heroModel, ...m });
    console.log(`run ${run} floor ${st.floor + 1}/${st.floors} ${st.biome.padEnd(26)} geometries ${m.geometries} textures ${m.textures} programs ${m.programs} (compiled since boot ${m.programsCreated}) heap ${m.heapMb?.toFixed(1)} MB`);
    floors++;
    await stage('setGod', true);
    await stage('finish', true);
    const last = st.floor + 1 >= st.floors;
    // The next floor loads after the floor-complete delay; the last one ends on the results screen.
    await page.waitForFunction(([f, end]) => {
      const s = window.__kzs.state();
      // Class names are minified in the build: the last floor is detected by the world's victory flag.
      return end ? s.victory === true : s.floor === f + 1 && s.state === 'run';
    }, [st.floor, last], { timeout: 60000 });
    if (last) { await page.waitForTimeout(2500); break; }
  }
  if (floors < 2) throw new Error('soak: the run has fewer than two floors');
}
await browser.close();

// Compare every floor of the last run with the run before it (steady state).
const failures = [];
const byKey = new Map(samples.map((s) => [`${s.run}:${s.floor}`, s]));
for (const s of samples.filter((x) => x.run === RUNS)) {
  const first = byKey.get(`${RUNS - 1}:${s.floor}`);
  if (!first) continue;
  const label = s.floor === 'hearth' ? 'Hearth' : `floor ${s.floor + 1}`;
  if (s.geometries > first.geometries) failures.push(`${label}: geometries ${first.geometries} → ${s.geometries}`);
  if (s.programs > first.programs) failures.push(`${label}: programs ${first.programs} → ${s.programs}`);
  if (s.textures > first.textures) failures.push(`${label}: textures ${first.textures} → ${s.textures}`);
  if (s.heapMb != null && first.heapMb != null && s.heapMb - first.heapMb > HEAP_TOLERANCE_MB) failures.push(`${label}: heap ${first.heapMb.toFixed(1)} → ${s.heapMb.toFixed(1)} MB`);
}
const lastRun = samples.filter((x) => x.run === RUNS);
const prevRunEnd = samples.filter((x) => x.run === RUNS - 1).at(-1);
if (lastRun.length && prevRunEnd) {
  const hearth = lastRun.find((x) => x.floor === 'hearth');
  const floorsStart = hearth ?? prevRunEnd;
  const floorChanges = lastRun.filter((x) => x.floor !== 'hearth').length;
  const compiled = lastRun.at(-1).programsCreated - floorsStart.programsCreated;
  if (compiled > PROGRAMS_PER_FLOOR_MAX * floorChanges) failures.push(`run ${RUNS}: ${compiled} shader programs compiled over ${floorChanges} floor changes (max ${PROGRAMS_PER_FLOOR_MAX * floorChanges})`);
  if (hearth) {
    const entry = hearth.programsCreated - prevRunEnd.programsCreated;
    console.log(`run ${RUNS}: ${entry} shader programs compiled entering the Hearth, ${compiled} over the run's ${floorChanges} floor changes`);
    if (entry > HEARTH_ENTRY_PROGRAMS_MAX) failures.push(`run ${RUNS}: ${entry} shader programs compiled entering the Hearth (max ${HEARTH_ENTRY_PROGRAMS_MAX})`);
  }
}
for (const s of samples) if (s.heroModel !== 'authored') failures.push(`run ${s.run} ${s.floor === 'hearth' ? 'Hearth' : `floor ${s.floor + 1}`}: soaked the ${s.heroModel} hero, expected authored`);
if (errors.length) failures.push(...errors.map((e) => `page error: ${e}`));
mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify({ runs: RUNS, heapToleranceMb: HEAP_TOLERANCE_MB, samples, failures }, null, 2));
console.log(failures.length ? `SOAK FAIL\n  ${failures.join('\n  ')}` : `SOAK OK: ${RUNS} runs, ${samples.length} floor visits, no growth in geometries or textures, heap within ${HEAP_TOLERANCE_MB} MB, shader programs kept across floor changes, authored hero on every floor`);
process.exit(failures.length ? 1 : 0);
