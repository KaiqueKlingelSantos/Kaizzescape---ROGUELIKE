import { BOSS_PHASE_LEVELS, MUSIC_LEVELS, THEMES, type LayerId } from '../data/music';
import { Conductor, voicesOf } from './conductor';
import { sound, type InstrumentBank } from './instrumentBank';
import { INSTRUMENTS } from './instruments';

/**
 * What the music follows: explore → combat → boss from the rooms; the rest from the screens.
 * `silent` stops it, `codex` is the quiet reading of a chronicle.
 */
export type MusicState = keyof typeof MUSIC_LEVELS;
export interface MusicCue { world: string; root: number; bpm: number; state: MusicState; phase?: number }

const HOME = 'biome.hearth';
/** Notes are handed to the sound card this far ahead (s): a floor being built may hold the page for half a second. */
const AHEAD = 1;
const TICK_MS = 90;
/** One world's music leaves and the next one enters (s). */
const LEAVE = 1.2, ENTER = 0.5;
/** A fight is heard at once; quiet comes back slowly (time constants, s). */
const RISE = 0.18, FALL = 0.9;
const LAYERS: readonly LayerId[] = ['pad', 'pluck', 'lead', 'bass', 'figure', 'drums'];
/** Low and struck voices stay dry, or a hall turns them to mud. */
const DRY: ReadonlySet<LayerId> = new Set(['bass', 'drums']);

/** One world's theme, sounding: its layers, its hall and its conductor. */
class Stage {
  readonly out: GainNode;
  private readonly layers = {} as Record<LayerId, GainNode>;
  private readonly hall: ConvolverNode;

  constructor(private readonly ctx: BaseAudioContext, to: AudioNode, readonly cue: MusicCue, readonly conductor: Conductor, private readonly bank: InstrumentBank) {
    const theme = THEMES[cue.world];
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(to);
    this.hall = ctx.createConvolver();
    this.hall.buffer = tail(ctx, theme.hall.seconds);
    const wet = ctx.createGain();
    wet.gain.value = theme.hall.wet;
    this.hall.connect(wet).connect(this.out);
    for (const id of LAYERS) {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(this.out);
      if (!DRY.has(id)) g.connect(this.hall);
      this.layers[id] = g;
    }
  }

  enter(at: number): void {
    this.conductor.begin(at);
    this.out.gain.setValueAtTime(0, at);
    this.out.gain.linearRampToValueAtTime(THEMES[this.cue.world].level, at + ENTER);
    this.balance(at, true);
  }

  /** Moves the layers to what the state asks for. */
  balance(at: number, now = false): void {
    const { state, phase = 1 } = this.cue, levels = MUSIC_LEVELS[state];
    this.conductor.turn(state === 'boss' ? 'boss' : 'calm');
    this.conductor.urgency = state === 'boss' && phase >= 3 ? 1.06 : 1;
    const press = state === 'boss' ? BOSS_PHASE_LEVELS[Math.min(phase, BOSS_PHASE_LEVELS.length) - 1] : null;
    for (const id of LAYERS) {
      const g = this.layers[id].gain, to = levels[id] * (press?.[id] ?? 1);
      if (now) g.setValueAtTime(to, at);
      else g.setTargetAtTime(to, at, to > g.value ? RISE : FALL);
    }
  }

  advance(until: number): void {
    const quiet = MUSIC_LEVELS[this.cue.state];
    // Where a fight can begin at any moment its layers run along unheard, so that they are there when it does.
    const ready = this.cue.state === 'explore' || this.cue.state === 'combat';
    this.conductor.advance(until, (n) => {
      if (!ready && quiet[n.layer] === 0) return;
      sound(this.ctx, this.bank, this.layers[n.layer], n.buffer, INSTRUMENTS[n.voice], n.time, n.midi, n.seconds, n.velocity);
    });
  }

  levels(): Record<LayerId, number> {
    return Object.fromEntries(LAYERS.map((id) => [id, this.layers[id].gain.value])) as Record<LayerId, number>;
  }

