// KAIZZESCAPE paintings: src/dev/sigilScenes.ts → public/sigils/<name>.webp, src/dev/biomeScenes.ts → public/keyart/<name>.webp.
// relicScenes.ts → public/relics/<name>.webp.
// Usage: node e2e/key-art.mjs sigils|relics|biomes [--only id,id] [--size 384] [--sheet out.png]   (--sheet writes a contact sheet only)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : d; };
const biomes = process.argv[2] === 'biomes';
const relics = process.argv[2] === 'relics';
if (!biomes && !relics && process.argv[2] !== 'sigils') { console.error('say what to paint: sigils, relics or biomes'); process.exit(2); }
const PORT = Number(arg('port', biomes ? 4193 : 4192));
const W = Number(arg('size', biomes ? 1600 : 384));
const H = biomes ? Math.round(W * 9 / 16) : W;
const PAGE = biomes ? 'biome-art.html' : 'sigil-art.html';
const only = arg('only', '') ? arg('only', '').split(',') : null;
const sheet = arg('sheet', '');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
let code = 0;
try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(`http://localhost:${PORT}/${PAGE}`)).ok) break; } catch { /* not up yet */ }
    if (i > 120) throw new Error('no dev server');
    await new Promise((r) => setTimeout(r, 250));
  }
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.goto(`http://localhost:${PORT}/${PAGE}`);
  await page.waitForFunction(() => window.__kzsArt, null, { timeout: 60000 });
  const ids = (await page.evaluate(() => window.__kzsArt.ids)).filter((id) => biomes || id.startsWith(relics ? 'relic.' : 'sigil.')).filter((id) => !only || only.some((o) => id.includes(o)));
  const urls = [];
  for (const id of ids) {
    const url = await page.evaluate(([i, w, h]) => window.__kzsArt.paint(i, w, h), [id, W, H]);
    urls.push([id, url]);
    if (sheet) continue;
    const out = path.join(root, 'public', biomes ? 'keyart' : relics ? 'relics' : 'sigils', `${id.replace(/^(sigil|relic|biome)\./, '')}.webp`);
    mkdirSync(path.dirname(out), { recursive: true });
    const data = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
    writeFileSync(out, data);
    console.log(`${id} (${data.length} bytes)`);
  }
  if (sheet) {
    const cols = biomes ? 2 : Math.min(8, Math.max(4, Math.ceil(Math.sqrt(urls.length))));
    const cw = biomes ? 800 : 232, ch = biomes ? 470 : 250;
    const view = await browser.newPage({ viewport: { width: cols * cw + 8, height: Math.ceil(urls.length / cols) * ch + 8 } });
    await view.setContent(`<body style="margin:4px;background:#0b0d14;color:#bcd;font:11px sans-serif;display:grid;grid-template-columns:repeat(${cols},${cw}px)">${urls.map(([id, u]) => `<div><img src="${u}" width="${cw - 8}"><br>${id}</div>`).join('')}</body>`);
    await view.screenshot({ path: sheet });
  }
  await browser.close();
} catch (e) { console.error(String(e)); code = 1; }
process.exit(code);
