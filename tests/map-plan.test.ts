import { describe, expect, it } from 'vitest';
import { BIOMES } from '../src/data/biomes';
import { corridorKnown, outline, planOf, roomLine, type Strip } from '../src/ui/mapPlan';
import { generateFloor } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';

/** What the map draws (docs/world-map-overhaul/PROJETO.md §4): the true plan of every room and corridor. */
const floors = BIOMES.filter((b) => b.implemented && !b.hub).flatMap((b) => [1, 2, 3, 4, 5, 6, 7, 8].map((s) => generateFloor(s * 7919, b)));
const cells = (strips: readonly Strip[]) => strips.flatMap(([x, y, w]) => Array.from({ length: w }, (_, i) => `${x + i},${y}`));

describe('The plan of a floor, as the map draws it', () => {
  it('a room is drawn as the tiles that belong to it, each once', () => {
    for (const floor of floors) for (const r of floor.rooms) {
      const drawn = cells(planOf(floor).rooms[r.index].ground);
      expect(new Set(drawn).size).toBe(drawn.length);
      let own = 0;
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
        const t = floor.map.get(x, y);
        if (t === Tile.Wall || t === Tile.Rift) continue;
        own++;
        expect(drawn).toContain(`${x},${y}`);
      }
      expect(drawn.length).toBe(own);
    }
  });

  it('every link between rooms has a corridor that touches both, and no corridor gives the secret room away', () => {
    let secrets = 0;
    for (const floor of floors) {
      const { corridors } = planOf(floor);
      const secret = floor.rooms.find((r) => r.type === 'secret')?.index ?? -1;
      for (const r of floor.rooms) for (const d of r.doors) {
        if (d.secret || r.index === secret) continue;
        expect(corridors.some((c) => c.rooms.includes(r.index) && c.rooms.includes(d.toRoom)), `${floor.biomeId} ${r.index}→${d.toRoom}`).toBe(true);
      }
      if (secret < 0) continue;
      secrets++;
      for (const c of corridors) if (c.rooms.includes(secret)) expect(c.rooms).toEqual([secret]);
    }
    expect(secrets).toBeGreaterThan(20);
  });

  it('a corridor shows once a room beside it was visited, and only if nothing beside it is hidden', () => {
    const know = (...k: Array<'visited' | 'adjacent' | 'hidden'>) => (i: number) => k[i];
    expect(corridorKnown([0, 1], know('visited', 'adjacent'), false)).toBe(true);
    expect(corridorKnown([0, 1], know('adjacent', 'adjacent'), false)).toBe(false);
    expect(corridorKnown([0, 1], know('adjacent', 'adjacent'), true)).toBe(true); // the lamp read the floor
    expect(corridorKnown([0], know('hidden'), true)).toBe(false);
  });

  it('an outline closes on itself and runs only where the ground ends', () => {
    const square = outline([[2, 3, 4], [2, 4, 4]]);
    expect(square).toHaveLength(4);
    const l = outline([[0, 0, 1], [0, 1, 2]]);
    expect(l).toHaveLength(6);
    const ends = new Map<string, number>();
    for (const [x0, y0, x1, y1] of l) for (const p of [`${x0},${y0}`, `${x1},${y1}`]) ends.set(p, (ends.get(p) ?? 0) + 1);
    expect([...ends.values()].every((n) => n === 2)).toBe(true);
  });
});

describe('What the map says of a room', () => {
  it('a room whose fight is won no longer warns of foes; the others keep their line', () => {
    for (const type of ['combat', 'elite', 'boss'] as const) {
      expect(roomLine(type, false)).toBe(`map.room.${type}`);
      expect(roomLine(type, true)).toBe('map.room.won');
    }
    for (const type of ['start', 'treasure', 'shop', 'event', 'secret'] as const) expect(roomLine(type, true)).toBe(`map.room.${type}`);
  });
});
