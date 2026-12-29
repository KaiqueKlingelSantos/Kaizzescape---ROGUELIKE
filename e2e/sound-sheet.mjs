/**
 * Renders every sound of the world's interactions by itself (docs/world-interaction/VISUAL_AUDIO_DIRECTION.md), offline
 * and faster than it lasts, through the game's own mixer at its default volumes.
 *
 *   node e2e/sound-sheet.mjs --out <folder> [--port N]
 *
 * Writes one WAV each and `sounds.json`: peak and loudness (dBFS), length (s), centre of its spectrum (Hz) and the sound
 * most like it. It measures; whether a sound is good is for ears.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, d) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? d : process.argv[i + 1]; };
const OUT = path.resolve(arg('out', 'sound-sheet')), PORT = Number(arg('port', 4391));
mkdirSync(OUT, { recursive: true });

const WORLDS = ['forest', 'catacombs', 'citadel', 'ruins', 'void'];
const each = (voices, f) => voices.map((v, i) => f(v, WORLDS[i]));
/** [group, name, calls]: a call is [method, args, seconds after the first]. */
const SOUNDS = [
  ['wall', 'draft', [['draft', []]]],
  ['wall', 'glimpse', [['glimpse', []]]],
  ['wall', 'struck', [['hollow', []]]],
  ['wall', 'found', [['secret', []]]],
  ...each(['stone', 'tomb', 'hinge', 'rail', 'glass'], (v, w) => ['wall-opens', w, [['secretWall', [v]]]]),
  ...each(['flame', 'bell', 'winch', 'rune', 'glass'], (v, w) => ['mechanism-used', w, [['mechanism', [v, 'part', 1, 0, v === 'winch' ? 5 : 3]]]]),
  ['mechanism-refuses', 'catacombs', [['mechanism', ['bell', 'wrong', 0, 0, 3]]]],
  ['mechanism-refuses', 'ruins', [['mechanism', ['rune', 'wrong', 0, 0, 3]]]],
  ...each(['flame', 'bell', 'winch', undefined, 'glass'], (v, w) => v && ['mechanism-slips', w, [['mechanism', [v, 'fade', 0, 0, 3]]]]).filter(Boolean),
  ['mechanism-solved', 'all', [['mechanism', ['flame', 'solved', 3, 0, 3]]]],
  ['refused', 'all', [['ui', ['error']]]],
  ...each(['briar', 'bone', 'grate', 'dial', 'glass'], (v, w) => ['door-shuts', w, [['doors', [true, v]]]]),
  ...each(['briar', 'bone', 'grate', 'dial', 'glass'], (v, w) => ['door-opens', w, [['doors', [false, v]]]]),
  ['door-shuts', 'prison', [['doors', [true, 'thread']]]],
  ['door-opens', 'prison', [['doors', [false, 'thread']]]],
  ...each(['root', 'bone', 'iron', 'pen', 'glass'], (v, w) => ['shrine', w, [['offering', [v]]]]),
  ...each(['ash', 'ice', 'clot', 'script', 'stones'], (v, w) => ['ground-calms', w, [['ground', [v, 'calm']]]]),
  ...['message', 'record', 'keepsake', 'echo', 'omen'].map((k) => ['trace', k, [['trace', [k]]]]),
];

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch();
const page = await browser.newPage();
await page.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>x</title>' }));
await page.goto(`http://localhost:${PORT}/blank.html`);
const rate = 32000, all = [];
for (const [group, name, calls] of SOUNDS) {
  const samples = await page.evaluate(async ([calls, rate]) => {
    const { AudioEngine } = await import('/src/audio/audio.ts');
    const START = 0.5, ctx = new OfflineAudioContext(1, rate * 4.5, rate);
    window.AudioContext = function () { return ctx; };
    const engine = new AudioEngine();
    Object.defineProperty(ctx, 'state', { get: () => 'running', configurable: true });
    engine.unlock();
    // The mixer needs a moment to reach its volumes.
    void ctx.suspend(START).then(() => { for (const [m, args] of calls) engine[m](...args); void OfflineAudioContext.prototype.resume.call(ctx); });
    const data = (await ctx.startRendering()).getChannelData(0).slice(START * rate);
    const out = new Int16Array(data.length);
    for (let i = 0; i < data.length; i++) out[i] = Math.max(-1, Math.min(1, data[i])) * 32767;
    return Array.from(out);
  }, [calls, rate]);
  all.push({ group, name, samples: Int16Array.from(samples) });
}
await browser.close();

