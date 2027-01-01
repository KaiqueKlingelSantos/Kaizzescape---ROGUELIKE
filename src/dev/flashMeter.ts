/**
 * Counts the flashes of a film as WCAG 2.3.1 defines them, to find scenes that could harm a person with photosensitive
 * epilepsy. A flash is a pair of opposing changes of a tenth of full light or more where the darker side is under 0.8, or a
 * pair that goes into or out of saturated red. It counts when it covers a quarter of any 10° of the eye's field, which on a
 * 1024×768 screen is a window of 341×256. Flashes are counted cell by cell, so what only crosses the picture is one flash in
 * each place and not many; cells that flash in the same second count as one area even when they are out of step, which is
 * the strict reading. Development only. It measures; it does not replace a specialist's opinion.
 */
const LIGHT_STEP = 0.1;
const LIGHT_DARKER = 0.8;
const RED_STEP = 20;
const RED_SHARE = 0.8;
const AREA = 0.25;
/** More flashes a second than this are all counted as this many. */
const MOST = 15;

const LINEAR = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });

/** One quantity over the picture: the changes of each cell in the last second, and how wide each number of flashes is. */
class Track {
  // Plain fields, not parameter properties: Node runs this file as it is, only dropping the types.
  private readonly w: number;
  private readonly h: number;
  private readonly step: number;
  private readonly fps: number;
  private readonly high: Float32Array;
  private readonly low: Float32Array;
  private readonly way: Int8Array;
  /** 1 while the cell's present change has not counted yet. */
  private readonly asked: Uint8Array;
  /** Changes of each cell, one row per frame of the last second, and their sum. */
  private readonly lately: Uint8Array;
  private readonly changes: Uint8Array;
  private readonly sums: Int32Array;
  worst = 0;
  at = 0;

  constructor(w: number, h: number, step: number, fps: number) {
    const n = w * h;
    this.w = w;
    this.h = h;
    this.step = step;
    this.fps = fps;
    this.high = new Float32Array(n).fill(-Infinity);
    this.low = new Float32Array(n).fill(Infinity);
    this.way = new Int8Array(n);
    this.asked = new Uint8Array(n);
    this.lately = new Uint8Array(n * fps);
    this.changes = new Uint8Array(n);
    this.sums = new Int32Array((w + 1) * (h + 1));
  }

  /** `counts` says whether the change of this cell between two values may count; a long change is asked again as it goes on. */
  cell(i: number, v: number, frame: number, counts: (low: number, i: number) => boolean): void {
    const { high, low, way } = this, slot = (frame % this.fps) * this.w * this.h + i;
    this.changes[i] -= this.lately[slot];
    this.lately[slot] = 0;
    if (way[i] >= 0 && v > high[i]) high[i] = v;
    if (way[i] <= 0 && v < low[i]) low[i] = v;
    if (way[i] >= 0 && high[i] - v >= this.step) { way[i] = -1; low[i] = v; this.asked[i] = 1; }
    else if (way[i] <= 0 && v - low[i] >= this.step) { way[i] = 1; high[i] = v; this.asked[i] = 1; }
    if (this.asked[i] === 1 && counts(low[i], i)) { this.lately[slot] = 1; this.changes[i]++; this.asked[i] = 0; }
  }

  /** After every cell of the frame: does a greater number of flashes now cover enough? */
  close(frame: number): void {
    while (this.worst < MOST && this.widest(this.worst + 1) >= AREA) { this.worst++; this.at = Math.max(0, frame - this.fps + 1) / this.fps; }
  }

  /** The largest share of a 10° window where the cells flashed `n` times or more. Two opposed changes make one flash; a change left alone is none. */
  private widest(n: number): number {
    const { w, h, sums, changes } = this, ww = Math.max(1, Math.round(w / 3)), wh = Math.max(1, Math.round(h / 3));
    let best = 0;
    for (let y = 1; y <= h; y++) for (let x = 1, row = 0; x <= w; x++) {
      if (changes[(y - 1) * w + x - 1] >= n * 2) row++;
      sums[y * (w + 1) + x] = sums[(y - 1) * (w + 1) + x] + row;
      if (y >= wh && x >= ww) best = Math.max(best, sums[y * (w + 1) + x] - sums[(y - wh) * (w + 1) + x] - sums[y * (w + 1) + x - ww] + sums[(y - wh) * (w + 1) + x - ww]);
    }
    return best / (ww * wh);
  }
}

/** The most flashes in any one second, and the second of the film where that began. */
export interface Flashes { general: number; red: number; generalAt: number; redAt: number }

export class FlashMeter {
  private frame = 0;
  private readonly light: Track;
  private readonly red: Track;
  private readonly cells: number;
  /** How much of each cell's light was red in the picture before. */
  private readonly share: Float32Array;

  constructor(w: number, h: number, fps: number) {
    this.cells = w * h;
    this.light = new Track(w, h, LIGHT_STEP, fps);
    this.red = new Track(w, h, RED_STEP, fps);
    this.share = new Float32Array(w * h);
  }

  /** The next picture, one RGBA pixel per cell. */
  push(rgba: ArrayLike<number>): void {
    const { share } = this, f = this.frame++;
    for (let i = 0; i < this.cells; i++) {
      const r = LINEAR[rgba[i * 4]], g = LINEAR[rgba[i * 4 + 1]], b = LINEAR[rgba[i * 4 + 2]], all = r + g + b;
      this.light.cell(i, 0.2126 * r + 0.7152 * g + 0.0722 * b, f, (low) => low < LIGHT_DARKER);
      const now = all > 0 ? r / all : 0;
      this.red.cell(i, Math.max(0, r - g - b) * 320, f, () => now >= RED_SHARE || share[i] >= RED_SHARE);
      share[i] = now;
    }
    this.light.close(f);
    this.red.close(f);
  }

  worst(): Flashes {
    const round = (s: number) => Math.round(s * 100) / 100;
    return { general: this.light.worst, red: this.red.worst, generalAt: round(this.light.at), redAt: round(this.red.at) };
  }
}
