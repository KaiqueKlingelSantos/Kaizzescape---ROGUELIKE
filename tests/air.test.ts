import { describe, expect, it } from 'vitest';
import { AIR, AIR_RULES, type AirKind } from '../src/data/air';
import { BIOMES } from '../src/data/biomes';
import { Air } from '../src/render/air';
import { ParticleSystem } from '../src/render/particles';

/** The air of each world (docs/world-map-overhaul/PROJETO.md §8). */
const all = BIOMES.filter((b) => b.implemented);
const hue = (c: number) => {
  const r = (c >> 16) / 255, g = ((c >> 8) & 255) / 255, b = (c & 255) / 255, max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  if (d / (max || 1) < 0.35) return null; // too grey to read as a color
  return ((max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360;
};
const manner = (k: AirKind) => `${k.shape}:${Math.sign(Math.round(k.rise * 10))}:${Math.hypot(k.wind[0], k.wind[1]) > 0.3 ? 'wind' : 'still'}`;

describe('The air of each world', () => {
  it('every world has at least two things in its air, and no two worlds the same set', () => {
    const sets = all.map((b) => AIR[b.id].kinds.map(manner).sort().join(' '));
    for (const b of all) expect(AIR[b.id].kinds.length, b.id).toBeGreaterThanOrEqual(2);
    expect(new Set(sets).size).toBe(sets.length);
  });

  it('is small over the floor, keeps mist off it, and stays clear of the colors of a warning', () => {
    for (const b of all) for (const k of AIR[b.id].kinds) {
      if (k.over !== 'beyond') { expect(k.size, `${b.id} ${k.id}`).toBeLessThanOrEqual(AIR_RULES.largest); } else expect(k.size > AIR_RULES.largest ? k.hdr : 0, `${b.id} ${k.id} is dim`).toBeLessThanOrEqual(0.2);
      expect(k.hdr).toBeLessThanOrEqual(1.8);
      const h = hue(k.color);
      if (h !== null) expect(h > 14 && h < 300, `${b.id} ${k.id} hue ${h}`).toBe(true);
    }
  });

  it('never holds more than its share of the particles, and thins in a fight', () => {
    for (const b of all) {
      const count = (fight: boolean) => {
        const p = new ParticleSystem(2500), air = new Air(b.id), floor = (x: number) => x > 0;
        let most = 0;
        for (let i = 0; i < 60 * 30; i++) { air.update(1 / 60, p, 0, 0, -1.6, floor, fight); p.update(1 / 60); most = Math.max(most, p.alive); }
        p.dispose();
        return most;
      };
      const quiet = count(false), fight = count(true);
      expect(quiet, b.id).toBeGreaterThan(12);
      expect(quiet, b.id).toBeLessThanOrEqual(AIR_RULES.most);
      expect(fight, b.id).toBeLessThan(quiet * 0.8);
    }
  });

  it('puts each thing where it belongs', () => {
    const seen: Array<[number, number, number]> = [];
    const p = { density: 1, emit: (x: number, _y: number, h: number, ...rest: number[]) => seen.push([x, h, rest[5]]) } as unknown as ParticleSystem;
    for (const b of all) {
      seen.length = 0;
      const air = new Air(b.id);
      for (let i = 0; i < 60 * 60; i++) air.update(1 / 60, p, 0, 0, -1.6, (x) => x > 0, false);
      expect(seen.length).toBeGreaterThan(60);
      for (const [x, h, size] of seen) {
        if (x > 0) { expect(size).toBeLessThanOrEqual(AIR_RULES.largest); expect(h).toBeGreaterThan(0); } else expect(h).toBeGreaterThan(-1.7);
      }
    }
  });
});
