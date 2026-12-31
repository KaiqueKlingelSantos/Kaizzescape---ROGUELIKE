import { describe, expect, it } from 'vitest';
import { streamFor } from '../src/core/rng';
import { BIOME_BY_ID } from '../src/data/biomes';
import { ROOM_SHAPES, SHAPE_RULES, type RoomShapeId, type ShapedRoomType } from '../src/data/roomShapes';
import { ISO } from '../src/render/isoCamera';
import { planLandmarks } from '../src/render/landmarks';
import { generateFloor, GEN, validateFloor, type Floor, type Room } from '../src/world/dungeon';
import { planShape } from '../src/world/roomShapes';
import { Tile, type TileMap } from '../src/world/tilemap';

/**
 * Room shapes of the Citadel, the Ruins and the Void (docs/world-map-overhaul/PROJETO.md §2), on the stage and safety
 * rules of the Forest (tests/room-shapes.test.ts). `KZS_SHAPE_SEEDS=10000` runs the full batch.
 */
const WORLDS: Array<[string, RoomShapeId[]]> = [
  ['biome.crimson_citadel', ['crosshall', 'cloister', 'siege']],
  ['biome.arcane_ruins', ['stacks', 'rotunda', 'carrels']],
  ['biome.void_dimension', ['islands', 'brokenring', 'torn']],
];
const BATCH = Number(process.env.KZS_SHAPE_SEEDS ?? 300);
const seedOf = (i: number) => (i * 2654435761) >>> 0;
const isFight = (r: Room) => r.type === 'combat' || r.type === 'elite';
const biomeOf = (id: string) => BIOME_BY_ID.get(id)!;

function tilesOf(map: TileMap, r: Room): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = [];
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) out.push([x, y, map.get(x, y)]);
  return out;
}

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

function eachRoom(id: string, shape: RoomShapeId, seeds: number, f: (r: Room, map: TileMap, at: string) => void): number {
  let n = 0;
  for (let i = 1; i <= seeds; i++) {
    const floor = generateFloor(seedOf(i), biomeOf(id));
    for (const r of floor.rooms) if (r.shape === shape) { n++; f(r, floor.map, `${shape} seed ${i} room ${r.index}`); }
  }
  return n;
}

