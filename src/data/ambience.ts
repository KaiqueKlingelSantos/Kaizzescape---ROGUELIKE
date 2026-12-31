/**
 * What a place sounds like when nothing happens (docs/specs/SOUNDTRACK.md, rule 5): a bed that never stops and small
 * sounds from around the player, each world with its own. All of it is synthesized from noise and plain waves.
 */
export interface BedLayer {
  filter: 'lowpass' | 'bandpass' | 'highpass';
  freq: number;
  q: number;
  gain: number;
  /** The layer breathes: how many times a second, and how far its loudness and its pitch move (0–1). */
  drift: number;
  depth: number;
}

/** One voice of a small sound. Without `wave` it is filtered noise. */
export interface Grain {
  wave?: OscillatorType;
  freq: number;
  end?: number;
  seconds: number;
  gain: number;
  delay?: number;
  attack?: number;
  q?: number;
}

export interface AmbientCall {
  id: string;
  /** Seconds between two of them, at least and at most. */
  every: readonly [number, number];
  /** Played `times[0]` to `times[1]` times in a row, `gap` s apart. */
  times?: readonly [number, number];
  gap?: number;
  grains: readonly Grain[];
}

export interface Ambience { bed: readonly BedLayer[]; calls: readonly AmbientCall[] }

const wind = (freq: number, gain: number, drift = 0.07): BedLayer => ({ filter: 'bandpass', freq, q: 0.7, gain, drift, depth: 0.6 });
const hum = (freq: number, gain: number): BedLayer => ({ filter: 'lowpass', freq, q: 0.6, gain, drift: 0.05, depth: 0.25 });
const bell = (freq: number, gain: number, seconds: number): Grain[] => [
  { wave: 'sine', freq, seconds, gain }, { wave: 'sine', freq: freq * 2.76, seconds: seconds * 0.5, gain: gain * 0.4 }, { wave: 'sine', freq: freq * 0.5, seconds: seconds * 1.1, gain: gain * 0.5 },
];

