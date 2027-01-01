import { describe, expect, it } from 'vitest';
import { FlashMeter } from '../src/dev/flashMeter';

const W = 48, H = 27, FPS = 30;
type Color = readonly [number, number, number];
const DARK: Color = [20, 20, 30], WHITE: Color = [255, 255, 255], RED: Color = [255, 0, 0];

/** Two seconds of a picture whose patch of `cells` columns × `rows` changes `perSecond` times to `lit` and back. */
function play(meter: FlashMeter, lit: Color, perSecond: number, cols: number, rows: number, dark: Color = DARK): void {
  for (let f = 0; f < FPS * 2; f++) {
    const on = Math.floor((f / FPS) * perSecond * 2) % 2 === 1;
    const rgba = new Uint8ClampedArray(W * H * 4);
    for (let i = 0; i < W * H; i++) {
      const c = on && i % W < cols && Math.floor(i / W) < rows ? lit : dark;
      rgba.set([...c, 255], i * 4);
    }
    meter.push(rgba);
  }
}
const measure = (...a: Parameters<typeof play> extends [unknown, ...infer R] ? R : never) => { const m = new FlashMeter(W, H, FPS); play(m, ...a); return m.worst(); };

/** WCAG 2.3.1: no more than three flashes in any second, unless they are small, dim or not opposed. */
describe('the meter of flashes', () => {
  it('counts the flashes of a whole screen', () => {
    expect(measure(WHITE, 3, W, H).general).toBe(3);
    expect(measure(WHITE, 6, W, H).general).toBeGreaterThan(4);
  });

  it('leaves out what is small: under a quarter of a tenth of a turn of the eye', () => {
    expect(measure(WHITE, 6, 7, 4).general).toBe(0);
    expect(measure(WHITE, 6, 9, 5).general).toBeGreaterThan(3);
  });

  it('leaves out what hardly changes', () => expect(measure([60, 60, 70], 6, W, H).general).toBe(0));

  it('a slow fade up and down is one flash, not one per frame', () => {
    const m = new FlashMeter(W, H, FPS);
    for (let f = 0; f <= FPS; f++) m.push(new Uint8ClampedArray(W * H * 4).fill(Math.round(250 * Math.sin((f / FPS) * Math.PI))));
    expect(m.worst().general).toBe(1);
  });

  it('what only moves across the picture, even fast, is one flash in each place', () => {
    const m = new FlashMeter(W, H, FPS);
    for (let f = 0; f < FPS; f++) {
      const rgba = new Uint8ClampedArray(W * H * 4);
      for (let i = 0; i < W * H; i++) rgba.set([...((i % W) >= f * 4 && (i % W) < f * 4 + 12 ? WHITE : DARK), 255], i * 4);
      m.push(rgba);
    }
    expect(m.worst().general).toBe(1);
  });

  it('counts saturated red apart, even where its light is low', () => {
    expect(measure(RED, 5, W, H, [0, 0, 0]).red).toBeGreaterThan(3);
    expect(measure([0, 255, 0], 5, W, H, [0, 0, 0]).red).toBe(0);
  });
});
