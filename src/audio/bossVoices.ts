import type { AttackKind } from '../data/enemies';
import type { Voices } from './blastSounds';

/**
 * What each boss sounds like before a blow, as it changes and as it falls (docs/enemy-boss-overhaul/). A warning voice
 * lies over the danger beep all enemies share: the beep says "now", the voice says who and what. `seconds` is the length of
 * the warning. Synthesized; none of it has been approved by ear yet.
 */
export interface BossVoice {
  warn: Partial<Record<AttackKind, (v: Voices, seconds: number) => void>>;
  /** It enters phase 2 or 3. */
  phase(v: Voices, phase: number): void;
  fall(v: Voices): void;
  /** Its special attack's own steps: how many are left (its count at the start). */
  count?(v: Voices, left: number): void;
}

/** Old wood bending: a rough low tone that slides, with the fibers giving way one by one. */
const creak = (v: Voices, from: number, to: number, s: number, gain: number, snaps = 0): void => {
  v.tone(from, s, { wave: 'sawtooth', gain: gain * 0.5, endFreq: to, filter: 520, attack: s * 0.3 });
  v.tone(from * 2.02, s * 0.9, { wave: 'triangle', gain: gain * 0.4, endFreq: to * 1.9, attack: s * 0.4 });
  for (let i = 0; i < snaps; i++) v.hiss(0.03, { gain: gain * (0.9 + i * 0.25), type: 'bandpass', freq: 800 + ((i * 397) % 900), q: 5, delay: s * (0.25 + (0.7 * i) / snaps) });
};
/** Earth pushed aside from below. */
const soil = (v: Voices, s: number, gain: number, rise = 1): void => {
  v.hiss(s, { gain, type: 'lowpass', freq: 160, endFreq: 160 * (1 + 1.6 * rise), attack: s * 0.6 });
  v.tone(48, s, { gain: gain * 0.8, endFreq: 48 + 20 * rise, attack: s * 0.6 });
};
/** A small lamp's bell: two clear partials. */
const lamp = (v: Voices, f: number, gain: number, delay = 0, s = 1.1): void => {
  v.tone(f, s, { gain, delay, attack: 0.004 });
  v.tone(f * 2.76, s * 0.4, { gain: gain * 0.35, delay, attack: 0.002 });
};

export const BOSS_VOICES: Readonly<Record<string, BossVoice>> = {
  'enemy.warden': {
    warn: {
      rootSlam: (v, s) => { creak(v, 62, 92, s, 0.1); soil(v, s, 0.09); },
      rootHunt: (v, s) => { soil(v, s, 0.16); v.hiss(s, { gain: 0.05, type: 'bandpass', freq: 380, endFreq: 1200, q: 2, attack: s * 0.7 }); },
      bough: (v, s) => creak(v, 88, 152, s, 0.15, 5),
      swipe: (v, s) => creak(v, 110, 82, s, 0.11, 2),
      radial: (v, s) => { creak(v, 74, 60, s, 0.09); for (let i = 0; i < 6; i++) v.hiss(0.025, { gain: 0.07, type: 'highpass', freq: 2200, delay: s * (0.4 + i * 0.09) }); },
      rootwall: (v, s) => { soil(v, s, 0.17); creak(v, 52, 70, s, 0.12, 3); },
      summon: (v, s) => { creak(v, 98, 123, s, 0.07); v.hiss(s, { gain: 0.05, type: 'bandpass', freq: 1500, endFreq: 2600, q: 1.5, attack: s * 0.5 }); },
      vineSweep: (v, s) => { v.hiss(s, { gain: 0.1, type: 'bandpass', freq: 260, endFreq: 760, q: 1.4, attack: s * 0.75 }); creak(v, 70, 118, s, 0.1, 3); },
      spiral: (v, s) => { creak(v, 65, 98, s, 0.09); v.tone(196, s, { gain: 0.03, endFreq: 294, attack: s * 0.6 }); },
      lanterns: (v, s) => { soil(v, s, 0.17); creak(v, 41, 55, s, 0.12, 6); for (const [i, f] of [440, 523, 659].entries()) lamp(v, f, 0.05, s * (0.12 + i * 0.2)); },
    },
    phase(v, phase) {
      creak(v, phase === 2 ? 82 : 98, 41, 1.3, 0.2, 7);
      soil(v, 1.4, 0.2, -0.5);
      lamp(v, phase === 2 ? 523 : 440, 0.04, 0.5, 1.6);
    },
    fall(v) {
      // The tree lets go, and three of the lamps it kept ring once each.
      creak(v, 92, 31, 2.4, 0.2, 9);
      v.hiss(2, { gain: 0.16, type: 'lowpass', freq: 700, endFreq: 90, delay: 0.5, attack: 0.3 });
      for (const [i, f] of [659, 523, 440].entries()) lamp(v, f, 0.055, 1.1 + i * 0.55, 2);
    },
    /** One lamp goes out as each wave lands: the count is heard falling. */
    count(v, left) { if (left < 3) { lamp(v, [440, 523, 659][left], 0.06, 0, 0.7); v.hiss(0.14, { gain: 0.07, type: 'highpass', freq: 2600, endFreq: 1200, delay: 0.05 }); } },
  },
};
