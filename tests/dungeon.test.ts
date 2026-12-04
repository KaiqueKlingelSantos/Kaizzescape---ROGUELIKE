import { describe, expect, it } from 'vitest';
import { generateFloor, validateFloor } from '../src/world/dungeon';
import { BIOMES } from '../src/data/biomes';
import { Tile } from '../src/world/tilemap';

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
  });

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
