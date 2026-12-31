import type { InstrumentId, LayerId, Theme } from '../data/music';
import { basePitch } from './instruments';
import { BOSS_FORM, PASSAGE_BARS, scoreBar, type Note, type Part } from './score';

/** A note with its place in time (s) and the instrument buffer that plays it. */
export interface Played {
  time: number;
  seconds: number;
  midi: number;
  velocity: number;
  voice: InstrumentId;
  layer: LayerId;
  part: Part;
  buffer: string;
}

const BEAT = 4;
/** A bar this late is not made up for: the page was asleep. */
const ASLEEP = 0.2;

export const bufferOf = (voice: InstrumentId, midi: number): string => `${voice}:${basePitch(voice, midi)}`;

/** Every buffer a theme can ask for, over all the ways it tells its melodies. */
export function voicesOf(theme: Theme, root: number): Set<string> {
  const out = new Set<string>();
  const rounds = theme.form.length * theme.lead.length * PASSAGE_BARS;
  for (let bar = 0; bar < rounds; bar++) for (const n of scoreBar(theme, 'calm', root, bar)) out.add(bufferOf(n.voice, n.midi));
  for (let bar = 0; bar < BOSS_FORM.length * theme.lead.length * PASSAGE_BARS; bar++) for (const n of scoreBar(theme, 'boss', root, bar)) out.add(bufferOf(n.voice, n.midi));
  // The softer answers are drawn by lot, on any tone of the chord: every pitch of the plucked voice near the melody.
  for (let midi = root + 7; midi <= root + 46; midi++) out.add(bufferOf(theme.pluck, midi));
  return out;
}

/**
 * Turns a theme into notes in time: bar after bar, moving to the boss's section on the next beat and back at the end of
 * a bar. Knows nothing of sound; the same calls always give the same notes.
 */
export class Conductor {
  part: Part = 'calm';
  /** Faster in a boss's last phase. */
  urgency = 1;
  private wanted: Part = 'calm';
  private bar = 0;
  private notes: Note[] = [];
  private index = 0;
  private start = 0;
  /** Everything before this has been handed out. */
  private done = 0;
  private step = 0;

  constructor(private readonly theme: Theme, private readonly root: number, private readonly bpm: number, private readonly seed = 1) {
    this.step = this.stepOf();
  }

  get barSeconds(): number { return this.step * this.theme.steps; }
  get beatSeconds(): number { return this.step * BEAT; }

  begin(at: number): void {
    this.start = this.done = at;
    this.open();
  }

  turn(part: Part): void {
    this.wanted = part;
  }

  /** After a sleep the music goes on from `now`, at the bar it had reached. */
  wake(now: number): void {
    if (this.start + this.barSeconds >= now - ASLEEP && this.done >= now - ASLEEP) return;
    this.start = this.done = now;
    this.open();
  }

  advance(until: number, play: (n: Played) => void): void {
    while (this.done < until) {
      const boss = this.wanted === 'boss' && this.part === 'calm';
      const end = boss ? this.nextBeat() : this.start + this.barSeconds;
      for (; this.index < this.notes.length; this.index++) {
        const n = this.notes[this.index], time = this.start + n.at * this.step;
        if (time >= Math.min(until, end) - 1e-9) break;
        play({ time, seconds: Math.min(n.length * this.step, end - time + (n.layer === 'pad' ? 0 : 1)), midi: n.midi, velocity: n.velocity, voice: n.voice, layer: n.layer, part: this.part, buffer: bufferOf(n.voice, n.midi) });
      }
      if (end > until + 1e-9) { this.done = until; return; }
      this.done = this.start = end;
      this.close();
      this.open();
    }
  }

  private nextBeat(): number {
    const beats = Math.ceil((this.done - this.start) / this.beatSeconds - 1e-6);
    return Math.min(this.start + beats * this.beatSeconds, this.start + this.barSeconds);
  }

  /** The bar is over: on to the next, or into the other part. */
  private close(): void {
    if (this.wanted !== this.part) {
      // Back from a boss the world begins a new passage; a boss always begins its own.
      this.bar = this.wanted === 'boss' ? 0 : this.calm + PASSAGE_BARS - (this.calm % PASSAGE_BARS);
      if (this.wanted === 'calm') this.calm = this.bar;
      this.part = this.wanted;
      return;
    }
    this.bar++;
    if (this.part === 'calm') this.calm = this.bar;
  }

  private calm = 0;

  private open(): void {
    this.step = this.stepOf();
    this.notes = scoreBar(this.theme, this.part, this.root, this.bar, this.seed).sort((a, b) => a.at - b.at);
    this.index = 0;
  }

  private stepOf(): number {
    return 15 / (this.bpm * this.theme.pace * (this.part === 'boss' ? this.theme.boss.pace * this.urgency : 1));
  }
}
