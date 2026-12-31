import { describe, expect, it } from 'vitest';
import { streamFor } from '../src/core/rng';
import { BIOME_BY_ID } from '../src/data/biomes';
import { ROOM_SHAPES, SHAPE_RULES, type RoomShapeId } from '../src/data/roomShapes';
import { generateFloor, GEN, validateFloor, type Room } from '../src/world/dungeon';
import { planShape } from '../src/world/roomShapes';
import { Tile, type TileMap } from '../src/world/tilemap';

/**
 * The Catacombs' own room shapes (docs/world/PROCEDURAL_GENERATION.md §4.1): nave, apse and flooded crypt, on the
 * stage and safety rules of the Forest (tests/room-shapes.test.ts). `KZS_SHAPE_SEEDS=10000` runs the full batch.
 */
const catacombs = BIOME_BY_ID.get('biome.abyssal_catacombs')!;
const SHAPES: RoomShapeId[] = ['nave', 'apse', 'flooded'];
const BATCH = Number(process.env.KZS_SHAPE_SEEDS ?? 600);
const seedOf = (i: number) => (i * 2654435761) >>> 0;
const isFight = (r: Room) => r.type === 'combat' || r.type === 'elite';

function count(map: TileMap, r: Room, ok: (t: number) => boolean): number {
  let n = 0;
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (ok(map.get(x, y))) n++;
  return n;
}

