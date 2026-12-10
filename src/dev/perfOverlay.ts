import { DRAW_BUDGET, type QualityPreset } from '../data/quality';

/**
 * Debug performance overlay (Phase 8, PERFORMANCE_REPORT §7.16): FPS, frame time (average, 99th percentile
 * and worst frame over the last few seconds), draw calls against the preset's budget, triangles, live
 * particles against the preset cap, and the GPU object counts the soak test watches. Debug builds only:
 * shown with `?debug=1&perf=1` or toggled with F3. Per frame it only stores one number in a fixed buffer;
 * the text is rebuilt four times a second.
 */

/** Renderer counters for the frame just drawn (`GameRenderer.counters`). */
export interface RenderCounters {
  calls: number;
  triangles: number;
  points: number;
  programs: number;
  geometries: number;
  textures: number;
}

/** What the overlay reads from the game each refresh. */
export interface PerfSource {
  quality(): QualityPreset;
  counters(): RenderCounters;
  particles(): { alive: number; capacity: number } | null;
}

/** Ring buffer of frame times (ms) with window statistics; allocates nothing after construction. */
export class FrameWindow {
  private readonly buf: Float32Array;
  private readonly scratch: Float32Array;
  private n = 0;
  private next = 0;

  constructor(readonly size = 240) {
    this.buf = new Float32Array(size);
    this.scratch = new Float32Array(size);
  }

  push(ms: number): void {
    this.buf[this.next] = ms;
    this.next = (this.next + 1) % this.size;
    if (this.n < this.size) this.n++;
  }

  get count(): number {
    return this.n;
  }

  avg(): number {
    if (this.n === 0) return 0;
    let s = 0;
    for (let i = 0; i < this.n; i++) s += this.buf[i];
    return s / this.n;
  }

  max(): number {
    let m = 0;
    for (let i = 0; i < this.n; i++) if (this.buf[i] > m) m = this.buf[i];
    return m;
  }

  /** Nearest-rank percentile (`p` in 0..1) of the samples held. Sorts a preallocated copy, in place. */
  percentile(p: number): number {
    if (this.n === 0) return 0;
    for (let i = 0; i < this.size; i++) this.scratch[i] = i < this.n ? this.buf[i] : Infinity;
    this.scratch.sort();
    return this.scratch[Math.min(this.n - 1, Math.max(0, Math.ceil(p * this.n) - 1))];
  }
}

const PRESET_LABEL: Record<QualityPreset, string> = { low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };
const ms = (v: number): string => v.toFixed(1);

/** The overlay's text lines, and whether the frame drew more than the preset budget. Pure (tested). */
export function perfLines(quality: QualityPreset, frames: FrameWindow, c: RenderCounters, particles: { alive: number; capacity: number } | null): { lines: string[]; overBudget: boolean } {
  const avg = frames.avg();
  const budget = DRAW_BUDGET[quality];
  const lines = [
    `KZS perf · ${PRESET_LABEL[quality]}`,
    `FPS ${avg > 0 ? Math.round(1000 / avg) : 0} · frame ${ms(avg)} avg · ${ms(frames.percentile(0.99))} p99 · ${ms(frames.max())} max`,
    `draws ${c.calls} / ${budget} · tris ${(c.triangles / 1000).toFixed(0)}k`,
    particles ? `particles ${particles.alive} / ${particles.capacity}` : 'particles —',
    `geo ${c.geometries} · tex ${c.textures} · prog ${c.programs}`,
  ];
  return { lines, overBudget: c.calls > budget };
}

/** Seconds between text refreshes. */
const REFRESH = 0.25;

export class PerfOverlay {
  private readonly el: HTMLDivElement;
  private readonly frames = new FrameWindow();
  private since = 0;
  private shown: boolean;

  constructor(parent: HTMLElement, private readonly source: PerfSource, visible: boolean) {
    this.el = document.createElement('div');
    this.el.className = 'perf-overlay';
    this.el.setAttribute('aria-hidden', 'true');
    this.shown = visible;
    this.el.hidden = !visible;
    parent.appendChild(this.el);
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'F3') return;
      e.preventDefault();
      this.toggle();
    });
  }

  get visible(): boolean {
    return this.shown;
  }

  toggle(): void {
    this.shown = !this.shown;
    this.el.hidden = !this.shown;
    this.since = REFRESH;
  }

  /** After the frame is rendered: `dt` is the wall time since the previous frame, in seconds. */
  frame(dt: number): void {
    this.frames.push(dt * 1000);
    if (!this.shown) return;
    this.since += dt;
    if (this.since < REFRESH) return;
    this.since = 0;
    const { lines, overBudget } = perfLines(this.source.quality(), this.frames, this.source.counters(), this.source.particles());
    this.el.textContent = lines.join('\n');
    this.el.classList.toggle('over', overBudget);
  }
}
