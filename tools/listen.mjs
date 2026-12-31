// The soundtrack, rendered by the game's own engine to files a person can listen to, with its levels
// (docs/specs/SOUNDTRACK.md, rule 7): every world calm, in a fight and against its boss, one after the other.
// Usage: npm run listen -- [--out folder] [--world forgotten_forest,...] [--calm 40] [--fight 18] [--boss 30] [--port 4342]
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, unlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : fallback; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(arg('out', path.join(root, 'e2e', 'artifacts', 'listen')));
mkdirSync(OUT, { recursive: true });
const server = await createServer({ root, logLevel: 'error', server: { port: Number(arg('port', '4342')), hmr: false, watch: null } });
await server.listen();
const browser = await chromium.launch();
/** Loudness (LUFS), true peak (dBTP) of a file, or null without ffmpeg. */
const loudness = (file) => {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' });
  if (r.status !== 0) return null;
  const end = r.stderr.slice(r.stderr.lastIndexOf('Summary'));
  return { lufs: Number(end.match(/I:\s+(-?[\d.]+)/)?.[1]), peak: Number(end.match(/Peak:\s+(-?[\d.]+)/)?.[1]) };
};
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
  await page.goto(`${server.resolvedUrls.local[0]}tools/blasts.html?of=fire&at=1`);
  const worlds = arg('world', 'hearth,forgotten_forest,abyssal_catacombs,crimson_citadel,arcane_ruins,void_dimension,prison_heart').split(',');
  const rows = [];
  for (const w of worlds) {
    const parts = [];
    for (const [state, seconds, phase] of [['explore', Number(arg('calm', '40'))], ...(w === 'hearth' ? [] : [['combat', Number(arg('fight', '18'))], ['boss', Number(arg('boss', '30')), 2], ['mix', Number(arg('mix', '14'))]])]) {
      const { pcm, voices } = await page.evaluate(async ({ world, state, seconds, phase }) => {
        const { AudioEngine } = await import('/src/audio/audio.ts');
        const { musicOf } = await import('/src/app/audioBinder.ts');
        const RATE = 44100, ctx = new OfflineAudioContext(2, RATE * seconds, RATE), at = musicOf(world);
        // The game's own engine and way out, at its default volumes, on a clock that this page turns by hand.
        let clock = 0;
        Object.defineProperty(ctx, 'state', { get: () => 'running' });
        Object.defineProperty(ctx, 'currentTime', { get: () => clock });
        window.AudioContext = function () { return ctx; };
        let live = 0, most = 0;
        const spans = [], make = ctx.createBufferSource.bind(ctx);
        ctx.createBufferSource = () => {
          const s = make(), start = s.start.bind(s), stop = s.stop.bind(s), span = { from: 0, to: 0 };
          s.start = (t = clock) => { span.from = t; span.to = s.loop ? 1e9 : t + s.buffer.duration / s.playbackRate.value; spans.push(span); start(t); };
          s.stop = (t) => { span.to = t; stop(t); };
          return s;
        };
        const engine = new AudioEngine();
        engine.unlock();
        engine.applyVolumes({ master: 0.8, music: 0.6, sfx: 0.8, ui: 0.7, ambience: 0 });
        const mix = state === 'mix';
        engine.setMusic({ ...at, state: mix ? 'combat' : state, phase });
        for (let i = 0; i < 400 && !engine.music.stage; i++) await new Promise((r) => setTimeout(r, 25));
        engine.music.advance(seconds);
        // A crowded fight over its music: what the levels have to survive.
        if (mix) {
          const el = ['fire', 'ice', 'lightning', 'arcane'];
          for (let n = 0; (clock = 0.6 + n * 0.11) < seconds - 1; n++) {
            engine.from(Math.sin(n));
            if (n % 4 === 0) engine.cast(['projectile'], [el[(n >> 5) % 4]]);
            if (n % 2 === 1) engine.hit(n % 7 === 0, el[(n >> 5) % 4], false);
            if (n % 9 === 5) engine.explosion(2.4, el[(n >> 5) % 4]);
            if (n % 13 === 6) engine.kill(false, false);
            if (n % 17 === 8) engine.moment('stagger');
            if (n % 23 === 11) engine.hit(false, null, true);
            engine.from(0);
          }
          clock = 0;
        }
        const edges = spans.flatMap((s) => [[s.from, 1], [s.to, -1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        for (const [, d] of edges) { live += d; most = Math.max(most, live); }
        const b = await ctx.startRendering(), l = b.getChannelData(0), r = b.getChannelData(1), out = new Int16Array(l.length * 2);
        for (let i = 0; i < l.length; i++) { const k = Math.min(1, i / 2000, (l.length - i) / (RATE * 1.2)); out[i * 2] = Math.max(-1, Math.min(1, l[i] * k)) * 32767; out[i * 2 + 1] = Math.max(-1, Math.min(1, r[i] * k)) * 32767; }
        let bin = ''; const u = new Uint8Array(out.buffer);
        for (let i = 0; i < u.length; i += 32768) bin += String.fromCharCode(...u.subarray(i, i + 32768));
        return { pcm: btoa(bin), voices: most };
      }, { world: `biome.${w}`, state, seconds, phase });
      const raw = Buffer.from(pcm, 'base64'), wav = path.join(OUT, `${w}-${state}.wav`), h = Buffer.alloc(44);
      h.write('RIFF', 0); h.writeUInt32LE(36 + raw.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22);
      h.writeUInt32LE(44100, 24); h.writeUInt32LE(176400, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(raw.length, 40);
      writeFileSync(wav, Buffer.concat([h, raw]));
      rows.push({ world: w, state, ...loudness(wav), voices });
      parts.push(wav);
    }
    // One file per world, a little louder than in the game, to be heard on its own.
    const list = path.join(OUT, `${w}.txt`), song = path.join(OUT, `${w}.mp3`);
    writeFileSync(list, parts.map((p) => `file '${p}'`).join('\n'));
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-af', 'volume=9dB,alimiter=limit=0.9', '-b:a', '128k', song], { encoding: 'utf8' });
    if (r.status === 0) for (const f of [list, ...parts]) unlinkSync(f); else console.error(r.stderr);
  }
  console.table(rows);
  writeFileSync(path.join(OUT, 'levels.json'), JSON.stringify(rows, null, 1));
} finally {
  await browser.close();
  await server.close();
}
