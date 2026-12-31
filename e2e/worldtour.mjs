// KAIZZESCAPE world tour (World Evolution, docs/world/QA_WORLD_REPORT.md): a quiet visit of every room type of every
// implemented biome on one seed, from the production bundle. No wave spawns and the HUD is hidden, so each view shows
// the environment alone; the renderer's stats are read in every view, so before/after numbers come from the same tour.
// Usage: npm run build && node e2e/worldtour.mjs [--label w1] [--quality medium] [--seed 8919] [--biome <id>]
//   --dist <folder>, --port <n>: another build, another port.
//   --ways: only the longest way between two rooms, seen from its middle.
//   --shapes: instead, visit the fight rooms of --biome (Forest by default) on seeds from --seed upward until each room shape (W3b) has two
//   captures (at most 8 seeds); the sheet is sheet-shapes.jpg.
// Output: e2e/artifacts/world/<label>/*.png, tour.json there, and a contact sheet in docs/world/captures/<label>/.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch {
  console.error('Playwright is not installed. Run: npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const LABEL = arg('label', 'tour');
const QUALITY = arg('quality', 'medium');
const SEED = Number(arg('seed', '8919'));
const ONLY = arg('biome', null);
const SHAPES = process.argv.includes('--shapes');
const WAYS = process.argv.includes('--ways');
const SHAPE_BIOME = ONLY ?? 'biome.forgotten_forest';
const SHAPE_IDS = {
  'biome.forgotten_forest': ['glade', 'grove', 'ridge', 'hollow', 'rootring'],
  'biome.abyssal_catacombs': ['nave', 'apse', 'flooded', 'belfry'],
  'biome.crimson_citadel': ['crosshall', 'cloister', 'siege', 'throneward'],
  'biome.arcane_ruins': ['stacks', 'rotunda', 'carrels', 'observatory'],
  'biome.void_dimension': ['islands', 'brokenring', 'torn', 'unmoored'],
}[SHAPE_BIOME] ?? [];
/** Another build than dist/ (an absolute path), and another port, so two tours can run side by side. */
const DIST = arg('dist', null);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'e2e', 'artifacts', 'world', LABEL);
const sheetDir = path.join(root, 'docs', 'world', 'captures', LABEL);
mkdirSync(outDir, { recursive: true });
mkdirSync(sheetDir, { recursive: true });
const PORT = Number(arg('port', '4191'));
const BASE = `http://localhost:${PORT}/`;
const BIOMES = ['biome.forgotten_forest', 'biome.abyssal_catacombs', 'biome.crimson_citadel', 'biome.arcane_ruins', 'biome.void_dimension', 'biome.prison_heart']
  .filter((b) => !ONLY || b === ONLY);
/** One visit: a biome on a seed; in --shapes mode, one biome's seeds counted upward from --seed. */
const VISITS = SHAPES
  ? Array.from({ length: 8 }, (_, i) => ({ biome: SHAPE_BIOME, seed: SEED + i }))
  : BIOMES.map((biome) => ({ biome, seed: SEED }));
