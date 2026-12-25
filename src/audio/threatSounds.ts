import type { Matter } from '../data/threatVfx';
import type { Voices } from './blastSounds';

/**
 * The sound of the enemies' blows, by matter (docs/combat-overhaul/COMBAT_ART_DIRECTION.md, "O golpe inimigo é matéria"):
 * the air a swipe cuts (`swing`), the matter that hits the floor (`burst`, `big` 0 to 1 with the radius) and a shot let go
 * (`loose`). Lower and drier than the player's magic, and shorter, so a warning beep is never buried under them.
 */
export interface ThreatSound {
  swing(v: Voices): void;
  burst(v: Voices, big: number): void;
  loose(v: Voices): void;
}

const between = (a: number, b: number): number => a + Math.random() * (b - a);
const rattle = (n: number, from: number, gap: number, play: (at: number, i: number) => void): void => { for (let i = 0; i < n; i++) play(from + i * gap * between(0.7, 1.3), i); };
/** Air: a band of noise that rises to the blow and drops after it. */
const air = (v: Voices, freq: number, dur: number, gain: number): void => v.hiss(dur, { gain, type: 'bandpass', freq, endFreq: freq * 0.4, q: 1.3, attack: dur * 0.3 });
const thud = (v: Voices, freq: number, dur: number, gain: number): void => v.tone(freq, dur, { gain, endFreq: freq * 0.4 });