describe('Room shapes of the Citadel, the Ruins and the Void', () => {
  it('each world shapes its fight rooms, and no shape belongs to two worlds', () => {
    const owner = new Map<string, string>();
    for (const [id, table] of Object.entries(ROOM_SHAPES)) {
      expect(Object.keys(table).sort()).toEqual(['boss', 'combat', 'elite', 'event', 'shop', 'start', 'treasure']);
      expect(table.boss).toHaveLength(1); // one arena, made for its boss
      for (const { id: shape } of [...table.combat!, ...table.boss!]) { expect(owner.has(shape), shape).toBe(false); owner.set(shape, id); }
    }
    for (const [id, shapes] of WORLDS) expect(ROOM_SHAPES[id].combat!.map((e) => e.id).sort()).toEqual([...shapes].sort());
  });

  for (const [id, shapes] of WORLDS) {
    it(`${id}: ${BATCH} seeds stay valid, nearly every fight room is shaped, each shape is common and leaves room to fight`, () => {
      const n: Record<string, number> = {}, open: Record<string, number> = {}, least: Record<string, number> = {};
      const times: number[] = [];
      let fights = 0, shaped = 0;
      for (let i = 1; i <= BATCH; i++) {
        const t0 = performance.now();
        const floor = generateFloor(seedOf(i), biomeOf(id));
        times.push(performance.now() - t0);
        expect(validateFloor(floor)).toEqual([]);
        for (const r of floor.rooms) {
          if (!isFight(r)) { if (r.shape) expect(r.shape).toBe(ROOM_SHAPES[id][r.type as ShapedRoomType]![0].id); continue; }
          fights++;
          expect(r.spawnPoints.length).toBeGreaterThanOrEqual(GEN.minSpawnPoints);
          if (!r.shape) continue;
          shaped++;
          const share = tilesOf(floor.map, r).filter(([, , t]) => floor.map.isWalkableTile(t)).length / (r.w * r.h);
          n[r.shape] = (n[r.shape] ?? 0) + 1;
          open[r.shape] = (open[r.shape] ?? 0) + share;
          least[r.shape] = Math.min(least[r.shape] ?? 1, share);
        }
      }
      times.sort((a, b) => a - b);
      const line = `${id}: shaped ${(100 * shaped / fights).toFixed(1)} % of ${fights} ${shapes.map((s) => `| ${s} ${(100 * n[s] / fights).toFixed(1)} % open ${(100 * open[s] / n[s]).toFixed(1)} min ${(100 * least[s]).toFixed(1)}`).join(' ')} | p99 ${times[Math.floor(times.length * 0.99)].toFixed(1)} ms`;
      console.log(line);
      expect(times[Math.floor(times.length * 0.99)]).toBeLessThan(50);
      expect(shaped / fights, line).toBeGreaterThanOrEqual(0.95);
      for (const s of shapes) {
        expect(n[s] / shaped, line).toBeGreaterThanOrEqual(0.2);
        expect(open[s] / n[s], line).toBeGreaterThanOrEqual(0.7);
        expect(open[s] / n[s], line).toBeLessThanOrEqual(0.95);
        expect(least[s], line).toBeGreaterThan(0.5);
      }
    }, 300_000);

    it(`${id}: everything a hero can stand on is reached on foot, and the same seed gives the same floor`, () => {
      for (let i = 1; i <= 120; i++) {
        const floor = generateFloor(seedOf(i), biomeOf(id));
        for (const r of floor.rooms) {
          if (!r.shape) continue;
          const walk = (t: number) => floor.map.isWalkableTile(t);
          expect(flood(floor.map, r, walk).size, `${r.shape} seed ${i}`).toBe(tilesOf(floor.map, r).filter(([, , t]) => walk(t)).length);
        }
        expect(Buffer.from(generateFloor(seedOf(i), biomeOf(id)).map.tiles).equals(Buffer.from(floor.map.tiles))).toBe(true);
      }
    }, 120_000);

    it(`${id}: shapes keep clear of the center and of door approaches, and change nothing but the room`, () => {
      const summary = (f: Floor) => f.rooms.map((r) => [r.type, r.x, r.y, r.w, r.h, r.depth, r.reward, r.doors, r.waves.map((w) => w.map((s) => [s.enemyId, s.elite]))]);
      for (let i = 1; i <= 60; i++) {
        const plain = generateFloor(seedOf(i), biomeOf(id), undefined, { shapes: false });
        expect(summary(generateFloor(seedOf(i), biomeOf(id)))).toEqual(summary(plain));
        for (const r of plain.rooms) {
          if (!isFight(r)) continue;
          for (const s of shapes) for (const c of planShape(s, r, streamFor(seedOf(i) + r.index, 'test')).cells) {
            expect(Math.hypot(c.x - r.cx, c.y - r.cy)).toBeGreaterThanOrEqual(SHAPE_RULES.centerClear);
            for (const d of r.doors) for (const t of d.tiles) expect(Math.hypot(t.x - c.x, t.y - c.y)).toBeGreaterThanOrEqual(SHAPE_RULES.doorApproach.radius);
          }
        }
      }
    }, 120_000);
  }

  it('a cross hall fills corners of the room with wall and leaves the arms open', () => {
    const n = eachRoom('biome.crimson_citadel', 'crosshall', 100, (r, map, at) => {
      const wall = (x: number, y: number) => map.get(x, y) === Tile.Wall;
      const corners = [[r.x, r.y], [r.x + r.w - 1, r.y], [r.x, r.y + r.h - 1], [r.x + r.w - 1, r.y + r.h - 1]].filter(([x, y]) => wall(x, y));
      expect(corners.length, at).toBeGreaterThanOrEqual(3);
      for (let x = r.x; x < r.x + r.w; x++) expect(wall(x, r.cy), at).toBe(false);
      for (let y = r.y; y < r.y + r.h; y++) expect(wall(r.cx, y), at).toBe(false);
    });
    expect(n).toBeGreaterThan(80);
  }, 120_000);

  it('a cloister stands its posts around a court that is free of them', () => {
    const n = eachRoom('biome.crimson_citadel', 'cloister', 100, (r, map, at) => {
      expect(r.shapePillars!.length, at).toBeGreaterThanOrEqual(SHAPE_RULES.minCore.cloister);
      for (const c of r.shapeCells!) {
        const x = c % map.width - r.x, y = Math.floor(c / map.width) - r.y;
        expect(Math.min(x, y, r.w - 1 - x, r.h - 1 - y), at).toBe(SHAPE_RULES.cloister.inset);
      }
    });
    expect(n).toBeGreaterThan(80);
  }, 120_000);

  it('siege lines hold opposite walls, one on each side of the center', () => {
    let both = 0;
    const n = eachRoom('biome.crimson_citadel', 'siege', 100, (r, map) => {
      const cells = r.shapeCells!.map((c) => [c % map.width, Math.floor(c / map.width)]);
      const splits = (k: 0 | 1, mid: number) => cells.some((c) => c[k] < mid) && cells.some((c) => c[k] > mid) && cells.every((c) => c[k] !== mid);
      if (splits(0, r.cx) || splits(1, r.cy)) both++;
    });
    expect(n).toBeGreaterThan(80);
    expect(both / n).toBeGreaterThan(0.9);
  }, 120_000);

  it('the shelves of the stacks stand in rows, and study cells keep to the walls', () => {
    eachRoom('biome.arcane_ruins', 'stacks', 100, (r, map, at) => {
      const rows = new Set(r.shapeCells!.map((c) => Math.floor(c / map.width))), cols = new Set(r.shapeCells!.map((c) => c % map.width));
      expect(Math.min(rows.size, cols.size), at).toBeLessThanOrEqual(4);
      expect(Math.min(rows.size, cols.size), at).toBeGreaterThanOrEqual(2);
    });
    eachRoom('biome.arcane_ruins', 'carrels', 100, (r, map, at) => {
      for (const c of r.shapeCells!) {
        const x = c % map.width - r.x, y = Math.floor(c / map.width) - r.y;
        expect(Math.min(x, y, r.w - 1 - x, r.h - 1 - y), at).toBeLessThan(SHAPE_RULES.carrels.depth);
      }
    });
  }, 120_000);

  it('a rotunda cuts its corners and rings its center', () => {
    eachRoom('biome.arcane_ruins', 'rotunda', 100, (r, map, at) => {
      for (const c of r.shapeCells!) {
        const d = Math.hypot(c % map.width - r.cx, Math.floor(c / map.width) - r.cy);
        expect(d, at).toBeGreaterThan(SHAPE_RULES.centerClear);
        expect(d, at).toBeLessThan(Math.min(r.w, r.h) / 2);
      }
    });
  }, 120_000);

  it('the chasm of the Void is real, never at a door, never under a foe, and only the Void has it', () => {
    for (const [id] of WORLDS) for (let i = 1; i <= 80; i++) {
      const floor = generateFloor(seedOf(i), biomeOf(id));
      for (const r of floor.rooms) {
        const chasm = tilesOf(floor.map, r).filter(([, , t]) => t === Tile.Rift);
        if (!isFight(r)) { if (r.shape) expect(chasm.length > 0, `${r.type}`).toBe(id === 'biome.void_dimension'); continue; }
        if (id !== 'biome.void_dimension' || !r.shape) { expect(chasm.length).toBe(0); continue; }
        expect(chasm.length, `${r.shape} seed ${i}`).toBeGreaterThanOrEqual(SHAPE_RULES.minCore[r.shape]);
        for (const [x, y] of chasm) for (const d of r.doors) for (const t of d.tiles) expect(Math.hypot(t.x - x, t.y - y)).toBeGreaterThanOrEqual(SHAPE_RULES.doorApproach.radius);
        for (const s of r.spawnPoints) expect(floor.map.circleFree(s.x, s.y, 0.9, (t) => floor.map.isWalkableTile(t))).toBe(true);
      }
    }
  }, 120_000);

  it('islands are cut apart but for their bridges: without them the center no longer reaches the whole room', () => {
    let cut = 0;
    const n = eachRoom('biome.void_dimension', 'islands', 100, (r, map) => {
      const rows = new Map<number, number>(), cols = new Map<number, number>();
      for (const [x, y, t] of tilesOf(map, r)) if (t === Tile.Rift) { rows.set(y, (rows.get(y) ?? 0) + 1); cols.set(x, (cols.get(x) ?? 0) + 1); }
      if (Math.max(...rows.values()) >= r.w * 0.4 || Math.max(...cols.values()) >= r.h * 0.4) cut++;
    });
    expect(n).toBeGreaterThan(60);
    expect(cut / n).toBeGreaterThan(0.8);
  }, 120_000);

  it('every boss but the last has an arena of its own: corners and cover change, the fighting ground does not', () => {
    const looks = new Set<string>();
    for (const [id, table] of Object.entries(ROOM_SHAPES)) for (let i = 1; i <= 40; i++) {
      const floor = generateFloor(seedOf(i), biomeOf(id)), plain = generateFloor(seedOf(i), biomeOf(id), undefined, { shapes: false });
      const r = floor.rooms[floor.bossRoom], at = `${id} seed ${i}`, { map } = floor;
      expect(r.shape, at).toBe(table.boss![0].id);
      expect(r.waves, at).toEqual(plain.rooms[plain.bossRoom].waves);
      const far = (x: number, y: number) => Math.hypot(x + 0.5 - (r.x + r.w / 2), y + 0.5 - (r.y + r.h / 2));
      const cover = tilesOf(map, r).filter(([, , t]) => t === Tile.Obstacle);
      expect(cover.length, at).toBeGreaterThanOrEqual(10);
      expect(cover.length, at).toBeLessThanOrEqual(20);
      for (const [x, y] of cover) { expect(far(x, y), at).toBeGreaterThan(6.5); expect(far(x, y), at).toBeLessThan(11); }
      for (const [x, y, t] of tilesOf(map, r)) if (t !== Tile.Obstacle && far(x, y) < 11) expect(t, `${at} ${x},${y}`).toBe(Tile.Floor);
      const walk = (t: number) => map.isWalkableTile(t);
      expect(flood(map, r, walk).size, at).toBe(tilesOf(map, r).filter(([, , t]) => walk(t)).length);
      expect(r.spawnPoints.length, at).toBeGreaterThanOrEqual(GEN.minSpawnPoints);
      if (i === 1) looks.add(tilesOf(map, r).map(([, , t]) => t).join(''));
    }
    expect(looks.size).toBe(Object.keys(ROOM_SHAPES).length);
  }, 120_000);

  it('quiet rooms take the outline of their world, keep their goods in reach, and keep the piece on their wall', () => {
    const quiet = ['start', 'treasure', 'shop', 'event'] as const;
    for (const id of Object.keys(ROOM_SHAPES)) {
      let rooms = 0, shaped = 0, lost = 0;
      for (let i = 1; i <= 60; i++) {
        const floor = generateFloor(seedOf(i), biomeOf(id)), plain = generateFloor(seedOf(i), biomeOf(id), undefined, { shapes: false });
        const marks = (f: typeof floor) => new Map(planLandmarks(f, ISO.pitchDeg).map((m) => [m.room, m.spec]));
        const now = marks(floor), before = marks(plain);
        for (const r of floor.rooms) {
          if (!quiet.includes(r.type as never)) continue;
          const at = `${id} seed ${i} room ${r.index} ${r.type}`, { map } = floor;
          rooms++;
          if (!r.shape) continue;
          shaped++;
          const walk = (t: number) => map.isWalkableTile(t);
          expect(flood(map, r, walk).size, at).toBe(tilesOf(map, r).filter(([, , t]) => walk(t)).length);
          expect(tilesOf(map, r).filter(([, , t]) => t === Tile.Obstacle).length, at).toBeLessThanOrEqual(4);
          for (const [x, y, t] of tilesOf(map, r)) if (Math.hypot(x - r.cx, y - r.cy) < SHAPE_RULES.centerClear) expect(t, at).toBe(Tile.Floor);
          if (before.get(r.index) && !before.get(r.index)!.fallback && (!now.get(r.index) || now.get(r.index)!.fallback)) lost++;
        }
      }
      expect(shaped / rooms, id).toBeGreaterThan(0.95);
      expect(lost, id).toBe(0);
    }
  }, 120_000);
});
