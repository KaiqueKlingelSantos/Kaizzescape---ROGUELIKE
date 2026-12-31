// How light the floor, the walls and what lies beyond them are, in grey (docs/quality-transformation: ART-3).
// Points of the real map are found on the screen and read from the picture, HUD off, in the fight and elite rooms.
// Usage: npm run build && node e2e/values.mjs [--out folder] [--dist folder] [--biomes a,b] [--port n] [--check]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(arg('out', path.join(root, 'e2e', 'artifacts', 'values')));
const PORT = Number(arg('port', '4197'));
const BIOMES = arg('biomes', 'forgotten_forest,abyssal_catacombs,crimson_citadel,arcane_ruins,void_dimension,prison_heart').split(',');
/** The least the floor, the wall tops and what lies beyond may differ by, one from the next, in L* (0 black, 100 white). */
const APART = 5;
mkdirSync(OUT, { recursive: true });

const server = spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(arg('dist', 'dist'))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const reader = await browser.newPage();
/** Median L* and mean color of the picture around each point. */
const read = (png, points) => reader.evaluate(async ([src, all]) => {
  const im = new Image();
  im.src = src;
  await im.decode();
  const c = document.createElement('canvas');
  c.width = im.width; c.height = im.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0);
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const out = {};
  for (const [kind, list] of Object.entries(all)) {
    out[kind] = list.map(([x, y]) => {
      const d = g.getImageData(Math.round(x) - 4, Math.round(y) - 4, 9, 9).data;
      let r = 0, gr = 0, b = 0;
      for (let i = 0; i < d.length; i += 4) { r += lin(d[i]); gr += lin(d[i + 1]); b += lin(d[i + 2]); }
      const n = d.length / 4, Y = (0.2126 * r + 0.7152 * gr + 0.0722 * b) / n;
      return [Y <= 0.008856 ? Y * 903.3 : 116 * Math.cbrt(Y) - 16, r / n, gr / n, b / n];
    });
  }
  return out;
}, [`data:image/png;base64,${png.toString('base64')}`, points]);
const quantile = (v, q) => { const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

const report = {};
let bad = 0;
for (const id of BIOMES) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(`http://localhost:${PORT}/?debug=1&floors=1&seed=8919&biome=biome.${id}`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 120000 });
  const stage = (f, ...a) => page.evaluate(([n, b]) => window.__kzs.stage[n](...b), [f, a]);
  await stage('quality', 'high');
  await stage('heroReady', 'char.kaizz');
  await stage('start', 'char.kaizz');
  await stage('freeze', true);
  await stage('hud', false);
  await page.addStyleTag({ content: '#ui, .ui-root, .hud { visibility: hidden !important }' });
  const all = { floor: [], wall: [], top: [], beyond: [] };
  for (const kind of ['combat', 'elite', 'start']) {
    try { await stage('teleport', kind, { quiet: true }); } catch { continue; }
    await stage('zoom', 0.7);
    await stage('step', 20);
    await page.waitForTimeout(1200);
    const points = await page.evaluate(() => {
      const w = window.__kzs.world(), m = w.map, p = w.player, on = window.__kzs.toScreen;
      const at = (x, y) => (x < 0 || y < 0 || x >= m.width || y >= m.height ? 0 : m.get(x, y));
      const near = (x, y, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (at(x + i, y + j) !== 0) return true; return false; };
      const out = { floor: [], wall: [], top: [], beyond: [] }, R = 26;
      const add = (kind, x, y, h) => { const { px: sx, py: sy } = on(x, y, h); if (sx > 8 && sy > 8 && sx < innerWidth - 8 && sy < innerHeight - 8) out[kind].push([sx, sy]); };
      for (let y = Math.floor(p.y) - R; y < p.y + R; y++) for (let x = Math.floor(p.x) - R; x < p.x + R; x++) {
        const t = at(x, y);
        // The camera looks from +x +y: what stands there would hide the point.
        if (t === 1 && at(x + 1, y + 1) === 1 && at(x + 2, y + 2) === 1 && Math.hypot(x - p.x, y - p.y) > 2) add('floor', x + 0.5, y + 0.5, 0);
        else if (t === 0 && at(x + 1, y) !== 0 && at(x, y + 1) !== 0) continue;
        else if (t === 0 && at(x + 1, y) === 1) { add('top', x + 0.5, y + 0.5, 1.45); add('wall', x + 1, y + 0.5, 0.8); }
        else if (t === 0 && at(x, y + 1) === 1) { add('top', x + 0.5, y + 0.5, 1.45); add('wall', x + 0.5, y + 1, 0.8); }
        else if (t === 0 && !near(x, y, 4)) add('beyond', x + 0.5, y + 0.5, 0);
      }
      return out;
    });
    const png = await page.screenshot({ path: path.join(OUT, `${id}-${kind}.png`) });
    const got = await read(png, points);
    for (const k of Object.keys(all)) all[k].push(...got[k]);
  }
  const row = {};
  for (const [k, v] of Object.entries(all)) {
    const L = v.map((a) => a[0]), mean = [1, 2, 3].map((i) => v.reduce((s, a) => s + a[i], 0) / v.length);
    const srgb = mean.map((c) => Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)));
    row[k] = { n: v.length, low: +quantile(L, 0.25).toFixed(1), median: +quantile(L, 0.5).toFixed(1), high: +quantile(L, 0.75).toFixed(1), color: `#${srgb.map((c) => c.toString(16).padStart(2, '0')).join('')}` };
  }
  // Seen from above a wall is its top; its face stands in its own shade and only helps.
  const order = [row.floor.median, row.top.median, row.beyond.median].sort((a, b) => a - b);
  const least = Math.min(order[1] - order[0], order[2] - order[1]);
  report[id] = { ...row, least: +least.toFixed(1) };
  if (!(least >= APART)) bad++;
  console.log(`${least >= APART ? 'ok  ' : 'NEAR'} ${id.padEnd(18)} ${Object.entries(row).map(([k, r]) => `${k} ${String(r.median).padStart(5)} (${r.low}–${r.high}) ${r.color}`).join('   ')}   least gap ${least.toFixed(1)}`);
  await page.close();
}
writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
await browser.close();
server.kill();
process.exit(process.argv.includes('--check') && bad ? 1 : 0);
