import { describe, expect, it } from 'vitest';
import { BIOME_BY_ID } from '../src/data/biomes';
import { LANDMARKS, SURFACE_LOOK } from '../src/data/surfaces';
import { bakeGroundMap } from '../src/render/groundMap';
import { ISO } from '../src/render/isoCamera';
import { LEVEL_KITS } from '../src/render/kits';
import { triangles } from '../src/render/sculpt';
import { planLandmarks, underLandmark } from '../src/render/landmarks';
import { planComposition } from '../src/render/composition';
import { generateFloor } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';

/** Focal pieces and the kits that draw them (docs/visual-overhaul/BIOME_REDESIGN.md §3–4). */
const walk = (t: number) => t !== Tile.Wall && t !== Tile.SecretWall;
const forest = BIOME_BY_ID.get('biome.forgotten_forest')!;
const floorsOf = (b: typeof forest) => Array.from({ length: 40 }, (_, i) => generateFloor(i * 977 + 1, b));
const plan = (f: ReturnType<typeof generateFloor>) => planLandmarks(f, ISO.pitchDeg);

describe.each(['biome.forgotten_forest', 'biome.abyssal_catacombs', 'biome.crimson_citadel', 'biome.arcane_ruins', 'biome.void_dimension', 'biome.prison_heart'])('landmarks of %s', (id) => {
  const biome = BIOME_BY_ID.get(id)!;
  const floors = floorsOf(biome);

  it('stand on wall tiles only, and leave the map untouched', () => {
    for (const f of floors) {
      const before = f.map.tiles.slice();
      for (const m of plan(f)) {
        for (let y = 0; y < f.map.height; y++) for (let x = 0; x < f.map.width; x++) {
          if (underLandmark(m, x, y, 0)) expect(f.map.get(x, y), `${m.spec.id} seed ${f.seed}`).toBe(Tile.Wall);
        }
      }
      expect(f.map.tiles).toEqual(before);
    }
  });

  it('never hide walkable ground from the camera', () => {
    const tan = Math.tan((ISO.pitchDeg * Math.PI) / 180);
    for (const f of floors) for (const m of plan(f)) {
      // A tile is hidden when the line of sight from its middle, which runs along (+1, +1), meets the piece's back.
      const run = ((m.spec.height * m.s) / tan) * Math.SQRT1_2;
      const top = m.rot === 0;
      for (let y = 0; y < f.map.height; y++) for (let x = 0; x < f.map.width; x++) {
        if (!walk(f.map.get(x, y))) continue;
        const t = (top ? m.y - y - 0.5 : m.x - x - 0.5) - m.spec.depth * m.s;
        const across = (top ? x + 0.5 - m.x : y + 0.5 - m.y) + t;
        // One assertion per hidden tile, not per tile: a floor has thousands.
        if (t > 0 && t <= run && Math.abs(across) <= m.spec.halfWidth * m.s) expect.fail(`${m.spec.id} seed ${f.seed} hides tile ${x},${y}`);
      }
    }
  });

  it('are the same for the same seed', () => {
    expect(plan(floors[3])).toEqual(plan(generateFloor(floors[3].seed, biome)));
  });

  it('give almost every room a focal point, with at least three kinds for combat rooms', () => {
    const count: Record<string, [number, number]> = {};
    const kinds = new Set<string>();
    for (const f of floors) {
      const marks = plan(f);
      for (const r of f.rooms) {
        const c = (count[r.type] ??= [0, 0]);
        c[0]++;
        const m = marks.find((x) => x.room === r.index);
        if (m) { c[1]++; if (r.type === 'combat') kinds.add(m.spec.id); }
      }
    }
    for (const [type, [all, with_]] of Object.entries(count)) expect(with_ / all, type).toBeGreaterThanOrEqual(type === 'combat' ? 0.75 : 0.95);
    // The Prison Heart has two rooms and no combat rooms (its own test: prison-kit).
    if (count.combat) expect(kinds.size).toBeGreaterThanOrEqual(3);
  });
});

describe('ground map', () => {
  const f = generateFloor(1, forest);
  const look = SURFACE_LOOK[forest.id];
  const bake = () => bakeGroundMap(f, planComposition(f), look, [{ x: 20.5, y: 20.5, radius: 3, strength: 1, warm: true }], plan(f));

  it('is deterministic and lights only around its lights', () => {
    const a = bake();
    expect(bake().data).toEqual(a.data);
    const warm = (x: number, y: number) => a.data[(Math.floor((y / f.map.height) * a.height) * a.width + Math.floor((x / f.map.width) * a.width)) * 4 + 1];
    expect(warm(20.5, 20.5)).toBeGreaterThan(150);
    expect(warm(26.5, 20.5)).toBe(0);
  });
});

describe('level kits', () => {
  for (const [id, kit] of Object.entries(LEVEL_KITS)) {
    it(`${id}: every focal piece of the plan has a model within its planned size`, () => {
      for (const spec of LANDMARKS[id] ?? []) {
        const g = kit.landmarks[spec.id]!();
        g.computeBoundingBox();
        const b = g.boundingBox!;
        expect(triangles(g), spec.id).toBeLessThanOrEqual(spec.rooms[0] === 'boss' ? 7500 : 4500);
        expect(b.max.y, `${spec.id} height`).toBeLessThanOrEqual(spec.height + 0.7);
        expect(Math.max(b.max.x, -b.min.x), `${spec.id} width`).toBeLessThanOrEqual(spec.halfWidth * 1.25 + 0.6);
        // Roots may touch the room's edge, never reach into it.
        expect(b.max.z, `${spec.id} reach`).toBeLessThanOrEqual(1);
      }
    });

    it(`${id}: repeated pieces stay in budget and get lighter on Low`, () => {
      const pieces: Array<[string, (fine: boolean) => ReturnType<typeof kit.wallLow>, number]> = [
        ['wall', (q) => kit.wallHigh(false, q), 360], ['broken wall', (q) => kit.wallHigh(true, q), 500], ['low wall', kit.wallLow, 130],
        ['cliff', (q) => kit.cliff(1.6, q), 170], ['ring 0', (q) => kit.ring(0, q), 700], ['ring 1', (q) => kit.ring(1, q), 1000],
        ['glow', kit.glowDecor, 500], ['scatter', kit.scatter, 24],
        // The Hearth is one court: no fights, so no doors or obstacles.
        ...(BIOME_BY_ID.get(id)!.hub ? [] : [['pillar', kit.pillar, 500], ['run', kit.run, 520], ['door', kit.door, 600]] as Array<[string, typeof kit.pillar, number]>),
      ];
      for (const [name, build, max] of pieces) {
        const fine = triangles(build(true));
        expect(fine, name).toBeLessThanOrEqual(max);
        expect(triangles(build(false)), name).toBeLessThan(fine);
      }
    });
  }
});
