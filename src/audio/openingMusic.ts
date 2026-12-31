import { OPENING_SCORE } from '../data/openingScore';
import type { InstrumentId } from '../data/music';
import { INSTRUMENTS, RATE, basePitch, renderInstrument } from './instruments';

const FADE = 0.4;
/** Longest stretch of computing before the page gets a moment, in ms. */
const SLICE = 12;

/** Plays the opening's score with the game's own instruments, on a channel that can be taken away at any moment. */
export class OpeningMusic {
  private readonly buffers = new Map<string, AudioBuffer>();
  private loading: Promise<void> | null = null;
  private channel: GainNode | null = null;
  private sources: AudioScheduledSourceNode[] = [];

  constructor(private readonly ctx: AudioContext, private readonly out: AudioNode) {}

  /** Computes the instruments a few milliseconds at a time, so that the page goes on moving. */
  load(): Promise<void> {
    return this.loading ??= this.compute();
  }

  private async compute(): Promise<void> {
    let since = performance.now();
    for (const notes of Object.values(OPENING_SCORE)) for (const [, voice, midi] of notes) {
      const base = basePitch(voice, midi), key = `${voice}:${base}`;
      if (this.buffers.has(key)) continue;
      const data = renderInstrument(voice, base), buffer = this.ctx.createBuffer(1, data.length, RATE);
      buffer.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
      this.buffers.set(key, buffer);
      if (performance.now() - since < SLICE) continue;
      await new Promise((r) => setTimeout(r, 0));
      since = performance.now();
    }
  }

  /** Plays a beat's notes from `from` seconds on. What still rings of the beat before keeps ringing. */
  play(beat: string, from = 0): void {
    const notes = OPENING_SCORE[beat];
    if (!notes) return;
    if (!this.channel) {
      this.channel = this.ctx.createGain();
      this.channel.connect(this.out);
    }
    const t = this.ctx.currentTime + 0.03 - from;
    for (const [at, voice, midi, length, loud] of notes) if (at >= from) this.note(this.channel, t + at, voice, midi, length, loud);
  }

  /** Falls silent at once, wherever it is, and leaves nothing sounding behind. */
  stop(): void {
    const { channel, sources } = this;
    if (!channel) return;
    this.channel = null;
    this.sources = [];
    const t = this.ctx.currentTime;
    channel.gain.setValueAtTime(channel.gain.value, t);
    channel.gain.linearRampToValueAtTime(0, t + FADE);
    for (const s of sources) try { s.stop(t + FADE); } catch { /* already over */ }
    setTimeout(() => channel.disconnect(), FADE * 1000 + 100);
  }

  private note(out: AudioNode, t: number, voice: InstrumentId, midi: number, length: number, loud: number): void {
    const def = INSTRUMENTS[voice], base = basePitch(voice, midi), buffer = this.buffers.get(`${voice}:${base}`);
    if (!buffer) return;
    const { ctx } = this;
    const src = ctx.createBufferSource(), env = ctx.createGain(), pan = ctx.createStereoPanner();
    src.buffer = buffer;
    src.playbackRate.value = 2 ** ((midi - base) / 12);
    src.loop = def.sustained;
    pan.pan.value = def.pan;
    const peak = loud * def.gain;
    if (def.sustained) {
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(peak, t + def.attack);
      env.gain.setValueAtTime(peak, t + Math.max(def.attack, length));
      env.gain.linearRampToValueAtTime(0, t + Math.max(def.attack, length) + def.release);
    } else env.gain.setValueAtTime(peak, t);
    src.connect(env).connect(pan).connect(out);
    src.start(t);
    if (def.sustained) src.stop(t + length + def.attack + def.release + 0.05);
    this.sources.push(src);
    src.onended = () => { pan.disconnect(); const i = this.sources.indexOf(src); if (i >= 0) this.sources.splice(i, 1); };
  }
}
