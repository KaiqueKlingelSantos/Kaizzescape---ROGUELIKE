import { AMBIENCE, type AmbientCall, type Grain } from '../data/ambience';

/** Seconds one place takes to give way to another, and how far the bed steps back while something is fought. */
const CROSSFADE = 1.4, UNDER_FIGHT = 0.35;
/** The noise loop is long enough for nobody to hear it come round. */
const LOOP_SECONDS = 7;

interface Playing { gain: GainNode; sources: AudioScheduledSourceNode[]; timers: Set<number> }

/** Plays the bed of one place at a time and its small sounds, out of the ambience bus. */
export class AmbiencePlayer {
  private place: string | null = null;
  private now: Playing | null = null;
  private loop: AudioBuffer | null = null;
  private fighting = false;

  constructor(private readonly ctx: AudioContext, private readonly out: AudioNode) {}

  set(place: string | null): void {
    if (place === this.place) return;
    this.place = place;
    this.leave();
    const def = place ? AMBIENCE[place] : undefined;
    if (!def) return;
    const { ctx } = this, t = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(this.fighting ? UNDER_FIGHT : 1, t + CROSSFADE);
    gain.connect(this.out);
    const playing: Playing = { gain, sources: [], timers: new Set() };
    this.now = playing;
    def.bed.forEach((l, i) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noise();
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = l.filter;
      f.frequency.value = l.freq;
      f.Q.value = l.q;
      const g = ctx.createGain();
      g.gain.value = l.gain * (1 - l.depth / 2);
      // One slow wave moves the loudness and, a little, the pitch: a gust rises as it grows.
      const lfo = ctx.createOscillator(), loud = ctx.createGain(), bend = ctx.createGain();
      lfo.frequency.value = l.drift * (1 + i * 0.13);
      loud.gain.value = (l.gain * l.depth) / 2;
      bend.gain.value = l.freq * l.depth * 0.22;
      lfo.connect(loud).connect(g.gain);
      lfo.connect(bend).connect(f.frequency);
      src.connect(f).connect(g).connect(gain);
      src.start(t, (i * 1.7) % LOOP_SECONDS);
      lfo.start(t);
      playing.sources.push(src, lfo);
    });
    for (const call of def.calls) this.wait(playing, call);
  }

  /** A fight pushes the place back; it returns with the quiet. */
  underFight(on: boolean): void {
    if (on === this.fighting) return;
    this.fighting = on;
    this.now?.gain.gain.setTargetAtTime(on ? UNDER_FIGHT : 1, this.ctx.currentTime, on ? 0.25 : 1.2);
  }

  private leave(): void {
    const old = this.now;
    if (!old) return;
    this.now = null;
    for (const id of old.timers) clearTimeout(id);
    const t = this.ctx.currentTime, g = old.gain.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0, t + CROSSFADE);
    for (const s of old.sources) s.stop(t + CROSSFADE + 0.05);
    old.sources[0]?.addEventListener('ended', () => old.gain.disconnect());
  }

  private wait(playing: Playing, call: AmbientCall): void {
    const [least, most] = call.every;
    const id = setTimeout(() => {
      playing.timers.delete(id);
      if (this.now !== playing) return;
      this.call(playing.gain, call);
      this.wait(playing, call);
    }, (least + Math.random() * (most - least)) * 1000) as unknown as number;
    playing.timers.add(id);
  }

  private call(out: AudioNode, call: AmbientCall): void {
    if (this.ctx.state !== 'running') return;
    const [least, most] = call.times ?? [1, 1];
    const times = least + Math.floor(Math.random() * (most - least + 1));
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.4 - 0.7;
    pan.connect(out);
    const bend = 0.93 + Math.random() * 0.14;
    let last: AudioScheduledSourceNode | null = null;
    for (let i = 0; i < times; i++) {
      const at = i * (call.gap ?? 0) * (0.8 + Math.random() * 0.4);
      const loud = 0.6 + Math.random() * 0.4;
      for (const g of call.grains) last = this.grain(pan, g, at, bend, loud);
    }
    last?.addEventListener('ended', () => setTimeout(() => pan.disconnect(), 400));
  }

  private grain(out: AudioNode, g: Grain, at: number, bend: number, loud: number): AudioScheduledSourceNode {
    const { ctx } = this, t = ctx.currentTime + 0.02 + at + (g.delay ?? 0), end = t + g.seconds;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(g.gain * loud, t + (g.attack ?? 0.004));
    env.gain.exponentialRampToValueAtTime(0.0001, end);
    env.connect(out);
    let src: AudioScheduledSourceNode, pitch: AudioParam;
    if (g.wave) {
      const o = ctx.createOscillator();
      o.type = g.wave;
      pitch = o.frequency;
      o.connect(env);
      src = o;
      o.start(t);
    } else {
      const n = ctx.createBufferSource(), f = ctx.createBiquadFilter();
      n.buffer = this.noise();
      f.type = 'bandpass';
      f.Q.value = g.q ?? 1;
      pitch = f.frequency;
      n.connect(f).connect(env);
      src = n;
      n.start(t, Math.random() * (LOOP_SECONDS - 3));
    }
    pitch.setValueAtTime(g.freq * bend, t);
    if (g.end) pitch.exponentialRampToValueAtTime(g.end * bend, end);
    src.stop(end + 0.03);
    return src;
  }

  private noise(): AudioBuffer {
    if (this.loop) return this.loop;
    const { ctx } = this, n = Math.floor(ctx.sampleRate * LOOP_SECONDS), join = Math.floor(ctx.sampleRate * 0.4);
    const raw = new Float32Array(n + join);
    for (let i = 0; i < raw.length; i++) raw[i] = Math.random() * 2 - 1;
    // The end is folded into the start, so the loop has no seam.
    for (let i = 0; i < join; i++) { const k = i / join; raw[i] = raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k); }
    this.loop = ctx.createBuffer(1, n, ctx.sampleRate);
    this.loop.copyToChannel(raw.subarray(0, n), 0);
    return this.loop;
  }
}