// ---------------------------------------------------------------- measures
const N = 1024, BANDS = 24, FRAMES = 40, HOP = 800; // 1 s in frames of 25 ms
const window_ = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
function spectrum(x, from) {
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < N; i++) re[i] = (x[from + i] ?? 0) / 32768 * window_[i];
  for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= N; len <<= 1) for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) {
    const a = (-2 * Math.PI * k) / len, c = Math.cos(a), s = Math.sin(a), p = i + k, q = p + len / 2, r = re[q] * c - im[q] * s, m = re[q] * s + im[q] * c;
    re[q] = re[p] - r; im[q] = im[p] - m; re[p] += r; im[p] += m;
  }
  return Float64Array.from({ length: N / 2 }, (_, i) => re[i] * re[i] + im[i] * im[i]);
}
const db = (v) => 20 * Math.log10(Math.max(1e-6, v));
for (const s of all) {
  let peak = 0, end = 0, sum = 0, weight = 0, centre = 0;
  for (let i = 0; i < s.samples.length; i++) { const v = Math.abs(s.samples[i]) / 32768; peak = Math.max(peak, v); if (v > 0.001) end = i; }
  for (let i = 0; i <= end; i++) sum += (s.samples[i] / 32768) ** 2;
  // Shape: energy by band (spaced as ears hear) and by time, each as loud as the other.
  const shape = new Float64Array(BANDS * FRAMES);
  for (let f = 0; f < FRAMES; f++) spectrum(s.samples, f * HOP).forEach((e, i) => {
    const hz = (i * rate) / N; if (hz < 40) return;
    centre += hz * e; weight += e;
    shape[f * BANDS + Math.min(BANDS - 1, Math.floor((BANDS * Math.log2(hz / 40)) / Math.log2(400)))] += e;
  });
  for (let i = 0; i < shape.length; i++) shape[i] = Math.log10(1 + shape[i] * 1e4);
  const mean = shape.reduce((a, b) => a + b, 0) / shape.length;
  const norm = Math.hypot(...shape.map((v) => v - mean));
  s.shape = shape.map((v) => (v - mean) / norm);
  Object.assign(s, { peak: +db(peak).toFixed(1), rms: +db(Math.sqrt(sum / (end + 1))).toFixed(1), seconds: +(end / rate).toFixed(2), hz: Math.round(centre / weight) });
}
const rows = all.map((s) => {
  let like = 0, to = '';
  for (const o of all) if (o !== s) { const c = s.shape.reduce((a, v, i) => a + v * o.shape[i], 0); if (c > like) { like = c; to = `${o.group}/${o.name}`; } }
  const { group, name, peak, rms, seconds, hz } = s;
  return { group, name, peak, rms, seconds, hz, like: +like.toFixed(2), to };
});
for (const s of all) {
  const h = Buffer.alloc(44), bytes = s.samples.length * 2;
  h.write('RIFF', 0); h.writeUInt32LE(36 + bytes, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(bytes, 40);
  writeFileSync(path.join(OUT, `${s.group}--${s.name}.wav`), Buffer.concat([h, Buffer.from(s.samples.buffer)]));
}
writeFileSync(path.join(OUT, 'sounds.json'), JSON.stringify(rows, null, 1));
for (const r of rows) console.log(`${r.group}/${r.name}`.padEnd(30), `peak ${r.peak}`.padEnd(12), `rms ${r.rms}`.padEnd(11), `${r.seconds} s`.padEnd(8), `${r.hz} Hz`.padEnd(9), `like ${r.like} ${r.to}`);
process.exit();
