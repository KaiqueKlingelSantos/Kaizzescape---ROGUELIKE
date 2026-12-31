import type { InstrumentId } from '../data/music';
import { RATE, renderInstrument } from './instruments';

/** Longest stretch of computing on the game's thread before the page gets a moment, in ms (only where there is no worker). */
const SLICE = 12;

/** The orchestra's buffers, `voice:pitch`, computed once and shared by everything that plays them. */
export class InstrumentBank {
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly coming = new Map<string, { done: Promise<void>; land: () => void }>();
  private worker: Worker | null | undefined;

  constructor(private readonly ctx: BaseAudioContext) {}

  get(key: string): AudioBuffer | undefined {
    return this.buffers.get(key);
  }

  has(keys: Iterable<string>): boolean {
    for (const k of keys) if (!this.buffers.has(k)) return false;
    return true;
  }

  async load(keys: Iterable<string>): Promise<void> {
    const wait: Array<Promise<void>> = [], fresh: string[] = [];
    for (const key of keys) {
      if (this.buffers.has(key)) continue;
      let c = this.coming.get(key);
      if (!c) {
        let land!: () => void;
        c = { done: new Promise<void>((r) => { land = r; }), land };
        this.coming.set(key, c);
        fresh.push(key);
      }
      wait.push(c.done);
    }
    if (fresh.length) this.compute(fresh);
    await Promise.all(wait);
  }

  get size(): number {
    return this.buffers.size;
  }

  /** Lets go of everything but `keys`. */
  keep(keys: ReadonlySet<string>): void {
    for (const k of this.buffers.keys()) if (!keys.has(k)) this.buffers.delete(k);
  }

  private compute(keys: string[]): void {
    const w = this.hire();
    if (w) for (const k of keys) w.postMessage(k);
    else void this.here(keys);
  }

  private hire(): Worker | null {
    if (this.worker !== undefined) return this.worker;
    try {
      const w = new Worker(new URL('./instrumentWorker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<{ key: string; data: Float32Array }>) => this.store(e.data.key, e.data.data);
      // A page packed in one file has no worker to load: what was asked for is computed here instead.
      w.onerror = () => { if (!this.worker) return; this.worker = null; w.terminate(); void this.here([...this.coming.keys()]); };
      this.worker = w;
    } catch { this.worker = null; }
    return this.worker;
  }

  private async here(keys: string[]): Promise<void> {
    let since = performance.now();
    for (const key of keys) {
      const [voice, midi] = key.split(':');
      this.store(key, renderInstrument(voice as InstrumentId, Number(midi)));
      if (performance.now() - since < SLICE) continue;
      await new Promise((r) => setTimeout(r, 0));
      since = performance.now();
    }
  }

  private store(key: string, data: Float32Array): void {
    const buffer = this.ctx.createBuffer(1, data.length, RATE);
    buffer.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
    this.buffers.set(key, buffer);
    this.coming.get(key)?.land();
    this.coming.delete(key);
  }
}

/** Plays one buffer of the bank at a pitch, from `t`, for `length` seconds if it is a held voice. Returns what sounds. */
export function sound(ctx: BaseAudioContext, bank: InstrumentBank, out: AudioNode, key: string, def: { sustained: boolean; gain: number; pan: number; attack: number; release: number }, t: number, midi: number, length: number, loud: number): AudioBufferSourceNode | null {
  const buffer = bank.get(key);
  if (!buffer) return null;
  const src = ctx.createBufferSource(), env = ctx.createGain(), pan = ctx.createStereoPanner();
  src.buffer = buffer;
  src.playbackRate.value = 2 ** ((midi - Number(key.slice(key.indexOf(':') + 1))) / 12);
  src.loop = def.sustained;
  pan.pan.value = def.pan;
  const peak = loud * def.gain;
  src.start(t);
  if (def.sustained) {
    const hold = Math.max(def.attack, length);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(peak, t + def.attack);
    env.gain.setValueAtTime(peak, t + hold);
    env.gain.linearRampToValueAtTime(0, t + hold + def.release);
    src.stop(t + hold + def.release + 0.05);
  } else env.gain.setValueAtTime(peak, t);
  src.connect(env).connect(pan).connect(out);
  src.addEventListener('ended', () => pan.disconnect());
  return src;
}
