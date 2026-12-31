import type { AttackKind } from '../data/enemies';
import type { Voices } from './blastSounds';

/**
 * What each common enemy sounds like before a blow, when it is hurt and as it falls
 * (docs/enemy-boss-overhaul/INIMIGOS_COMUNS.md §2). As with the bosses, the warning lies over the danger beep all enemies
 * share: the beep says "now", the voice says who. Short and quiet, because six of them may speak at once. Every sound of a
 * warning begins before the blow lands (`s`: the length of the warning). Synthesized; none of it approved by ear yet.
 */
export interface CreatureVoice {
  warn: Partial<Record<AttackKind, (v: Voices, s: number) => void>>;
  hurt(v: Voices): void;
  fall(v: Voices): void;
}

// ------------------------------------------------------------------ what they are made of
/** Green wood bent, its fibers giving way. */
const bend = (v: Voices, from: number, to: number, s: number, g: number, snaps = 0): void => {
  v.tone(from, s, { wave: 'sawtooth', gain: g, endFreq: to, filter: 620, attack: s * 0.4 });
  for (let i = 0; i < snaps; i++) v.hiss(0.025, { gain: g * 1.4, type: 'bandpass', freq: 900 + i * 260, q: 5, delay: (s * (i + 1)) / (snaps + 1) });
};
/** Air taken in: a hiss that rises and is cut. */
const inhale = (v: Voices, s: number, g: number, from: number, to: number): void => v.hiss(s, { gain: g, type: 'bandpass', freq: from, endFreq: to, q: 1.6, attack: s * 0.8 });
/** Dry bones knocking, `n` times, faster toward the end. */
const knock = (v: Voices, n: number, s: number, f: number, g: number): void => {
  for (let i = 0; i < n; i++) v.tone(f * (1 + ((i * 37) % 11) / 40), 0.05, { wave: 'triangle', gain: g, endFreq: f * 0.7, delay: s * (i / n) ** 0.75 });
};
/** Iron drawn on iron. */
const scrape = (v: Voices, s: number, g: number, from: number, to: number): void => v.hiss(s, { gain: g, type: 'bandpass', freq: from, endFreq: to, q: 7, attack: s * 0.3 });
/** Pages turned over quickly. */
const leaf = (v: Voices, n: number, s: number, g: number, f = 3400): void => { for (let i = 0; i < n; i++) v.hiss(0.045, { gain: g, type: 'bandpass', freq: f + ((i * 577) % 1500), q: 1.1, delay: (s * i) / n }); };
/** Glass ringing. */
const glass = (v: Voices, f: number, s: number, g: number, delay = 0, end = 1): void => v.tone(f, s, { gain: g, delay, endFreq: f * end, attack: 0.003 });
/** A throat: a rough tone sliding. */
const growl = (v: Voices, from: number, to: number, s: number, g: number): void => {
  v.tone(from, s, { wave: 'sawtooth', gain: g, endFreq: to, filter: 700, attack: s * 0.2 });
  v.tone(from * 0.51, s, { wave: 'square', gain: g * 0.5, endFreq: to * 0.52, filter: 380, attack: s * 0.2 });
};
/** Drops in a hollow place. */
const drops = (v: Voices, n: number, s: number, g: number, f: number): void => { for (let i = 0; i < n; i++) v.tone(f * (1 + ((i * 5) % 7) / 9), 0.07, { gain: g, endFreq: f * 2.1, delay: (s * i) / n, attack: 0.01 }); };

