/**
 * Packs the public build (dist-public/) into ONE self-contained HTML file: dist-single/index.html.
 * JS and CSS are inlined and the woff2 fonts become data: URIs (the woff fallbacks are dropped:
 * every supported browser reads woff2). Used for hosts that only accept a single document or that
 * sandbox the page with an opaque origin, where module scripts and fonts loaded by URL need CORS.
 * Usage: npm run build:single
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withPagePolicy } from '../src/platform/pagePolicy.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist-public');
const outDir = path.join(root, 'dist-single');
let html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');

const scriptTag = html.match(/<script type="module" crossorigin src="\.\/(assets\/[^"]+\.js)"><\/script>/);
const cssTag = html.match(/<link rel="stylesheet" crossorigin href="\.\/(assets\/[^"]+\.css)">/);
if (!scriptTag || !cssTag) throw new Error('unexpected dist-public/index.html layout: script or stylesheet tag not found');

let css = fs.readFileSync(path.join(dist, cssTag[1]), 'utf8');
let fonts = 0;
// Drop woff fallbacks, then inline every woff2 as a data URI.
css = css.replace(/,\s*url\(\.\/[^)]+\.woff\)\s*format\("woff"\)/g, '');
css = css.replace(/url\(\.\/([^)]+\.woff2)\)/g, (_m, file) => {
  fonts++;
  const data = fs.readFileSync(path.join(dist, 'assets', file)).toString('base64');
  return `url(data:font/woff2;base64,${data})`;
});
if (/url\(\.\//.test(css)) throw new Error('stylesheet still references external files');

const js = fs.readFileSync(path.join(dist, scriptTag[1]), 'utf8');
if (js.includes('</script')) throw new Error('bundle contains "</script" and cannot be inlined safely');

// This file travels alone, so it must carry the licenses of what it contains (src/data/credits.ts builds them in).
for (const [text, times] of [['Permission is hereby granted, free of charge', 1], ['SIL OPEN FONT LICENSE Version 1.1', 3]]) {
  if (js.split(text).length - 1 < times) throw new Error(`license text missing from the bundle: "${text}" must appear ${times}×`);
}

// Replacement callbacks, so `$` sequences inside the bundle are never treated as patterns.
html = html.replace(cssTag[0], () => `<style>${css}</style>`);
html = html.replace(scriptTag[0], () => '');
// The module must run after #game/#ui exist: inline it at the end of <body> (inline modules are deferred anyway).
html = html.replace('</body>', () => `<script type="module">${js}</script>\n  </body>`);

// The policy of the page knows its scripts by hash, and here there is one more.
html = withPagePolicy(html.replace(/\s*<meta http-equiv="Content-Security-Policy"[^>]*>/, ''), (text) => createHash('sha256').update(text).digest('base64'));

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'index.html'), html);
const kb = (fs.statSync(path.join(outDir, 'index.html')).size / 1024).toFixed(0);
console.log(`dist-single/index.html: ${kb} KB, ${fonts} fonts inlined`);
