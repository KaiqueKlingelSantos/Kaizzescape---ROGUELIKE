import { describe, expect, it } from 'vitest';
import { BIOME_BY_ID } from '../src/data/biomes';
import { WAY_STYLES } from '../src/data/roomShapes';
import { generateFloor, validateFloor, type Floor } from '../src/world/dungeon';
import { hiddenGround } from '../src/world/hidden';
import { Tile } from '../src/world/tilemap';

/** The ways between rooms (docs/world-map-overhaul/PROJETO.md §7). `KZS_SHAPE_SEEDS=1000` runs the full batch. */
const BATCH = Number(process.env.KZS_SHAPE_SEEDS ?? 100);
/** The farthest any manner reaches from the plain way (tiles). */
const R = 3;
const seedOf = (i: number) => (i * 2654435761) >>> 0;
const inRoom = (f: Floor, x: number, y: number) => f.rooms.some((r) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h);
const walk = (t: number) => t === Tile.Floor || t === Tile.DoorOpen;

describe.each(Object.keys(WAY_STYLES))('the ways of %s', (id) => {
  const biome = BIOME_BY_ID.get(id)!;
  it('are its own on nearly every floor, valid, two abreast, clear of doors, and touch nothing else', () => {
    let own = 0;
    for (let n = 1; n <= BATCH; n++) {
      const f = generateFloor(seedOf(n), biome), plain = generateFloor(seedOf(n), biome, undefined, { ways: false }), W = f.width;
      expect(validateFloor(f), `seed ${n}`).toEqual([]);
      const changed: number[] = [];
      for (let i = 0; i < f.map.tiles.length; i++) if (f.map.tiles[i] !== plain.map.tiles[i]) changed.push(i);
      if (changed.length >= 4) own++;
      expect(f.rooms).toEqual(plain.rooms);
      expect(f.props).toEqual(plain.props);
      const doors = f.rooms.flatMap((r) => r.doors.flatMap((d) => d.tiles)), hidden = hiddenGround(plain);
      for (const i of changed) {
        const x = i % W, y = (i / W) | 0;
        let near = false;
        for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) near ||= plain.map.get(x + dx, y + dy) === Tile.Floor && !inRoom(f, x + dx, y + dy);
        expect(near, `seed ${n} strays from the way at ${x},${y}`).toBe(true);
        expect(inRoom(f, x, y), `seed ${n} room tile ${x},${y}`).toBe(false);
        expect(doors.every((d) => Math.max(Math.abs(d.x - x), Math.abs(d.y - y)) >= 2), `seed ${n} door near ${x},${y}`).toBe(true);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (walk(f.map.get(x + dx, y + dy))) expect(inRoom(f, x + dx, y + dy), `seed ${n} opens a room at ${x},${y}`).toBe(false);
          if (hidden) expect(hidden.steps[i + dy * W + dx] > 0, `seed ${n} touches the secret way`).toBe(false);
        }
      }
      // Two abreast all along the ways (what stands inside a room is the room's own rule, tests/world-shapes).
      const wide = new Set<number>();
      const pair = (x: number, y: number) => [0, 1].every((a) => [0, 1].every((b) => walk(f.map.get(x + a, y + b)) || inRoom(f, x + a, y + b)));
      for (let y = 0; y < f.height - 1; y++) for (let x = 0; x < W - 1; x++) if (pair(x, y)) wide.add(y * W + x);
      const start = f.rooms[f.startRoom], from = [...wide].find((i) => i % W >= start.x && i % W < start.x + start.w - 1 && ((i / W) | 0) >= start.y && ((i / W) | 0) < start.y + start.h - 1)!;
      const seen = new Set([from]), todo = [from];
      while (todo.length) { const i = todo.pop()!; for (const j of [i + 1, i - 1, i + W, i - W]) if (wide.has(j) && !seen.has(j)) { seen.add(j); todo.push(j); } }
      for (const r of f.rooms) {
        if (r.doors.some((d) => d.secret) && r.type === 'secret') continue;
        for (const d of r.doors) if (!d.secret) expect(d.tiles.some((t) => [0, -1].some((a) => [0, -1].some((b) => seen.has((t.y + a) * W + t.x + b)))), `seed ${n} door of room ${r.index}`).toBe(true);
      }
    }
    expect(own / BATCH).toBeGreaterThanOrEqual(0.9);
  }, 120_000);

  it('are the same for the same seed', () => {
    expect(generateFloor(8919, biome).map.tiles).toEqual(generateFloor(8919, biome).map.tiles);
  });
});
