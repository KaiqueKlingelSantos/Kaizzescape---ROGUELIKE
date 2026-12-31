import { describe, expect, it } from 'vitest';
import { SURFACE_LOOK } from '../src/data/surfaces';
import { defaultProfile } from '../src/save/save';
import { makeExpeditionRun } from '../src/meta/runSetup';
import { worldForRun } from '../src/sim/floorFlow';
import { planComposition } from '../src/render/composition';
import { bakeGroundMap, TEXELS_PER_TILE } from '../src/render/groundMap';
import { groundDistance } from '../src/render/level';
import { noise3 } from '../src/render/sculpt';
import { Tile } from '../src/world/tilemap';

// The quick ways of building a floor must give what the plain definitions give (PRF-2: docs/quality-audit/TECNICA.md).
const floorOf = (biome: string, seed: number) => worldForRun(makeExpeditionRun(defaultProfile(), 'char.kaizz', seed, biome)).floor;
const FLOORS = [['biome.forgotten_forest', 4], ['biome.crimson_citadel', 11], ['biome.void_dimension', 23]] as const;

describe('Floor building', () => {
  it.each(FLOORS)('%s: the ground map is dark at the foot of walls by the distance to the nearest one', (biome, seed) => {
    const floor = floorOf(biome, seed), { map } = floor, T = TEXELS_PER_TILE, reach = 1.15;
    const baked = bakeGroundMap(floor, planComposition(floor), SURFACE_LOOK[biome], [], []);
    const solid = (x: number, y: number) => map.get(x, y) === Tile.Wall || map.get(x, y) === Tile.SecretWall;
    let wrong = 0;
    for (let py = 0; py < baked.height; py++) for (let px = 0; px < baked.width; px++) {
      const x = (px + 0.5) / T, y = (py + 0.5) / T, tx = Math.floor(x), ty = Math.floor(y);
      let near = reach;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (solid(tx + dx, ty + dy)) {
        near = Math.min(near, Math.hypot(Math.max(tx + dx - x, 0, x - (tx + dx + 1)), Math.max(ty + dy - y, 0, y - (ty + dy + 1))));
      }
      const open = near / reach;
      if (baked.data[(py * baked.width + px) * 4 + 3] !== Math.round(255 * open * (2 - open))) wrong++;
    }
    expect(wrong).toBe(0);
  });

  it.each(FLOORS)('%s: the distance to the ground is the plain search\'s', (biome, seed) => {
    const { map } = floorOf(biome, seed), got = groundDistance(map, 3);
    let wrong = 0;
    for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
      let d = 4;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (map.get(x + dx, y + dy) !== Tile.Wall) d = Math.min(d, Math.max(Math.abs(dx), Math.abs(dy)));
      if (got[y * map.width + x] !== d) wrong++;
    }
    expect(wrong).toBe(0);
  });

  it('the painter\'s noise is smooth value noise: exact on known points, whole at the lattice, in [0, 1]', () => {
    expect([noise3(0.3, 1.7, -2.4, 5), noise3(-11.25, 40.5, 3.125), noise3(100.01, -7.9, 0.5, 9)]).toEqual([0.38880490150636926,0.2579151697009934,0.47580548704190107]);
    for (let i = 0; i < 500; i++) { const n = noise3(i * 0.37 - 60, i * 0.91, i * -0.13, i % 7); expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThanOrEqual(1); }
  });
});
