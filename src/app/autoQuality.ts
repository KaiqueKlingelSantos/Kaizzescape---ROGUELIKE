import type { QualityPreset } from '../data/quality';

/**
 * Chooses the graphics quality for the machine (PRF-3, docs/quality-audit/TECNICA.md). It looks at frame times, never
 * at the name of the browser or the card. In a calm place (the menu, the Hearth) it watches Medium; a machine that
 * cannot hold it goes to Low. One that can is tried on High with every frame drawn twice, because a fight costs more
 * than the menu, and keeps High only if that still holds. During play it only ever steps down, and only between fights.
 */
export const AUTO_QUALITY = {
  /** After a change or a load, frames that say nothing: the driver is still building programs. */
  settle: { frames: 40, ms: 1200 },
  sample: { frames: 60, ms: 1600, least: 4 },
  /** Median frame of Medium above this: Low. 1000 / 48. */
  tooSlow: 20.8,
  /** Median frame of High, drawn twice, up to this: High. A hair over 60 frames per second. */
  holds: 17.6,
  /** In a fight, the median of this many frames (or ms) above `strained` asks for one step down. 1000 / 40. */
  guard: { frames: 180, ms: 5000, least: 20 },
  strained: 25,
} as const;

/** `calm`: the menu or the Hearth, drawn live. `fight`: a journey in play. `other`: anything that says nothing about the machine. */
export type Place = 'calm' | 'fight' | 'other';

/** What to do now. `settled`: the choice is made, to be saved (and told, when it is not Medium). */
export type Verdict = { quality: QualityPreset; twice: boolean; settled: boolean };

const DOWN: Partial<Record<QualityPreset, QualityPreset>> = { ultra: 'high', high: 'medium', medium: 'low' };

type Limit = { frames: number; ms: number; least?: number };

export class AutoQuality {
  private phase: 'medium' | 'high' | 'guard';
  private settling = true;
  private count = 0;
  private spent = 0;
  private readonly times = new Float64Array(AUTO_QUALITY.guard.frames);
  private wish: QualityPreset | null = null;

  /** `chosen`: the preset an earlier session settled on, or null when nothing was measured on this machine yet. */
  constructor(chosen: QualityPreset | null) {
    this.phase = chosen ? 'guard' : 'medium';
    this.quality = chosen ?? 'medium';
  }

  quality: QualityPreset;

  /** One drawn frame that took `ms`, whole. Allocates only on a verdict. */
  frame(ms: number, place: Place): Verdict | null {
    const wanted: Place = this.phase === 'guard' ? 'fight' : 'calm';
    if (place !== wanted) return this.restart();
    if (this.settling) {
      this.spent += ms;
      if (++this.count < AUTO_QUALITY.settle.frames && this.spent < AUTO_QUALITY.settle.ms) return null;
      this.settling = false;
      this.count = this.spent = 0;
      return null;
    }
    const limit: Limit = this.phase === 'guard' ? AUTO_QUALITY.guard : AUTO_QUALITY.sample;
    this.times[this.count++] = ms;
    this.spent += ms;
    if (this.count < limit.frames && (this.spent < limit.ms || this.count < (limit.least ?? 1))) return null;
    const median = this.times.subarray(0, this.count).sort()[this.count >> 1];
    this.count = this.spent = 0;
    if (this.phase === 'guard') {
      if (median > AUTO_QUALITY.strained) this.wish = DOWN[this.quality] ?? null;
      return null;
    }
    if (this.phase === 'medium' && median <= AUTO_QUALITY.tooSlow) {
      this.phase = 'high';
      this.settling = true;
      return { quality: 'high', twice: true, settled: false };
    }
    const quality = this.phase === 'medium' ? 'low' : median <= AUTO_QUALITY.holds ? 'high' : 'medium';
    return this.settle(quality);
  }

  /** The fight is over: the moment for a step down that the fight asked for. */
  pause(): Verdict | null {
    if (!this.wish) return null;
    const quality = this.wish;
    this.wish = null;
    return this.settle(quality);
  }

  private settle(quality: QualityPreset): Verdict {
    this.phase = 'guard';
    this.quality = quality;
    this.settling = true;
    this.count = this.spent = 0;
    return { quality, twice: false, settled: true };
  }

  /** The place changed: what was gathered elsewhere does not count. A trial of High starts over from Medium. */
  private restart(): Verdict | null {
    this.settling = true;
    this.count = this.spent = 0;
    if (this.phase !== 'high') return null;
    this.phase = 'medium';
    return { quality: 'medium', twice: false, settled: false };
  }
}
