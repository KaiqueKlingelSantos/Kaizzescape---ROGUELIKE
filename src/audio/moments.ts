import type { Voices } from './blastSounds';

/** Things that happen and used to happen in silence (docs/quality-audit). `x`: seconds or weight, as each one says. */
export type MomentId =
  | 'sting' | 'beat' | 'fall' | 'back' | 'exit' | 'arrive' | 'stagger' | 'immune' | 'paid' | 'broken' | 'shove' | 'rumble'
  | 'fusion' | 'pageRise' | 'pageFall' | 'dive' | 'rise' | 'heave';

interface Moment { voices: number; gap: number; seconds: number; play(v: Voices, x: number): void }

export const MOMENTS: Readonly<Record<MomentId, Moment>> = {
  /** Health going little by little: poison, thorns, the ground that burns. Under the blow's own sound, never as loud. */
  sting: { voices: 1, gap: 0.45, seconds: 0.2, play(v) {
    v.hiss(0.16, { gain: 0.06, freq: 2600, endFreq: 900, q: 1.6 });
    v.tone(230, 0.14, { wave: 'triangle', gain: 0.05, endFreq: 150, filter: 900 });
  } },
  /** The hero's heart, near the end. */
  beat: { voices: 1, gap: 0.8, seconds: 0.5, play(v) {
    v.tone(62, 0.16, { gain: 0.17, endFreq: 40, attack: 0.012 });
    v.tone(56, 0.2, { gain: 0.11, endFreq: 36, attack: 0.012, delay: 0.19 });
  } },
  /** The hero falls: a string let go, two low notes, the breath out. */
  fall: { voices: 1, gap: 1, seconds: 2.4, play(v) {
    v.tone(392, 0.5, { wave: 'triangle', gain: 0.1, endFreq: 98, filter: 1800 });
    v.tone(73, 1.6, { gain: 0.24, endFreq: 41, attack: 0.02, delay: 0.12 });
    v.tone(110, 2, { wave: 'triangle', gain: 0.07, endFreq: 104, attack: 0.3, delay: 0.3, filter: 500 });
    v.hiss(1.8, { gain: 0.09, type: 'lowpass', freq: 1400, endFreq: 120, attack: 0.05 });
  } },
  /** Death refused: the same string drawn tight again, upward, and a light. */
  back: { voices: 1, gap: 1, seconds: 1.8, play(v) {
    v.hiss(0.6, { gain: 0.12, freq: 300, endFreq: 4200, q: 0.8, attack: 0.45 });
    for (const [i, n] of [0, 7, 12, 19].entries()) v.tone(196 * 2 ** (n / 12), 1.1 - i * 0.12, { wave: 'triangle', gain: 0.075, attack: 0.02, delay: 0.42 + i * 0.06 });
    v.tone(65, 0.7, { gain: 0.2, endFreq: 49, delay: 0.42 });
  } },
  /** The way out takes the hero in. */
  exit: { voices: 1, gap: 2, seconds: 1.8, play(v) {
    v.hiss(1.5, { gain: 0.13, freq: 260, endFreq: 3600, q: 0.7, attack: 1.1 });
    for (const [i, n] of [0, 5, 12].entries()) v.tone(131 * 2 ** (n / 12), 1.5, { gain: 0.06, attack: 0.6, delay: i * 0.12 });
  } },
  /** A foe comes through a tear in the Weave. `x` 1: an elite, lower and longer. */
  arrive: { voices: 2, gap: 0.14, seconds: 0.6, play(v, x) {
    v.hiss(0.42 + x * 0.25, { gain: 0.07 + x * 0.03, freq: x ? 260 : 520, endFreq: x ? 1500 : 2300, q: 2.4, attack: 0.28 });
    v.tone(x ? 87 : 146, 0.4 + x * 0.3, { wave: 'triangle', gain: 0.05 + x * 0.05, endFreq: x ? 58 : 110, attack: 0.1, filter: 700 });
  } },
  /** A foe loses its footing: a dull crack, and the weight coming down after it. */
  stagger: { voices: 2, gap: 0.12, seconds: 0.4, play(v) {
    v.hiss(0.05, { gain: 0.14, freq: 1300, q: 1.2 });
    v.tone(310, 0.3, { wave: 'triangle', gain: 0.11, endFreq: 92, filter: 1300 });
    v.tone(84, 0.18, { gain: 0.13, endFreq: 48, delay: 0.09 });
  } },
  /** The blow does nothing: short, hard, no body. */
  immune: { voices: 2, gap: 0.13, seconds: 0.2, play(v) {
    v.tone(880, 0.07, { wave: 'square', gain: 0.022, filter: 2200 });
    v.tone(1175, 0.14, { wave: 'triangle', gain: 0.04, endFreq: 1120, delay: 0.012 });
  } },
  /** Something was paid in blood. */
  paid: { voices: 1, gap: 0.25, seconds: 0.4, play(v) {
    v.tone(196, 0.3, { gain: 0.09, endFreq: 82, attack: 0.01 });
    v.hiss(0.2, { gain: 0.06, type: 'lowpass', freq: 900, endFreq: 300 });
  } },
  /** What the hero was gathering comes undone. */
  broken: { voices: 1, gap: 0.2, seconds: 0.35, play(v) {
    v.tone(660, 0.16, { wave: 'triangle', gain: 0.08, endFreq: 250 });
    v.hiss(0.22, { gain: 0.09, freq: 2900, endFreq: 800, q: 1.4 });
  } },
  shove: { voices: 2, gap: 0.12, seconds: 0.25, play(v) {
    v.hiss(0.16, { gain: 0.09, type: 'lowpass', freq: 1000, endFreq: 260 });
    v.tone(104, 0.16, { gain: 0.12, endFreq: 58 });
  } },
  /** The floor is about to change, for `x` seconds. */
  rumble: { voices: 1, gap: 0.5, seconds: 1.2, play(v, x) {
    const s = Math.min(2.2, Math.max(0.5, x));
    v.hiss(s, { gain: 0.15, type: 'lowpass', freq: 130, endFreq: 300, attack: s * 0.6 });
    v.tone(41, s, { wave: 'triangle', gain: 0.12, endFreq: 55, attack: s * 0.5 });
  } },
  /** Two sigils become one: each sings its note, and they meet on the third. */
  fusion: { voices: 1, gap: 0.4, seconds: 1.6, play(v) {
    v.tone(294, 0.55, { wave: 'triangle', gain: 0.07, endFreq: 392, attack: 0.03 });
    v.tone(587, 0.55, { wave: 'triangle', gain: 0.055, endFreq: 392, attack: 0.03 });
    v.hiss(0.5, { gain: 0.06, freq: 900, endFreq: 5200, q: 1, attack: 0.4 });
    for (const [i, n] of [0, 4, 7, 12].entries()) v.tone(392 * 2 ** (n / 12), 1.1, { gain: 0.06, attack: 0.008, delay: 0.52 + i * 0.012 });
    v.tone(98, 0.5, { gain: 0.15, endFreq: 65, delay: 0.52 });
  } },
  /** A great page lifts, and comes down. */
  pageRise: { voices: 1, gap: 0.3, seconds: 0.8, play(v) {
    v.hiss(0.7, { gain: 0.11, freq: 500, endFreq: 3400, q: 0.7, attack: 0.4 });
  } },
  pageFall: { voices: 1, gap: 0.2, seconds: 0.5, play(v) {
    v.hiss(0.24, { gain: 0.2, freq: 3000, endFreq: 380, q: 0.6 });
    v.tone(88, 0.3, { gain: 0.18, endFreq: 46, delay: 0.05 });
  } },
  /** Into the seam, and out of it somewhere else. */
  dive: { voices: 1, gap: 0.2, seconds: 0.4, play(v) {
    v.hiss(0.32, { gain: 0.13, freq: 3300, endFreq: 260, q: 2.2, attack: 0.02 });
    v.tone(330, 0.34, { gain: 0.08, endFreq: 70 });
  } },
  rise: { voices: 1, gap: 0.2, seconds: 0.4, play(v) {
    v.hiss(0.3, { gain: 0.13, freq: 300, endFreq: 3300, q: 2.2, attack: 0.16 });
    v.tone(74, 0.32, { gain: 0.13, endFreq: 175, attack: 0.03 });
  } },
  /** A great weight thrown. */
  heave: { voices: 1, gap: 0.3, seconds: 0.7, play(v) {
    v.hiss(0.55, { gain: 0.14, freq: 420, endFreq: 1100, q: 1, attack: 0.2 });
    v.tone(120, 0.5, { wave: 'triangle', gain: 0.09, endFreq: 72, attack: 0.05, filter: 500 });
  } },
};
