// KAIZZESCAPE destructible objects sheet (docs/world/DESTRUCTIBLE_OBJECTS.md): each object of a biome standing in a real
// room, one hit on the dangerous object at three moments, and the husks left behind.
// Usage: npm run build && node e2e/objects.mjs [--biome biome.abyssal_catacombs] [--seed 8919] [--quality high]
// Output: docs/world/captures/destructibles/<biome>-objects.jpg
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : fallback; };
const BIOME = arg('biome', 'biome.abyssal_catacombs');
const SEED = arg('seed', '8919');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'docs', 'world', 'captures', 'destructibles');
mkdirSync(out, { recursive: true });
const PORT = 4193;
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 520 }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${PORT}/?debug=1&seed=${SEED}&biome=${BIOME}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
  const stage = (f, ...a) => page.evaluate(([fn, args]) => window.__kzs.stage[fn](...args), [f, a]);
  await stage('quality', arg('quality', 'high'));
  await stage('heroReady', 'char.kaizz');
  await stage('start', 'char.kaizz');
  await stage('freeze', true);
  await stage('setGod', true);
  await stage('hud', false);
  const rooms = await stage('rooms');
  const objects = await stage('objects');
  const kinds = [...new Set(objects.map((o) => o.kind))];
  const shots = [];
  /** Crops around world point (x, y), projected by the page's own camera. */
  const shot = async (caption, o) => {
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const p = await page.evaluate(([x, y]) => window.__kzs.toScreen(x, y, 0.4), [o.x, o.y]);
    const [w, h] = [216, 154];
    const clip = { x: Math.max(0, Math.min(800 - w, p.px - w / 2)), y: Math.max(0, Math.min(520 - h, p.py - h / 2)), width: w, height: h };
    shots.push({ caption, b64: (await page.screenshot({ clip })).toString('base64') });
  };
  const visit = async (o) => { await stage('teleport', rooms.find((r) => r.index === o.room).index, { quiet: true }); await stage('seconds', 0.8); };
  for (const kind of kinds) {
    const o = objects.find((k) => k.kind === kind && rooms.find((r) => r.index === k.room).type !== 'start') ?? objects.find((k) => k.kind === kind);
    await visit(o);
    const name = kind.split('.').pop().replace('_', ' ');
    await shot(name, o);
    await stage('hitObject', o.index);
    const steps = await page.evaluate((i) => window.__kzs.stage.objects()[i].broken, o.index) ? [['breaking', 0.12]] : [['warning', 0.45], ['burst', 0.28]];
    for (const [label, s] of steps) { await stage('seconds', s); await shot(`${name}: ${label}`, o); }
    await stage('seconds', 1.5);
    await shot(`${name}: husk`, o);
  }
  await page.setViewportSize({ width: 1320, height: 900 });
  await page.setContent(`<style>body{margin:0;padding:18px;background:#101216;color:#e8e6e1;font:15px system-ui}div{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}figure{margin:0;background:#1a1d23}img{width:100%;display:block}figcaption{padding:6px 10px}</style><div>${shots.map((s) => `<figure><img src="data:image/png;base64,${s.b64}"><figcaption>${s.caption}</figcaption></figure>`).join('')}</div>`);
  const file = path.join(out, `${BIOME.replace('biome.', '')}-objects.jpg`);
  await page.screenshot({ path: file, fullPage: true, type: 'jpeg', quality: 85 });
  console.log(path.relative(root, file));
} finally {
  await browser.close();
  server.kill();
}
console.log(`errors: ${errors.length}`, errors.slice(0, 3).join(' | '));
process.exit(errors.length ? 1 : 0);
