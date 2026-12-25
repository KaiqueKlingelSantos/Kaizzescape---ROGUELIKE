/**
 * Decides when repeated errors in the frame stop being a hiccup (STB-1). One bad frame is skipped; the same failure frame
 * after frame would leave a frozen picture with the music playing, so the app is told once and can say so.
 */
export const FAULTS = {
  /** Failed frames within `window` seconds that count as "it keeps failing". */
  limit: 6,
  window: 1,
  /** A second alarm within this many seconds (the way out failed as well) is final. */
  again: 10,
} as const;

export type Alarm = 'none' | 'trouble' | 'fatal';

export class FaultWatch {
  private readonly times: number[] = [];
  private lastAlarm = -Infinity;

  /** A frame failed at `now` (s). */
  note(now: number): Alarm {
    this.times.push(now);
    while (now - this.times[0] > FAULTS.window) this.times.shift();
    if (this.times.length < FAULTS.limit) return 'none';
    this.times.length = 0;
    const final = now - this.lastAlarm < FAULTS.again;
    this.lastAlarm = now;
    return final ? 'fatal' : 'trouble';
  }
}
