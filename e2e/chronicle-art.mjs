// The Chronicles' plates: src/dev/chronicleScenes.ts → public/chronicles/<chapter>/<page>.webp and <page>.glow.webp.
// Usage: node e2e/chronicle-art.mjs [--only id,id] [--scale 1] [--sheet out.jpg] [--port n]   (--sheet writes a contact sheet only)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : d; };
const PORT = Number(arg('port', 4194));
const only = arg('only', '') ? arg('only', '').split(',') : null;
const sheet = arg('sheet', '');
const scale = Number(arg('scale', 1));
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
let code = 0;
try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(`http://localhost:${PORT}/chronicle-art.html`)).ok) break; } catch { /* not up yet */ }
    if (i > 120) throw new Error('no dev server');
    await new Promise((r) => setTimeout(r, 250));
  }
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  page.on('console', (m) => { if (m.type() === 'error' || /THREE|shader/i.test(m.text())) console.log(m.text().slice(0, 900)); });
  page.on('pageerror', (e) => console.log(String(e).slice(0, 900)));
  await page.goto(`http://localhost:${PORT}/chronicle-art.html`);
  await page.waitForFunction(() => window.__kzsPlates, null, { timeout: 60000 });
  const ids = (await page.evaluate(() => window.__kzsPlates.ids)).filter((id) => !only || only.some((o) => id.includes(o)));
  const made = [];
  for (const id of ids) {
    const { plate, glow } = await page.evaluate(([i, k]) => window.__kzsPlates.paint(i, k), [id, scale]);
    made.push([id, plate]);
    if (sheet) continue;
    const write = (name, url) => {
      const out = path.join(root, 'public', 'chronicles', `${name}.webp`);
      mkdirSync(path.dirname(out), { recursive: true });
      const data = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
      writeFileSync(out, data);
      return data.length;
    };
    console.log(`${id} ${write(id, plate)}${glow ? ` + glow ${write(`${id}.glow`, glow)}` : ''} bytes`);
  }
  if (sheet) {
    const view = await browser.newPage({ viewport: { width: 1660, height: 900 } });
    await view.setContent(`<body style="margin:4px;background:#d9c9a0;color:#221;font:11px sans-serif;display:flex;flex-wrap:wrap;gap:6px">${made.map(([id, u]) => `<div><img src="${u}" height="440"><br>${id}</div>`).join('')}</body>`);
    await view.screenshot({ path: sheet, type: 'jpeg', quality: 86, fullPage: true });
  }
  await browser.close();
} catch (e) { console.error(String(e)); code = 1; }
process.exit(code);
