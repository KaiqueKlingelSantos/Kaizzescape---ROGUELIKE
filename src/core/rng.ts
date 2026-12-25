/**
 * Deterministic random number generation.
 * Every gameplay system draws from its own named stream derived from the run seed,
 * so changing loot logic never changes level layouts (and vice versa).
 */

/** FNV-1a 32-bit hash — stable across platforms and code changes. */
export function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function splitmix32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x9e3779b9) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    return (z ^ (z >>> 16)) >>> 0;
  };
}

/** Small fast counter generator (sfc32). State is 4 x uint32 and can be saved/restored. */
export class Rng {
  private a = 0;
  private b = 0;
  private c = 0;
  private d = 0;

  constructor(seed: number) {
    const sm = splitmix32(seed);
    this.a = sm();
    this.b = sm();
    this.c = sm();
    this.d = sm();
    for (let i = 0; i < 12; i++) this.nextU32();
  }

  nextU32(): number {
    const t = (((this.a + this.b) >>> 0) + this.d) >>> 0;
    this.d = (this.d + 1) >>> 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) >>> 0;
    this.c = ((this.c << 21) | (this.c >>> 11)) >>> 0;
    this.c = (this.c + t) >>> 0;
    return t;
  }

  /** Uniform float in [0, 1). */
  next(): number {
    return this.nextU32() / 4294967296;
  }

  /** Uniform float in [min, max). */
  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }

  /** Uniform integer in [min, maxExclusive). */
  int(min: number, maxExclusive: number): number {
    if (maxExclusive <= min) return min;
    return min + Math.floor(this.next() * (maxExclusive - min));
  }

  chance(probability: number): boolean {
    return this.next() < probability;
  }

  pick<T>(items: readonly T[]): T {
    return items[this.int(0, items.length)];
  }

  /**
   * Weighted pick; returns index. Weights <= 0 are never picked unless all are <= 0.
   * `count` limits the pick to the first `count` weights (lets hot paths reuse a scratch array).
   */
  weightedIndex(weights: readonly number[], count = weights.length): number {
    let total = 0;
    for (let i = 0; i < count; i++) total += Math.max(0, weights[i]);
    if (total <= 0) return this.int(0, count);
    let roll = this.next() * total;
    for (let i = 0; i < count; i++) {
      const w = Math.max(0, weights[i]);
      if (roll < w) return i;
      roll -= w;
    }
    return count - 1;
  }

  shuffle<T>(items: T[]): T[] {
    for (let i = items.length - 1; i > 0; i--) {
      const j = this.int(0, i + 1);
      const tmp = items[i];
      items[i] = items[j];
      items[j] = tmp;
    }
    return items;
  }

  getState(): [number, number, number, number] {
    return [this.a >>> 0, this.b >>> 0, this.c >>> 0, this.d >>> 0];
  }

  setState(state: readonly number[]): void {
    [this.a, this.b, this.c, this.d] = state.map((v) => v >>> 0) as [number, number, number, number];
  }
}

/** Derives a stable sub-seed for a named stream ("graph", "loot", "combat"...). */
export function deriveSeed(seed: number, stream: string): number {
  return (hashString(stream) ^ Math.imul(seed >>> 0, 0x9e3779b1)) >>> 0;
}

export function streamFor(seed: number, stream: string): Rng {
  return new Rng(deriveSeed(seed, stream));
}

/** Human-friendly seed text (e.g. shown in pause menu and bug reports). */
export function seedToCode(seed: number): string {
  return (seed >>> 0).toString(36).toUpperCase().padStart(7, '0');
}

export function codeToSeed(code: string): number {
  const parsed = parseInt(code.trim().toLowerCase(), 36);
  return Number.isFinite(parsed) ? parsed >>> 0 : hashString(code);
}
