/**
 * What a crowded fight leaves for the garbage collector (V8's sampling heap profiler, collected objects included).
 * The scene is bundled first, as the game is. A built-in (an iterator's `next`) is counted for the function that called
 * it. Numbers can weigh too: a fraction passed to or returned by a function V8 does not inline becomes an object.
 * Run it with --single-threaded, as the npm scripts do: half a minute of play passes here in a second, and V8's own compiler, which
 * works beside the game, would never catch up the way it does at 60 steps a second.
 * Usage: npm run probe:alloc [-- --ticks 1800 --warm 240 --top 25 --max 40]   (--max: fails above that many MB)
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { Session } from 'node:inspector/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';

const arg = (name, or) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? or : Number(process.argv[i + 1]); };
const ticks = arg('ticks', 1800), warm = arg('warm', 240), shown = arg('top', 25), max = arg('max', Infinity);
const out = mkdtempSync(join(tmpdir(), 'kzs-alloc-'));
try {
  await build({ configFile: false, logLevel: 'error', build: { ssr: resolve('tests/alloc.scene.ts'), outDir: out, emptyOutDir: true, minify: false, rollupOptions: { output: { entryFileNames: 'scene.mjs' } } } });
  const tick = (await import(pathToFileURL(join(out, 'scene.mjs')).href)).allocScene();
  for (let t = 0; t < warm; t++) tick(t);
  const s = new Session();
  s.connect();
  await s.post('HeapProfiler.startSampling', { samplingInterval: 256, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
  for (let t = warm; t < warm + ticks; t++) tick(t);
  const { profile } = await s.post('HeapProfiler.stopSampling');
  const by = new Map();
  let total = 0;
  (function walk(n, caller) {
    const me = n.callFrame.url ? `${n.callFrame.functionName || '(anon)'} :${n.callFrame.lineNumber + 1}` : `${n.callFrame.functionName || '(anon)'} < ${caller}`;
    if (n.selfSize) {
      const k = me;
      by.set(k, (by.get(k) ?? 0) + n.selfSize);
      total += n.selfSize;
    }
    for (const c of n.children) walk(c, me);
  })(profile.head, '');
  console.log(`TOTAL sampled ${(total / 1024).toFixed(0)} KB over ${ticks} ticks (${(ticks / 60).toFixed(0)} s), after ${warm} of warm-up`);
  if (total > max * 1024 * 1024) {
    console.error(`More than ${max} MB: see docs/quality-audit/TECNICA.md`);
    process.exitCode = 1;
  }
  for (const [k, v] of [...by].sort((a, b) => b[1] - a[1]).slice(0, shown)) console.log(`${(v / 1024).toFixed(1).padStart(8)} KB  ${k}`);
} finally {
  rmSync(out, { recursive: true, force: true });
}
