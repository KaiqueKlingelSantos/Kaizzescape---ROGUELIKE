import type { AttackKind } from '../data/enemies';
import type { WaveVoice } from '../sim/types';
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

/** A cracked bell: its hum, strike note and partials, a little out of true. */
const bronze = (v: Voices, f: number, gain: number, s: number, delay = 0, attack = 0.004): void => {
  for (const [i, r] of [0.5, 1, 1.19, 2.03, 2.76].entries()) v.tone(f * r, s / (1 + i * 0.45), { gain: (gain * (i === 1 ? 1 : 0.55)) / (1 + i * 0.4), delay, attack });
};
/** Links running over iron, faster as it goes. */
const links = (v: Voices, s: number, gain: number, n = 9): void => {
  for (let i = 0; i < n; i++) v.hiss(0.035, { gain: gain * (0.6 + (0.4 * i) / n), type: 'bandpass', freq: 2100 + ((i * 613) % 1300), q: 6, delay: s * (i / n) ** 0.8 });
};
/** Black water heaving somewhere under the floor. */
const depths = (v: Voices, s: number, gain: number, from: number, to: number): void => {
  v.hiss(s, { gain, type: 'lowpass', freq: from, endFreq: to, attack: s * 0.6 });
};

/** Morvane's three notes: the low toll and the high one are the same bell struck in two places, the hush is all of it. */
export function morvaneToll(v: Voices, voice: WaveVoice): void {
  if (voice === 'high') { bronze(v, 294, 0.07, 1.1); v.hiss(0.05, { gain: 0.07, type: 'bandpass', freq: 3400, q: 2 }); return; }
  const last = voice === 'hush';
  bronze(v, last ? 73.5 : 98, last ? 0.16 : 0.11, last ? 4.2 : 2.3);
  v.tone(last ? 37 : 49, last ? 2.6 : 1.2, { gain: last ? 0.2 : 0.12, endFreq: last ? 31 : 44, attack: 0.01 });
  v.hiss(last ? 1.8 : 0.7, { gain: last ? 0.14 : 0.07, type: 'lowpass', freq: 520, endFreq: 110, attack: 0.02 });
}

/** A thin blade: drawn along its scabbard, or struck. High, inharmonic partials; no bass anywhere near her. */
const steel = (v: Voices, f: number, gain: number, s: number, delay = 0): void => {
  for (const [i, r] of [1, 1.52, 2.31, 3.77].entries()) v.tone(f * r, s / (1 + i * 0.6), { gain: gain / (1 + i * 0.8), delay, attack: 0.002 });
};
const drawn = (v: Voices, s: number, gain: number, from = 1800, to = 6200): void => {
  v.hiss(s, { gain, type: 'bandpass', freq: from, endFreq: to, q: 5, attack: s * 0.7 });
};
/** Heavy silk turning. */
const silk = (v: Voices, s: number, gain: number): void => v.hiss(s, { gain, type: 'bandpass', freq: 480, endFreq: 1100, q: 0.9, attack: s * 0.5 });

/** She turns a blow aside: two blades meet, and the note keeps ringing while she answers. */
export function hemoraParry(v: Voices): void {
  v.hiss(0.05, { gain: 0.2, type: 'highpass', freq: 3800 });
  steel(v, 1180, 0.1, 0.9);
  steel(v, 1570, 0.06, 0.7, 0.03);
}
/** Rain on stone for as long as one burn lasts: it is asked for again while it falls. */
export function hemoraRain(v: Voices, seconds: number): void {
  v.hiss(seconds * 1.5, { gain: 0.075, type: 'highpass', freq: 2300, endFreq: 1900, attack: seconds * 0.4 });
  v.hiss(seconds * 1.4, { gain: 0.05, type: 'bandpass', freq: 620, endFreq: 540, q: 0.8, attack: seconds * 0.4 });
}

