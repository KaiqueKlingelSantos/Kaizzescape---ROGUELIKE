/**
 * The soundtrack as data (docs/specs/SOUNDTRACK.md). Everything is written as scale degrees, so a theme can be moved to
 * any key: 0 is the tonic, 7 the octave above, −1 the note below. All melodies are original to this game.
 *
 * Notation. A line is a list of bars split by `|`. In a bar, `degree:length` plays, `-:length` rests; lengths are in
 * steps (sixteenths; a bar has `steps` of them). A figure is one character per step: `.` rests, `0`–`8` picks a note of
 * the chord from the bottom up (3 = its root an octave higher). A drum line is `x` (strong), `o` (soft) or `.`.
 */
export type InstrumentId =
  | 'lute' | 'harp' | 'dulcimer' | 'harpsichord' | 'piano' | 'glass' | 'bell'
  | 'flute' | 'voices' | 'strings' | 'organ' | 'horn' | 'bass'
  | 'frame' | 'deep' | 'heart' | 'snare' | 'tick' | 'shaker' | 'anvil';

export type ModeId = 'mixolydian' | 'dorian' | 'phrygian' | 'harmonicMinor' | 'lydian' | 'locrian' | 'aeolian';

export const MODES: Record<ModeId, readonly number[]> = {
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  locrian: [0, 1, 3, 5, 6, 8, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
};

export interface Passage {
  /** One chord per bar, as the degree it stands on. */
  chords: readonly number[];
  melody: string;
}

export interface DrumLine { voice: InstrumentId; line: string; gain: number }

export interface Theme {
  steps: number;
  mode: ModeId;
  /** Speed of the grid against the biome's tempo (a slow world counts in halves). */
  pace: number;
  /** Voices of the calm layers. `lead` takes turns: each return of a melody goes to the next one. */
  pad: InstrumentId;
  padVoicing: 'triad' | 'open' | 'seventh';
  pluck: InstrumentId;
  lead: readonly InstrumentId[];
  /** Octaves added to the melody (0: from the tonic at the biome's root + 12). */
  leadOctave: number;
  passages: Record<string, Passage>;
  /** The order of the passages; `_` before a name leaves its melody out, a breath between two tellings. */
  form: readonly string[];
  figures: readonly string[];
  fight: { bass: string; figure: string; voice: InstrumentId; drums: readonly DrumLine[] };
  boss: { pace: number; passage: Passage; lead: InstrumentId; bass: string; figure: string; voice: InstrumentId; drums: readonly DrumLine[] };
  /** Evens the worlds out against each other (measured with `npm run listen`). */
  level: number;
  /** Room around the instruments: seconds of tail, and how much of it is heard. */
  hall: { seconds: number; wet: number };
}

/** The Thread: up a step, a leap, and winding back down to where it began. Degrees only; each world sets its lengths. */
export const THREAD: readonly number[] = [0, 1, 4, 3, 1, 0];

const HEARTH: Theme = {
  steps: 12, mode: 'mixolydian', pace: 1.05, pad: 'strings', padVoicing: 'open', pluck: 'harp', lead: ['dulcimer', 'flute', 'harp'], leadOctave: 0,
  passages: {
    a: { chords: [0, 0, 3, 0, 6, 3, 0, 0], melody: '0:4 1:4 4:4 | 4:8 3:4 | 3:4 5:4 3:4 | 1:4 0:8 | 1:4 3:4 1:4 | 0:4 -2:8 | 0:4 1:4 2:4 | 0:12' },
    b: { chords: [5, 5, 3, 0, 5, 1, 4, 4], melody: '7:8 5:4 | 4:8 5:4 | 5:4 3:4 0:4 | 2:8 -:4 | 7:4 9:4 7:4 | 5:8 3:4 | 4:4 6:4 5:4 | 4:8 -:4' },
    c: { chords: [3, 6, 0, 0, 3, 6, 4, 0], melody: '5:12 | 3:8 1:4 | 2:4 4:8 | -:12 | 5:8 7:4 | 8:4 6:8 | 4:4 3:4 1:4 | 0:12' },
  },
  form: ['a', '_a', 'b', 'a', '_c', 'c', 'b', '_a'],
  figures: ['0...2...4...', '0...3.2.4...', '0.2.4...3...', '0.....4.2...'],
  fight: { bass: '0.....0.....', figure: '0.2.3.4.3.2.', voice: 'harp', drums: [{ voice: 'frame', line: 'x.....o.o...', gain: 0.5 }] },
  boss: {
    pace: 1.1, lead: 'strings', voice: 'dulcimer', bass: '0.....2.....', figure: '0.2.3.4.3.2.',
    passage: { chords: [0, 6, 3, 0, 5, 6, 4, 4], melody: '0:4 1:4 4:4 | 3:12 | 5:8 3:4 | 4:12 | 7:8 5:4 | 6:12 | 4:8 1:4 | 1:12' },
    drums: [{ voice: 'frame', line: 'x.....o.o...', gain: 0.6 }],
  },
  level: 1, hall: { seconds: 1.6, wet: 0.22 },
};

const FOREST: Theme = {
  steps: 16, mode: 'dorian', pace: 0.92, pad: 'strings', padVoicing: 'triad', pluck: 'lute', lead: ['flute', 'dulcimer', 'flute'], leadOctave: 0,
  passages: {
    a: { chords: [0, 0, 3, 0, 6, 3, 4, 0], melody: '0:4 1:2 4:10 | 3:4 4:2 1:2 0:8 | -2:4 0:4 3:8 | 2:6 1:2 0:8 | 1:4 3:2 6:10 | 5:6 3:2 5:8 | 4:4 3:4 1:8 | 0:12 -:4' },
    b: { chords: [2, 6, 3, 0, 2, 6, 4, 4], melody: '4:6 6:2 8:8 | 8:4 6:4 5:8 | 7:6 5:2 3:8 | 4:12 -:4 | 6:4 8:4 9:8 | 8:6 6:2 5:8 | 4:4 6:4 8:8 | 4:12 -:4' },
    c: { chords: [5, 0, 3, 4, 5, 0, 6, 0], melody: '-:8 7:8 | 4:8 2:8 | 5:12 3:4 | 4:16 | -:8 9:8 | 7:6 4:10 | 6:8 1:8 | 0:12 -:4' },
  },
  form: ['_a', 'a', 'b', '_c', 'a', 'c', '_b', 'b'],
  figures: ['0..2..4...3.2...', '0..3..2.4...2...', '0.2...4.3..2....', '0...4.2...3.4...', '0..2..3.....4.2.'],
  fight: {
    bass: '0...0..0..0.2...', figure: '0.3.2.3.0.3.4.3.', voice: 'lute',
    drums: [{ voice: 'frame', line: 'x..o..x.o.x...o.', gain: 0.75 }, { voice: 'shaker', line: '..o...o...o...o.', gain: 0.4 }],
  },
  boss: {
    pace: 1.18, lead: 'horn', voice: 'lute', bass: '0.0.0.0.0.0.2.1.', figure: '0.3.4.3.0.3.5.3.',
    passage: { chords: [0, 0, 6, 3, 0, 2, 6, 4], melody: '0:4 1:2 4:10 | 4:4 3:2 1:10 | 1:6 3:2 6:8 | 5:16 | 7:4 8:2 11:10 | 9:4 8:4 6:8 | 8:6 6:2 5:4 3:4 | 4:16' },
    drums: [{ voice: 'deep', line: 'x.....x...x.....', gain: 0.8 }, { voice: 'frame', line: 'o.oxo.oxo.oxo.xx', gain: 0.6 }, { voice: 'shaker', line: 'o.o.o.o.o.o.o.o.', gain: 0.35 }],
  },
  level: 0.96, hall: { seconds: 1.9, wet: 0.24 },
};

const CATACOMBS: Theme = {
  steps: 16, mode: 'phrygian', pace: 0.72, pad: 'voices', padVoicing: 'open', pluck: 'bell', lead: ['voices', 'organ', 'bell'], leadOctave: 0,
  passages: {
    a: { chords: [0, 0, 1, 0, 5, 1, 0, 0], melody: '0:8 1:8 | 4:16 | 3:8 1:8 | 0:16 | -:8 2:8 | 3:8 1:8 | 0:16 | -:16' },
    b: { chords: [3, 0, 1, 1, 3, 0, 6, 0], melody: '5:12 3:4 | 4:16 | 5:8 3:8 | 1:16 | 7:12 5:4 | 4:8 2:8 | 1:8 -1:8 | 0:16' },
    c: { chords: [0, 1, 0, 1, 5, 6, 1, 0], melody: '7:16 | 8:12 5:4 | 7:16 | 5:16 | 4:8 2:8 | 3:8 1:8 | 1:16 | 0:16' },
  },
  form: ['_a', 'a', '_b', 'b', '_c', 'a', 'c', '_a'],
  figures: ['0...............', '........4.......', '0.......3.......', '............2...', '....4...........'],
  fight: {
    bass: '0.....0.0.......', figure: '0..3..0..3..0.1.', voice: 'organ',
    drums: [{ voice: 'heart', line: 'x.o.....x.o.....', gain: 0.9 }, { voice: 'tick', line: '....o.......o.o.', gain: 0.4 }, { voice: 'frame', line: '......x.......xo', gain: 0.5 }],
  },
  boss: {
    pace: 1.45, lead: 'organ', voice: 'voices', bass: '0..0..0.0..0..1.', figure: '0.......3.......',
    passage: { chords: [0, 1, 0, 6, 3, 1, 5, 0], melody: '0:4 1:4 4:8 | 3:8 1:8 | 4:4 5:4 7:8 | 6:8 3:8 | 5:4 7:4 8:4 7:4 | 5:8 3:8 | 7:4 5:4 4:8 | 0:16' },
    drums: [{ voice: 'deep', line: 'x.......x..x....', gain: 0.85 }, { voice: 'anvil', line: '....o.......o...', gain: 0.35 }, { voice: 'heart', line: 'x.o...x.o...x.o.', gain: 0.8 }],
  },
  level: 1.2, hall: { seconds: 3.6, wet: 0.42 },
};

const CITADEL: Theme = {
  steps: 16, mode: 'harmonicMinor', pace: 0.9, pad: 'strings', padVoicing: 'triad', pluck: 'harpsichord', lead: ['harpsichord', 'strings', 'horn'], leadOctave: 0,
  passages: {
    a: { chords: [0, 4, 0, 5, 3, 0, 4, 0], melody: '0:3 1:1 4:4 4:8 | 3:3 1:1 -1:4 1:8 | 0:3 2:1 4:4 7:8 | 7:4 5:4 2:8 | 3:3 5:1 7:4 5:8 | 4:4 2:4 0:8 | 1:3 3:1 6:4 4:8 | 0:12 -:4' },
    b: { chords: [5, 2, 3, 0, 5, 2, 4, 4], melody: '7:4 9:4 7:8 | 6:4 4:4 2:8 | 3:4 5:4 7:4 5:4 | 4:12 -:4 | 9:4 7:4 5:8 | 4:4 6:4 9:8 | 8:6 6:2 4:8 | 6:4 4:4 1:8' },
    c: { chords: [0, 0, 3, 3, 4, 4, 0, 0], melody: '-:4 4:4 2:4 0:4 | -:4 4:4 7:8 | -:4 7:4 5:4 3:4 | -:4 5:4 3:8 | -:4 8:4 6:4 4:4 | -:4 3:4 1:8 | 0:4 2:4 4:8 | 0:12 -:4' },
  },
  form: ['a', '_b', 'c', 'b', '_a', 'a', '_c', 'b'],
  figures: ['0...2.3.4...2...', '0.2.3...2.4.....', '0...3...2.3.4.3.', '0.3.4.3.2.......'],
  fight: {
    bass: '0...0.0.2...0.0.', figure: '0.234.3.0.234.3.', voice: 'harpsichord',
    drums: [{ voice: 'snare', line: 'x..xo.x.x..xo.oo', gain: 0.55 }, { voice: 'deep', line: 'x.......x.......', gain: 0.7 }],
  },
  boss: {
    pace: 1.08, lead: 'horn', voice: 'strings', bass: '0.0.2.0.0.0.2.4.', figure: '0.0.3.0.0.0.4.3.',
    passage: { chords: [0, 5, 3, 4, 0, 5, 4, 0], melody: '0:3 1:1 4:4 7:8 | 7:3 9:1 7:4 5:8 | 5:3 7:1 5:4 3:8 | 4:3 6:1 8:4 6:8 | 7:3 8:1 11:4 9:8 | 9:4 7:4 5:8 | 8:4 6:4 4:4 1:4 | 0:16' },
    drums: [{ voice: 'snare', line: 'x.oxx.o.x.oxxooo', gain: 0.6 }, { voice: 'deep', line: 'x...x...x...x.x.', gain: 0.8 }, { voice: 'anvil', line: '........x.......', gain: 0.3 }],
  },
  level: 0.98, hall: { seconds: 2.4, wet: 0.28 },
};

const RUINS: Theme = {
  steps: 14, mode: 'lydian', pace: 0.95, pad: 'organ', padVoicing: 'seventh', pluck: 'glass', lead: ['glass', 'flute', 'harp'], leadOctave: 0,
  passages: {
    a: { chords: [0, 0, 1, 1, 0, 4, 1, 0], melody: '0:4 1:4 4:6 | 6:8 4:6 | 3:4 5:4 3:6 | 1:8 -:6 | 4:4 7:4 6:6 | 4:8 1:6 | 3:4 1:4 5:6 | 4:14' },
    b: { chords: [5, 1, 4, 0, 5, 1, 6, 6], melody: '7:8 5:6 | 8:8 5:6 | 6:4 4:4 8:6 | 9:14 | 9:4 7:4 5:6 | 3:8 5:6 | 6:4 8:4 6:6 | 3:14' },
    c: { chords: [0, 2, 1, 3, 0, 2, 4, 0], melody: '-:4 2:4 4:6 | -:4 4:4 6:6 | -:4 5:4 8:6 | -:4 7:4 3:6 | -:4 9:4 7:6 | 6:8 4:6 | 4:4 3:4 1:6 | 0:14' },
  },
  form: ['a', '_c', 'b', 'c', '_a', 'b', 'a', '_b'],
  figures: ['0.2.4.3.4.2.3.', '0...3.4...2.4.', '4.3.2...0.2.3.', '0.3...4.2...3.'],
  fight: {
    bass: '0...0...0..2..', figure: '0.3.4.2.3.5.3.', voice: 'glass',
    drums: [{ voice: 'tick', line: 'x.o.x.o.x.oo.o', gain: 0.55 }, { voice: 'frame', line: 'x...x...x.....', gain: 0.65 }],
  },
  boss: {
    pace: 1.16, lead: 'strings', voice: 'glass', bass: '0.0.2.0.0.2.4.', figure: '0.4.3.5.4.3.2.',
    passage: { chords: [0, 1, 6, 0, 2, 1, 4, 1], melody: '0:4 1:4 4:6 | 5:8 3:6 | 6:4 8:4 10:6 | 9:14 | 11:4 9:4 6:6 | 8:8 5:6 | 8:4 6:4 4:6 | 5:8 3:6' },
    drums: [{ voice: 'deep', line: 'x.......x.....', gain: 0.75 }, { voice: 'tick', line: 'x.o.x.o.x.oxoo', gain: 0.55 }, { voice: 'snare', line: '....o.......oo', gain: 0.4 }],
  },
  level: 0.82, hall: { seconds: 2.8, wet: 0.34 },
};

const VOID: Theme = {
  steps: 20, mode: 'locrian', pace: 0.92, pad: 'strings', padVoicing: 'open', pluck: 'piano', lead: ['piano', 'voices', 'glass'], leadOctave: 0,
  passages: {
    a: { chords: [0, 0, 5, 5, 1, 1, 0, 0], melody: '0:8 1:4 5:8 | -:20 | 7:12 5:8 | 2:20 | 3:8 1:4 5:8 | -:20 | 2:12 0:8 | -:20' },
    b: { chords: [5, 2, 1, 6, 5, 2, 3, 0], melody: '7:8 9:12 | 6:12 4:8 | 5:8 3:12 | 1:20 | 9:8 7:12 | -:8 6:12 | 5:8 3:4 0:8 | 2:20' },
    c: { chords: [0, 1, 0, 1, 3, 1, 5, 0], melody: '-:20 | 8:20 | -:12 7:8 | 5:20 | -:20 | 3:8 5:12 | 2:20 | 0:20' },
  },
  form: ['_c', 'a', '_b', 'c', 'b', '_a', 'a', 'c'],
  figures: ['0...........4.......', '....3...............', '0.......2.......3...', '................4...', '0...................'],
  fight: {
    bass: '0.....0.....0.......', figure: '0...3...4...3...2...', voice: 'piano',
    drums: [{ voice: 'heart', line: 'x.o.........x.o.....', gain: 0.9 }, { voice: 'tick', line: '......o.........o...', gain: 0.4 }, { voice: 'deep', line: '............x.......', gain: 0.5 }],
  },
  boss: {
    pace: 1.42, lead: 'voices', voice: 'piano', bass: '0...0...0...0...1...', figure: '0.3.4.3.0.3.5.3.4.3.',
    passage: { chords: [0, 1, 5, 2, 0, 1, 3, 0], melody: '0:4 1:4 7:12 | 8:8 5:12 | 7:4 5:4 9:12 | 6:20 | 7:4 9:4 11:12 | 10:8 8:12 | 7:4 5:4 3:12 | 0:20' },
    drums: [{ voice: 'deep', line: 'x.......x...x.......', gain: 0.8 }, { voice: 'heart', line: 'x.o...x.o...x.o...x.', gain: 0.8 }, { voice: 'anvil', line: '................o...', gain: 0.3 }],
  },
  level: 1.05, hall: { seconds: 4.2, wet: 0.5 },
};

const PRISON: Theme = {
  steps: 12, mode: 'aeolian', pace: 0.86, pad: 'voices', padVoicing: 'triad', pluck: 'harp', lead: ['strings', 'horn', 'voices'], leadOctave: 0,
  passages: {
    a: { chords: [0, 5, 3, 0, 5, 6, 4, 4], melody: '0:6 1:6 | 4:12 | 3:6 1:6 | 0:12 | 2:6 4:6 | 6:6 3:6 | 4:6 1:6 | 1:12' },
    b: { chords: [5, 6, 0, 3, 5, 6, 0, 0], melody: '7:6 5:6 | 6:6 8:6 | 9:6 7:6 | 5:12 | 9:4 7:4 5:4 | 8:6 6:6 | 7:6 4:6 | 0:12' },
    c: { chords: [0, 2, 5, 3, 0, 2, 6, 0], melody: '4:6 2:6 | 6:6 4:6 | 7:6 5:6 | 3:12 | 7:6 9:6 | 11:6 9:6 | 8:6 6:6 | 7:12' },
  },
  form: ['a', '_b', 'b', 'c', '_a', 'a', 'c', 'b'],
  figures: ['0.2.4.3.4.2.', '0.3.4.2.3.4.', '0...4.2.3...', '0.2.3.4.....'],
  fight: {
    bass: '0..0..0..0..', figure: '0.3.4.0.3.5.', voice: 'strings',
    drums: [{ voice: 'deep', line: 'x.....x..x..', gain: 0.75 }, { voice: 'snare', line: '...o.o...o.o', gain: 0.4 }],
  },
  boss: {
    pace: 1.2, lead: 'horn', voice: 'strings', bass: '0.0.0.2.0.4.', figure: '0.3.4.5.4.3.',
    passage: { chords: [0, 5, 6, 0, 3, 5, 4, 4], melody: '0:4 1:2 4:6 | 7:6 5:6 | 8:4 6:2 3:6 | 7:12 | 10:4 8:2 7:6 | 9:6 7:6 | 8:4 6:4 4:4 | 6:6 4:6' },
    drums: [{ voice: 'deep', line: 'x..x..x..x.x', gain: 0.85 }, { voice: 'snare', line: 'o.oo.oo.ooxx', gain: 0.45 }, { voice: 'anvil', line: 'o...........', gain: 0.35 }],
  },
  level: 0.9, hall: { seconds: 3.2, wet: 0.38 },
};

export const THEMES: Readonly<Record<string, Theme>> = {
  'biome.hearth': HEARTH,
  'biome.forgotten_forest': FOREST,
  'biome.abyssal_catacombs': CATACOMBS,
  'biome.crimson_citadel': CITADEL,
  'biome.arcane_ruins': RUINS,
  'biome.void_dimension': VOID,
  'biome.prison_heart': PRISON,
};

/** How loud each layer is in each state. */
export type LayerId = 'pad' | 'pluck' | 'lead' | 'bass' | 'figure' | 'drums';
export const MUSIC_LEVELS = {
  silent: { pad: 0, pluck: 0, lead: 0, bass: 0, figure: 0, drums: 0 },
  menu: { pad: 0.8, pluck: 0.8, lead: 0.9, bass: 0, figure: 0, drums: 0 },
  explore: { pad: 0.75, pluck: 0.8, lead: 0.75, bass: 0, figure: 0, drums: 0 },
  combat: { pad: 0.5, pluck: 0.24, lead: 0.34, bass: 0.72, figure: 0.52, drums: 0.64 },
  boss: { pad: 0.4, pluck: 0, lead: 0.6, bass: 0.64, figure: 0.46, drums: 0.6 },
  victory: { pad: 0.9, pluck: 0.9, lead: 1, bass: 0.3, figure: 0, drums: 0 },
  defeat: { pad: 0.7, pluck: 0.15, lead: 0, bass: 0, figure: 0, drums: 0 },
  codex: { pad: 0.7, pluck: 0.4, lead: 0, bass: 0, figure: 0, drums: 0 },
} as const satisfies Record<string, Record<LayerId, number>>;

/** A boss's section opens up as the fight goes on: phases 1, 2 and 3, against the levels above. */
export const BOSS_PHASE_LEVELS: ReadonlyArray<Partial<Record<LayerId, number>>> = [{ figure: 0.55, drums: 0.75 }, { figure: 0.8, drums: 0.9 }, {}];
