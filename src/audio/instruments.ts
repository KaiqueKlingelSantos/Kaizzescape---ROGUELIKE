import { Rng } from '../core/rng';
import type { InstrumentId } from '../data/music';

/**
 * The orchestra (docs/specs/SOUNDTRACK.md, rule 4): every instrument is computed here as a short mono buffer, from
 * plucked-string and struck-body models. No recordings. Pure functions of (instrument, pitch), so they can be tested.
 */
export const RATE = 32000;
const TAU = Math.PI * 2;

export interface InstrumentDef {
  /** Loops while the note is held (bowed, blown, sung); the others ring and die on their own. */
  sustained: boolean;
  /** One buffer covers this many semitones; the player bends it to the notes between. */
  span: number;
  /** Fade in and out of a held note, or the shortest ring of a struck one (s). */
  attack: number;
  release: number;
  /** Balances the instruments against each other (measured offline, docs/quality-transformation/AUDIO_QUALITY.md). */
  gain: number;
  /** Place between the ears, −1 to 1. */
  pan: number;
}

const def = (sustained: boolean, gain: number, pan: number, attack: number, release: number, span = 5): InstrumentDef => ({ sustained, gain, pan, attack, release, span });

export const INSTRUMENTS: Record<InstrumentId, InstrumentDef> = {
  lute: def(false, 0.5, -0.25, 0, 0.25),
  harp: def(false, 0.5, 0.28, 0, 0.5),
  dulcimer: def(false, 0.42, 0.12, 0, 0.4),
  harpsichord: def(false, 0.34, -0.15, 0, 0.2),
  piano: def(false, 0.55, 0.08, 0, 0.6),
  glass: def(false, 0.34, 0.3, 0, 0.6),
  bell: def(false, 0.32, -0.3, 0, 1),
  flute: def(true, 0.3, 0.1, 0.07, 0.16),
  voices: def(true, 0.26, 0, 0.28, 0.5),
  strings: def(true, 0.22, 0, 0.22, 0.4),
  organ: def(true, 0.2, -0.05, 0.05, 0.25),
  horn: def(true, 0.27, 0.05, 0.06, 0.22),
  bass: def(false, 0.75, 0, 0, 0.12),
  frame: def(false, 0.6, -0.1, 0, 0.1, 100),
  deep: def(false, 0.9, 0, 0, 0.1, 100),
  heart: def(false, 0.8, 0, 0, 0.1, 100),
  snare: def(false, 0.42, 0.12, 0, 0.1, 100),
  tick: def(false, 0.35, 0.35, 0, 0.05, 100),
  shaker: def(false, 0.3, -0.35, 0, 0.05, 100),
  anvil: def(false, 0.3, 0.25, 0, 0.3, 100),
};

const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

function finish(out: Float32Array, peak = 0.9): Float32Array {
  let max = 1e-6;
  for (let i = 0; i < out.length; i++) max = Math.max(max, Math.abs(out[i]));
  const k = peak / max;
  for (let i = 0; i < out.length; i++) out[i] *= k;
  return out;
}

/** Takes the click off the end of a sound that is cut before it has died. */
function fadeEnd(out: Float32Array, seconds = 0.04): Float32Array {
  const n = Math.min(out.length, Math.floor(seconds * RATE));
  for (let i = 0; i < n; i++) out[out.length - 1 - i] *= i / n;
  return out;
}

