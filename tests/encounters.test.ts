import { describe, expect, it } from 'vitest';
import { ENCOUNTERS } from '../src/data/balance';
import { BIOMES } from '../src/data/biomes';
import { getEnemy } from '../src/data/enemies';
import { generateFloor, type Room } from '../src/world/dungeon';
import { RunState } from '../src/sim/run';
import { World } from '../src/sim/world';
import { DT, step } from './helpers';

/** Group fights (docs/specs/GROUP_FIGHTS.md). */
const grouped = BIOMES.filter((b) => b.squads);
const forest = BIOMES.find((b) => b.id === 'biome.forgotten_forest')!;
const floors = (biome: (typeof BIOMES)[number], n: number) => Array.from({ length: n }, (_, s) => generateFloor((s + 1) * 2654435761, biome));
const cost = (ids: string[]) => ids.reduce((sum, id) => sum + getEnemy(id).cost, 0);
const back = (id: string) => ['ranged', 'summoner', 'support'].includes(getEnemy(id).archetype);

describe('squads', () => {
  it('the four worlds between the Forest and the Prison have them; the Forest keeps its own mix', () => {
    expect(grouped.map((b) => b.id)).toEqual(['biome.abyssal_catacombs', 'biome.crimson_citadel', 'biome.arcane_ruins', 'biome.void_dimension']);
    expect(forest.foeGold).toBeUndefined();
    expect(forest.nextWaveAt).toBeUndefined();
  });

  it('are real groups: three foes or more, someone in front, no bosses, and every foe of the world has a place', () => {
    for (const b of grouped) {
      const squads = b.squads!;
      for (const s of squads.groups) {
        const ids = [...s.foes, ...squads.fillers];
        expect(s.foes.length, s.foes.join()).toBeGreaterThanOrEqual(3);
        expect(s.foes.length).toBeLessThanOrEqual(ENCOUNTERS.maxWave);
        for (const id of ids) expect(getEnemy(id).archetype).not.toBe('boss');
        const front = s.foes.filter((id) => !back(id)).length;
        if (b.id !== 'biome.arcane_ruins') expect(front, s.foes.join()).toBeGreaterThanOrEqual(1);
        expect(s.foes.length - front, s.foes.join()).toBeLessThanOrEqual(3);
      }
      const used = new Set(squads.groups.flatMap((s) => s.foes));
      for (const e of b.encounters) expect(used.has(e.enemyId), `${e.enemyId} is in no squad`).toBe(true);
      expect(squads.groups.some((s) => s.minDepth <= 1)).toBe(true);
    }
  });
});

describe('the waves of a floor', () => {
  it('hold a group: three foes or more on average, and hardly ever one alone', () => {
    for (const b of grouped) {
      const waves = floors(b, 120).flatMap((f) => f.rooms.filter((r) => r.type === 'combat').flatMap((r) => r.waves));
      const mean = waves.reduce((n, w) => n + w.length, 0) / waves.length;
      expect(mean, b.id).toBeGreaterThanOrEqual(3);
      expect(waves.filter((w) => w.length === 1).length / waves.length, b.id).toBeLessThan(0.15);
      expect(Math.max(...waves.map((w) => w.length)), b.id).toBeLessThanOrEqual(ENCOUNTERS.maxWave);
    }
  }, 40_000);

  it('seldom come back: fifty or more different ones in sixty floors, and none is more than one in six', () => {
    for (const b of grouped) {
      const seen = new Map<string, number>();
      const waves = floors(b, 60).flatMap((f) => f.rooms.filter((r) => r.type === 'combat').flatMap((r) => r.waves));
      for (const w of waves) { const k = w.map((s) => s.enemyId).sort().join(); seen.set(k, (seen.get(k) ?? 0) + 1); }
      expect(seen.size, b.id).toBeGreaterThanOrEqual(50);
      expect(Math.max(...seen.values()) / waves.length, b.id).toBeLessThanOrEqual(1 / 6);
    }
  }, 40_000);

  it('grow with depth, and every foe stands on floor', () => {
    for (const b of grouped) {
      const spent: Record<'near' | 'far', number[]> = { near: [], far: [] };
      for (const f of floors(b, 120)) {
        for (const r of f.rooms.filter((x) => x.type === 'combat')) {
          (r.depth <= 2 ? spent.near : spent.far).push(cost(r.waves.flat().map((s) => s.enemyId)));
          for (const s of r.waves.flat()) expect(f.map.walkableAt(s.x, s.y)).toBe(true);
        }
      }
      const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
      expect(mean(spent.far), b.id).toBeGreaterThan(mean(spent.near) * 1.15);
    }
  }, 40_000);

  it('are all that squads change: rooms, doors, obstacles, spawn points and rewards stay as they were', () => {
    for (const b of grouped) {
      for (let seed = 1; seed <= 40; seed++) {
        const [a, plain] = [generateFloor(seed * 2654435761, b), generateFloor(seed * 2654435761, { ...b, squads: undefined })];
        expect(a.map.tiles).toEqual(plain.map.tiles);
        const shell = (f: typeof a) => f.rooms.map((r) => ({ ...r, waves: null }));
        expect(shell(a)).toEqual(shell(plain));
      }
    }
  }, 40_000);

  it('an elite room is its elite and one squad', () => {
    for (const b of grouped) {
      for (const f of floors(b, 40)) {
        for (const r of f.rooms.filter((x) => x.type === 'elite')) {
          expect(r.waves).toHaveLength(1);
          expect(r.waves[0].filter((s) => s.elite)).toHaveLength(1);
          expect(r.waves[0].length).toBeGreaterThanOrEqual(4);
        }
      }
    }
  }, 40_000);
});

describe('fighting them', () => {
  const inFight = (biomeId: string) => {
    const w = new World(generateFloor(5, BIOMES.find((b) => b.id === biomeId)!), new RunState(5, 'char.kaizz', [], [], 0, [{ biomeId, kind: 'floor' }]));
    const room = w.floor.rooms.find((r: Room) => r.type === 'combat')!;
    w.player.x = room.cx + 0.5;
    w.player.y = room.cy + 0.5;
    w.player.invuln = 1e9;
    step(w, 1);
    const foes = () => w.actors.filter((a) => a.alive && a.roomIndex === room.index);
    return { w, room, foes };
  };

  it('the second wave comes while one foe of the first still stands', () => {
    const { w, room, foes } = inFight('biome.crimson_citadel');
    const first = foes();
    expect(first).toHaveLength(room.waves[0].length);
    for (const a of first.slice(1)) a.alive = false;
    for (let t = 0; t < 1.5 / DT; t++) step(w, 1);
    expect(foes().length).toBe(1 + room.waves[1].length);
  });

  it('but the room opens only when nobody is left', () => {
    const { w, room, foes } = inFight('biome.crimson_citadel');
    let cleared = false;
    w.events.on('roomCleared', () => { cleared = true; });
    for (const a of foes().slice(1)) a.alive = false;
    step(w, 1.5 / DT);
    for (const a of foes().slice(1)) a.alive = false;
    step(w, 3 / DT);
    expect(w.rooms.state[room.index].wave).toBe(room.waves.length);
    expect(cleared).toBe(false);
    for (const a of foes()) a.alive = false;
    step(w, 1.5 / DT);
    expect(cleared).toBe(true);
  });

  it('in the Forest the second wave still waits for the last foe', () => {
    const { w, foes } = inFight('biome.forgotten_forest');
    const n = foes().length;
    for (const a of foes().slice(1)) a.alive = false;
    step(w, 1.5 / DT);
    expect(n).toBeGreaterThan(0);
    expect(foes()).toHaveLength(1);
  });
});