  leave(at: number, seconds = LEAVE): void {
    const g = this.out.gain;
    g.cancelScheduledValues(at);
    g.setValueAtTime(g.value, at);
    g.linearRampToValueAtTime(0, at + seconds);
    setTimeout(() => { this.hall.disconnect(); this.out.disconnect(); }, (seconds + 0.2) * 1000);
  }
}

/** Plays the game's music: one theme at a time, its layers following what is happening. */
export class Soundtrack {
  private stage: Stage | null = null;
  private cue: MusicCue | null = null;
  /** The room's music, kept while a chronicle is read over it. */
  private room: MusicCue | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private asked = 0;
  private kept: ReadonlySet<string> = new Set();

  constructor(private readonly ctx: BaseAudioContext, private readonly out: AudioNode, private readonly bank: InstrumentBank) {}

  set(cue: MusicCue): void {
    if (this.room) { this.room = cue; return; }
    const old = this.cue;
    this.cue = cue;
    if (cue.state === 'silent') { this.close(); return; }
    if (this.stage && old?.world === cue.world) {
      Object.assign(this.stage.cue, cue);
      this.stage.balance(this.ctx.currentTime);
      return;
    }
    if (old?.world !== cue.world || !this.stage) void this.change(cue);
  }

  /** The quiet reading of a chronicle in the music of its world; null gives the room its own back. */
  read(at: Omit<MusicCue, 'state'> | null): void {
    if (at) {
      const room = this.room ?? this.cue;
      this.room = null;
      this.set({ ...at, state: 'codex' });
      this.room = room;
      return;
    }
    const room = this.room;
    if (!room) return;
    this.room = null;
    this.set(room);
  }

  /** What is sounding, for the debug handle: the cue, the level of each layer and how many instruments are in memory. */
  playing(): (MusicCue & { layers: Record<LayerId, number>; buffers: number }) | null {
    const s = this.stage;
    return s && { ...s.cue, layers: s.levels(), buffers: this.bank.size };
  }

  /** Hands out the notes up to `until`: by itself every few moments, or all at once when rendering offline. */
  advance(until: number): void {
    this.stage?.advance(until);
  }

  private async change(cue: MusicCue): Promise<void> {
    const mine = ++this.asked, theme = THEMES[cue.world];
    this.close(false);
    if (!theme) return;
    const need = voicesOf(theme, cue.root);
    await this.bank.load(need);
    // Something else was asked for while the instruments were being made.
    if (mine !== this.asked || !this.cue || this.cue.state === 'silent') return;
    const stage = new Stage(this.ctx, this.out, { ...this.cue }, new Conductor(theme, cue.root, cue.bpm), this.bank);
    this.stage = stage;
    // On the way through the worlds only this one, the Hearth and the room under a chronicle stay in memory (6 to 8 MB each).
    if (cue.world !== HOME) this.bank.keep(new Set([...need, ...this.kept, ...(this.room ? voicesOf(THEMES[this.room.world], this.room.root) : [])]));
    else this.kept = need;
    stage.enter(this.ctx.currentTime + 0.06);
    if (this.timer === null && typeof window !== 'undefined') this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  private tick(): void {
    if (!this.stage || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.stage.conductor.wake(now);
    this.stage.advance(now + AHEAD);
  }

  private close(forget = true): void {
    if (forget) this.asked++;
    this.stage?.leave(this.ctx.currentTime);
    this.stage = null;
  }
}

const HALLS = new WeakMap<BaseAudioContext, Map<number, AudioBuffer>>();

/** The sound of a room: noise that dies away, darker as it goes, different in each ear. */
function tail(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  let made = HALLS.get(ctx);
  if (!made) HALLS.set(ctx, (made = new Map()));
  const known = made.get(seconds);
  if (known) return known;
  const n = Math.floor(ctx.sampleRate * seconds), b = ctx.createBuffer(2, n, ctx.sampleRate), gap = Math.floor(ctx.sampleRate * 0.012);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let low = 0;
    for (let i = gap; i < n; i++) {
      const k = i / n;
      low += (Math.random() * 2 - 1 - low) * (0.75 - 0.6 * k);
      d[i] = low * Math.exp(-6.2 * k);
    }
  }
  made.set(seconds, b);
  return b;
}
