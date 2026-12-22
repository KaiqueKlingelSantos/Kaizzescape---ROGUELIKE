// World boundary probe (docs/world/WORLD_BOUNDARY_QA.md): captures every floor at its outermost rooms and measures
// how much of the screen is near black and how bright the room floor is against the boundary around it.
//
// Usage: node e2e/boundary-probe.mjs [--label after] [--views 16x9,16x10,21x9] [--biomes a,b] [--preset low] [--check]
//   [--dist path] (serve another build output than dist/)
//   Needs `npm run build` first (it serves dist/ with vite preview).
//   --check: exit 1 unless every biome and aspect meets A1 (largest near-black region <= 10 %, mean near-black
//            <= 15 %) and A8 (room floor >= 1.5x the boundary, median luminance) of WORLD_BOUNDARY_SYSTEM.md §4.
//
// Scenes per floor: the start room centred, then the room nearest each map edge with the hero 1.5 tiles inside its
// outer wall (moved toward the room centre onto the nearest reachable tile when that point is a wall, as in shaped
// rooms and the Hearth's plaza), and the boss room's far corner. The Hearth (biome.hearth) opens the hub floor.
// Metrics: near black = 8-bit max channel <= 20 after the final pass; largest region = 4-connected blob of 16 px
// cells that are >= 90 % at max channel <= 32; floor/boundary = median relative luminance (5x5 px mean) of points
// projected from room-floor tiles and from wall tiles 4+ tiles from walkable space (at the ground's depth).
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n, f) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : f; };
const LABEL = arg('label', 'probe');
const CHECK = process.argv.includes('--check');
const out = path.join(root, 'e2e', 'artifacts', 'boundary', LABEL);
mkdirSync(out, { recursive: true });
const VIEWS = { '16x9': { width: 1280, height: 720 }, '16x10': { width: 1280, height: 800 }, '21x9': { width: 1680, height: 720 } };
const views = arg('views', '16x9,16x10,21x9').split(',');
const ALL = ['biome.forgotten_forest', 'biome.abyssal_catacombs', 'biome.crimson_citadel', 'biome.arcane_ruins', 'biome.void_dimension', 'biome.prison_heart', 'biome.hearth'];
const BIOMES = arg('biomes', ALL.join(',')).split(',');
const PRESET = arg('preset', '');
/** `--dist dir`: serve another build output (default dist/), e.g. to probe while dist/ is in use. */
const DIST = arg('dist', '');
/** WORLD_BOUNDARY_SYSTEM.md §4. */
const LIMITS = { largestBlob: 0.10, meanNearBlack: 0.15, floorToBoundary: 1.5 };
const PORT = Number(arg('port', '4191'));
const BASE = `http://localhost:${PORT}/`;

const server = spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', ...(DIST ? ['--outDir', DIST] : [])], { cwd: root, stdio: 'ignore' });
process.on('exit', () => { try { server.kill(); } catch { /* already gone */ } });
let up = false;
for (let i = 0; i < 80 && !up; i++) { try { up = (await fetch(BASE)).ok; } catch { await new Promise((r) => setTimeout(r, 250)); } }
if (!up) { console.error('boundary-probe: vite preview did not start (run npm run build first)'); process.exit(1); }

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const stage = (page, fn, ...a) => page.evaluate(([f, x]) => window.__kzs.stage[f](...x), [fn, a]);
const errors = [];
const results = [];