const shapeCount = Object.fromEntries(SHAPE_IDS.map((s) => [s, 0]));
/** Room types in visiting order; a type the floor does not have is skipped. */
const ROOMS = ['start', 'combat', 'treasure', 'event', 'shop', 'secret', 'boss'];

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', ...(DIST ? ['--outDir', DIST] : [])], { cwd: root, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const gl = process.env.E2E_GPU ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await chromium.launch({ args: gl });
const results = {};
const shots = [];
const errors = [];
try {
  for (const { biome, seed } of VISITS) {
    if (SHAPES && SHAPE_IDS.every((s) => shapeCount[s] >= 2)) break;
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => errors.push(`${biome}: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${biome}: ${m.text()}`); });
    await page.goto(`${BASE}?debug=1&seed=${seed}&biome=${biome}`, { waitUntil: 'load' });
    await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
    const stage = (f, ...a) => page.evaluate(([fn, args]) => window.__kzs.stage[fn](...args), [f, a]);
    await stage('quality', QUALITY);
    // The hero file is loaded first so the run start's own wait cannot run out under SwiftShader (KZS-049).
    await stage('heroReady', 'char.kaizz');
    const t0 = Date.now();
    await stage('start', 'char.kaizz');
    const startMs = Date.now() - t0;
    await stage('freeze', true);
    await stage('setGod', true);
    await stage('hud', false);
    const rooms = await stage('rooms');
    const views = {};
    // Tour: the first room of each type. Shapes: every shaped fight room whose shape still needs a capture.
    if (WAYS) {
      // The middle of the longest way, by the tiles that belong to no room.
      const at = await page.evaluate(() => {
        const { map } = window.__kzs.world().floor, w = map.width, free = (i) => map.tiles[i] === 1 && map.roomOf[i] < 0;
        const seen = new Set();
        let best = [];
        for (let i = 0; i < map.tiles.length; i++) {
          if (!free(i) || seen.has(i)) continue;
          const way = [i];
          seen.add(i);
          for (let k = 0; k < way.length; k++) for (const j of [way[k] + 1, way[k] - 1, way[k] + w, way[k] - w]) if (free(j) && !seen.has(j)) { seen.add(j); way.push(j); }
          if (way.length > best.length) best = way;
        }
        const x = best.reduce((n, i) => n + (i % w), 0) / best.length, y = best.reduce((n, i) => n + Math.floor(i / w), 0) / best.length;
        const i = best.reduce((a, b) => (Math.hypot((a % w) - x, Math.floor(a / w) - y) < Math.hypot((b % w) - x, Math.floor(b / w) - y) ? a : b));
        return { x: (i % w) + 0.5, y: Math.floor(i / w) + 0.5 };
      });
      await stage('teleport', rooms[0].index, { quiet: true });
      await page.evaluate(({ x, y }) => { const p = window.__kzs.world().player; p.x = x; p.y = y; }, at);
      await stage('seconds', 1.5);
      const file = path.join(outDir, `${biome.replace('biome.', '')}-way.png`);
      await page.screenshot({ path: file });
      shots.push({ file, caption: `${biome.replace('biome.', '')} · way` });
      await page.close();
      continue;
    }
    const targets = SHAPES
      ? rooms.filter((r) => r.shape && shapeCount[r.shape] < 2 && (shapeCount[r.shape] += 1) > 0)
      : ROOMS.map((type) => rooms.find((r) => r.type === type)).filter(Boolean);
    for (const room of targets) {
      await stage('teleport', room.index, { quiet: true });
      await stage('seconds', 0.8);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const key = SHAPES ? `${room.shape}-${seed}-${room.index}` : room.type;
      const name = `${biome.replace('biome.', '')}-${key}`;
      const file = path.join(outDir, `${name}.png`);
      await page.screenshot({ path: file });
      shots.push({ file, caption: SHAPES
        ? `${room.shape} · seed ${seed} room ${room.index} (${room.type}, ${room.w}×${room.h})`
        : `${biome.replace('biome.', '')} · ${room.type} (${room.w}×${room.h})${room.shape ? ` · ${room.shape}` : ''}` });
      const s = await page.evaluate(() => window.__kzs.renderStats());
      views[key] = { room: `${room.w}x${room.h}`, shape: room.shape, draws: s.calls, tris: s.triangles, programs: s.programs, geometries: s.geometries, textures: s.textures };
      console.log(name, JSON.stringify(views[key]));
    }
    results[SHAPES ? `${biome}@${seed}` : biome] = { startMs, rooms: rooms.length, views };
    await page.close();
  }
  if (SHAPES) shots.sort((a, b) => a.caption.localeCompare(b.caption));
  if (shots.length) {
    const items = shots.map((c) => `<figure><img src="${pathToFileURL(c.file).href}"><figcaption>${c.caption}</figcaption></figure>`).join('');
    const html = path.join(outDir, 'sheet.html');
    writeFileSync(html, `<!doctype html><html><head><meta charset="utf-8"><style>
      body{margin:0;padding:24px;background:#101216;color:#e8e6e1;font:14px/1.35 system-ui,sans-serif}
      h1{font-size:20px;margin:0 0 16px;font-weight:600}
      .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
      figure{margin:0;background:#1a1d23;border-radius:6px;overflow:hidden}
      img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover}
      figcaption{padding:5px 9px;font-size:12px;color:#c9c6bf}
    </style></head><body><h1>KAIZZESCAPE world tour — ${LABEL} — ${SHAPES ? `${SHAPE_BIOME.replace('biome.', '')} room shapes, seeds ${SEED}+` : `seed ${SEED}`}, ${QUALITY}, no waves, no HUD</h1><div class="grid">${items}</div></body></html>`);
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
    await page.goto(pathToFileURL(html).href, { waitUntil: 'load' });
    const out = path.join(sheetDir, SHAPES ? 'sheet-shapes.jpg' : 'sheet-tour.jpg');
    await page.screenshot({ path: out, fullPage: true, type: 'jpeg', quality: 80 });
    await page.close();
    console.log(`sheet ${path.relative(root, out)}`);
  }
} finally {
  await browser.close();
  server.kill();
}
writeFileSync(path.join(outDir, 'tour.json'), JSON.stringify({ seed: SEED, quality: QUALITY, results, errors }, null, 2));
console.log(`errors: ${errors.length}`);
if (errors.length) { console.log(errors.slice(0, 5).join('\n')); process.exit(1); }
