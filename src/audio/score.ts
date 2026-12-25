import { Rng } from '../core/rng';
import { MODES, type InstrumentId, type LayerId, type Passage, type Theme } from '../data/music';

/**
 * Turns a theme into notes, one bar at a time (docs/specs/SOUNDTRACK.md). Pure: the same theme, part, bar and seed
 * always give the same notes, so the music can be tested, drawn and rendered without a sound card.
 */
export type Part = 'calm' | 'boss';

export interface Note {
  /** Position and length in steps of the bar. */
  at: number;
  length: number;
  midi: number;
  velocity: number;
  voice: InstrumentId;
  layer: LayerId;
}

export const PASSAGE_BARS = 8;
/** What a boss fight goes through: its own passage, told three ways, with the world's melodies between. */
export const BOSS_FORM: readonly string[] = ['boss', '_boss', 'a', 'boss', 'b', '_a'];

export function degreeToMidi(theme: Theme, tonic: number, degree: number): number {
  const mode = MODES[theme.mode];
  const octave = Math.floor(degree / 7);
  return tonic + 12 * octave + mode[degree - octave * 7];
}

/** The melody of a passage: one list per bar of `[degree or null, length]`. */
export function readMelody(melody: string): Array<Array<[number | null, number]>> {
  return melody.split('|').map((bar) => bar.trim().split(/\s+/).map((t) => {
    const [d, l] = t.split(':');
    return [d === '-' ? null : Number(d), Number(l)] as [number | null, number];
  }));
}

const MELODIES = new WeakMap<Passage, Array<Array<[number | null, number]>>>();
function melodyOf(p: Passage): Array<Array<[number | null, number]>> {
  let m = MELODIES.get(p);
  if (!m) MELODIES.set(p, (m = readMelody(p.melody)));
  return m;
}

/** Moves a pitch by octaves until it lies in `[low, low + 12)`: chords then move by the smallest steps. */
const fold = (midi: number, low: number): number => midi - 12 * Math.floor((midi - low) / 12);

const chordTone = (chord: number, index: number): number => chord + [0, 2, 4][index % 3] + 7 * Math.floor(index / 3);

interface Place { passage: Passage; name: string; sung: boolean; telling: number; bar: number }

/** Which passage a bar belongs to, and how often its melody has been told before. */
export function placeOf(theme: Theme, part: Part, bar: number): Place {
  const form = part === 'boss' ? BOSS_FORM : theme.form;
  const index = Math.floor(bar / PASSAGE_BARS);
  const name = form[index % form.length].replace('_', '');
  let telling = 0;
  const each = form.filter((f) => f === name).length;
  telling += each * Math.floor(index / form.length);
  for (let i = 0; i < index % form.length; i++) if (form[i] === name) telling++;
  return { passage: name === 'boss' ? theme.boss.passage : theme.passages[name], name, sung: !form[index % form.length].startsWith('_'), telling, bar: bar % PASSAGE_BARS };
}

/** The steps a bar line `figure` plays, as notes on the chord. */
function figure(out: Note[], line: string, voice: InstrumentId, layer: LayerId, toMidi: (tone: number) => number, velocity: number, ring: number, rng: Rng): void {
  for (let at = 0; at < line.length; at++) {
    const c = line[at];
    if (c === '.') continue;
    out.push({ at, length: ring, midi: toMidi(Number(c)), velocity: velocity * (at === 0 ? 1.1 : 0.82 + rng.next() * 0.22), voice, layer });
  }
}

export function scoreBar(theme: Theme, part: Part, root: number, bar: number, seed = 1): Note[] {
  const rng = new Rng((seed * 7919 + bar * 104729 + (part === 'boss' ? 15485863 : 0)) >>> 0);
  const out: Note[] = [];
  const { passage, sung, telling, bar: b } = placeOf(theme, part, bar);
  const chord = passage.chords[b];
  const steps = theme.steps;
  const degree = (d: number, tonic: number): number => degreeToMidi(theme, tonic, d);

  // Pad: the chord folded into one octave around the middle, its root an octave below.
  const tones = theme.padVoicing === 'open' ? [0, 4] : theme.padVoicing === 'seventh' ? [0, 2, 4, 6] : [0, 2, 4];
  const pad = tones.map((t) => fold(degree(chord + t, root), root + 5));
  for (const midi of new Set(pad)) out.push({ at: 0, length: steps, midi, velocity: 0.8, voice: theme.pad, layer: 'pad' });
  out.push({ at: 0, length: steps, midi: fold(degree(chord, root), root - 5), velocity: 0.7, voice: theme.pad, layer: 'pad' });

  // The plucked figure changes from bar to bar, never twice the same in a row.
  const figures = theme.figures;
  const pick = (n: number): number => (new Rng((seed * 31 + n * 2654435761) >>> 0).next() * (figures.length - 1)) | 0;
  let f = 0;
  for (let n = bar - (bar % PASSAGE_BARS); n <= bar; n++) f = (f + 1 + pick(n)) % figures.length;
  const chordLow = fold(degree(chord, root), root + 7);
  const lift = chordLow - degree(chord, root);
  figure(out, figures[f], theme.pluck, 'pluck', (t) => degree(chordTone(chord, t), root) + lift, 0.7, steps, rng);

  const fight = part === 'boss' ? theme.boss : theme.fight;
  const bassLow = fold(degree(chord, root), root - 17);
  const bassLift = bassLow - degree(chord, root);
  figure(out, fight.bass, 'bass', 'bass', (t) => degree(chordTone(chord, t), root) + bassLift, 0.9, 3, rng);
  figure(out, fight.figure, fight.voice, 'figure', (t) => degree(chordTone(chord, t), root) + lift, 0.7, 2, rng);
  const fill = b === PASSAGE_BARS - 1;
  for (const d of fight.drums) for (let at = 0; at < steps; at++) {
    const c = d.line[at];
    // The last bar of a passage fills its end, so the ear knows something is about to begin.
    const hit = c !== '.' ? (c === 'x' ? 1 : 0.55) : fill && at >= steps - 4 && rng.next() < 0.5 ? 0.45 : 0;
    if (hit) out.push({ at, length: 2, midi: 60, velocity: d.gain * hit * (0.9 + rng.next() * 0.2), voice: d.voice, layer: 'drums' });
  }

  if (sung) {
    const voice = part === 'boss' ? (telling % 2 === 0 ? theme.boss.lead : theme.lead[telling % theme.lead.length]) : theme.lead[telling % theme.lead.length];
    const tonic = root + 12 + 12 * theme.leadOctave;
    let at = 0;
    for (const [d, length] of melodyOf(passage)[b]) {
      if (d !== null) {
        out.push({ at, length, midi: degree(d, tonic), velocity: 0.85 + rng.next() * 0.12, voice, layer: 'lead' });
        // Later tellings answer their long notes with a softer chord tone above them.
        if (telling > 0 && length >= 8 && rng.next() < 0.6) {
          const answer = fold(degree(chordTone(chord, rng.int(0, 2)), tonic), degree(d, tonic) + 2);
          out.push({ at: at + length - 4, length: 4, midi: answer, velocity: 0.45, voice: theme.pluck, layer: 'lead' });
        }
      }
      at += length;
    }
  }
  return out;
}