/** Tiles of the room reached from its center over tiles `ok` accepts. */
function flood(map: TileMap, r: Room, ok: (t: number) => boolean): Set<number> {
  const seen = new Set<number>();
  const stack = [[r.cx, r.cy]];
  while (stack.length) {
    const [x, y] = stack.pop()!;
    const i = y * map.width + x;
    if (seen.has(i) || x < r.x || y < r.y || x >= r.x + r.w || y >= r.y + r.h || !ok(map.get(x, y))) continue;
    seen.add(i);
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return seen;
}

/** The room tile just inside a door's middle tile. */
function threshold(r: Room, d: Room['doors'][number]): [number, number] {
  const m = d.tiles[1];
  return [Math.min(Math.max(m.x, r.x), r.x + r.w - 1), Math.min(Math.max(m.y, r.y), r.y + r.h - 1)];
}

function eachShaped(n: number, f: (r: Room, map: TileMap, seed: number) => void): void {
  for (let i = 1; i <= n; i++) {
    const floor = generateFloor(seedOf(i), catacombs);
    for (const r of floor.rooms) if (r.shape) f(r, floor.map, i);
  }
}

describe('Catacomb room shapes', () => {
  it('fight rooms draw nave, apse and flooded crypt, none of them a Forest shape', () => {
    const table = ROOM_SHAPES[catacombs.id];
    expect(Object.keys(table).sort()).toEqual(['boss', 'combat', 'elite', 'event', 'shop', 'start', 'treasure']);
    for (const entries of [table.combat, table.elite]) expect(entries!.map((e) => e.id).sort()).toEqual([...SHAPES].sort());
    const forest = new Set(ROOM_SHAPES['biome.forgotten_forest'].combat!.map((e) => e.id));
    for (const s of SHAPES) expect(forest.has(s)).toBe(false);
  });

  it(`${BATCH} seeds: floors stay valid, nearly every fight room is shaped, each shape is common and open enough`, () => {
    const n: Record<string, number> = {};
    const open: Record<string, number> = {};
    const water: Record<string, number> = {};
    const times: number[] = [];
    let fights = 0;
    let shaped = 0;
    for (let i = 1; i <= BATCH; i++) {
      const t0 = performance.now();
      const floor = generateFloor(seedOf(i), catacombs);
      times.push(performance.now() - t0);
      expect(validateFloor(floor)).toEqual([]);
      for (const r of floor.rooms) {
        if (!isFight(r)) { expect(r.type === 'boss' ? ['belfry'] : [undefined, 'chapel']).toContain(r.shape); continue; }
        fights++;
        expect(r.spawnPoints.length).toBeGreaterThanOrEqual(GEN.minSpawnPoints);
        if (!r.shape) continue;
        shaped++;
        n[r.shape] = (n[r.shape] ?? 0) + 1;
        open[r.shape] = (open[r.shape] ?? 0) + count(floor.map, r, (t) => floor.map.isWalkableTile(t as never)) / (r.w * r.h);
        water[r.shape] = (water[r.shape] ?? 0) + count(floor.map, r, (t) => t === Tile.Hazard) / (r.w * r.h);
      }
    }
    times.sort((a, b) => a - b);
    console.log(`shaped ${(100 * shaped / fights).toFixed(1)} % of ${fights}`, ...SHAPES.map((s) => `| ${s} ${(100 * n[s] / fights).toFixed(1)} % open ${(100 * open[s] / n[s]).toFixed(1)} water ${(100 * water[s] / n[s]).toFixed(1)}`), `| p99 ${times[Math.floor(times.length * 0.99)].toFixed(1)} ms`);
    expect(times[Math.floor(times.length * 0.99)]).toBeLessThan(50);
    expect(shaped / fights).toBeGreaterThanOrEqual(0.95);
    for (const s of SHAPES) {
      expect(n[s] / shaped, s).toBeGreaterThanOrEqual(0.2);
      expect(open[s] / n[s], s).toBeGreaterThanOrEqual(0.8);
      expect(open[s] / n[s], s).toBeLessThanOrEqual(0.98);
    }
  }, 300_000);

  it('every tile a hero can stand on is reached from the center, and so is every door', () => {
    let doors = 0;
    eachShaped(200, (r, map, seed) => {
      const walk = (t: number) => map.isWalkableTile(t as never);
      const reached = flood(map, r, walk);
      expect(reached.size, `${r.shape} seed ${seed}`).toBe(count(map, r, walk));
      for (const d of r.doors) { const [x, y] = threshold(r, d); expect(reached.has(y * map.width + x)).toBe(true); doors++; }
    });
    expect(doors).toBeGreaterThan(1000);
  }, 120_000);

  it('a flooded crypt can always be crossed dry, holds real water, and nobody spawns in it', () => {
    let rooms = 0;
    eachShaped(300, (r, map, seed) => {
      if (r.shape !== 'flooded') return;
      rooms++;
      const dry = flood(map, r, (t) => t === Tile.Floor);
      for (const d of r.doors) {
        const [x, y] = threshold(r, d);
        expect(dry.has(y * map.width + x), `door ${d.dir} room ${r.index} seed ${seed}`).toBe(true);
      }
      const share = count(map, r, (t) => t === Tile.Hazard) / (r.w * r.h);
      expect(share, `room ${r.index} seed ${seed}`).toBeGreaterThan(0.08);
      expect(share, `room ${r.index} seed ${seed}`).toBeLessThan(0.4);
      for (const s of r.spawnPoints) expect(map.get(Math.floor(s.x), Math.floor(s.y))).toBe(Tile.Floor);
      // The water lies on one side of the center only.
      const sides = new Set<string>();
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (map.get(x, y) === Tile.Hazard) { if (x < r.cx) sides.add('w'); if (x > r.cx) sides.add('e'); if (y < r.cy) sides.add('n'); if (y > r.cy) sides.add('s'); }
      expect(['n', 's', 'e', 'w'].some((s) => !sides.has(s)), `room ${r.index} seed ${seed}`).toBe(true);
    });
    expect(rooms).toBeGreaterThan(200);
  }, 120_000);

  it('a nave is symmetric about its center line where the doors allow, with standing columns and some low walls', () => {
    let walls = 0;
    let rooms = 0;
    eachShaped(200, (r, map, seed) => {
      if (r.shape !== 'nave') return;
      rooms++;
      const columns = r.shapePillars!;
      expect(columns.length, `room ${r.index} seed ${seed}`).toBeGreaterThanOrEqual(SHAPE_RULES.minCore.nave);
      for (const c of columns) expect(map.tiles[c]).toBe(Tile.Obstacle);
      const rowsX = new Set(columns.map((c) => c % map.width));
      const rowsY = new Set(columns.map((c) => Math.floor(c / map.width)));
      const lines = rowsX.size === 2 ? [...rowsX].map((v) => v - r.cx) : [...rowsY].map((v) => v - r.cy);
      expect(lines.length === 1 || lines[0] + lines[1] === 0, `room ${r.index} seed ${seed}: ${lines}`).toBe(true);
      if (r.shapeCells!.length > columns.length) walls++;
    });
    expect(rooms).toBeGreaterThan(150);
    expect(walls / rooms).toBeGreaterThan(0.3);
  }, 120_000);

  it('an apse rounds one end of the room and leaves the other square', () => {
    for (let i = 1; i <= 100; i++) {
      const floor = generateFloor(seedOf(i), catacombs, undefined, { shapes: false });
      for (const r of floor.rooms) {
        if (!isFight(r)) continue;
        const walls = planShape('apse', r, streamFor(seedOf(i) + r.index, 'test')).cells.filter((c) => c.tile === Tile.Wall);
        if (walls.length < 4) continue;
        const allOnOneSide = [walls.every((c) => c.x < r.cx), walls.every((c) => c.x > r.cx), walls.every((c) => c.y < r.cy), walls.every((c) => c.y > r.cy)];
        expect(allOnOneSide.some(Boolean), `room ${r.index} seed ${i}`).toBe(true);
      }
    }
  });

  it('most apses hold their altar, whole', () => {
    let apses = 0;
    let altars = 0;
    eachShaped(200, (r) => {
      if (r.shape !== 'apse') return;
      apses++;
      expect([0, SHAPE_RULES.apse.altarHalf * 2 + 1]).toContain(r.shapeCells!.length);
      if (r.shapeCells!.length) altars++;
    });
    console.log(`apses with an altar ${(100 * altars / apses).toFixed(1)} %`);
    expect(altars / apses).toBeGreaterThan(0.7);
  }, 120_000);

  it('shapes keep clear of the center and of door approaches, and the same seed gives the same floor', () => {
    const A = SHAPE_RULES.doorApproach;
    for (let i = 1; i <= 100; i++) {
      const floor = generateFloor(seedOf(i), catacombs, undefined, { shapes: false });
      for (const r of floor.rooms) {
        if (!isFight(r)) continue;
        for (const s of SHAPES) {
          for (const c of planShape(s, r, streamFor(seedOf(i) + r.index, 'test')).cells) {
            expect(Math.hypot(c.x - r.cx, c.y - r.cy)).toBeGreaterThanOrEqual(SHAPE_RULES.centerClear);
            for (const d of r.doors) for (const t of d.tiles) expect(Math.hypot(t.x - c.x, t.y - c.y)).toBeGreaterThanOrEqual(A.radius);
          }
        }
      }
      const a = generateFloor(seedOf(i), catacombs);
      const b = generateFloor(seedOf(i), catacombs);
      expect(Buffer.from(a.map.tiles).equals(Buffer.from(b.map.tiles))).toBe(true);
    }
  }, 120_000);
});