/** A plucked string: a burst of noise runs round a loop as long as the pitch, losing its top as it goes. */
function string(out: Float32Array, f: number, o: { bright: number; ring: number; pick: number; gain?: number }, rng: Rng): void {
  const damp = 0.5 - 0.42 * o.bright;
  const period = RATE / f - damp;
  const n = Math.max(2, Math.floor(period - 0.3));
  const frac = period - n;
  const all = (1 - frac) / (1 + frac);
  const loss = Math.pow(0.001, 1 / (f * o.ring));
  const line = new Float32Array(n);
  let low = 0;
  for (let i = 0; i < n; i++) { low += (rng.next() * 2 - 1 - low) * (0.25 + 0.75 * o.bright); line[i] = low; }
  // Plucked at `pick` of its length: that place cannot sound the notes that have a node there.
  const shift = Math.max(1, Math.floor(n * o.pick));
  const burst = line.slice();
  for (let i = 0; i < n; i++) line[i] = burst[i] - burst[(i + n - shift) % n];
  let last = 0, x1 = 0, y1 = 0;
  const g = o.gain ?? 1;
  for (let i = 0, k = 0; i < out.length; i++) {
    const v = line[k];
    out[i] += v * g;
    const soft = (v * (1 - damp) + last * damp) * loss;
    last = v;
    const y = all * soft + x1 - all * y1;
    x1 = soft;
    y1 = y;
    line[k] = y;
    if (++k === n) k = 0;
  }
}

/** A struck body: partials that each die at their own pace. `[ratio, level, seconds]`. */
function struck(out: Float32Array, f: number, partials: ReadonlyArray<readonly [number, number, number]>, attack = 0.001): void {
  for (const [ratio, level, seconds] of partials) {
    const w = (TAU * f * ratio) / RATE;
    if (w > Math.PI * 0.92) continue;
    const r = Math.pow(0.001, 1 / (seconds * RATE));
    const c = 2 * r * Math.cos(w);
    const rr = r * r;
    let a = 0, b = -Math.sin(w) * level / r;
    for (let i = 0; i < out.length; i++) {
      const y = c * a - rr * b;
      b = a;
      a = y;
      out[i] += y;
    }
  }
  const n = Math.max(1, Math.floor(attack * RATE));
  for (let i = 0; i < n; i++) out[i] *= i / n;
}

function noise(out: Float32Array, rng: Rng, seconds: number, low: number, high: number, level: number, attack = 0.001): void {
  const a = 1 - Math.exp((-TAU * high) / RATE), b = 1 - Math.exp((-TAU * low) / RATE);
  const fall = Math.pow(0.001, 1 / (seconds * RATE));
  const rise = Math.max(1, attack * RATE);
  let x = 0, y = 0, e = level;
  for (let i = 0; i < out.length; i++) {
    x += (rng.next() * 2 - 1 - x) * a;
    y += (x - y) * b;
    out[i] += (x - y) * e * Math.min(1, i / rise);
    e *= fall;
  }
}

/** A drum skin: a tone that falls as the skin relaxes. */
function skin(out: Float32Array, from: number, to: number, bend: number, seconds: number, level: number): void {
  let phase = 0;
  const fall = Math.pow(0.001, 1 / (seconds * RATE));
  let e = level;
  for (let i = 0; i < out.length; i++) {
    phase += (TAU * (to + (from - to) * Math.exp(-i / (bend * RATE)))) / RATE;
    out[i] += Math.sin(phase) * e * Math.min(1, i / 40);
    e *= fall;
  }
}

/**
 * A held note that loops without a seam: every partial is moved to the nearest whole number of turns in the loop, so
 * the end meets the start. `copies` are players slightly apart, whose beating makes one instrument into a section.
 */
const LOOP_SECONDS = 2;
function held(f: number, copies: readonly number[], level: (hz: number, n: number) => number, rng: Rng): Float32Array {
  const out = new Float32Array(LOOP_SECONDS * RATE);
  for (const cents of copies) {
    const base = f * Math.pow(2, cents / 1200);
    for (let n = 1; n <= 40; n++) {
      const turns = Math.round(base * n * LOOP_SECONDS);
      const freq = turns / LOOP_SECONDS;
      if (freq > RATE * 0.42) break;
      const amp = level(freq, n);
      if (amp < 0.0008) continue;
      const w = (TAU * freq) / RATE;
      const c = 2 * Math.cos(w);
      const p = rng.next() * TAU;
      let a = Math.sin(p - w) * amp, b = Math.sin(p - 2 * w) * amp;
      for (let i = 0; i < out.length; i++) {
        const y = c * a - b;
        b = a;
        a = y;
        out[i] += y;
      }
    }
  }
  return finish(out, 0.7);
}

