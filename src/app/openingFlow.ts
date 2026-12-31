/**
 * The order of the opening (docs/opening/PROPOSTA.md), with no idea of what is drawn or heard. Each beat is covered by the
 * cloth, built behind it, then played: `closing → loading → playing`. Whatever is pressed and whenever a world arrives,
 * a beat is prepared and begun at most once, and the end is told exactly once.
 */
export interface Beat {
  kind: 'studio' | 'title' | 'shot' | 'arrival';
  id?: string;
  seconds: number;
  /** Plays on the cloth itself: nothing has to close after it. */
  covered: boolean;
  /** The cloth stays closed at least this long before the beat (a line is read on it), unless the opening is skipped. */
  hold: number;
}

export type OpeningPhase = 'idle' | 'closing' | 'loading' | 'playing' | 'done';
export type OpeningEnd = 'seen' | 'skipped' | 'failed';

export interface OpeningHooks {
  /** The window is covered: build this beat and call `ready` when it can be shown. */
  prepare(beat: Beat, ready: () => void): void;
  /** Cover the window (it takes `OPENING_CLOSE` s). */
  close(next: Beat): void;
  begin(beat: Beat): void;
  finish(how: OpeningEnd): void;
}

/** Seconds the cloth takes to cover the window, and the longest anyone waits for a world behind it. */
export const OPENING_CLOSE = 0.6;
export const OPENING_WAIT = 8;

export class OpeningFlow {
  phase: OpeningPhase = 'idle';
  private at = 0;
  private time = 0;
  private isReady = false;
  skipped = false;
  /** Beats already asked for: a world that arrives late belongs to an older number. */
  private asked = 0;

  constructor(private readonly beats: readonly Beat[], private readonly hooks: OpeningHooks) {}

  get beat(): Beat {
    return this.beats[this.at];
  }

  /** Seconds since the beat began to play. */
  get elapsed(): number {
    return this.phase === 'playing' ? this.time : 0;
  }

  start(): void {
    if (this.phase === 'idle') this.load();
  }

  tick(dt: number): void {
    if (this.phase === 'idle' || this.phase === 'done') return;
    this.time += dt;
    if (this.phase === 'closing') {
      if (this.time >= OPENING_CLOSE) this.load();
    } else if (this.phase === 'loading') {
      if (this.isReady && this.time >= (this.skipped ? 0 : this.beat.hold)) this.play();
      else if (!this.isReady && this.time >= OPENING_WAIT) {
        if (this.beat.kind === 'arrival') this.end('failed');
        else this.next(true);
      }
    } else if (this.time >= this.beat.seconds) this.next(this.beat.covered);
  }

  /** On to the next beat. While the cloth is moving there is nothing to go past. */
  advance(): void {
    if (this.phase === 'playing') this.next(this.beat.covered);
  }

  /** Straight to the menu. */
  skip(): void {
    if (this.phase === 'idle' || this.phase === 'done' || this.skipped) return;
    this.skipped = true;
    if (this.beat.kind === 'arrival') return;
    const last = this.beats.length - 1;
    if (this.phase === 'closing') this.at = last;
    else this.go(last, this.phase === 'loading' || this.beat.covered);
  }

  fail(): void {
    this.end('failed');
  }

  private next(covered: boolean): void {
    this.go(this.at + 1, covered);
  }

  private go(index: number, covered: boolean): void {
    this.at = index;
    if (covered) { this.load(); return; }
    this.phase = 'closing';
    this.time = 0;
    this.hooks.close(this.beat);
  }

  private load(): void {
    this.phase = 'loading';
    this.time = 0;
    this.isReady = false;
    const mine = ++this.asked;
    this.hooks.prepare(this.beat, () => {
      if (mine !== this.asked || this.phase !== 'loading') return;
      this.isReady = true;
      if (this.skipped || this.beat.hold === 0) this.play();
    });
  }

  private play(): void {
    this.phase = 'playing';
    this.time = 0;
    this.hooks.begin(this.beat);
    if (this.beat.kind === 'arrival') this.end(this.skipped ? 'skipped' : 'seen');
  }

  private end(how: OpeningEnd): void {
    if (this.phase === 'done') return;
    this.phase = 'done';
    this.hooks.finish(how);
  }
}