async function measure(page, file, samples) {
  const buf = await page.screenshot({ path: file });
  return page.evaluate(async ([b64, samples]) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    const W = c.width, H = c.height, CS = 16; const gw = Math.floor(W / CS), gh = Math.floor(H / CS);
    const cell = new Float32Array(gw * gh);
    let n20 = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4; const m = Math.max(d[i], d[i + 1], d[i + 2]);
      if (m <= 32) { const cx = Math.floor(x / CS), cy = Math.floor(y / CS); if (cx < gw && cy < gh) cell[cy * gw + cx]++; }
      if (m <= 20) n20++;
    }
    const dark = new Uint8Array(gw * gh); for (let i = 0; i < dark.length; i++) dark[i] = cell[i] >= CS * CS * 0.9 ? 1 : 0;
    const seen = new Uint8Array(gw * gh); let best = 0;
    for (let s = 0; s < dark.length; s++) {
      if (!dark[s] || seen[s]) continue;
      let size = 0; const q = [s]; seen[s] = 1;
      while (q.length) {
        const k = q.pop(); size++; const x = k % gw, y = (k / gw) | 0;
        for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
          if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
          const j = ny * gw + nx; if (dark[j] && !seen[j]) { seen[j] = 1; q.push(j); }
        }
      }
      best = Math.max(best, size);
    }
    const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const lum = ([sx, sy]) => {
      let a = 0, n = 0;
      for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) {
        const x = Math.round(sx) + ox, y = Math.round(sy) + oy; if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const i = (y * W + x) * 4; a += 0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]); n++;
      }
      return n ? a / n : 0;
    };
    const med = (arr) => { if (!arr.length) return null; const v = arr.map(lum).sort((p, q) => p - q); return v[(v.length / 2) | 0]; };
    const floorL = med(samples.floor), boundL = med(samples.bound);
    return { nearBlack20: n20 / (W * H), largestBlob: best / dark.length, floorL, boundL,
      ratio: floorL && boundL ? +(floorL / boundL).toFixed(2) : null, nFloor: samples.floor.length, nBound: samples.bound.length };
  }, [buf.toString('base64'), samples]);
}

for (const biome of BIOMES) {
  for (const v of views) {
    const page = await browser.newPage({ viewport: VIEWS[v], deviceScaleFactor: 1 });
    page.on('pageerror', (e) => errors.push(`${biome} ${v}: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${biome} ${v}: ${m.text()}`); });
    const hub = biome === 'biome.hearth';
    await page.goto(`${BASE}?debug=1&seed=8919${hub ? '' : `&biome=${biome}`}`, { waitUntil: 'load' });
    await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
    if (PRESET) await stage(page, 'quality', PRESET);
    await stage(page, hub ? 'hearth' : 'start', 'char.kaizz');
    await stage(page, 'freeze', true);
    await stage(page, 'setGod', true);
    await stage(page, 'hud', false);
    const rooms = await stage(page, 'rooms');
    const pick = [{ name: 'start', room: (rooms.find((r) => r.type === 'start') ?? rooms[0]).index, dx: 0, dy: 0 }];
    const left = [...rooms].sort((a, b) => (a.cx - a.w / 2) - (b.cx - b.w / 2))[0];
    const top = [...rooms].sort((a, b) => (a.cy - a.h / 2) - (b.cy - b.h / 2))[0];
    const right = [...rooms].sort((a, b) => (b.cx + b.w / 2) - (a.cx + a.w / 2))[0];
    const bottom = [...rooms].sort((a, b) => (b.cy + b.h / 2) - (a.cy + a.h / 2))[0];
    pick.push({ name: 'edge-W', room: left.index, dx: -(left.w / 2 - 1.5), dy: 0 });
    pick.push({ name: 'edge-N', room: top.index, dx: 0, dy: -(top.h / 2 - 1.5) });
    pick.push({ name: 'edge-E', room: right.index, dx: right.w / 2 - 1.5, dy: 0 });
    pick.push({ name: 'edge-S', room: bottom.index, dx: 0, dy: bottom.h / 2 - 1.5 });
    const boss = rooms.find((r) => r.type === 'boss');
    if (boss) pick.push({ name: 'boss-corner', room: boss.index, dx: boss.w / 2 - 1.5, dy: boss.h / 2 - 1.5 });
    for (const p of pick) {
      // Rooms can be shaped (W3b) and the Hearth is one authored plaza inside a larger room box, so the point
      // 1.5 tiles inside the box may be a wall tile the hero could never stand on. Walk it toward the room centre
      // until it is on a non-Wall tile, then one more tile in, so every capture shows a place the player can reach.
      const r0 = rooms[p.room];
      const line = [];
      for (let t = 0; t <= 1.0001; t += 0.02) line.push([r0.cx + p.dx * (1 - t), r0.cy + p.dy * (1 - t)]);
      const ld = await stage(page, 'wallDepth', line, 0);
      const first = ld.findIndex((d) => d === 0);
      if (first > 0) {
        const len = Math.hypot(p.dx, p.dy) || 1;
        const k = Math.min(line.length - 1, first + Math.ceil(1 / (0.02 * len)));
        const at = ld[k] === 0 ? k : first;
        p.dx = line[at][0] - r0.cx;
        p.dy = line[at][1] - r0.cy;
      }
      await stage(page, 'teleport', p.room, { quiet: true, dx: p.dx, dy: p.dy });
      await stage(page, 'seconds', 0.3);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const room = rooms[p.room]; const hx = room.cx + p.dx, hy = room.cy + p.dy;
      const fl = [];
      for (let y = -room.h / 2 + 2; y <= room.h / 2 - 2; y += 1.5) for (let x = -room.w / 2 + 2; x <= room.w / 2 - 2; x += 1.5) {
        if (Math.hypot(room.cx + x - hx, room.cy + y - hy) > 2.5) fl.push([room.cx + x, room.cy + y]);
      }
      const fd = await stage(page, 'wallDepth', fl, 1);
      const bd = [];
      for (let y = -16; y <= 16; y++) for (let x = -16; x <= 16; x++) bd.push([Math.floor(hx + x) + 0.5, Math.floor(hy + y) + 0.5]);
      const bdd = await stage(page, 'wallDepth', bd, 6);
      const toScreen = (pts, h) => page.evaluate(([pts, h]) => pts.map(([x, y]) => { const s = window.__kzs.toScreen(x, y, h); return [s.px, s.py]; }), [pts, h]);
      const { width: vw, height: vh } = VIEWS[v]; const inside = ([x, y]) => x > 4 && y > 4 && x < vw - 4 && y < vh - 4;
      const samples = {
        floor: (await toScreen(fl.filter((_, i) => fd[i] === 0), 0)).filter(inside),
        bound: (await toScreen(bd.filter((_, i) => bdd[i] >= 4), -2)).filter(inside),
      };
      const file = path.join(out, `${biome.replace('biome.', '')}-${v}-${p.name}.png`);
      const m = await measure(page, file, samples);
      results.push({ biome, view: v, scene: p.name, file: path.relative(root, file), ...m });
    }
    await page.close();
  }
}
await browser.close();

