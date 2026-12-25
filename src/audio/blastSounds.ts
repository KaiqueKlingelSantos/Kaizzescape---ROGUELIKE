import type { ElementId } from '../data/elements';

/**
 * The sound of the player's blasts, one per element (docs/combat-overhaul/COMBAT_ART_DIRECTION.md): a blow that says "it
 * struck", the matter it is made of, and what it leaves. Written against the two voices of the audio engine, so nothing here
 * touches the audio graph. `big` is 0 to 1 with the radius: larger is lower and longer, hardly louder.
 */
export interface Voices {
  tone(freq: number, dur: number, o?: { wave?: OscillatorType; gain?: number; endFreq?: number; attack?: number; filter?: number; delay?: number }): void;
  hiss(dur: number, o?: { gain?: number; type?: BiquadFilterType; freq?: number; endFreq?: number; q?: number; delay?: number; attack?: number }): void;
}

const between = (a: number, b: number): number => a + Math.random() * (b - a);
/** `n` small events after `from`, each a little later than the last, never on a beat. */
function scatter(n: number, from: number, gap: readonly [number, number], play: (at: number, i: number) => void): void {
  let at = from;
  for (let i = 0; i < n; i++) { play(at, i); at += between(...gap); }
}

export const BLAST_SOUNDS: Readonly<Record<ElementId | 'raw', (v: Voices, big: number) => void>> = {
  /** A string pulled tight that snaps; its two halves fall in pitch while loose threads whisper down. */
  raw(v, big) {
    const root = 196 - big * 49;
    v.tone(120 - big * 30, 0.2 + big * 0.1, { gain: 0.18, endFreq: 46 });
    v.hiss(0.03, { gain: 0.16, type: 'highpass', freq: 2600 });
    v.tone(root * 2, 0.7 + big * 0.25, { wave: 'triangle', gain: 0.1, endFreq: root * 1.5, filter: 3200 });
    v.tone(root * 3.01, 0.55, { wave: 'triangle', gain: 0.05, endFreq: root * 2.6, delay: 0.015, filter: 4200 });
    v.hiss(0.8 + big * 0.3, { gain: 0.13, type: 'bandpass', freq: 5200, endFreq: 1400, q: 1.6, attack: 0.08, delay: 0.05 });
  },
  /** A short low blow, the breath of the flames running outward, then embers that tick apart. */
  fire(v, big) {
    v.tone(92 - big * 22, 0.26 + big * 0.14, { gain: 0.22, endFreq: 34 });
    v.hiss(0.05, { gain: 0.13, type: 'bandpass', freq: 1500, q: 0.8 });
    v.hiss(0.9 + big * 0.4, { gain: 0.17 + big * 0.08, type: 'lowpass', freq: 2400, endFreq: 320, attack: 0.09 });
    scatter(6, 0.2 + Math.random() * 0.06, [0.04, 0.15], (at, i) => v.hiss(between(0.04, 0.07), { gain: 0.26 * (1 - i / 9), type: 'bandpass', freq: between(1800, 4400), q: 3, delay: at }));
  },
  /** Glass under strain: a hard crack, plates locking with uneven high partials, splinters falling. */
  ice(v, big) {
    v.tone(140 - big * 40, 0.14, { gain: 0.16, endFreq: 60 });
    v.hiss(0.045, { gain: 0.2, type: 'highpass', freq: 3800 });
    for (const [i, r] of [1, 2.76, 5.4].entries()) v.tone((620 - big * 180) * r, 0.75 - i * 0.18, { gain: 0.06 / (i + 1), endFreq: (600 - big * 180) * r });
    v.hiss(0.35, { gain: 0.14, type: 'bandpass', freq: 3200, endFreq: 1100, q: 2.2, delay: 0.03 });
    scatter(6, 0.28, [0.05, 0.13], (at, i) => v.tone(between(2100, 4600), between(0.07, 0.15), { wave: 'triangle', gain: 0.032 * (1 - i / 10), delay: at }));
  },
  /** A dry snap, twice, as the branches jump twice; a buzz that stops dead. */
  lightning(v, big) {
    v.hiss(0.05, { gain: 0.34, type: 'highpass', freq: 1800, attack: 0.001 });
    v.tone(1500, 0.07, { wave: 'sawtooth', gain: 0.09, endFreq: 120, filter: 5200, attack: 0.001 });
    v.hiss(0.05, { gain: 0.24, type: 'highpass', freq: 2600, delay: 0.065, attack: 0.001 });
    v.tone(98 - big * 24, 0.24 + big * 0.1, { gain: 0.2, endFreq: 40 });
    v.tone(100, 0.3, { wave: 'sawtooth', gain: 0.055, endFreq: 92, filter: 1500, delay: 0.05 });
    v.hiss(0.6 + big * 0.3, { gain: 0.1, type: 'lowpass', freq: 900, endFreq: 160, delay: 0.06, attack: 0.03 });
  },
  /** Something thick lets go: a wet drop in pitch, a gurgle, bubbles that rise and pop. */
  poison(v, big) {
    v.tone(240 - big * 70, 0.24, { gain: 0.2, endFreq: 55 });
    v.hiss(0.28, { gain: 0.2, type: 'bandpass', freq: 750, endFreq: 260, q: 2.4, attack: 0.02 });
    v.hiss(0.9, { gain: 0.05, type: 'highpass', freq: 3000, endFreq: 1800, attack: 0.15, delay: 0.1 });
    scatter(7, 0.18, [0.06, 0.16], (at, i) => { const f = between(170, 420); v.tone(f, between(0.06, 0.11), { gain: 0.09 * (1 - i / 11), endFreq: f * 2.1, delay: at, attack: 0.012 }); });
  },
  /** A note that is written: a soft blow, then a chord spelled upward, letter by letter. */
  arcane(v, big) {
    const root = 294 - big * 74;
    v.tone(110, 0.2, { gain: 0.16, endFreq: 50 });
    v.hiss(0.25, { gain: 0.07, type: 'bandpass', freq: 1600, endFreq: 5200, q: 2, attack: 0.05 });
    for (const [i, r] of [1, 1.5, 1.8, 2.25, 3].entries()) v.tone(root * r, 0.8 - i * 0.07, { wave: 'triangle', gain: 0.065 - i * 0.007, delay: 0.02 + i * 0.055, filter: 3800 });
  },
  /** Backwards: the breath comes in first and is cut by the blow; below it, a voice that sinks. */
  shadow(v, big) {
    v.hiss(0.2, { gain: 0.17, type: 'bandpass', freq: 500, endFreq: 2400, q: 1.4, attack: 0.18 });
    v.tone(70 - big * 14, 0.6 + big * 0.2, { gain: 0.22, endFreq: 30, attack: 0.03 });
    v.tone(233, 0.9, { wave: 'triangle', gain: 0.05, endFreq: 110, attack: 0.16, filter: 1200 });
    v.tone(247, 0.9, { wave: 'triangle', gain: 0.045, endFreq: 104, attack: 0.16, filter: 1200 });
    v.hiss(0.6, { gain: 0.08, type: 'lowpass', freq: 700, endFreq: 150, delay: 0.2, attack: 0.05 });
  },
  /** A small bell struck once, with the air around it opening. */
  light(v, big) {
    const root = 784 - big * 196;
    v.tone(150, 0.12, { gain: 0.13, endFreq: 70 });
    v.tone(root, 1, { gain: 0.09, attack: 0.002 });
    v.tone(root * 2.4, 0.6, { gain: 0.035, attack: 0.002 });
    v.tone(root * 1.5, 0.8, { gain: 0.045, delay: 0.04 });
    v.hiss(0.7, { gain: 0.06, type: 'highpass', freq: 5200, attack: 0.07 });
  },
  /** The floor gives way: a low note that falls and a rush that tightens inward, ending in a knock. */
  gravity(v, big) {
    v.tone(150 - big * 40, 0.75 + big * 0.2, { gain: 0.24, endFreq: 26 });
    v.tone(76, 0.6, { wave: 'triangle', gain: 0.09, endFreq: 38, filter: 420 });
    v.hiss(0.5, { gain: 0.14, type: 'bandpass', freq: 2200, endFreq: 180, q: 1.8, attack: 0.04 });
    v.tone(64, 0.2, { gain: 0.16, endFreq: 32, delay: 0.5 });
  },
  /** One heartbeat, wet: two soft knocks and drops that land. */
  blood(v, big) {
    v.tone(86 - big * 16, 0.17, { gain: 0.24, endFreq: 40 });
    v.hiss(0.16, { gain: 0.19, type: 'bandpass', freq: 1300, endFreq: 420, q: 1.2 });
    v.tone(70 - big * 12, 0.2, { gain: 0.16, endFreq: 34, delay: 0.2 });
    scatter(6, 0.16, [0.04, 0.11], (at, i) => v.hiss(between(0.03, 0.05), { gain: 0.15 * (1 - i / 9), type: 'bandpass', freq: between(700, 1600), q: 4, delay: at }));
  },
  /** Wood that bends and cracks open, then leaves shaking. */
  nature(v, big) {
    v.tone(130 - big * 30, 0.15, { gain: 0.18, endFreq: 62 });
    scatter(4, 0, [0.02, 0.05], (at) => v.hiss(0.03, { gain: 0.24, type: 'bandpass', freq: between(500, 1300), q: 5, delay: at }));
    v.tone(175, 0.32, { wave: 'triangle', gain: 0.075, endFreq: 262, filter: 900, attack: 0.05 });
    v.hiss(0.85 + big * 0.3, { gain: 0.1, type: 'bandpass', freq: 3000, endFreq: 5200, q: 0.9, attack: 0.16, delay: 0.08 });
    scatter(5, 0.3, [0.06, 0.14], (at, i) => v.hiss(0.05, { gain: 0.09 * (1 - i / 8), type: 'highpass', freq: between(3500, 5500), delay: at }));
  },
};

/** The next blast gathering: how low the breath starts and how high it ends, per element. */
export const GATHER: Readonly<Record<ElementId | 'raw', readonly [number, number]>> = {
  raw: [500, 1900], fire: [240, 900], ice: [1400, 3800], lightning: [900, 3200], poison: [260, 700], arcane: [600, 2400],
  shadow: [700, 200], light: [1800, 4200], gravity: [420, 120], blood: [180, 520], nature: [450, 1300],
};
