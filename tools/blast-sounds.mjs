// The sound of each element's blast, rendered offline by the game's own audio engine: levels, and one WAV to listen to.
// Usage: node tools/blast-sounds.mjs <out.wav> [--radius 2.2] [--port 4340]
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : fallback; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: Number(arg('port', '4340')), hmr: false, watch: null } });
await server.listen();
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error(e.message));
  await page.goto(`${server.resolvedUrls.local[0]}tools/blasts.html?of=&at=1`);
  const { rows, pcm } = await page.evaluate(async (radius) => {
    const { AudioEngine } = await import('/src/audio/audio.ts');
    const { ELEMENT_IDS } = await import('/src/data/elements.ts');
    const RATE = 44100, LEN = 1.8, rows = [], all = [];
    for (const e of [null, ...ELEMENT_IDS]) {
      let ctx;
      window.AudioContext = function () { ctx = new OfflineAudioContext(1, RATE * LEN, RATE); Object.defineProperty(ctx, 'state', { get: () => 'running' }); return ctx; };
      const a = new AudioEngine();
      a.unlock();
      a.explosion(radius, false, e);
      const d = (await ctx.startRendering()).getChannelData(0);
      const rms = (from, to) => { let s = 0; const i0 = from * RATE | 0, i1 = to * RATE | 0; for (let i = i0; i < i1; i++) s += d[i] * d[i]; return Math.round(10 * Math.log10(s / (i1 - i0) + 1e-9)); };
      rows.push({ element: e ?? 'raw', peak: Number(d.reduce((m, v) => Math.max(m, Math.abs(v)), 0).toFixed(3)), 'dB 0-0.1': rms(0, 0.1), '0.1-0.3': rms(0.1, 0.3), '0.3-0.6': rms(0.3, 0.6), '0.6-1': rms(0.6, 1), '1.4-1.8': rms(1.4, 1.8) });
      for (const v of d) all.push(Math.round(Math.max(-1, Math.min(1, v * 3)) * 32767));
    }
    return { rows, pcm: all };
  }, Number(arg('radius', '2.2')));
  console.table(rows);
  const b = Buffer.alloc(44 + pcm.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + pcm.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(44100, 24); b.writeUInt32LE(88200, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(pcm.length * 2, 40);
  pcm.forEach((v, i) => b.writeInt16LE(v, 44 + i * 2));
  writeFileSync(process.argv[2], b);
} finally {
  await browser.close();
  await server.close();
}