export const THREAT_SOUNDS: Readonly<Record<Matter, ThreatSound>> = {
  /** Green wood that splits. */
  root: {
    swing(v) { air(v, 1100, 0.2, 0.26); rattle(4, 0.01, 0.028, (at) => v.hiss(0.025, { gain: 0.34, type: 'bandpass', freq: between(900, 1900), q: 5, delay: at })); },
    burst(v, big) {
      thud(v, 95 - big * 25, 0.3 + big * 0.12, 0.2);
      rattle(6, 0, 0.028, (at, i) => v.hiss(0.035, { gain: 0.24 - i * 0.025, type: 'bandpass', freq: between(500, 1500), q: 4, delay: at }));
      v.hiss(0.5, { gain: 0.1, type: 'lowpass', freq: 700, endFreq: 180, attack: 0.05, delay: 0.08 });
    },
    loose(v) { v.tone(310, 0.07, { wave: 'triangle', gain: 0.09, endFreq: 120 }); v.hiss(0.05, { gain: 0.1, type: 'bandpass', freq: 1300, q: 3 }); },
  },
  /** Cloth torn in the dark, with nothing low under it. */
  gloom: {
    swing(v) { v.hiss(0.16, { gain: 0.075, type: 'highpass', freq: 1700, endFreq: 3600, attack: 0.05 }); v.tone(180, 0.18, { gain: 0.06, endFreq: 70, attack: 0.03 }); },
    burst(v, big) { v.hiss(0.32, { gain: 0.16, type: 'bandpass', freq: 2200, endFreq: 420, q: 1.1, attack: 0.1 }); v.tone(70 - big * 15, 0.4, { gain: 0.17, endFreq: 34, attack: 0.08 }); },
    loose(v) { v.hiss(0.12, { gain: 0.1, type: 'bandpass', freq: 900, endFreq: 2400, q: 1.6, attack: 0.05 }); },
  },
  /** Hollow, dry clacks that walk along a spine. */
  bone: {
    swing(v) { air(v, 1500, 0.15, 0.08); rattle(5, 0, 0.024, (at, i) => v.tone(620 + i * 70, 0.03, { wave: 'triangle', gain: 0.085, endFreq: 380, delay: at })); },
    burst(v, big) {
      thud(v, 118 - big * 30, 0.2, 0.18);
      rattle(8, 0.01, 0.035, (at, i) => v.tone(between(420, 980), 0.045, { wave: 'triangle', gain: 0.1 * (1 - i / 11), endFreq: 260, delay: at }));
      v.hiss(0.22, { gain: 0.12, type: 'bandpass', freq: 1800, endFreq: 700, q: 1.4 });
    },
    loose(v) { v.tone(760, 0.05, { wave: 'triangle', gain: 0.09, endFreq: 300 }); },
  },
  /** A bell struck under water: uneven partials with the top taken off. */
  bronze: {
    swing(v) { air(v, 520, 0.26, 0.16); v.tone(174, 0.5, { gain: 0.05, endFreq: 168, filter: 700, delay: 0.05 }); },
    burst(v, big) {
      thud(v, 82 - big * 18, 0.4, 0.17);
      for (const [i, r] of [1, 2.09, 2.92].entries()) v.tone((146 - big * 30) * r, 0.75 - i * 0.17, { gain: 0.055 / (i + 1), filter: 900 });
      v.hiss(0.5, { gain: 0.13, type: 'lowpass', freq: 1300, endFreq: 260, attack: 0.04 });
    },
    loose(v) { v.tone(330, 0.32, { gain: 0.055, endFreq: 322, filter: 1400 }); v.tone(690, 0.16, { gain: 0.025, filter: 1600 }); },
  },
  /** Soft and heavy, with a wick that spits. */
  wax: {
    swing(v) { v.hiss(0.3, { gain: 0.14, type: 'lowpass', freq: 1200, endFreq: 380, attack: 0.09 }); v.tone(130, 0.16, { gain: 0.09, endFreq: 78 }); },
    burst(v, big) {
      v.tone(150 - big * 40, 0.24, { gain: 0.2, endFreq: 44 });
      v.hiss(0.2, { gain: 0.18, type: 'bandpass', freq: 520, endFreq: 240, q: 1.8, attack: 0.015 });
      rattle(4, 0.12, 0.07, (at) => v.hiss(0.05, { gain: 0.1, type: 'bandpass', freq: between(1800, 3200), q: 3, delay: at }));
    },
    loose(v) { v.hiss(0.16, { gain: 0.13, type: 'lowpass', freq: 1700, endFreq: 500, attack: 0.02 }); v.tone(170, 0.1, { gain: 0.08, endFreq: 90 }); },
  },
  /** A blade: one bright line in the air, metal on stone at the end. */
  steel: {
    swing(v) { v.hiss(0.13, { gain: 0.15, type: 'bandpass', freq: 2600, endFreq: 5200, q: 2.4, attack: 0.05 }); v.tone(2350, 0.22, { gain: 0.018, endFreq: 2300, delay: 0.05 }); },
    burst(v, big) {
      thud(v, 105 - big * 28, 0.2, 0.2);
      for (const f of [870, 1390, 2210]) v.tone(f * between(0.97, 1.03), 0.3, { wave: 'triangle', gain: 0.032, endFreq: f * 0.96 });
      v.hiss(0.12, { gain: 0.2, type: 'highpass', freq: 2400 });
    },
    loose(v) { v.tone(140, 0.08, { wave: 'sawtooth', gain: 0.09, endFreq: 70, filter: 1200 }); v.hiss(0.12, { gain: 0.11, type: 'bandpass', freq: 3000, endFreq: 1400, q: 2, attack: 0.01 }); },
  },
  /** Wet and close. */
  blood: {
    swing(v) { air(v, 1300, 0.14, 0.2); v.hiss(0.12, { gain: 0.26, type: 'lowpass', freq: 1100, endFreq: 320, delay: 0.02 }); v.tone(210, 0.1, { gain: 0.07, endFreq: 80 }); },
    burst(v, big) {
      v.tone(170 - big * 40, 0.16, { gain: 0.2, endFreq: 46 });
      v.hiss(0.18, { gain: 0.2, type: 'lowpass', freq: 1300, endFreq: 260, attack: 0.006 });
      rattle(5, 0.12, 0.05, (at, i) => v.tone(between(260, 480), 0.05, { gain: 0.06 * (1 - i / 7), endFreq: 160, delay: at }));
    },
    loose(v) { v.tone(260, 0.1, { gain: 0.11, endFreq: 110 }); v.hiss(0.08, { gain: 0.1, type: 'lowpass', freq: 1500, endFreq: 500 }); },
  },
  /** Paper: a page turned hard, a pile dropped, a nib's flick. */
  ink: {
    swing(v) { v.hiss(0.2, { gain: 0.12, type: 'highpass', freq: 1500, endFreq: 700, attack: 0.06 }); },
    burst(v, big) {
      thud(v, 100 - big * 25, 0.18, 0.16);
      rattle(7, 0.02, 0.042, (at, i) => v.hiss(0.05, { gain: 0.15 * (1 - i / 10), type: 'bandpass', freq: between(1500, 3800), q: 0.9, delay: at, attack: 0.012 }));
      v.tone(190, 0.18, { gain: 0.07, endFreq: 85, delay: 0.03 });
    },
    loose(v) { v.hiss(0.07, { gain: 0.13, type: 'bandpass', freq: 2200, endFreq: 4200, q: 1.6, attack: 0.02 }); v.tone(520, 0.05, { wave: 'triangle', gain: 0.045, endFreq: 760 }); },
  },
  /** Glass heard backwards: it swells, then stops where it should have begun. */
  rift: {
    swing(v) { v.tone(420, 0.12, { gain: 0.07, endFreq: 1250, attack: 0.07 }); v.hiss(0.12, { gain: 0.08, type: 'highpass', freq: 1200, endFreq: 5000, attack: 0.07 }); },
    burst(v, big) {
      v.tone(52, 0.3, { gain: 0.18, endFreq: 96 - big * 20, attack: 0.05 });
      v.hiss(0.1, { gain: 0.18, type: 'highpass', freq: 3200, attack: 0.02 });
      for (const [i, f] of [1870, 2660, 3510].entries()) v.tone(f, 0.35, { gain: 0.022, endFreq: f * 0.8, attack: 0.12, delay: i * 0.03 });
    },
    loose(v) { v.tone(900, 0.13, { gain: 0.06, endFreq: 1900, attack: 0.08 }); v.hiss(0.05, { gain: 0.08, type: 'highpass', freq: 3600, delay: 0.09 }); },
  },
  /** A rope as thick as an arm, under strain, that lashes. */
  cable: {
    swing(v) { v.tone(92, 0.28, { wave: 'sawtooth', gain: 0.08, endFreq: 150, filter: 600, attack: 0.05 }); air(v, 900, 0.2, 0.16); },
    burst(v, big) {
      v.hiss(0.04, { gain: 0.28, type: 'highpass', freq: 1500, attack: 0.001 });
      thud(v, 88 - big * 22, 0.32, 0.2);
      v.tone(116, 0.55, { wave: 'sawtooth', gain: 0.05, endFreq: 98, filter: 800, delay: 0.03 });
      v.hiss(0.3, { gain: 0.1, type: 'bandpass', freq: 1400, endFreq: 500, q: 1.5, delay: 0.04 });
    },
    loose(v) { v.tone(196, 0.24, { wave: 'triangle', gain: 0.08, endFreq: 188 }); v.hiss(0.03, { gain: 0.1, type: 'highpass', freq: 2000 }); },
  },
};