/** Air drawn over a flame. */
const breath = (v: Voices, s: number, gain: number, from: number, to: number): void => v.hiss(s, { gain, type: 'bandpass', freq: from, endFreq: to, q: 0.8, attack: s * 0.75 });
/** A wick spitting: `n` small dry snaps over `s` seconds, never evenly. */
const crackle = (v: Voices, s: number, n: number, gain: number): void => {
  for (let i = 0; i < n; i++) v.hiss(0.03, { gain: gain * (i % 2 ? 0.7 : 1), type: 'highpass', freq: 2600 + (i % 3) * 700, delay: (s * 0.85 * (i + 0.35 * (i % 2))) / n });
};
/** Thick bubbles rising through wax: each a short note that slides up. */
const bubbles = (v: Voices, s: number, n: number, gain: number): void => {
  for (let i = 0; i < n; i++) { const f = 92 + ((i * 37) % 61); v.tone(f, 0.12, { gain, endFreq: f * 1.9, delay: (s * 0.85 * (i + 0.3 * (i % 2))) / n, attack: 0.03 }); }
};
const goOut = (v: Voices, f: number, delay: number): void => { v.tone(f, 1.9, { wave: 'triangle', gain: 0.07, endFreq: f * 1.5, delay, attack: 0.1 }); v.tone(f * 2, 1.7, { gain: 0.03, endFreq: f * 3, delay, attack: 0.4 }); };
/** Fire runs along a wall of wax: it catches, and climbs until it bursts. */
export function waxCatches(v: Voices, seconds: number): void {
  crackle(v, seconds, 9, 0.09);
  breath(v, seconds, 0.12, 700, 2400);
  v.tone(147, seconds, { gain: 0.06, endFreq: 330, attack: seconds * 0.85 });
}

/** A leaf of paper: `n` short dry strokes, each a little different, never a tone. */
const rustle = (v: Voices, s: number, n: number, gain: number): void => {
  for (let i = 0; i < n; i++) v.hiss(0.05 + (i % 3) * 0.02, { gain: gain * (0.6 + 0.4 * ((i * 7) % 3) / 2), type: 'bandpass', freq: 1500 + ((i * 541) % 1700), endFreq: 2400 + ((i * 317) % 900), q: 1.1, delay: (s * 0.9 * (i + 0.4 * (i % 2))) / n });
};
/** A nib on dry paper: one long scratch that catches. */
const scratch = (v: Voices, s: number, gain: number, delay = 0): void => {
  v.hiss(s, { gain, type: 'bandpass', freq: 3100, endFreq: 4300, q: 4, delay, attack: s * 0.1 });
  v.hiss(s * 0.7, { gain: gain * 0.6, type: 'bandpass', freq: 5200, endFreq: 3600, q: 6, delay: delay + s * 0.2 });
};
/** Many people reading under their breath: vowels without a voice, out of step. */
const murmur = (v: Voices, s: number, gain: number, voices = 5): void => {
  for (let i = 0; i < voices; i++) for (const [k, f] of [410, 860, 1720].entries()) v.hiss(s * (0.3 + 0.1 * (i % 3)), { gain: (gain * [1, 0.7, 0.3][k]) / 2, type: 'bandpass', freq: f * (0.84 + 0.09 * i), endFreq: f * (1.14 - 0.06 * i), q: 7, delay: (s * 0.6 * i) / voices, attack: s * 0.12 });
};
/** A leaf as wide as the room: air first, then the weight of it. */
const greatLeaf = (v: Voices, s: number, gain: number): void => {
  v.hiss(s, { gain, type: 'lowpass', freq: 300, endFreq: 1900, attack: s * 0.75 });
  rustle(v, s, 12, gain * 0.5);
};

/** One blade drawn along the other. */
const whet = (v: Voices, s: number, gain: number, delay = 0): void => {
  v.hiss(s, { gain, type: 'bandpass', freq: 2300, endFreq: 6200, q: 5, delay, attack: s * 0.25 });
  v.tone(2093, s, { gain: gain * 0.16, endFreq: 2637, delay, attack: s * 0.3 });
};
/** Thread pulled until it sings: a thin note climbing by `up`. */
const strain = (v: Voices, s: number, freq: number, up: number, gain: number, delay = 0): void => {
  v.tone(freq, s, { wave: 'triangle', gain, endFreq: freq * up, delay, attack: s * 0.6 });
  v.tone(freq * 2.01, s, { gain: gain * 0.35, endFreq: freq * 2.01 * up, delay, attack: s * 0.7 });
};
/** Cloth giving way, thread by thread. */
const ripCloth = (v: Voices, s: number, gain: number): void => {
  v.hiss(s, { gain, type: 'bandpass', freq: 900, endFreq: 2400, q: 0.8, attack: 0.01 });
  for (let i = 0; i < 6; i++) v.hiss(0.03, { gain: gain * 0.9, type: 'highpass', freq: 2200 + ((i * 611) % 1500), delay: (s * (i + 0.3 * (i % 3))) / 7 });
};

