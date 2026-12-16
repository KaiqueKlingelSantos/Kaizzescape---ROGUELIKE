// KAIZZESCAPE hero portraits (design guidelines §7): renders every hero portrait listed in src/data/heroAssets.ts.
// Usage: node e2e/portraits.mjs [--port 4191]
// Starts a Vite dev server (portrait.html is a dev page, not part of the build), renders each portrait through
// src/dev/heroPortrait.ts and writes the PNG to public/<portrait.url>. tests/hero-portrait.test.ts checks the files.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch {
  console.error('Playwright is not installed. Run: npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}
const portArg = process.argv.indexOf('--port');
const PORT = portArg >= 0 ? Number(process.argv[portArg + 1]) : 4191;
const BASE = `http://localhost:${PORT}/`;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// --bypass-lock: another Vite server of this project (npm run dev) may already be running.
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(PORT), '--strictPort', '--bypass-lock'],
  { cwd: root, stdio: ['ignore', 'ignore', 'pipe'] });
let serverErr = '';
server.stderr.on('data', (d) => { serverErr += d; });
const stop = () => { if (!server.killed) server.kill('SIGTERM'); };
process.on('exit', stop);

async function waitForServer() {
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(BASE + 'portrait.html')).ok) return; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`no dev server on ${BASE}: ${serverErr.slice(0, 500)}`);
}

async function open(browser, query) {
  const page = await browser.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(BASE + 'portrait.html' + query);
  await page.waitForFunction(() => window.__kzsViewer, null, { timeout: 120000 });
  const status = await page.evaluate(() => window.__kzsViewer);
  if (status !== 'ready' || errors.length) throw new Error(`${query}: ${status} ${errors.join(' | ')}`);
  return page;
}

let failed = false;
try {
  await waitForServer();
  const browser = await chromium.launch();
  const listPage = await open(browser, '');
  const list = await listPage.evaluate(() => window.__kzsPortraitList);
  await listPage.close();
  for (const { characterId, url } of list) {
    const page = await open(browser, `?hero=${encodeURIComponent(characterId)}`);
    const dataUrl = await page.evaluate(() => window.__kzsPortrait);
    await page.close();
    const out = path.join(root, 'public', url);
    mkdirSync(path.dirname(out), { recursive: true });
    const png = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
    writeFileSync(out, png);
    console.log(`PORTRAIT ${characterId} → public/${url} (${png.length} bytes)`);
  }
  await browser.close();
} catch (e) {
  console.error(String(e));
  failed = true;
} finally {
  stop();
}
process.exit(failed ? 1 : 0);