/** What a beam sounds like while it turns: one breath as long as the sweep. Only the matters that have one. */
export const THREAT_BEAMS: Readonly<Partial<Record<Matter, (v: Voices, seconds: number) => void>>> = {
  root: (v, s) => { v.hiss(s, { gain: 0.1, type: 'bandpass', freq: 420, endFreq: 900, q: 1.2, attack: 0.2 }); v.tone(74, s, { wave: 'sawtooth', gain: 0.05, endFreq: 96, filter: 420, attack: 0.15 }); },
  bronze: (v, s) => { v.tone(262, s, { gain: 0.045, endFreq: 247, filter: 1100, attack: 0.12 }); v.tone(393, s, { gain: 0.022, endFreq: 370, attack: 0.2 }); },
  wax: (v, s) => { v.hiss(s, { gain: 0.1, type: 'lowpass', freq: 1500, endFreq: 700, attack: 0.08 }); v.tone(62, s, { gain: 0.09, endFreq: 48, attack: 0.05 }); },
  ink: (v, s) => { v.hiss(s, { gain: 0.09, type: 'bandpass', freq: 3000, endFreq: 1800, q: 2.4, attack: 0.05 }); v.tone(311, s, { wave: 'triangle', gain: 0.03, endFreq: 330, attack: 0.1 }); },
  rift: (v, s) => { v.tone(110, s, { gain: 0.08, endFreq: 220, attack: 0.12 }); v.hiss(s, { gain: 0.05, type: 'highpass', freq: 2000, endFreq: 5000, attack: s * 0.5 }); },
};
