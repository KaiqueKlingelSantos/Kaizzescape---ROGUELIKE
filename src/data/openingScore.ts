import { OPENING } from './opening';
import type { InstrumentId } from './music';

/**
 * The music of the opening (docs/opening/PROPOSTA.md), note by note: seconds from the start of its beat, instrument, pitch,
 * length, loudness. The Thread (0 1 4 4 3) is sewn letter by letter in the title, sung by the flute over the Forest, broken
 * by the horn in the Citadel, and missing where the king is. Everything stands on D, where the menu's music begins.
 */
export type ScoreNote = readonly [at: number, voice: InstrumentId, midi: number, length: number, loud: number];

const { firstLetter: L0, letterEvery: LE } = OPENING.title;
/** One stitch per letter, up the scale of the Hearth. */
const STITCHES = [50, 57, 62, 64, 66, 69, 74, 76, 78, 81, 86];
const SEWN = L0 + LE * STITCHES.length;

/** Weighs a whole beat, so that the fight stands out from the walk without making anyone reach for the volume. */
const weigh = (k: number, notes: ScoreNote[]): ScoreNote[] => notes.map(([at, v, m, len, g]) => [at, v, m, len, g * k]);

const every = (from: number, step: number, count: number, note: (i: number) => Array<readonly [InstrumentId, number, number, number]>): ScoreNote[] =>
  Array.from({ length: count }, (_, i) => note(i).map(([v, m, len, g]): ScoreNote => [from + i * step, v, m, len, g])).flat();

export const OPENING_SCORE: Readonly<Record<string, readonly ScoreNote[]>> = {
  title: [
    [0.05, 'strings', 38, SEWN + 1.6, 0.16],
    ...STITCHES.map((m, i): ScoreNote => [L0 + i * LE, 'harp', m, 1.4, 0.3 + i * 0.035]),
    [SEWN, 'deep', 38, 0.9, 0.85], [SEWN, 'bell', 50, 3.6, 0.42],
    [SEWN, 'strings', 50, 2.2, 0.34], [SEWN, 'strings', 57, 2.2, 0.3], [SEWN, 'strings', 62, 2.2, 0.26],
    [SEWN + 0.02, 'dulcimer', 74, 0.6, 0.5], [SEWN + 0.36, 'dulcimer', 76, 0.6, 0.46], [SEWN + 0.7, 'dulcimer', 81, 1.4, 0.55], [SEWN + 1.2, 'dulcimer', 79, 1.6, 0.42],
  ],
  place: weigh(1.7, [
    [0, 'strings', 50, 4.2, 0.24], [0, 'strings', 57, 4.2, 0.2],
    ...every(0, 0.32, 13, (i) => [['harp', [50, 57, 62, 65, 69, 65, 62, 57][i % 8], 1.2, 0.22]]),
    [0.32, 'flute', 74, 0.6, 0.3], [0.96, 'flute', 76, 0.3, 0.28], [1.28, 'flute', 81, 1.2, 0.36], [2.56, 'flute', 79, 0.6, 0.3], [3.2, 'flute', 76, 1, 0.26],
    ...every(0, 1.28, 4, () => [['frame', 45, 0.5, 0.3]]),
  ]),
  conflict: weigh(0.62, [
    ...every(0, 0.42, 10, (i) => [['deep', 38, 0.8, i % 4 === 0 ? 0.8 : 0.5], ['bass', [38, 38, 39, 38, 38, 41, 39, 38, 36, 38][i], 0.4, 0.5]]),
    ...every(0.21, 0.42, 9, () => [['snare', 50, 0.2, 0.24]]),
    ...every(0, 0.21, 19, (i) => [['strings', [62, 65, 69, 65, 63, 65, 68, 65][i % 8], 0.2, 0.2]]),
    [0.42, 'horn', 62, 0.4, 0.34], [0.84, 'horn', 63, 0.4, 0.34], [1.26, 'horn', 69, 1.1, 0.42], [2.52, 'horn', 68, 0.7, 0.36], [3.36, 'horn', 62, 0.8, 0.32],
  ]),
  threat: [
    [0, 'bell', 38, 4, 0.55], [0, 'deep', 33, 0.9, 0.9],
    [0, 'voices', 50, 4.6, 0.26], [0.7, 'voices', 51, 3.9, 0.2], [1.4, 'voices', 57, 3.2, 0.2], [2.4, 'voices', 63, 2.2, 0.16],
    ...every(0.9, 0.9, 4, () => [['heart', 40, 0.4, 0.6]]), ...every(1.15, 0.9, 4, () => [['heart', 38, 0.4, 0.4]]),
    [2.7, 'bell', 39, 3, 0.36],
  ],
  // The cloth is closed: a breath, and the note the menu begins on.
  arrival: [[0.25, 'harp', 69, 1.6, 0.34], [0.75, 'harp', 62, 2, 0.32], [0.75, 'harp', 50, 2.2, 0.26]],
};