export const AMBIENCE: Readonly<Record<string, Ambience>> = {
  // A fire, and the wind that does not get in.
  'biome.hearth': {
    bed: [hum(210, 0.16), { filter: 'bandpass', freq: 520, q: 0.5, gain: 0.05, drift: 0.31, depth: 0.5 }, wind(340, 0.03)],
    calls: [
      { id: 'crackle', every: [0.35, 1.7], times: [1, 5], gap: 0.05, grains: [{ freq: 2600, end: 1500, seconds: 0.028, gain: 0.16, q: 1.6 }] },
      { id: 'log', every: [7, 16], grains: [{ freq: 420, end: 160, seconds: 0.16, gain: 0.16, q: 0.8 }, { wave: 'triangle', freq: 92, end: 52, seconds: 0.2, gain: 0.09, delay: 0.02 }] },
      { id: 'thread', every: [11, 24], grains: [{ wave: 'triangle', freq: 587, seconds: 1.4, gain: 0.016 }, { wave: 'sine', freq: 880, seconds: 1.8, gain: 0.012, delay: 0.16 }] },
    ],
  },
  // Leaves, lamps on their hooks, and something that calls and is not answered.
  'biome.forgotten_forest': {
    bed: [wind(620, 0.075), { filter: 'highpass', freq: 3600, q: 0.4, gain: 0.014, drift: 0.13, depth: 0.7 }, hum(150, 0.07)],
    calls: [
      { id: 'lamp', every: [6, 14], grains: bell(1240, 0.018, 1.6) },
      { id: 'creak', every: [8, 19], times: [1, 2], gap: 0.5, grains: [{ wave: 'sawtooth', freq: 96, end: 128, seconds: 0.42, gain: 0.018, attack: 0.12 }] },
      { id: 'call', every: [12, 26], grains: [{ wave: 'sine', freq: 780, end: 640, seconds: 0.5, gain: 0.022, attack: 0.08 }, { wave: 'sine', freq: 640, end: 600, seconds: 0.9, gain: 0.016, attack: 0.1, delay: 0.62 }] },
    ],
  },
  // Water that came up from below, and a bell that has never stopped.
  'biome.abyssal_catacombs': {
    bed: [hum(120, 0.2), wind(260, 0.045, 0.04)],
    calls: [
      { id: 'drop', every: [1.6, 5.5], grains: [{ wave: 'sine', freq: 860, end: 1500, seconds: 0.07, gain: 0.05 }, { wave: 'sine', freq: 860, end: 1480, seconds: 0.07, gain: 0.018, delay: 0.21 }, { wave: 'sine', freq: 860, end: 1460, seconds: 0.07, gain: 0.007, delay: 0.42 }] },
      { id: 'bell', every: [15, 32], grains: bell(196, 0.03, 5) },
      { id: 'bone', every: [9, 21], times: [1, 3], gap: 0.13, grains: [{ freq: 1500, end: 900, seconds: 0.035, gain: 0.07, q: 3 }] },
    ],
  },
  // Banners, embers, and a watch that still changes.
  'biome.crimson_citadel': {
    bed: [wind(440, 0.085, 0.11), hum(180, 0.09)],
    calls: [
      { id: 'banner', every: [4, 11], times: [1, 3], gap: 0.17, grains: [{ freq: 320, end: 820, seconds: 0.13, gain: 0.07, q: 0.7, attack: 0.03 }] },
      { id: 'chain', every: [9, 20], times: [2, 4], gap: 0.09, grains: [{ wave: 'triangle', freq: 1900, end: 1500, seconds: 0.07, gain: 0.014 }, { freq: 4200, seconds: 0.03, gain: 0.02, q: 2 }] },
      { id: 'horn', every: [22, 44], grains: [{ wave: 'sawtooth', freq: 110, end: 108, seconds: 1.9, gain: 0.01, attack: 0.4 }, { wave: 'triangle', freq: 220, end: 216, seconds: 1.9, gain: 0.014, attack: 0.4 }] },
    ],
  },
  // Machines that still run, pages that still turn.
  'biome.arcane_ruins': {
    bed: [hum(240, 0.08), { filter: 'bandpass', freq: 1850, q: 6, gain: 0.012, drift: 0.09, depth: 0.7 }],
    calls: [
      { id: 'clock', every: [2.4, 6], times: [3, 7], gap: 0.34, grains: [{ wave: 'triangle', freq: 1650, end: 1300, seconds: 0.028, gain: 0.02 }] },
      { id: 'page', every: [6, 15], grains: [{ freq: 1100, end: 4200, seconds: 0.26, gain: 0.045, q: 0.7, attack: 0.08 }] },
      { id: 'glass', every: [9, 20], grains: [{ wave: 'sine', freq: 1318, seconds: 1.8, gain: 0.014, attack: 0.03 }, { wave: 'sine', freq: 1976, seconds: 1.4, gain: 0.008, attack: 0.05, delay: 0.09 }] },
    ],
  },
  // Almost nothing, and then something very far away.
  'biome.void_dimension': {
    bed: [hum(85, 0.26), { filter: 'bandpass', freq: 1150, q: 9, gain: 0.018, drift: 0.05, depth: 0.85 }],
    calls: [
      { id: 'groan', every: [10, 22], grains: [{ wave: 'sine', freq: 62, end: 41, seconds: 3.4, gain: 0.09, attack: 1.2 }] },
      { id: 'falling', every: [8, 18], grains: [{ wave: 'sine', freq: 1500, end: 240, seconds: 2.2, gain: 0.012, attack: 0.3 }] },
      { id: 'piano', every: [16, 34], grains: [{ wave: 'triangle', freq: 311, seconds: 2.6, gain: 0.02 }, { wave: 'sine', freq: 622, seconds: 1.2, gain: 0.008 }] },
    ],
  },
  // Looms that were never told the cloth is finished.
  'biome.prison_heart': {
    bed: [hum(130, 0.17), { filter: 'bandpass', freq: 640, q: 1.4, gain: 0.04, drift: 0.82, depth: 0.7 }],
    calls: [
      { id: 'shuttle', every: [3, 8], times: [2, 2], gap: 0.42, grains: [{ freq: 900, end: 520, seconds: 0.06, gain: 0.08, q: 1.6 }, { wave: 'triangle', freq: 170, end: 110, seconds: 0.09, gain: 0.05 }] },
      { id: 'strain', every: [9, 20], grains: [{ wave: 'sawtooth', freq: 207, end: 233, seconds: 1.3, gain: 0.007, attack: 0.5 }] },
      { id: 'breath', every: [14, 30], grains: [{ freq: 380, end: 620, seconds: 1.9, gain: 0.04, q: 1.2, attack: 0.9 }] },
    ],
  },
};
