import { describe, expect, it } from 'vitest';
import { streamFor } from '../src/core/rng';
import { BIOMES, BIOME_BY_ID } from '../src/data/biomes';
import { EXPLORE } from '../src/data/exploration';
import { generateFloor, validateFloor, type Floor, type Room } from '../src/world/dungeon';
import { dressEvents, seals, validateForks } from '../src/world/explore';
import { Tile } from '../src/world/tilemap';

/**
 * Forks that rejoin, root gates and event rooms (docs/biome-exploration/ARCHITECTURE.md §4–§5).
 * `KZS_EXPLORE_SEEDS=10000 npx vitest run tests/explore-floors.test.ts` runs a bigger batch.
 */
const forest = BIOME_BY_ID.get('biome.forgotten_forest')!;
const rules = EXPLORE[forest.id].forks;
const SEEDS = Number(process.env.KZS_EXPLORE_SEEDS ?? 500);
const seedOf = (i: number) => (i * 2654435761) >>> 0;
const on = { explore: { seenEvents: [] as string[] } };

const same = (f: Floor) => JSON.stringify({
  t: Array.from(f.map.tiles), o: Array.from(f.map.roomOf), r: f.rooms, a: f.attempts, p: f.props, f: f.forks ?? null,
});

/** Rooms reached on foot from the start; `shut` rooms are not entered. */
function walk(f: Floor, gatesOpen: boolean, shut: readonly number[] = []): Set<number> {
  const { map } = f;
  const s = f.rooms[f.startRoom];
  const seen = new Uint8Array(map.tiles.length);
  const found = new Set<number>();
  const stack = [s.cy * map.width + s.cx];
  while (stack.length) {
    const i = stack.pop()!;
    if (seen[i]) continue;
    const t = map.tiles[i];
    if (!map.isWalkableTile(t) && !(gatesOpen && t === Tile.Gate)) continue;
    const r = map.roomOf[i];
    if (shut.includes(r)) continue;
    seen[i] = 1;
    if (r >= 0) found.add(r);
    stack.push(i + 1, i - 1, i + map.width, i - map.width);
  }
  return found;
}

const gateTiles = (f: Floor) => Array.from(f.map.tiles).filter((t) => t === Tile.Gate).length;
const fights = (r: Room) => r.type === 'combat' || r.type === 'elite';

describe('Forest forks', () => {
  const floors = Array.from({ length: SEEDS }, (_, i) => generateFloor(seedOf(i + 1), forest, undefined, on));

  it('every floor is valid and offers one or two forks', () => {
    let two = 0;
    for (const f of floors) {
      expect(validateFloor(f), `seed ${f.seed}`).toEqual([]);
      expect(validateForks(f)).toEqual([]);
      const n = f.forks!.length;
      const path = f.rooms.filter((r) => r.onCriticalPath && r.type === 'combat').length;
      expect(n, `seed ${f.seed}`).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(path >= rules.longPath ? rules.max.long : rules.max.short);
      if (n === 2) two++;
    }
    expect(two).toBeGreaterThan(0);
  });

  it('a fork trades exactly one fight of the path, never the start or the boss', () => {
    for (const f of floors) for (const k of f.forks!) {
      const [a, skipped, b, via] = [f.rooms[k.from], f.rooms[k.skips], f.rooms[k.to], f.rooms[k.via]];
      for (const r of [a, skipped, b]) { expect(r.onCriticalPath).toBe(true); expect(r.type).toBe('combat'); }
      expect(skipped.depth).toBe(a.depth + 1);
      expect(b.depth).toBe(a.depth + 2);
      expect(via.onCriticalPath).toBe(false);
      expect(via.type).not.toBe('secret');
      // With the skipped room closed off, the way through the side room still leads on.
      expect(walk(f, true, [k.skips]).has(k.to), `seed ${f.seed}`).toBe(true);
    }
  });

  it('leaves at least three fights on the shortest way to the boss', () => {
    for (const f of floors) {
      const path = f.rooms.filter((r) => r.onCriticalPath && r.type === 'combat').length;
      expect(path - f.forks!.length).toBeGreaterThanOrEqual(rules.minFights);
    }
  });

  it('a gate stands exactly where the side room does not seal, and shut gates block nobody', () => {
    let gated = 0;
    for (const f of floors) {
      let expected = 0;
      for (const k of f.forks!) {
        expect(k.gated).toBe(!seals(f.rooms[k.via]));
        if (k.gated) expected += 3;
      }
      gated += expected / 3;
      expect(gateTiles(f)).toBe(expected);
      const reached = walk(f, false);
      for (const r of f.rooms) if (r.type !== 'secret') expect(reached.has(r.index), `seed ${f.seed} room ${r.index}`).toBe(true);
    }
    expect(gated).toBeGreaterThan(SEEDS * 0.2);
  });

  it('adds no room, and the shop and the secret room stay where the path put them', () => {
    for (const f of floors) {
      expect(f.rooms.filter((r) => r.type === 'shop')).toHaveLength(1);
      expect(f.rooms.filter((r) => r.type === 'secret').length).toBeLessThanOrEqual(1);
      expect(f.rooms.length).toBeLessThanOrEqual(6 + 2 + 7);
      for (const s of f.rooms.filter((r) => r.type === 'secret')) expect(s.doors).toHaveLength(1);
    }
  });

  it('gives side rooms space for two doors, and every fight room its spawn points', () => {
    for (const f of floors) {
      for (const k of f.forks!) {
        const via = f.rooms[k.via];
        expect(Math.min(via.w, via.h)).toBeGreaterThanOrEqual(rules.minRoomSide);
        expect(via.doors).toHaveLength(2);
      }
      for (const r of f.rooms) if (fights(r)) expect(r.spawnPoints.length).toBeGreaterThanOrEqual(6);
    }
  });

  it('is found well before the attempts run out', () => {
    expect(Math.max(...floors.map((f) => f.attempts))).toBeLessThanOrEqual(rules.requiredUntilAttempt);
  });

  it('the same seed gives the same floor', () => {
    for (let i = 1; i <= 20; i++) expect(same(generateFloor(seedOf(i), forest, undefined, on))).toBe(same(floors[i - 1]));
  });
});

