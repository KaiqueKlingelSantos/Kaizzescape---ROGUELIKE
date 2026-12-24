import { describe, expect, it } from 'vitest';
import { generateFloor, validateFloor } from '../src/world/dungeon';
import { BIOMES } from '../src/data/biomes';
import { Tile } from '../src/world/tilemap';
import type { Floor } from '../src/world/dungeon';

/** Rooms with an opening other than their doors: floor touching the room from outside. */
function leakingRooms(f: Floor): string[] {
  const { map } = f;
  return f.rooms.filter((r) => {
    for (let y = r.y - 1; y <= r.y + r.h; y++) {
      for (let x = r.x - 1; x <= r.x + r.w; x++) {
        const inside = x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
        const door = r.doors.some((d) => d.tiles.some((t) => t.x === x && t.y === y));
        if (!inside && !door && map.get(x, y) !== Tile.Wall) return true;
      }
    }
    return false;
  }).map((r) => `${r.type} ${r.index}`);
}

const forest = BIOMES[0];

function hashFloor(seed: number): string {
  const f = generateFloor(seed, forest);
  let h = 0;
  for (let i = 0; i < f.map.tiles.length; i++) h = (Math.imul(h, 31) + f.map.tiles[i]) | 0;
  return `${h}:${f.rooms.map((r) => `${r.type}${r.x},${r.y},${r.w},${r.h}:${r.waves.flat().map((s) => s.enemyId).join('|')}`).join(';')}`;
}

describe('Dungeon generation', () => {
  it('is deterministic per seed', () => {
    expect(hashFloor(12345)).toBe(hashFloor(12345));
    expect(hashFloor(12345)).not.toBe(hashFloor(54321));
  });

  it('500 seeds: every invariant holds and generation is fast', () => {
    let maxMs = 0;
    let totalAttempts = 0;
    const typeCounts: Record<string, number> = {};
    for (let seed = 1; seed <= 500; seed++) {
      const t0 = performance.now();
      const floor = generateFloor(seed * 2654435761, forest);
      maxMs = Math.max(maxMs, performance.now() - t0);
      totalAttempts += floor.attempts;
      expect(validateFloor(floor)).toEqual([]);
      for (const r of floor.rooms) typeCounts[r.type] = (typeCounts[r.type] ?? 0) + 1;
    }
    expect(maxMs).toBeLessThan(150);
    expect(totalAttempts / 500).toBeLessThan(3);
    expect(typeCounts.secret).toBeGreaterThan(300);
    expect(typeCounts.event).toBeGreaterThan(300);
  }, 30_000); // about 5 s alone; the speed itself is asserted above

  it('a room opens only at its doors, in every biome: a sealed fight has no gap beside the door', () => {
    for (const biome of BIOMES.filter((b) => b.encounters.length > 0 || b.bossId)) {
      for (let seed = 1; seed <= 200; seed++) {
        const floor = generateFloor(seed * 2654435761, biome);
        expect(leakingRooms(floor), `${biome.id} seed ${seed}`).toEqual([]);
        expect(validateFloor(floor), `${biome.id} seed ${seed}`).toEqual([]);
      }
    }
  }, 60_000);

  it('secret rooms are hidden behind breakable walls', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const floor = generateFloor(seed, forest);
      const secret = floor.rooms.find((r) => r.type === 'secret');
      if (!secret) continue;
      const parentDoor = floor.rooms[secret.doors[0].toRoom].doors.find((d) => d.toRoom === secret.index)!;
      for (const t of parentDoor.tiles) expect(floor.map.get(t.x, t.y)).toBe(Tile.SecretWall);
    }
  });

  it('combat encounters scale with depth', () => {
    const floor = generateFloor(777, forest);
    const combat = floor.rooms.filter((r) => r.type === 'combat').sort((a, b) => a.depth - b.depth);
    const size = (i: number) => combat[i].waves.flat().length;
    expect(size(combat.length - 1)).toBeGreaterThanOrEqual(size(0));
  });
});
