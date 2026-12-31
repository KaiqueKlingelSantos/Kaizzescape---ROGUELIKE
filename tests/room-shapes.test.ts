import { describe, expect, it } from 'vitest';
import { streamFor } from '../src/core/rng';
import { BIOME_BY_ID } from '../src/data/biomes';
import { ROOM_SHAPES, SHAPE_RULES, type RoomShapeId } from '../src/data/roomShapes';
import { generateFloor, GEN, validateFloor, type Floor, type Room } from '../src/world/dungeon';
import { cellsAxis, planShape, shapeMask } from '../src/world/roomShapes';
import { Tile, type TileMap } from '../src/world/tilemap';

/**
 * World Evolution W3b (docs/world/PROCEDURAL_GENERATION.md §4): Forest fight rooms take a shape (glade, grove, ridge,
 * hollow) from their own seed stream. The full 10,000-seed batch is `KZS_SHAPE_SEEDS=10000 npx vitest run
 * tests/room-shapes.test.ts`; `npm test` runs 1,000.
 */
const forest = BIOME_BY_ID.get('biome.forgotten_forest')!;
const SHAPES: RoomShapeId[] = ['glade', 'grove', 'ridge', 'hollow'];
const BATCH = Number(process.env.KZS_SHAPE_SEEDS ?? 1000);
const seedOf = (i: number) => (i * 2654435761) >>> 0;
const isFight = (r: Room) => r.type === 'combat' || r.type === 'elite';

function walkableIn(map: TileMap, r: Room): number {
  let n = 0;
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (map.walkableAt(x, y)) n++;
  return n;
}

/** Walkable tiles of the room reached from one door, without leaving the room's rectangle. */
function floodFromDoor(map: TileMap, r: Room, door: Room['doors'][number]): number {
  const mid = door.tiles[1];
  const sx = Math.min(Math.max(mid.x, r.x), r.x + r.w - 1);
  const sy = Math.min(Math.max(mid.y, r.y), r.y + r.h - 1);
  const seen = new Set<number>();
  const stack = [sy * map.width + sx];
  while (stack.length) {
    const idx = stack.pop()!;
    if (seen.has(idx)) continue;
    const x = idx % map.width;
    const y = (idx / map.width) | 0;
    if (x < r.x || y < r.y || x >= r.x + r.w || y >= r.y + r.h) continue;
    if (!map.isWalkableTile(map.tiles[idx])) continue;
    seen.add(idx);
    stack.push(idx + 1, idx - 1, idx + map.width, idx - map.width);
  }
  return seen.size;
}

/** Everything a floor is made of: tiles, ownership, rooms, doors, spawn points, waves (ids and positions), rewards. */
function floorDigest(f: Floor): number {
  let h = 2166136261;
  const mix = (v: number) => { h = Math.imul(h ^ (v | 0), 16777619); };
  for (let i = 0; i < f.map.tiles.length; i++) { mix(f.map.tiles[i]); mix(f.map.roomOf[i]); }
  mix(f.attempts);
  for (const r of f.rooms) {
    for (const c of r.type) mix(c.charCodeAt(0));
    mix(r.x); mix(r.y); mix(r.w); mix(r.h); mix(r.depth);
    for (const c of r.reward) mix(c.charCodeAt(0));
    for (const d of r.doors) { mix(d.toRoom); mix(d.secret ? 1 : 0); for (const t of d.tiles) { mix(t.x); mix(t.y); } }
    for (const p of r.spawnPoints) { mix(p.x * 2); mix(p.y * 2); }
    for (const w of r.waves) for (const s of w) { for (const c of s.enemyId) mix(c.charCodeAt(0)); mix(s.elite ? 1 : 0); mix(Math.round(s.x * 10)); mix(Math.round(s.y * 10)); }
  }
  return h >>> 0;
}

/**
 * 500 seeds per biome. First digested with the generator as it was before the shape stage existed (2026-12-16,
 * 0f5c106); re-digested on 2026-12-22 when rooms were sealed beside their doors (KZS-065): against the old generator,
 * floors differ only by corridor tiles turned into wall, and about 7 % of seeds validate on an earlier attempt.
 * Biomes with a shape table are generated with `shapes: false`: the plain floor under the shapes is the floor of before.
 */
const GOLDEN: Array<[string, boolean, number]> = [
  ['biome.forgotten_forest', false, 102982481],
  ['biome.abyssal_catacombs', false, 3266134356],
  ['biome.crimson_citadel', false, 962779995],
  ['biome.arcane_ruins', false, 1836222517],
  ['biome.void_dimension', false, 1327083008],
  ['biome.void_dimension', true, 2959568022],
  ['biome.prison_heart', false, 3019793975],
];