describe('Event rooms', () => {
  const ids = EXPLORE[forest.id].events.map((e) => e.id);

  it('each draws one of the biome\'s events, and no other room does', () => {
    let rooms = 0;
    for (let i = 1; i <= 120; i++) for (const r of generateFloor(seedOf(i), forest, undefined, on).rooms) {
      if (r.type !== 'event') { expect(r.eventId).toBeUndefined(); continue; }
      expect(ids).toContain(r.eventId);
      rooms++;
    }
    expect(rooms).toBeGreaterThan(60);
  });

  it('keeps near the shares of the table', () => {
    const rng = streamFor(7, 'explore.rooms');
    const count = new Map<string, number>();
    for (let i = 0; i < 8000; i++) {
      const room = { type: 'event' } as Room;
      dressEvents([room], EXPLORE[forest.id], rng, []);
      count.set(room.eventId!, (count.get(room.eventId!) ?? 0) + 1);
    }
    for (const e of EXPLORE[forest.id].events) expect(Math.abs(count.get(e.id)! / 8000 - e.weight / 100), e.id).toBeLessThan(0.02);
  });

  it('never draws an event this run has already seen, unless it may repeat', () => {
    const seenEvents = ids.filter((id) => id !== 'event.shrine' && id !== 'event.forest.lamp');
    for (let i = 1; i <= 100; i++) for (const r of generateFloor(seedOf(i), forest, undefined, { explore: { seenEvents } }).rooms) {
      if (r.eventId) expect(seenEvents).not.toContain(r.eventId);
    }
  });
});

describe('Floors without exploration', () => {
  it('stay as they were: the option off is the shipped floor', () => {
    for (let i = 1; i <= 30; i++) {
      const f = generateFloor(seedOf(i), forest);
      expect(f.forks).toBeUndefined();
      expect(gateTiles(f)).toBe(0);
      expect(same(generateFloor(seedOf(i), forest, undefined, { explore: false }))).toBe(same(f));
    }
  });

  it('other biomes ignore the option', () => {
    for (const biome of BIOMES.filter((b) => b.id !== forest.id && b.bossId)) for (let i = 1; i <= 15; i++) {
      expect(same(generateFloor(seedOf(i), biome, undefined, on)), biome.id).toBe(same(generateFloor(seedOf(i), biome)));
    }
  });
});
