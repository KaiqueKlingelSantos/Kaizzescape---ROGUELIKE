import { OPENING_SCORE } from '../data/openingScore';
import { bufferOf } from './conductor';
import { sound, type InstrumentBank } from './instrumentBank';
import { INSTRUMENTS } from './instruments';

const FADE = 0.4;

/** Plays the opening's score with the game's own instruments, on a channel that can be taken away at any moment. */
export class OpeningMusic {
  private channel: GainNode | null = null;
  private sources: AudioScheduledSourceNode[] = [];

  constructor(private readonly ctx: AudioContext, private readonly out: AudioNode, private readonly bank: InstrumentBank) {}

  load(): Promise<void> {
    return this.bank.load(Object.values(OPENING_SCORE).flatMap((notes) => notes.map(([, voice, midi]) => bufferOf(voice, midi))));
  }

  /** Plays a beat's notes from `from` seconds on. What still rings of the beat before keeps ringing. */
  play(beat: string, from = 0): void {
    const notes = OPENING_SCORE[beat];
    if (!notes) return;
    if (!this.channel) {
      this.channel = this.ctx.createGain();
      this.channel.connect(this.out);
    }
    const t = this.ctx.currentTime + 0.03 - from;
    for (const [at, voice, midi, length, loud] of notes) {
      if (at < from) continue;
      const src = sound(this.ctx, this.bank, this.channel, bufferOf(voice, midi), INSTRUMENTS[voice], t + at, midi, length, loud);
      if (!src) continue;
      this.sources.push(src);
      src.addEventListener('ended', () => { const i = this.sources.indexOf(src); if (i >= 0) this.sources.splice(i, 1); });
    }
  }

  /** Falls silent at once, wherever it is, and leaves nothing sounding behind. */
  stop(): void {
    const { channel, sources } = this;
    if (!channel) return;
    this.channel = null;
    this.sources = [];
    const t = this.ctx.currentTime;
    channel.gain.setValueAtTime(channel.gain.value, t);
    channel.gain.linearRampToValueAtTime(0, t + FADE);
    for (const s of sources) try { s.stop(t + FADE); } catch { /* already over */ }
    setTimeout(() => channel.disconnect(), FADE * 1000 + 100);
  }
}