describe('Room shapes (World Evolution W3b)', () => {
  it('every world but the authored Prison Heart has shapes; the Forest shapes fight rooms, with every shape weighted', () => {
    expect(Object.keys(ROOM_SHAPES)).toEqual([forest.id, 'biome.abyssal_catacombs', 'biome.crimson_citadel', 'biome.arcane_ruins', 'biome.void_dimension']);
    const table = ROOM_SHAPES[forest.id];
    expect(Object.keys(table).sort()).toEqual(['boss', 'combat', 'elite', 'event', 'shop', 'start', 'treasure']);
    expect(table.boss!.map((e) => e.id)).toEqual(['rootring']);
    for (const entries of [table.combat, table.elite]) {
      expect(entries!.map((e) => e.id).sort()).toEqual([...SHAPES].sort());
      for (const e of entries!) expect(e.weight).toBeGreaterThan(0);
    }
  });

  it(`${BATCH} Forest seeds: every invariant holds, generation p99 < 50 ms, every shape drawn, fight rooms 80-92 % open`, () => {
    const times: number[] = [];
    const count: Record<string, number> = {};
    const open: Record<string, number> = {};
    let fights = 0;
    let shaped = 0;
    let openSum = 0;
    for (let i = 1; i <= BATCH; i++) {
      const t0 = performance.now();
      const floor = generateFloor(seedOf(i), forest);
      times.push(performance.now() - t0);
      expect(validateFloor(floor)).toEqual([]);
      for (const r of floor.rooms) {
        if (!isFight(r)) continue;
        fights++;
        expect(r.spawnPoints.length).toBeGreaterThanOrEqual(GEN.minSpawnPoints);
        if (!r.shape) continue;
        shaped++;
        const share = walkableIn(floor.map, r) / (r.w * r.h);
        count[r.shape] = (count[r.shape] ?? 0) + 1;
        open[r.shape] = (open[r.shape] ?? 0) + share;
        openSum += share;
      }
    }
    times.sort((a, b) => a - b);
    expect(times[Math.floor(times.length * 0.99)]).toBeLessThan(50);
    expect(shaped / fights).toBeGreaterThanOrEqual(0.95); // a mask is reverted only when it would break a rule
    for (const s of SHAPES) {
      expect(count[s] / shaped, `${s} share of shaped rooms`).toBeGreaterThanOrEqual(0.15);
      const mean = open[s] / count[s];
      expect(mean, `${s} open share`).toBeGreaterThanOrEqual(0.8);
      expect(mean, `${s} open share`).toBeLessThanOrEqual(0.92);
    }
    expect(openSum / shaped).toBeGreaterThanOrEqual(0.8);
    expect(openSum / shaped).toBeLessThanOrEqual(0.92);
  }, 600_000);

  it('the shape stage draws from its own stream: graph, rooms, rewards and wave enemies are the same without it', () => {
    for (let i = 1; i <= 200; i++) {
      const a = generateFloor(seedOf(i), forest);
      const b = generateFloor(seedOf(i), forest, undefined, { shapes: false });
      expect(a.attempts).toBe(b.attempts);
      expect(a.rooms.length).toBe(b.rooms.length);
      a.rooms.forEach((ra, k) => {
        const rb = b.rooms[k];
        expect(rb.shape).toBeUndefined();
        expect([ra.type, ra.x, ra.y, ra.w, ra.h, ra.depth, ra.reward]).toEqual([rb.type, rb.x, rb.y, rb.w, rb.h, rb.depth, rb.reward]);
        expect(ra.doors).toEqual(rb.doors);
        expect(ra.waves.map((w) => w.map((s) => [s.enemyId, s.elite]))).toEqual(rb.waves.map((w) => w.map((s) => [s.enemyId, s.elite])));
        if (ra.shape) return;
        // A room left a rectangle is untouched: same tiles, spawn points and spawn positions.
        expect(ra.spawnPoints).toEqual(rb.spawnPoints);
        expect(ra.waves).toEqual(rb.waves);
        for (let y = ra.y; y < ra.y + ra.h; y++) for (let x = ra.x; x < ra.x + ra.w; x++) expect(a.map.get(x, y)).toBe(b.map.get(x, y));
      });
    }
  }, 120_000);

  it('every biome without a table, and the shaped ones with shapes off, generate exactly the floors of before the stage (500 seeds each)', () => {
    const got: typeof GOLDEN = [];
    // Without their squads (GROUP_FIGHTS.md), which only choose who stands in a wave: see encounters.test.ts.
    for (const [id, rift] of GOLDEN) {
      let h = 2166136261;
      for (let s = 1; s <= 500; s++) {
        const floor = generateFloor(seedOf(s), { ...BIOME_BY_ID.get(id)!, squads: undefined }, undefined, { rift, shapes: !(id in ROOM_SHAPES) });
        expect(floor.rooms.every((r) => r.shape === undefined)).toBe(true);
        // What stands in a staged secret room came later (tests/secrets.test.ts): with it taken out, nothing else moved.
        for (const r of floor.rooms) for (const c of r.scene?.cells ?? []) floor.map.tiles[c.tile] = Tile.Floor;
        // So did the posts of a mechanism (tests/mechanisms.test.ts).
        for (const t of floor.mechanism?.tiles ?? []) floor.map.tiles[t] = Tile.Floor;
        h = Math.imul(h ^ floorDigest(floor), 16777619);
      }
      got.push([id, rift, h >>> 0]);
    }
    expect(got).toEqual(GOLDEN);
  }, 300_000);

  it('every door of a shaped room reaches every walkable tile of that room', () => {
    let checked = 0;
    for (let i = 1; i <= 300; i++) {
      const floor = generateFloor(seedOf(i), forest);
      for (const r of floor.rooms) {
        if (!r.shape) continue;
        const total = walkableIn(floor.map, r);
        for (const d of r.doors) { expect(floodFromDoor(floor.map, r, d)).toBe(total); checked++; }
      }
    }
    expect(checked).toBeGreaterThan(1000);
  }, 120_000);

  it('the same seed gives the same shaped floor', () => {
    let shapedRooms = 0;
    for (let i = 1; i <= 20; i++) {
      const a = generateFloor(seedOf(i), forest);
      expect(floorDigest(generateFloor(seedOf(i), forest))).toBe(floorDigest(a));
      expect(a.rooms.map((r) => r.shape)).toEqual(generateFloor(seedOf(i), forest).rooms.map((r) => r.shape));
      shapedRooms += a.rooms.filter((r) => r.shape).length;
    }
    expect(shapedRooms).toBeGreaterThan(40);
  });

  /** Inside the door's approach: up to 5 tiles straight in from the door, one tile either side of it, or within 2.5 of a door tile. */
  function inApproach(d: Room['doors'][number], x: number, y: number): boolean {
    const m = d.tiles[1];
    const [nx, ny] = ({ n: [0, 1], s: [0, -1], e: [-1, 0], w: [1, 0] } as const)[d.dir];
    const depth = (x - m.x) * nx + (y - m.y) * ny;
    const lateral = Math.abs(nx !== 0 ? y - m.y : x - m.x);
    if (depth >= 1 && depth <= 5 && lateral <= 2) return true;
    return d.tiles.some((t) => Math.hypot(t.x - x, t.y - y) < 2.5);
  }

  it('masks stay inside the room and keep clear of the doors, their 5-tile approach and the center', () => {
    for (let i = 1; i <= 200; i++) {
      const floor = generateFloor(seedOf(i), forest, undefined, { shapes: false });
      for (const r of floor.rooms) {
        if (!isFight(r)) continue;
        for (const s of SHAPES) {
          const cells = shapeMask(s, r, streamFor(seedOf(i) + r.index, 'test'));
          expect(cells.length, `${s} changes the room`).toBeGreaterThan(0);
          for (const c of cells) {
            expect(c.x >= r.x && c.x < r.x + r.w && c.y >= r.y && c.y < r.y + r.h).toBe(true);
            expect(Math.hypot(c.x - r.cx, c.y - r.cy)).toBeGreaterThanOrEqual(2.5);
            for (const d of r.doors) expect(inApproach(d, c.x, c.y), `${s} cell ${c.x},${c.y} in the approach of door ${d.dir}`).toBe(false);
          }
        }
      }
    }
  }, 120_000);

  it('a shaped room keeps the main feature of its shape (doors cannot erase a ridge, colonnade or stepped wall)', () => {
    // Per-shape minimum of mask cells for the feature to read: a ridge or stepped wall is a line, a grove two lines.
    const min: Partial<Record<RoomShapeId, number>> = { glade: 8, grove: 5, ridge: 8, hollow: 10 };
    const seen: Record<string, number[]> = {};
    for (let i = 1; i <= 300; i++) {
      const floor = generateFloor(seedOf(i), forest);
      for (const r of floor.rooms) {
        if (!r.shape) continue;
        const obstacles = r.shapeCells?.length ?? 0;
        if (r.shape === 'grove' || r.shape === 'ridge') expect(obstacles, `${r.shape} room ${r.index} seed ${i}`).toBeGreaterThanOrEqual(min[r.shape]!);
        (seen[r.shape] ??= []).push(obstacles);
      }
    }
    // The fight shapes, plus the Forest's one arena and one quiet outline (their own test: world-shapes).
    expect(Object.keys(seen).sort()).toEqual([...SHAPES, 'glen', 'rootring'].sort());
  }, 120_000);

  it('a plan reports how much of its feature survived the safety rules, and picks the placement that keeps most', () => {
    for (let i = 1; i <= 100; i++) {
      const floor = generateFloor(seedOf(i), forest, undefined, { shapes: false });
      for (const r of floor.rooms) {
        if (!isFight(r)) continue;
        for (const s of SHAPES) {
          const plan = planShape(s, r, streamFor(seedOf(i) + r.index, 'plan'));
          expect(plan.keptShare).toBeGreaterThanOrEqual(0);
          expect(plan.keptShare).toBeLessThanOrEqual(1);
          expect(plan.cells).toEqual(shapeMask(s, r, streamFor(seedOf(i) + r.index, 'plan')));
        }
      }
    }
  });

  it('cellsAxis gives the direction a set of cells runs in; ridge roots follow it, whatever the room proportions', () => {
    const W = 20;
    const line = (horizontal: boolean) => {
      const cells: number[] = [];
      for (let a = 2; a < 10; a++) for (let b = 4; b < 6; b++) cells.push(horizontal ? b * W + a : a * W + b);
      return cells;
    };
    expect(cellsAxis(line(true), W)).toBe('x');
    expect(cellsAxis(line(false), W)).toBe('y');
    expect(cellsAxis([4 * W + 4], W)).toBeNull();
    expect(cellsAxis([], W)).toBeNull();
    // Every real ridge is a straight line of the rule's thickness across its axis, and some run along the room's
    // short side (so the room's proportions cannot stand in for the axis).
    let rooms = 0;
    let shortSide = 0;
    for (let i = 1; i <= 200; i++) {
      const floor = generateFloor(seedOf(i), forest);
      const W2 = floor.map.width;
      for (const r of floor.rooms) {
        if (r.shape !== 'ridge') continue;
        const cells = r.shapeCells!;
        const axis = cellsAxis(cells, W2);
        expect(axis, `ridge room ${r.index} seed ${i}`).not.toBeNull();
        const across = new Set(cells.map((c) => (axis === 'x' ? Math.floor(c / W2) : c % W2)));
        expect(across.size, `ridge room ${r.index} seed ${i}`).toBe(SHAPE_RULES.ridge.thickness);
        rooms++;
        if (r.w !== r.h && (axis === 'x') !== (r.w > r.h)) shortSide++;
      }
    }
    expect(rooms).toBeGreaterThan(50);
    expect(shortSide).toBeGreaterThan(0);
  }, 120_000);

  it('shaped rooms keep the hazard patch mechanic: same share of fight rooms with a patch, similar patch size', () => {
    const tally = { plain: { rooms: 0, withPatch: 0, tiles: 0 }, shaped: { rooms: 0, withPatch: 0, tiles: 0 } };
    const count = (floor: Floor, which: 'plain' | 'shaped') => {
      for (const r of floor.rooms) {
        if (!isFight(r)) continue;
        let n = 0;
        for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (floor.map.get(x, y) === Tile.Hazard) n++;
        const t = tally[which];
        t.rooms++;
        if (n > 0) t.withPatch++;
        t.tiles += n;
      }
    };
    for (let i = 1; i <= 1000; i++) {
      count(generateFloor(seedOf(i), forest, 'floor', { shapes: false }), 'plain');
      count(generateFloor(seedOf(i), forest), 'shaped');
    }
    const share = (t: typeof tally.plain) => t.withPatch / t.rooms;
    const size = (t: typeof tally.plain) => t.tiles / Math.max(1, t.withPatch);
    expect(share(tally.plain)).toBeGreaterThan(0.2);
    expect(Math.abs(share(tally.shaped) - share(tally.plain))).toBeLessThan(0.05);
    expect(size(tally.shaped) / size(tally.plain)).toBeGreaterThan(0.8);
  }, 120_000);

  it('rooms without a fight take no fight shape; Thornveil always has the root ring', () => {
    for (let i = 1; i <= 200; i++) {
      const floor = generateFloor(seedOf(i), forest);
      for (const r of floor.rooms) if (!isFight(r)) expect(r.type === 'boss' ? ['rootring'] : [undefined, 'glen']).toContain(r.shape);
    }
  });
});