// Summary per biome and aspect, and the acceptance check.
const failures = [];
const rows = [];
for (const biome of BIOMES) for (const v of views) {
  const r = results.filter((x) => x.biome === biome && x.view === v);
  if (!r.length) continue;
  const mean = r.reduce((s, x) => s + x.nearBlack20, 0) / r.length;
  const blob = Math.max(...r.map((x) => x.largestBlob));
  const ratios = r.map((x) => x.ratio).filter((x) => x != null);
  const ratio = ratios.length ? Math.min(...ratios) : null;
  rows.push({ biome, view: v, meanNearBlack: +mean.toFixed(4), maxNearBlack: +Math.max(...r.map((x) => x.nearBlack20)).toFixed(4), largestBlob: +blob.toFixed(4), minFloorToBoundary: ratio });
  if (blob > LIMITS.largestBlob) failures.push(`${biome} ${v}: largest near-black region ${(blob * 100).toFixed(1)} % > 10 %`);
  if (mean > LIMITS.meanNearBlack) failures.push(`${biome} ${v}: mean near-black ${(mean * 100).toFixed(1)} % > 15 %`);
  if (ratio != null && ratio < LIMITS.floorToBoundary) failures.push(`${biome} ${v}: floor/boundary ${ratio} < 1.5`);
}
writeFileSync(path.join(out, 'results.json'), JSON.stringify({ preset: PRESET || 'default', rows, results, errors, failures }, null, 1));
for (const row of rows) {
  console.log(`${row.biome.replace('biome.', '').padEnd(18)} ${row.view.padEnd(6)} near-black mean ${(row.meanNearBlack * 100).toFixed(1).padStart(5)} %  max ${(row.maxNearBlack * 100).toFixed(1).padStart(5)} %  largest region ${(row.largestBlob * 100).toFixed(1).padStart(4)} %  floor/boundary min ${row.minFloorToBoundary}`);
}
console.log(`page errors: ${errors.length}`); for (const e of errors.slice(0, 5)) console.log(`  ${e}`);
if (failures.length) { console.log(`acceptance failures (${failures.length}):`); for (const f of failures) console.log(`  ${f}`); }
console.log(`results: ${path.relative(root, path.join(out, 'results.json'))}`);
process.exit(CHECK && (failures.length || errors.length) ? 1 : 0);
