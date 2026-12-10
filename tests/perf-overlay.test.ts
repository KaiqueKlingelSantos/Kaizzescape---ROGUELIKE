import { describe, expect, it } from 'vitest';
import { FrameWindow, perfLines } from '../src/dev/perfOverlay';
import { DRAW_BUDGET } from '../src/data/quality';

// Phase 8: the debug performance overlay (`?debug=1&perf=1`, or F3 in a debug build). Its numbers come from a
// fixed-size frame window (no allocation per frame) and the renderer's counters.
describe('debug perf overlay (Phase 8)', () => {
  it('frame window: average, 99th percentile and worst frame of the samples it holds', () => {
    const w = new FrameWindow(100);
    for (let i = 1; i <= 100; i++) w.push(i);
    expect(w.count).toBe(100);
    expect(w.avg()).toBeCloseTo(50.5, 6);
    expect(w.percentile(0.99)).toBe(99);
    expect(w.max()).toBe(100);
  });

  it('frame window: before it fills it only counts what was pushed; then the oldest samples drop out', () => {
    const w = new FrameWindow(4);
    w.push(10);
    w.push(30);
    expect(w.count).toBe(2);
    expect(w.avg()).toBe(20);
    expect(w.max()).toBe(30);
    for (const ms of [1, 1, 1, 1]) w.push(ms);
    expect(w.count).toBe(4);
    expect(w.max()).toBe(1);
    expect(w.avg()).toBe(1);
  });

  it('frame window: an empty window reads zero', () => {
    const w = new FrameWindow(8);
    expect(w.avg()).toBe(0);
    expect(w.percentile(0.99)).toBe(0);
    expect(w.max()).toBe(0);
  });

  it('lines: preset, frame times, draw calls against the preset budget, particles and GPU objects', () => {
    const w = new FrameWindow(10);
    for (let i = 0; i < 10; i++) w.push(16.6);
    const counters = { calls: 120, triangles: 210_400, points: 812, programs: 37, geometries: 53, textures: 4 };
    const { lines, overBudget } = perfLines('ultra', w, counters, { alive: 812, capacity: 8000 });
    const text = lines.join('\n');
    expect(overBudget).toBe(false);
    expect(text).toContain('Ultra');
    expect(text).toContain('FPS 60');
    expect(text).toContain(`draws 120 / ${DRAW_BUDGET.ultra}`);
    expect(text).toContain('particles 812 / 8000');
    expect(text).toContain('geo 53');
    expect(text).toContain('prog 37');
  });

  it('lines: flags a frame that draws more than the preset budget', () => {
    const w = new FrameWindow(4);
    w.push(16);
    const counters = { calls: DRAW_BUDGET.low + 1, triangles: 1, points: 0, programs: 1, geometries: 1, textures: 1 };
    expect(perfLines('low', w, counters, null).overBudget).toBe(true);
    expect(perfLines('low', w, { ...counters, calls: DRAW_BUDGET.low }, null).overBudget).toBe(false);
  });
});
