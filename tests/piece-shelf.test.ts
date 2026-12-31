import { describe, expect, it } from 'vitest';
import { LEVEL_KITS } from '../src/render/kits';
import { PieceShelves } from '../src/render/kits/shelves';
import { LevelView } from '../src/render/level';
import { defaultProfile } from '../src/save/save';
import { makeExpeditionRun } from '../src/meta/runSetup';
import { worldForRun } from '../src/sim/floorFlow';

const CITADEL = 'biome.crimson_citadel', VOID = 'biome.void_dimension', RUINS = 'biome.arcane_ruins';

describe('Sculpted pieces kept between floors (PRF-2)', () => {
  it('carves a piece once per form, and gives another form its own', () => {
    const kit = new PieceShelves().kit(CITADEL)!;
    expect(kit.wallHigh(false, true)).toBe(kit.wallHigh(false, true));
    expect(kit.wallHigh(true, true)).not.toBe(kit.wallHigh(false, true));
    expect(kit.wallLow(false)).not.toBe(kit.wallLow(true));
    const [id] = Object.keys(kit.landmarks) as Array<keyof typeof kit.landmarks>;
    expect(kit.landmarks[id]!()).toBe(kit.landmarks[id]!());
  });

  it('keeps one function where a kit has one, so shapes that share a run still share a draw', () => {
    const kit = new PieceShelves().kit(RUINS)!;
    expect(kit.runs!.stacks).toBe(kit.runs!.carrels);
  });

  it('holds two worlds and lets the oldest go', () => {
    const shelves = new PieceShelves();
    const first = shelves.kit(CITADEL)!.wallLow(true);
    shelves.kit(VOID);
    expect(shelves.kit(CITADEL)!.wallLow(true)).toBe(first);
    shelves.kit(RUINS); // the Void is the oldest now
    expect(shelves.kit(CITADEL)!.wallLow(true)).toBe(first);
    shelves.kit(VOID); shelves.kit(RUINS);
    expect(shelves.kit(CITADEL)!.wallLow(true)).not.toBe(first);
  });

  it('works ahead a little at a time: one piece at least, no more once the time is spent, nothing left at the end', () => {
    const shelves = new PieceShelves();
    let clock = 0;
    const tick = () => (clock += 5);
    shelves.expect(VOID, true);
    const all = shelves.waiting;
    expect(all).toBeGreaterThan(15);
    shelves.work(1, tick);
    expect(shelves.waiting).toBe(all - 1);
    while (shelves.waiting) shelves.work(12, tick);
    shelves.expect(VOID, true); // asked again: all there
    expect(shelves.waiting).toBe(0);
    shelves.expect('biome.hearth', true);
    shelves.expect('biome.nowhere', true);
    expect(shelves.waiting).toBe(0);
  });

  it('a world that is no longer expected gives way to the one that is', () => {
    const shelves = new PieceShelves();
    shelves.expect(VOID, true);
    const some = shelves.waiting;
    shelves.expect(CITADEL, true);
    expect(shelves.waiting).toBeLessThan(some * 2 - 10);
  });

  it.each(Object.keys(LEVEL_KITS).filter((id) => id !== 'biome.hearth'))('%s: two floors on the same pieces leave them as they were carved', (biome) => {
    const shelves = new PieceShelves(), kit = shelves.kit(biome)!;
    shelves.expect(biome, true);
    shelves.work(Infinity);
    const before = shelves.pieces(biome).map((g) => ({ g, names: Object.keys(g.attributes).join(), index: g.index, sum: Array.from(g.getAttribute('position').array).reduce((a, b) => a + b, 0), range: { ...g.drawRange } }));
    for (const seed of [3, 91]) {
      const w = worldForRun(makeExpeditionRun(defaultProfile(), 'char.kaizz', seed, biome));
      new LevelView(w.floor, w.biome, 'medium', kit).dispose();
    }
    for (const b of before) {
      expect(Object.keys(b.g.attributes).join()).toBe(b.names);
      expect(b.g.index).toBe(b.index);
      expect({ ...b.g.drawRange }).toEqual(b.range);
      expect(Array.from(b.g.getAttribute('position').array).reduce((a, c) => a + c, 0)).toBe(b.sum);
    }
  });
});