/** A sound of the hero's run backwards: it swells out of nothing and stops dead where it would have begun. */
const back = (v: Voices, f: number, to: number, s: number, gain: number, wave: 'sine' | 'triangle' | 'sawtooth' = 'triangle', delay = 0): void => v.tone(f, s, { wave, gain, endFreq: to, delay, attack: s * 0.94 });
/** Two of the same person: one note and the same note, not quite, beating against it. */
const twice = (v: Voices, f: number, s: number, gain: number, delay = 0): void => { for (const r of [1, 1.018]) v.tone(f * r, s, { gain, delay, attack: s * 0.4 }); };
/** Air drawn in to where the hand is. */
const inhale = (v: Voices, s: number, gain: number, from: number, to: number): void => v.hiss(s, { gain, type: 'bandpass', freq: from, endFreq: to, q: 1.3, attack: s * 0.92 });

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
  'enemy.morvane': {
    warn: {
      ringWave: (v, s) => { depths(v, s, 0.08, 140, 380); bronze(v, 98, 0.018, s, 0, s * 0.8); },
      swipe: (v, s) => { links(v, s, 0.05, 5); v.hiss(s, { gain: 0.07, type: 'bandpass', freq: 240, endFreq: 620, q: 1.4, attack: s * 0.8 }); },
      bellThrow: (v, s) => { links(v, s, 0.09, 13); v.tone(62, s, { wave: 'sawtooth', gain: 0.05, endFreq: 104, filter: 420, attack: s * 0.7 }); },
      // The bands hum before they stand: two tones a hair apart, so the beat between them quickens.
      resonance: (v, s) => { v.tone(110, s, { gain: 0.08, endFreq: 116, attack: s * 0.5 }); v.tone(112, s, { gain: 0.08, endFreq: 124, attack: s * 0.5 }); depths(v, s, 0.1, 120, 460); },
      // Almost nothing: one held breath, and drops.
      hush: (v, s) => { v.tone(55, s, { gain: 0.05, endFreq: 52, attack: s * 0.4 }); for (let i = 0; i < 5; i++) v.tone(1500 - i * 130, 0.09, { gain: 0.03, endFreq: 900, delay: s * (0.12 + i * 0.17) }); },
      rootSlam: (v, s) => { links(v, s, 0.06, 6); depths(v, s, 0.1, 300, 120); },
      summon: (v, s) => { depths(v, s, 0.12, 180, 620); for (const [i, f] of [147, 175, 220].entries()) v.tone(f, s, { wave: 'triangle', gain: 0.025, endFreq: f * 0.97, delay: i * 0.08, attack: s * 0.5 }); },
      radial: (v, s) => v.hiss(s, { gain: 0.11, type: 'bandpass', freq: 900, endFreq: 260, q: 1.2, attack: s * 0.7 }),
      // The same peal heard backward, from far off.
      echoReplay: (v, s) => { bronze(v, 147, 0.03, s, 0, s * 0.85); bronze(v, 98, 0.03, s, 0.05, s * 0.9); },
    },
    phase(v, phase) {
      bronze(v, phase === 2 ? 98 : 73.5, 0.13, 3);
      depths(v, 1.8, 0.2, 700, 120);
      links(v, 0.9, 0.06, 10);
    },
    fall(v) {
      // The bell rings by itself, once, with no crack in it; then the water goes down.
      bronze(v, 147, 0.12, 5, 0.75);
      v.tone(294, 4, { gain: 0.05, delay: 0.75, attack: 0.004 });
      v.hiss(2.8, { gain: 0.16, type: 'lowpass', freq: 900, endFreq: 80, delay: 0.3, attack: 0.4 });
    },
  },
  // Two voices a fifth apart: breath and crackle, and slow wet weight.
  'enemy.wax_ember': {
    warn: {
      beamSweep: (v, s) => { breath(v, s, 0.13, 500, 2600); v.tone(294, s, { gain: 0.035, endFreq: 440, attack: s * 0.8 }); },
      volley: (v, s) => { breath(v, s * 0.6, 0.07, 900, 1900); crackle(v, s, 4, 0.06); },
      // She draws in all the air there is.
      vigil: (v, s) => { breath(v, s, 0.17, 260, 3200); for (const [i, r] of [1, 1.5, 2].entries()) v.tone(196 * r, s, { wave: 'triangle', gain: 0.035, endFreq: 220 * r, delay: i * s * 0.2, attack: s * 0.6 }); },
    },
    phase(v, phase) { breath(v, 1.2, 0.18, 400, 2200); for (const f of phase === 2 ? [147, 220] : [196, 294]) v.tone(f, 1.5, { wave: 'triangle', gain: 0.06, endFreq: f * 1.06, attack: 0.3 }); },
    fall: (v) => { goOut(v, 294, 0); goOut(v, 196, 0.02); breath(v, 1.5, 0.12, 1800, 200); },
  },
  'enemy.wax_tallow': {
    warn: {
      slam: (v, s) => { bubbles(v, s, 4, 0.09); v.tone(98, s, { gain: 0.09, endFreq: 131, attack: s * 0.7 }); },
      wall: (v, s) => { bubbles(v, s * 0.7, 3, 0.06); v.hiss(s, { gain: 0.09, type: 'lowpass', freq: 240, endFreq: 620, attack: s * 0.6 }); },
      surge: (v, s) => { bubbles(v, s, 7, 0.08); v.tone(131, s, { gain: 0.1, endFreq: 49, attack: s * 0.2 }); },
      channel: (v, s) => { for (const [i, f] of [98, 147].entries()) v.tone(f, s * 0.75, { wave: 'triangle', gain: 0.08, endFreq: f * 1.3, delay: i * s * 0.2, attack: s * 0.4 }); v.hiss(s, { gain: 0.08, type: 'lowpass', freq: 200, endFreq: 760, attack: s * 0.7 }); },
    },
    phase(v, phase) { bubbles(v, 1.2, 8, 0.09); v.tone(phase === 2 ? 73.5 : 98, 1.6, { gain: 0.12, endFreq: phase === 2 ? 69 : 92, attack: 0.2 }); },
    fall: (v) => { goOut(v, 196, 0.02); goOut(v, 294, 0); bubbles(v, 1.2, 5, 0.06); },
  },
  // Paper, a nib and a room full of whispers; no metal, no water, and hardly a note.
  'enemy.archivist': {
    warn: {
      volley: (v, s) => { murmur(v, s, 0.1); rustle(v, s, 5, 0.05); },
      radial: (v, s) => { murmur(v, s, 0.1, 4); for (let i = 0; i < 4; i++) v.hiss(0.02, { gain: 0.06, type: 'highpass', freq: 5200, delay: s * (0.3 + i * 0.16) }); },
      ruled: (v, s) => { murmur(v, s, 0.08, 3); for (let i = 0; i < 5; i++) scratch(v, 0.12, 0.07, s * (0.2 + i * 0.14)); },
      swipe: (v, s) => { rustle(v, s, 8, 0.1); v.hiss(s, { gain: 0.08, type: 'lowpass', freq: 260, endFreq: 900, attack: s * 0.8 }); },
      correction: (v, s) => { scratch(v, s * 0.3, 0.05); scratch(v, s * 0.35, 0.09, s * 0.5); },
      pageTurn: (v, s) => { greatLeaf(v, s, 0.2); murmur(v, s, 0.12, 6); },
      rootSlam: (v, s) => { scratch(v, s, 0.07); murmur(v, s, 0.06, 3); },
      beamSweep: (v, s) => { murmur(v, s, 0.12, 6); scratch(v, s, 0.04); },
      summon: (v, s) => rustle(v, s, 16, 0.09),
      glyph: (v, s) => { for (let i = 0; i < 4; i++) scratch(v, 0.14, 0.08, (s * i) / 4); },
      spiral: (v, s) => { rustle(v, s, 10, 0.08); murmur(v, s, 0.07, 3); },
    },
    phase(v, phase) { greatLeaf(v, 1.1, 0.22); murmur(v, 1.7, 0.13, phase === 2 ? 5 : 7); v.tone(phase === 2 ? 131 : 98, 1.6, { wave: 'triangle', gain: 0.05, attack: 0.4 }); },
    fall(v) {
      // The nibs stop one after another. The cover shuts. Somebody turns one more leaf.
      for (let i = 0; i < 6; i++) scratch(v, 0.16, 0.08 - i * 0.01, i * (0.12 + i * 0.03));
      v.tone(62, 0.8, { gain: 0.2, endFreq: 41, delay: 1.7, attack: 0.004 });
      v.hiss(0.3, { gain: 0.16, type: 'lowpass', freq: 700, endFreq: 120, delay: 1.7 });
      rustle(v, 0.4, 3, 0.07);
      v.tone(392, 2.4, { wave: 'triangle', gain: 0.03, delay: 2.7, attack: 0.5 });
    },
  },
  // Everything the hero sounds like, backwards, and never alone: a note and the same note a hair away.
  'enemy.echo': {
    warn: {
      volley: (v, s) => { back(v, 392, 523, s, 0.06); twice(v, 262, s, 0.035); },
      beamSweep: (v, s) => { back(v, 220, 440, s, 0.07); inhale(v, s, 0.07, 700, 2400); twice(v, 220, s, 0.03); },
      rootSlam: (v, s) => { back(v, 131, 87, s, 0.11); inhale(v, s, 0.1, 900, 180); twice(v, 131, s, 0.04); },
      glyph: (v, s) => { for (const [i, f] of [523, 440, 349].entries()) back(v, f, f, s * 0.3, 0.05, 'triangle', s * i * 0.28); twice(v, 175, s, 0.035); },
      spiral: (v, s) => { back(v, 294, 370, s, 0.05); back(v, 370, 294, s, 0.05); inhale(v, s, 0.06, 400, 1100); },
      weapon: (v, s) => { inhale(v, s, 0.13, 2600, 520); twice(v, 196, s, 0.04); },
      // It is not here; then the feet of somebody who already came this way.
      steps: (v, s) => { twice(v, 165, s, 0.05); for (let i = 0; i < 4; i++) v.hiss(0.1, { gain: 0.05 + i * 0.012, type: 'bandpass', freq: 460, endFreq: 760, q: 1.6, attack: 0.085, delay: s * (0.3 + i * 0.16) }); },
      hands: (v, s) => { for (const [i, f] of [262, 330, 392].entries()) twice(v, f, s * 0.6, 0.026, s * i * 0.18); inhale(v, s, 0.05, 1200, 2600); },
    },
    phase(v, phase) { twice(v, phase === 2 ? 131 : 98, 1.6, 0.09); back(v, 262, 392, 1.3, 0.06); inhale(v, 1.3, 0.12, 300, 2200); },
    fall(v) {
      // The two notes come together at last, and are one; a door, softly.
      v.tone(262, 2.2, { gain: 0.07, attack: 0.05 });
      v.tone(267, 2.2, { gain: 0.07, endFreq: 262, attack: 0.05 });
      for (let i = 0; i < 4; i++) v.hiss(0.07, { gain: 0.05, type: 'bandpass', freq: 700, endFreq: 420, q: 1.6, delay: 0.6 + i * 0.4 });
      v.tone(82, 0.7, { gain: 0.12, endFreq: 62, delay: 2.75, attack: 0.004 });
      v.hiss(0.25, { gain: 0.06, type: 'lowpass', freq: 500, endFreq: 120, delay: 2.75 });
    },
  },
  // Two blades, cloth giving way and thread inhale until it sings.
  'enemy.unraveler': {
    warn: {
      cut: (v, s) => { whet(v, s, 0.08); strain(v, s, 330, 1.35, 0.035); },
      swipe: (v, s) => { whet(v, s * 0.5, 0.1); whet(v, s * 0.5, 0.12, s * 0.45); },
      radial: (v, s) => { for (let i = 0; i < 6; i++) v.tone(1900 + ((i * 370) % 900), 0.09, { gain: 0.022, delay: (s * i) / 7, attack: 0.002 }); strain(v, s, 440, 1.2, 0.025); },
      seam: (v, s) => { ripCloth(v, 0.3, 0.12); strain(v, s * 0.85, 165, 2.4, 0.05, s * 0.12); },
      patch: (v, s) => { for (let i = 0; i < 9; i++) v.hiss(0.035, { gain: 0.09, type: 'bandpass', freq: 2600 + (i % 2) * 700, q: 2.5, delay: (s * i) / 9 }); ripCloth(v, s, 0.05); },
      stitch: (v, s) => { for (let i = 0; i < 4; i++) strain(v, s * (1 - i * 0.1), 220 * (1 + i * 0.26), 1.9, 0.028, i * 0.07); },
      sever: (v, s) => { strain(v, s, 494, 1.12, 0.05); whet(v, 0.5, 0.08, s - 0.55); },
    },
    phase(v, phase) {
      ripCloth(v, 1.2, 0.2);
      strain(v, 1.6, phase === 2 ? 147 : 110, phase === 2 ? 1.5 : 2.6, 0.06, 0.15);
      if (phase === 3) strain(v, 1.6, 116, 2.4, 0.05, 0.2);
    },
    fall(v) {
      // The blades fall shut and do not open. Then somebody sews: small even stitches, one long thread, no knot.
      whet(v, 0.35, 0.14);
      v.tone(196, 0.5, { gain: 0.07, endFreq: 98, attack: 0.003, delay: 0.3 });
      for (let i = 0; i < 16; i++) v.hiss(0.05, { gain: 0.05, type: 'bandpass', freq: 1700 + (i % 2) * 260, q: 3, delay: 0.55 + i * 0.13 });
      v.tone(294, 3.2, { wave: 'triangle', gain: 0.04, delay: 0.9, attack: 0.9 });
      v.tone(440, 2.6, { wave: 'triangle', gain: 0.028, delay: 1.6, attack: 0.9 });
    },
  },
  // A chair, cable under strain and heavy cloth: everything a king has but the king.
  'enemy.sovereign': {
    warn: {
      volley: (v, s) => { creak(v, 98, 110, s, 0.04); strain(v, s, 262, 1.12, 0.035); },
      radial: (v, s) => { for (let i = 0; i < 6; i++) v.hiss(0.05, { gain: 0.06, type: 'bandpass', freq: 500 + i * 70, q: 5, delay: (s * (i / 6)) ** 1.1 }); strain(v, s, 196, 1.33, 0.035); },
      // It sits down.
      order: (v, s) => { creak(v, 74, 62, Math.min(0.6, s * 0.5), 0.11, 3); v.tone(55, s, { gain: 0.09, attack: 0.05 }); },
      reel: (v, s) => creak(v, 82, 123, s, 0.07, 2),
      grasp: (v, s) => { strain(v, s, 98, 0.62, 0.06); strain(v, s, 147, 0.62, 0.04, 0.05); creak(v, 65, 49, s, 0.08, 4); },
    },
    phase(v, phase) {
      creak(v, 55, phase === 2 ? 41 : 82, 1.4, 0.14, 5);
      for (const f of phase === 2 ? [98, 147] : [87, 131, 185]) v.tone(f, 1.9, { wave: 'triangle', gain: 0.05, attack: 0.25 });
    },
    fall(v) {
      // The cables let go one after another; a small chair is set down; somebody lights a lamp.
      for (let i = 0; i < 7; i++) v.tone(330 / 2 ** (i / 5), 0.18, { wave: 'triangle', gain: 0.05, endFreq: 90, delay: i * 0.16, attack: 0.002 });
      v.tone(150, 0.12, { gain: 0.14, endFreq: 95, delay: 1.65, attack: 0.002 });
      v.tone(170, 0.1, { gain: 0.09, endFreq: 110, delay: 1.78, attack: 0.002 });
      v.hiss(1.6, { gain: 0.035, type: 'lowpass', freq: 400, endFreq: 700, delay: 2.1, attack: 0.6 });
      for (const [i, f] of [196, 247, 294].entries()) v.tone(f, 3.0, { gain: 0.04, delay: 2.1 + i * 0.12, attack: 0.7 });
    },
  },
  'enemy.sovereign_mantle': {
    warn: {
      swipe: (v, s) => { silk(v, s, 0.16); creak(v, 73, 98, s, 0.05); },
      slam: (v, s) => { silk(v, s, 0.13); strain(v, s, 131, 1.5, 0.03); },
      // Held open, for you.
      fitting: (v, s) => { v.hiss(s, { gain: 0.16, type: 'lowpass', freq: 260, endFreq: 1300, attack: s * 0.7 }); for (let i = 0; i < 6; i++) v.hiss(0.03, { gain: 0.08, type: 'bandpass', freq: 1500 - i * 110, q: 6, delay: (s * i) / 7 }); },
    },
    phase(v, phase) { silk(v, 0.9, 0.18); creak(v, phase === 2 ? 65 : 55, 49, 0.9, 0.07, 2); },
    fall(v) {
      // Heavy cloth coming down in a heap, and its iron eyelets on the floor.
      v.hiss(1.2, { gain: 0.16, type: 'lowpass', freq: 900, endFreq: 140, attack: 0.03 });
      silk(v, 0.7, 0.1);
      for (let i = 0; i < 4; i++) v.tone(1240 - i * 130, 0.09, { gain: 0.025, delay: 0.45 + i * 0.09, attack: 0.002 });
    },
  },
  'enemy.hemora': {
    warn: {
      lunge: (v, s) => { drawn(v, s, 0.12); v.tone(740, s, { gain: 0.03, endFreq: 1110, attack: s * 0.8 }); },
      swipe: (v, s) => { silk(v, s, 0.08); drawn(v, s * 0.8, 0.07, 2600, 4200); },
      // The hilt to the lips, one clear note; then it is held.
      guard: (v, s) => { steel(v, 880, 0.07, 1.6, s * 0.15); drawn(v, s, 0.05, 3000, 3600); },
      crescents: (v, s) => { silk(v, s, 0.07); for (let i = 0; i < 4; i++) v.tone(330 + i * 62, s * 0.7, { gain: 0.03, endFreq: 420 + i * 70, delay: i * s * 0.08, attack: s * 0.4 }); },
      summon: (v, s) => { silk(v, s, 0.12); for (const [i, f] of [233, 311].entries()) v.tone(f, s * 0.8, { wave: 'sawtooth', gain: 0.03, endFreq: f * 1.5, filter: 900, delay: i * s * 0.2, attack: s * 0.5 }); },
      bloodRain: (v, s) => { v.hiss(s, { gain: 0.11, type: 'highpass', freq: 4200, endFreq: 1700, attack: s * 0.85 }); v.tone(207, s, { gain: 0.05, endFreq: 196, attack: s * 0.5 }); },
      // Nine blades stand up, one after another.
      watches: (v, s) => { for (let i = 0; i < 9; i++) steel(v, 660 * 2 ** (i / 12), 0.032, 0.5, (s * 0.8 * i) / 9); v.tone(110, s, { gain: 0.06, endFreq: 165, attack: s * 0.7 }); },
    },
    phase(v, phase) {
      silk(v, 1.1, 0.2);
      steel(v, phase === 2 ? 660 : 990, 0.09, 1.8);
      v.tone(phase === 2 ? 156 : 185, 1.6, { wave: 'triangle', gain: 0.07, endFreq: phase === 2 ? 147 : 220, attack: 0.3 });
    },
    fall(v) {
      // Point to the floor, one last clear note; then nine small ones, each relieved by the next.
      steel(v, 880, 0.1, 2.6, 0.2);
      silk(v, 1.8, 0.14);
      for (let i = 0; i < 9; i++) v.tone(1320 / 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19][i] / 12), 1.1, { gain: 0.035, delay: 0.5 + i * 0.13, attack: 0.004 });
    },
    /** A step down for each watch that begins; the ninth stands alone, low and long. */
    count(v, left) { if (left) steel(v, 1245 / 2 ** ((8 - left) / 12), 0.05, 0.6); else { steel(v, 415, 0.11, 2.2); v.tone(104, 1.6, { gain: 0.1, endFreq: 98, attack: 0.01 }); } },
  },
};
