// Draws icon.svg at every size Windows asks for and packs icon.ico and icon.png. Run only when the drawing changes.
// Usage: node desktop/icon/make-icon.mjs      (needs Playwright with Chromium, as the e2e scripts do)
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const dir = path.dirname(fileURLToPath(import.meta.url));
const svg = readFileSync(path.join(dir, 'icon.svg'), 'utf8');
const SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256];
const browser = await chromium.launch();
const page = await browser.newPage();
const shot = async (n) => {
  await page.setViewportSize({ width: n, height: n });
  await page.setContent(`<style>*{margin:0}svg{display:block;width:${n}px;height:${n}px}</style>${svg}`);
  return page.screenshot({ omitBackground: true });
};
const images = [];
for (const n of SIZES) images.push(await shot(n));
writeFileSync(path.join(dir, 'icon.png'), await shot(512));
await browser.close();
// ICO: a header, one 16-byte entry per picture, then the PNG files themselves.
const head = Buffer.alloc(6 + 16 * images.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(images.length, 4);
let at = head.length;
images.forEach((png, i) => {
  const e = 6 + 16 * i;
  head[e] = head[e + 1] = SIZES[i] % 256; // 0 means 256
  head.writeUInt16LE(1, e + 4);
  head.writeUInt16LE(32, e + 6);
  head.writeUInt32LE(png.length, e + 8);
  head.writeUInt32LE(at, e + 12);
  at += png.length;
});
writeFileSync(path.join(dir, 'icon.ico'), Buffer.concat([head, ...images]));
console.log(`icon.ico with ${SIZES.join(', ')} px`);