/** Air over a held note, periodic with the loop: noise whose ends are blended together. */
function breath(out: Float32Array, rng: Rng, low: number, high: number, level: number): void {
  const extra = Math.floor(0.2 * RATE);
  const air = new Float32Array(out.length + extra);
  noise(air, rng, 1e6, low, high, level);
  for (let i = 0; i < extra; i++) air[i] = air[i] * (i / extra) + air[out.length + i] * (1 - i / extra);
  for (let i = 0; i < out.length; i++) out[i] += air[i];
}

const bump = (x: number, at: number, width: number): number => Math.exp(-(((x - at) / width) ** 2));

/** The base pitch whose buffer plays `midi`. */
export const basePitch = (id: InstrumentId, midi: number): number => {
  const { span } = INSTRUMENTS[id];
  return span >= 100 ? 60 : Math.round(midi / span) * span;
};

export function renderInstrument(id: InstrumentId, midi: number): Float32Array {
  const rng = new Rng(id.length * 7907 + id.charCodeAt(0) * 131 + midi);
  const f = hz(midi);
  const buffer = (seconds: number): Float32Array => new Float32Array(Math.floor(seconds * RATE));
  switch (id) {
    case 'lute': {
      const out = buffer(1.8);
      string(out, f, { bright: 0.55, ring: 2.2, pick: 0.21 }, rng);
      string(out, f * 1.0015, { bright: 0.35, ring: 1.6, pick: 0.4, gain: 0.5 }, rng);
      struck(out, 1, [[118, 0.35, 0.12], [205, 0.22, 0.09]]); // the wooden belly
      return fadeEnd(finish(out), 0.2);
    }
    case 'harp': {
      const out = buffer(2.6);
      string(out, f, { bright: 0.3, ring: 4, pick: 0.42 }, rng);
      return fadeEnd(finish(out), 0.4);
    }
    case 'dulcimer': {
      const out = buffer(2.4);
      string(out, f * 0.9988, { bright: 0.8, ring: 3, pick: 0.12 }, rng);
      string(out, f * 1.0012, { bright: 0.75, ring: 2.8, pick: 0.13 }, rng);
      return fadeEnd(finish(out), 0.3);
    }
    case 'harpsichord': {
      const out = buffer(1.5);
      string(out, f, { bright: 0.97, ring: 2.2, pick: 0.09 }, rng);
      string(out, f * 2.001, { bright: 0.95, ring: 1.5, pick: 0.1, gain: 0.45 }, rng);
      noise(out, rng, 0.02, 2500, 9000, 0.4);
      return fadeEnd(finish(out), 0.2);
    }
    case 'piano': {
      const out = buffer(3);
      const partials: Array<[number, number, number]> = [];
      for (let n = 1; n <= 12; n++) {
        const stretch = n * Math.sqrt(1 + 0.0004 * n * n);
        for (const d of [-0.0006, 0.0005]) partials.push([stretch * (1 + d), Math.pow(n, -1.5) * Math.abs(Math.sin(n * 0.42)) , 4.5 / (1 + n * 0.45)]);
      }
      struck(out, f, partials, 0.004);
      noise(out, rng, 0.03, 300, 1800, 0.06);
      return fadeEnd(finish(out), 0.5);
    }
    case 'glass': {
      const out = buffer(2.4);
      struck(out, f, [[1, 1, 2.6], [1.003, 0.4, 2.2], [2.76, 0.32, 1.1], [5.4, 0.14, 0.45], [8.9, 0.05, 0.2]], 0.002);
      return fadeEnd(finish(out), 0.4);
    }
    case 'bell': {
      const out = buffer(4);
      struck(out, f, [[0.5, 0.55, 6], [1, 1, 4.5], [1.19, 0.5, 3.6], [1.5, 0.28, 2.8], [2, 0.5, 2.4], [2.51, 0.2, 1.5], [3.01, 0.16, 1.1], [4.17, 0.1, 0.6], [5.43, 0.05, 0.35]], 0.002);
      return fadeEnd(finish(out), 0.8);
    }
    case 'flute': {
      const out = held(f, [0], (_, n) => [0, 1, 0.34, 0.16, 0.05, 0.03][n] ?? 0, rng);
      breath(out, rng, 700, 3600, 0.16);
      return finish(out, 0.7);
    }
    // Sung on an open "ah" that closes toward the top: the mouth's resonances stay put while the note moves.
    case 'voices': {
      const out = held(f, [-9, -3, 4, 10], (h, n) => (bump(h, 620, 260) + 0.5 * bump(h, 1080, 260) + 0.16 * bump(h, 2650, 500) + 0.3 * bump(h, f, 60)) / Math.sqrt(n), rng);
      breath(out, rng, 500, 2600, 0.035);
      return finish(out, 0.7);
    }
    case 'strings': return held(f, [-11, -4, 3, 9], (h, n) => (1 / n) * (1 / (1 + (h / 1900) ** 2)) * (n % 5 === 0 ? 0.5 : 1), rng);
    case 'organ': return held(f, [-2, 2], (h, n) => ([0, 1, 0.5, 0.22, 0.3, 0, 0.12, 0, 0.14][n] ?? 0) / (1 + (h / 3200) ** 2), rng);
    case 'horn': return held(f, [-4, 3], (h, n) => (n === 1 ? 0.8 : 1 / Math.pow(n, 0.8)) * (1 / (1 + (h / 1100) ** 3)), rng);
    case 'bass': {
      const out = buffer(1.1);
      string(out, f, { bright: 0.25, ring: 1.6, pick: 0.3 }, rng);
      finish(out, 0.5);
      struck(out, f, [[1, 0.5, 1], [2, 0.18, 0.6]], 0.003);
      return fadeEnd(finish(out), 0.15);
    }
    case 'frame': {
      const out = buffer(0.5);
      skin(out, 165, 92, 0.03, 0.32, 1);
      noise(out, rng, 0.07, 350, 2600, 0.5);
      return fadeEnd(finish(out));
    }
    case 'deep': {
      const out = buffer(0.9);
      skin(out, 120, 47, 0.045, 0.75, 1);
      noise(out, rng, 0.05, 120, 900, 0.7);
      return fadeEnd(finish(out));
    }
    case 'heart': {
      const out = buffer(0.4);
      skin(out, 74, 43, 0.03, 0.26, 1);
      return fadeEnd(finish(out));
    }
    case 'snare': {
      const out = buffer(0.3);
      skin(out, 240, 185, 0.02, 0.1, 0.6);
      noise(out, rng, 0.17, 1100, 7500, 1);
      return fadeEnd(finish(out));
    }
    case 'tick': {
      const out = buffer(0.12);
      struck(out, 1, [[2150, 0.7, 0.05], [3420, 0.5, 0.035], [5200, 0.3, 0.02]]);
      return fadeEnd(finish(out));
    }
    case 'shaker': {
      const out = buffer(0.14);
      noise(out, rng, 0.09, 4200, 11000, 1, 0.018);
      return fadeEnd(finish(out));
    }
    case 'anvil': {
      const out = buffer(1.4);
      struck(out, 1, [[523, 0.5, 0.9], [1187, 0.7, 1.1], [1911, 0.45, 0.7], [2873, 0.35, 0.5], [4120, 0.2, 0.3]]);
      noise(out, rng, 0.02, 1500, 9000, 0.5);
      return fadeEnd(finish(out), 0.3);
    }
  }
}
