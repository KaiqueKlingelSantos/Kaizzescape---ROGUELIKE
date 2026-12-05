import { describe, expect, it } from 'vitest';
import { BIOME_LOOK, COMPOSITION, relativeLuminance, VALUE_BANDS } from '../src/data/artDirection';
import { BIOMES } from '../src/data/biomes';
import { pathCells, planComposition } from '../src/render/composition';
import { generateFloor, type RoomType } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';

const forest = BIOMES.find((b) => b.id === 'biome.forgotten_forest')!;
const SEEDS = [8919, 1, 424242, 77, 31337];
const ROOM_TYPES: RoomType[] = ['start', 'combat', 'elite', 'treasure', 'shop', 'event', 'secret', 'boss'];

describe('level composition planner (Phase 4)', () => {
  it('is deterministic per floor', () => {
    const f = generateFloor(8919, forest);
    const a = planComposition(f);
    const b = planComposition(f);
    expect(a.stones).toEqual(b.stones);
    expect(a.pebbles).toEqual(b.pebbles);
    expect(Buffer.from(a.decorKeepout).equals(Buffer.from(b.decorKeepout))).toBe(true);
  });

  for (const seed of SEEDS) {
    it(`seed ${seed}: paving and pebbles only on floor tiles; no paving in boss or secret rooms, no pebbles in the boss arena`, () => {
      const f = generateFloor(seed, forest);
      const p = planComposition(f);
      expect(p.stones.length).toBeGreaterThan(0);
      const check = (list: Array<{ x: number; y: number }>, banned: RoomType[]) => {
        for (const s of list) {
          const tx = Math.floor(s.x);
          const ty = Math.floor(s.y);
          expect(f.map.get(tx, ty), `${s.x},${s.y}`).toBe(Tile.Floor);
          const room = f.map.roomOf[ty * f.map.width + tx];
          if (room >= 0) expect(banned).not.toContain(f.rooms[room].type);
        }
      };
      check(p.stones, ['boss', 'secret']);
      check(p.pebbles, ['boss']);
    });

    it(`seed ${seed}: paths reach every visible door, never a secret one`, () => {
      const f = generateFloor(seed, forest);
      const p = planComposition(f);
      const pavedCells = new Set(p.stones.map((s) => `${Math.floor(s.x)},${Math.floor(s.y)}`));
      for (const room of f.rooms) {
        if (room.type === 'boss' || room.type === 'secret') continue;
        for (const d of room.doors) {
          const mid = d.tiles[d.tiles.length >> 1];
          if (d.secret) {
            // No stone within 2 tiles of a secret door.
            for (const s of p.stones) for (const t of d.tiles) expect(Math.hypot(s.x - t.x - 0.5, s.y - t.y - 0.5)).toBeGreaterThan(2);
            continue;
          }
          const cells = pathCells(room, mid.x, mid.y, d.dir).filter(([x, y]) => f.map.get(x, y) === Tile.Floor);
          if (cells.length === 0) continue;
          const covered = cells.filter(([x, y]) => pavedCells.has(`${x},${y}`)).length;
          expect(covered / cells.length, `room ${room.index} door ${d.dir}`).toBeGreaterThanOrEqual(0.6);
        }
      }
    });

    it(`seed ${seed}: no pebble inside a door keepout; grass thins toward room centers`, () => {
      const f = generateFloor(seed, forest);
      const p = planComposition(f);
      for (const s of p.pebbles) expect(p.decorKeepout[Math.floor(s.y) * f.map.width + Math.floor(s.x)]).toBe(0);
      for (const room of f.rooms) {
        for (const d of room.doors) for (const t of d.tiles) expect(p.decorKeepout[t.y * f.map.width + t.x]).toBe(1);
        const c = Math.floor(room.cy) * f.map.width + Math.floor(room.cx);
        expect(p.grassScale[c]).toBeLessThan(0.5);
      }
    });
  }

  it('paving reads lighter than the floor but stays inside the floor value band', () => {
    for (const [id, look] of Object.entries(BIOME_LOOK)) {
      const biome = BIOMES.find((b) => b.id === id)!;
      const L = relativeLuminance(look.materials.paving);
      expect(L, id).toBeGreaterThan(relativeLuminance(biome.palette.floorA));
      expect(L, id).toBeGreaterThan(relativeLuminance(biome.palette.floorB));
      expect(L, id).toBeLessThanOrEqual(VALUE_BANDS.environment.floor[1]);
    }
  });

  it('plaza room types are real room types and exclude the boss arena', () => {
    for (const t of COMPOSITION.plaza.roomTypes) expect(ROOM_TYPES).toContain(t);
    expect(COMPOSITION.plaza.roomTypes).not.toContain('boss');
    expect(COMPOSITION.plaza.roomTypes).not.toContain('secret');
  });
});