export const CREATURE_VOICES: Readonly<Record<string, CreatureVoice>> = {
  // ---------------------------------------------------------------- Forest: green wood, sap, dry leaves
  'enemy.thornling': {
    warn: { swipe: (v, s) => bend(v, 240, 410, s, 0.035, 3) },
    hurt: (v) => bend(v, 520, 300, 0.12, 0.05),
    fall: (v) => { bend(v, 380, 120, 0.3, 0.06, 2); v.hiss(0.2, { gain: 0.05, type: 'highpass', freq: 2400, delay: 0.1 }); },
  },
  'enemy.sporecaster': {
    warn: { volley: (v, s) => { inhale(v, s * 0.9, 0.09, 380, 1100); v.tone(150, s, { gain: 0.05, endFreq: 230, attack: s * 0.8 }); } },
    hurt: (v) => v.hiss(0.16, { gain: 0.09, type: 'bandpass', freq: 700, endFreq: 300, q: 2 }),
    fall: (v) => { v.hiss(0.6, { gain: 0.1, type: 'lowpass', freq: 1300, endFreq: 200 }); v.tone(210, 0.4, { gain: 0.06, endFreq: 70 }); },
  },
  'enemy.duskstalker': {
    warn: { lunge: (v, s) => { inhale(v, s * 0.95, 0.07, 2600, 700); v.tone(92, s, { gain: 0.06, endFreq: 70, attack: s * 0.5 }); } },
    hurt: (v) => v.hiss(0.14, { gain: 0.08, type: 'bandpass', freq: 3200, endFreq: 1500, q: 3 }),
    fall: (v) => { v.hiss(0.5, { gain: 0.08, type: 'bandpass', freq: 1800, endFreq: 260, q: 2 }); v.tone(180, 0.4, { gain: 0.05, endFreq: 48 }); },
  },
  'enemy.barkhide': {
    warn: { slam: (v, s) => { bend(v, 68, 116, s, 0.09, 5); v.hiss(s, { gain: 0.06, type: 'lowpass', freq: 200, endFreq: 420, attack: s * 0.7 }); } },
    hurt: (v) => { v.tone(130, 0.14, { wave: 'triangle', gain: 0.1, endFreq: 80 }); v.hiss(0.05, { gain: 0.08, type: 'bandpass', freq: 1100, q: 4 }); },
    fall: (v) => { bend(v, 104, 36, 0.9, 0.11, 6); v.tone(58, 0.5, { gain: 0.16, endFreq: 30, delay: 0.55 }); },
  },
  'enemy.shaman': {
    warn: {
      summon: (v, s) => { for (const [i, f] of [174, 207, 261].entries()) v.tone(f, s * (1 - i * 0.2), { wave: 'triangle', gain: 0.045, delay: s * i * 0.22, endFreq: f * 1.06, attack: 0.08 }); },
      volley: (v, s) => { v.tone(392, s, { wave: 'triangle', gain: 0.04, endFreq: 587, attack: s * 0.6 }); inhale(v, s * 0.8, 0.03, 900, 2400); },
    },
    hurt: (v) => v.tone(311, 0.18, { wave: 'triangle', gain: 0.07, endFreq: 233 }),
    fall: (v) => { for (const [i, f] of [261, 207, 155].entries()) v.tone(f, 0.3, { wave: 'triangle', gain: 0.06, endFreq: f * 0.8, delay: i * 0.12 }); },
  },
  'enemy.gloomwing': {
    warn: { dive: (v, s) => { for (let i = 0; i < 4; i++) v.hiss(0.06, { gain: 0.07, type: 'bandpass', freq: 520 + i * 60, q: 1.3, delay: (s * i) / 4.6 }); v.tone(880, s * 0.5, { gain: 0.03, endFreq: 1320, delay: s * 0.45 }); } },
    hurt: (v) => v.tone(1180, 0.1, { wave: 'triangle', gain: 0.06, endFreq: 760 }),
    fall: (v) => { v.tone(1240, 0.36, { wave: 'triangle', gain: 0.05, endFreq: 240 }); for (let i = 0; i < 3; i++) v.hiss(0.05, { gain: 0.06, freq: 600, q: 1.2, delay: 0.05 + i * 0.08 }); },
  },
  // A tick that runs away with itself.
  'enemy.bramblebomb': {
    warn: { explode: (v, s) => { let at = 0, gap = 0.16; while (at < s * 0.96) { v.tone(1150, 0.028, { wave: 'square', gain: 0.045, filter: 2600, delay: at }); at += gap; gap = Math.max(0.035, gap * 0.8); } v.hiss(s, { gain: 0.05, type: 'highpass', freq: 3000, endFreq: 5200, attack: s * 0.5 }); } },
    hurt: (v) => v.tone(760, 0.05, { wave: 'square', gain: 0.045, filter: 1800 }),
    fall: (v) => { v.hiss(0.24, { gain: 0.08, type: 'highpass', freq: 3600, endFreq: 1200 }); v.tone(620, 0.1, { wave: 'square', gain: 0.04, filter: 1500, endFreq: 200 }); },
  },
  'enemy.lantern_stag': {
    warn: {
      mend: (v, s) => { for (const [i, f] of [523, 659, 784].entries()) glass(v, f, 0.9, 0.035, s * i * 0.3); },
      swipe: (v, s) => { growl(v, 180, 250, s * 0.8, 0.035); knock(v, 2, s * 0.6, 420, 0.05); },
    },
    hurt: (v) => { v.tone(620, 0.2, { wave: 'triangle', gain: 0.055, endFreq: 440 }); },
    fall: (v) => { v.tone(700, 0.6, { wave: 'triangle', gain: 0.05, endFreq: 260 }); glass(v, 523, 0.9, 0.04, 0.2, 0.94); },
  },

  // ---------------------------------------------------------------- Catacombs: water, bone, small bells
  'enemy.lamplighter': {
    warn: { beamSweep: (v, s) => { drops(v, 4, s * 0.8, 0.045, 340); glass(v, 988, s, 0.03, 0, 1.02); } },
    hurt: (v) => { v.hiss(0.18, { gain: 0.09, type: 'lowpass', freq: 900, endFreq: 260 }); },
    fall: (v) => { v.hiss(0.7, { gain: 0.12, type: 'lowpass', freq: 1100, endFreq: 160 }); drops(v, 3, 0.5, 0.05, 250); glass(v, 988, 0.6, 0.03, 0.1, 0.7); },
  },
  // Small bells of bone: high and dry, nothing of Morvane's bronze.
  'enemy.carillon': {
    warn: { ringWave: (v, s) => { for (let i = 0; i < 4; i++) v.tone([1174, 1396, 1568, 1864][i], 0.22, { wave: 'triangle', gain: 0.05, delay: s * i * 0.21 }); knock(v, 3, s * 0.7, 300, 0.03); } },
    hurt: (v) => { v.tone(1318, 0.16, { wave: 'triangle', gain: 0.06 }); v.tone(1397, 0.16, { wave: 'triangle', gain: 0.05 }); },
    fall: (v) => { for (let i = 0; i < 6; i++) v.tone(1864 / (1 + i * 0.22), 0.2, { wave: 'triangle', gain: 0.05, delay: i * 0.07 }); knock(v, 5, 0.6, 240, 0.07); },
  },
  'enemy.crawler': {
    warn: { swipe: (v, s) => knock(v, 7, s * 0.95, 520, 0.05) },
    hurt: (v) => knock(v, 2, 0.1, 640, 0.07),
    fall: (v) => { knock(v, 4, 0.25, 460, 0.07); v.hiss(0.05, { gain: 0.1, type: 'bandpass', freq: 1400, q: 3, delay: 0.02 }); },
  },
  'enemy.crawler_half': {
    warn: { swipe: (v, s) => knock(v, 4, s * 0.9, 880, 0.04) },
    hurt: (v) => knock(v, 1, 0.05, 1040, 0.06),
    fall: (v) => knock(v, 5, 0.35, 780, 0.05),
  },
  // It laughs. It always laughs.
  'enemy.echo_thief': {
    warn: { lunge: (v, s) => { for (let i = 0; i < 4; i++) v.tone(640 - i * 48, 0.07, { wave: 'sawtooth', gain: 0.032, filter: 1500, endFreq: 520 - i * 40, delay: s * i * 0.19 }); } },
    hurt: (v) => v.tone(720, 0.12, { wave: 'sawtooth', gain: 0.045, filter: 1700, endFreq: 980 }),
    fall: (v) => { for (let i = 0; i < 3; i++) v.tone(560 - i * 130, 0.12, { wave: 'sawtooth', gain: 0.04, filter: 1300, endFreq: 380 - i * 90, delay: i * 0.13 }); for (let i = 0; i < 4; i++) glass(v, 1568 + i * 330, 0.16, 0.03, 0.18 + i * 0.06); },
  },

  // ---------------------------------------------------------------- Citadel: iron, cloth, hounds
  'enemy.standard_bearer': {
    warn: {
      swipe: (v, s) => { scrape(v, s * 0.9, 0.05, 700, 1700); v.hiss(0.1, { gain: 0.06, type: 'lowpass', freq: 800, delay: s * 0.35 }); },
      // The pole goes up, the cloth opens, and a short call before it goes into the stone.
      plant: (v, s) => { v.hiss(s * 0.8, { gain: 0.07, type: 'lowpass', freq: 420, endFreq: 980, attack: s * 0.5 }); v.tone(233, s * 0.4, { wave: 'sawtooth', gain: 0.035, filter: 1100, delay: s * 0.1 }); v.tone(311, s * 0.45, { wave: 'sawtooth', gain: 0.035, filter: 1200, delay: s * 0.45 }); },
    },
    hurt: (v) => { v.tone(233, 0.13, { wave: 'square', gain: 0.045, filter: 900, endFreq: 175 }); },
    fall: (v) => { v.hiss(0.7, { gain: 0.09, type: 'lowpass', freq: 700, endFreq: 180, attack: 0.1 }); v.tone(311, 0.7, { wave: 'triangle', gain: 0.05, endFreq: 296, delay: 0.3 }); },
  },
  'enemy.shieldbearer': {
    warn: {
      volley: (v, s) => { for (let i = 0; i < 5; i++) v.hiss(0.022, { gain: 0.07, type: 'bandpass', freq: 1700 + i * 170, q: 6, delay: s * i * 0.14 }); v.hiss(0.03, { gain: 0.1, type: 'bandpass', freq: 900, q: 3, delay: s * 0.8 }); },
      swipe: (v, s) => { scrape(v, s * 0.8, 0.07, 420, 640); v.tone(146, s * 0.7, { wave: 'square', gain: 0.03, filter: 500, endFreq: 196 }); },
    },
    hurt: (v) => { v.tone(392, 0.16, { wave: 'triangle', gain: 0.07, endFreq: 380 }); v.hiss(0.03, { gain: 0.09, type: 'highpass', freq: 2200 }); },
    fall: (v) => { v.tone(196, 0.6, { wave: 'triangle', gain: 0.1, endFreq: 185 }); v.tone(523, 0.4, { wave: 'triangle', gain: 0.04, delay: 0.03 }); v.hiss(0.2, { gain: 0.1, type: 'lowpass', freq: 700, delay: 0.25 }); },
  },
  'enemy.executioner': {
    warn: {
      charge: (v, s) => { v.tone(55, s, { wave: 'sawtooth', gain: 0.09, endFreq: 165, filter: 520, attack: s * 0.3 }); for (let i = 0; i < 8; i++) v.hiss(0.02, { gain: 0.06, type: 'bandpass', freq: 1300, q: 7, delay: s * 0.95 * (i / 8) ** 0.6 }); },
      swipe: (v, s) => { scrape(v, s, 0.09, 260, 900); v.tone(82, s, { wave: 'square', gain: 0.03, filter: 300, attack: s * 0.4 }); },
    },
    hurt: (v) => { v.tone(110, 0.16, { wave: 'square', gain: 0.06, filter: 600, endFreq: 82 }); v.hiss(0.04, { gain: 0.08, type: 'bandpass', freq: 1900, q: 5 }); },
    fall: (v) => { for (let i = 0; i < 6; i++) v.hiss(0.03, { gain: 0.09, type: 'bandpass', freq: 1400 - i * 140, q: 6, delay: i * i * 0.022 }); v.tone(73, 0.8, { wave: 'sawtooth', gain: 0.09, endFreq: 28, filter: 400, delay: 0.1 }); },
  },
  'enemy.gargoyle': {
    warn: { dive: (v, s) => { v.hiss(s * 0.7, { gain: 0.09, type: 'bandpass', freq: 240, endFreq: 520, q: 2 }); growl(v, 320, 520, s * 0.6, 0.03); } },
    hurt: (v) => { v.hiss(0.07, { gain: 0.1, type: 'bandpass', freq: 1600, q: 2 }); v.tone(210, 0.1, { wave: 'triangle', gain: 0.06, endFreq: 150 }); },
    fall: (v) => { for (let i = 0; i < 5; i++) v.hiss(0.06, { gain: 0.09, type: 'bandpass', freq: 1100 - i * 150, q: 2, delay: i * 0.07 }); growl(v, 480, 140, 0.4, 0.04); },
  },
  'enemy.blood_hound': {
    warn: { lunge: (v, s) => growl(v, 96, 150, s * 0.95, 0.075) },
    hurt: (v) => v.tone(540, 0.14, { wave: 'sawtooth', gain: 0.045, filter: 1400, endFreq: 330 }),
    fall: (v) => { v.tone(500, 0.42, { wave: 'sawtooth', gain: 0.045, filter: 1200, endFreq: 150 }); v.hiss(0.3, { gain: 0.08, type: 'lowpass', freq: 600, endFreq: 150, delay: 0.2 }); },
  },

  // ---------------------------------------------------------------- Ruins: paper, glass, ink
  'enemy.wandering_glyph': {
    warn: { volley: (v, s) => { for (const [i, f] of [440, 554, 622, 740].entries()) glass(v, f, 0.2, 0.035, s * i * 0.2); } },
    hurt: (v) => { glass(v, 740, 0.14, 0.05); glass(v, 784, 0.14, 0.04); },
    fall: (v) => { for (const [i, f] of [740, 622, 466, 311].entries()) glass(v, f, 0.3, 0.04, i * 0.08, 0.9); },
  },
  // One note for the crystal, one for each face the light will turn on.
  'enemy.prism_sentinel': {
    warn: { prism: (v, s) => { for (const [i, f] of [1046, 1318, 1568].entries()) { glass(v, f, 0.6, 0.04, s * i * 0.3); glass(v, f * 2.01, 0.3, 0.015, s * i * 0.3); } v.tone(65, s, { gain: 0.05, attack: s * 0.7 }); } },
    hurt: (v) => glass(v, 2093, 0.24, 0.05, 0, 0.98),
    fall: (v) => { for (let i = 0; i < 7; i++) glass(v, 2637 - i * 240, 0.22, 0.04, i * 0.05); v.tone(98, 0.4, { gain: 0.1, endFreq: 46, delay: 0.3 }); },
  },
  'enemy.bibliophage': {
    warn: {
      summon: (v, s) => { leaf(v, 8, s * 0.9, 0.06, 2400); growl(v, 74, 98, s, 0.05); },
      swipe: (v, s) => { v.hiss(s * 0.7, { gain: 0.06, type: 'bandpass', freq: 500, endFreq: 1300, q: 2 }); v.hiss(0.03, { gain: 0.12, type: 'lowpass', freq: 1200, delay: s * 0.85 }); },
    },
    hurt: (v) => { v.hiss(0.05, { gain: 0.11, type: 'lowpass', freq: 1300 }); leaf(v, 2, 0.1, 0.05); },
    fall: (v) => { v.tone(110, 0.2, { gain: 0.12, endFreq: 60 }); leaf(v, 10, 0.7, 0.06, 2800); },
  },
  'enemy.paper_bird': {
    warn: { dive: (v, s) => { leaf(v, 3, s * 0.5, 0.045, 4300); v.tone(1760, s * 0.4, { gain: 0.02, endFreq: 2349, delay: s * 0.5 }); } },
    hurt: (v) => leaf(v, 1, 0.05, 0.07, 4600),
    fall: (v) => leaf(v, 4, 0.3, 0.05, 3900),
  },
  // A nib on parchment; it never says a word.
  'enemy.scribe': {
    warn: {
      glyph: (v, s) => { for (let i = 0; i < 6; i++) v.hiss(0.07, { gain: 0.06, type: 'bandpass', freq: 3000 + (i % 2) * 1300, endFreq: 3900 - (i % 2) * 900, q: 4, delay: s * i * 0.155 }); },
      volley: (v, s) => { v.hiss(s * 0.8, { gain: 0.06, type: 'bandpass', freq: 2200, endFreq: 5200, q: 5 }); v.tone(1244, 0.05, { gain: 0.03, delay: s * 0.8 }); },
    },
    hurt: (v) => v.hiss(0.1, { gain: 0.08, type: 'bandpass', freq: 5000, endFreq: 2400, q: 4 }),
    fall: (v) => { v.hiss(0.5, { gain: 0.07, type: 'bandpass', freq: 4200, endFreq: 700, q: 3 }); drops(v, 3, 0.35, 0.05, 190); },
  },

  // ---------------------------------------------------------------- Void: things heard backwards
  'enemy.inverse_shard': {
    warn: { implode: (v, s) => { for (let i = 0; i < 6; i++) glass(v, 2349 - i * 210, 0.12, 0.012 + i * 0.006, s * (i / 6) ** 1.4); v.tone(49, s, { gain: 0.09, endFreq: 98, attack: s * 0.9 }); } },
    hurt: (v) => v.tone(1480, 0.2, { gain: 0.05, endFreq: 1760, attack: 0.15 }),
    fall: (v) => { for (let i = 0; i < 5; i++) glass(v, 880 + i * 290, 0.14, 0.02 + i * 0.008, i * 0.07); v.hiss(0.3, { gain: 0.06, type: 'highpass', freq: 2600, attack: 0.25 }); },
  },
  'enemy.light_devourer': {
    warn: {
      volley: (v, s) => { v.tone(62, s, { wave: 'sawtooth', gain: 0.07, endFreq: 104, filter: 340, attack: s * 0.6 }); drops(v, 4, s * 0.8, 0.04, 130); },
      swipe: (v, s) => { v.hiss(s, { gain: 0.09, type: 'lowpass', freq: 240, endFreq: 900, attack: s * 0.8 }); v.tone(78, s, { gain: 0.06, endFreq: 58 }); },
    },
    hurt: (v) => v.tone(96, 0.2, { wave: 'sawtooth', gain: 0.07, filter: 460, endFreq: 70 }),
    fall: (v) => { v.tone(104, 0.9, { wave: 'sawtooth', gain: 0.08, filter: 420, endFreq: 32 }); for (let i = 0; i < 4; i++) glass(v, 659 + i * 262, 0.4, 0.03, 0.3 + i * 0.09); },
  },
  // A thread pulled through cloth, and a voice on the far side of it.
  'enemy.unthreaded_weaver': {
    warn: { volley: (v, s) => { v.tone(294, s, { wave: 'sawtooth', gain: 0.028, endFreq: 466, filter: 1100, attack: s * 0.3 }); for (let i = 0; i < 3; i++) v.hiss(0.03, { gain: 0.06, type: 'highpass', freq: 4200, delay: s * (0.2 + i * 0.25) }); } },
    hurt: (v) => v.tone(466, 0.16, { wave: 'sawtooth', gain: 0.035, filter: 1400, endFreq: 349 }),
    fall: (v) => { for (let i = 0; i < 4; i++) v.tone(587 / (1 + i * 0.3), 0.18, { wave: 'sawtooth', gain: 0.032, filter: 1300, endFreq: 420 / (1 + i * 0.3), delay: i * 0.09 }); v.hiss(0.5, { gain: 0.05, type: 'highpass', freq: 3600, endFreq: 1200 }); },
  },
  'enemy.broken_hourglass': {
    warn: {
      bubble: (v, s) => { v.hiss(s, { gain: 0.07, type: 'highpass', freq: 5200, endFreq: 3000, attack: 0.1 }); for (let i = 0; i < 4; i++) v.tone(784, 0.03, { wave: 'square', gain: 0.03, filter: 1900, delay: s * i * (0.17 + i * 0.035) }); },
      slam: (v, s) => { v.tone(87, s, { wave: 'triangle', gain: 0.09, endFreq: 131, attack: s * 0.6 }); v.hiss(s, { gain: 0.05, type: 'highpass', freq: 3600, attack: s * 0.5 }); },
    },
    hurt: (v) => { glass(v, 587, 0.16, 0.06, 0, 0.96); v.hiss(0.12, { gain: 0.05, type: 'highpass', freq: 4400 }); },
    fall: (v) => { for (let i = 0; i < 5; i++) glass(v, 1568 - i * 230, 0.25, 0.045, i * 0.045); v.hiss(1.2, { gain: 0.09, type: 'highpass', freq: 4800, endFreq: 2200, delay: 0.15 }); },
  },
};
