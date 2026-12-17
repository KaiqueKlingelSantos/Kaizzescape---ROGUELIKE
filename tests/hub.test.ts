import { describe, expect, it } from 'vitest';
import { ROOMS } from '../src/data/balance';
import { BIOME_BY_ID } from '../src/data/biomes';
import { CHARACTERS } from '../src/data/characters';
import { HEARTH_BIOME_ID, HEARTH_LAYOUT, HEARTH_PLAN, HEARTH_RULES, HEARTH_STATIONS, SEAMS, TRAVERSAL } from '../src/data/hearth';
import { activeRunPlan, floorKindOf, RUN_PLAN } from '../src/data/runPlan';
import { RunState } from '../src/sim/run';
import { TEAM_PLAYER, type Interactable } from '../src/sim/types';
import { EMPTY_INPUT, World, type SimInput } from '../src/sim/world';
import { generateFloor, validateFloor, type Floor } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';
import { DT, record } from './helpers';

/**
 * Spec HUB_AND_PROGRESSION H3 (D11): the Weavers' Hearth is a World on a floor of kind 'hub' with an authored
 * layout, its stations as interactables, no encounters, hazards, traps or doors, and casting and strikes off.
 */
const hearth = BIOME_BY_ID.get(HEARTH_BIOME_ID)!;

function hearthFloor(seed = 1): Floor {
  return generateFloor(seed, hearth);
}

function hearthWorld(character = 'char.kaizz', seed = 1): World {
  return new World(hearthFloor(seed), new RunState(seed, character, [], [], 0, HEARTH_PLAN));
}

const NEIGHBORS: ReadonlyArray<readonly [number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Tiles reachable on foot from (sx, sy), 4-connected. */
function walkableFrom(floor: Floor, sx: number, sy: number): Set<number> {
  const { map } = floor;
  const seen = new Set<number>([sy * map.width + sx]);
  const stack = [sy * map.width + sx];
  while (stack.length) {
    const idx = stack.pop()!;
    const x = idx % map.width;
    const y = (idx / map.width) | 0;
    for (const [dx, dy] of NEIGHBORS) {
      const n = (y + dy) * map.width + x + dx;
      if (!seen.has(n) && map.isWalkableTile(map.get(x + dx, y + dy))) {
        seen.add(n);
        stack.push(n);
      }
    }
  }
  return seen;
}

/** Shortest 4-connected tile path from (sx, sy) to (tx, ty), both included. */
function tilePath(floor: Floor, sx: number, sy: number, tx: number, ty: number): Array<{ x: number; y: number }> {
  const { map } = floor;
  const w = map.width;
  const prev = new Map<number, number>([[sy * w + sx, -1]]);
  const queue = [sy * w + sx];
  for (let head = 0; head < queue.length; head++) {
    const idx = queue[head];
    if (idx === ty * w + tx) break;
    const x = idx % w;
    const y = (idx / w) | 0;
    for (const [dx, dy] of NEIGHBORS) {
      const n = (y + dy) * w + x + dx;
      if (!prev.has(n) && map.isWalkableTile(map.get(x + dx, y + dy))) {
        prev.set(n, idx);
        queue.push(n);
      }
    }
  }
  const path: Array<{ x: number; y: number }> = [];
  for (let idx = ty * w + tx; idx !== -1; idx = prev.get(idx) ?? -1) {
    if (!prev.has(idx)) return [];
    path.push({ x: idx % w, y: (idx / w) | 0 });
  }
  return path.reverse();
}

/** Walks the player along a tile path to the station with the real controller; returns false if it gets stuck. */
function walkTo(world: World, tx: number, ty: number): boolean {
  const p = world.player;
  const path = tilePath(world.floor, Math.floor(p.x), Math.floor(p.y), tx, ty);
  if (path.length === 0) return false;
  let i = 0;
  const input: SimInput = { ...EMPTY_INPUT };
  for (let tick = 0; tick < 60 * 30; tick++) {
    const wp = path[i];
    const dx = wp.x + 0.5 - p.x;
    const dy = wp.y + 0.5 - p.y;
    const d = Math.hypot(dx, dy);
    if (d < (i === path.length - 1 ? 0.3 : 0.15)) {
      if (i === path.length - 1) return true;
      i++;
      continue;
    }
    input.moveX = dx / d;
    input.moveY = dy / d;
    input.aimX = p.x + dx;
    input.aimY = p.y + dy;
    world.update(DT, input);
  }
  return false;
}

describe("The Weavers' Hearth floor (spec H3, D11)", () => {
  it('is a hub biome of its own, outside every run plan, with no encounters or hazard', () => {
    expect(hearth).toBeDefined();
    expect(hearth.hub).toBe(true);
    expect(floorKindOf(HEARTH_BIOME_ID)).toBe('hub');
    expect(RUN_PLAN.some((f) => f.biomeId === HEARTH_BIOME_ID)).toBe(false);
    expect(activeRunPlan().some((f) => f.biomeId === HEARTH_BIOME_ID)).toBe(false);
    expect(hearth.encounters).toHaveLength(0);
    expect(hearth.hazard.dps).toBe(0);
    expect(HEARTH_PLAN).toEqual([{ biomeId: HEARTH_BIOME_ID, kind: 'hub' }]);
  });

  it('is authored: every seed gives the same tiles and stations, read from HEARTH_LAYOUT, and it validates', () => {
    const a = hearthFloor(1);
    const b = hearthFloor(987654);
    expect(a.kind).toBe('hub');
    expect(validateFloor(a)).toEqual([]);
    expect(a.width).toBe(HEARTH_LAYOUT[0].length);
    expect(a.height).toBe(HEARTH_LAYOUT.length);
    for (const row of HEARTH_LAYOUT) expect(row.length).toBe(a.width);
    expect(Array.from(a.map.tiles)).toEqual(Array.from(b.map.tiles));
    expect(a.stations).toEqual(b.stations);
    // The layout is enclosed: its border is wall all round.
    for (let x = 0; x < a.width; x++) expect([a.map.get(x, 0), a.map.get(x, a.height - 1)]).toEqual([Tile.Wall, Tile.Wall]);
    for (let y = 0; y < a.height; y++) expect([a.map.get(0, y), a.map.get(a.width - 1, y)]).toEqual([Tile.Wall, Tile.Wall]);
  });

  it('holds exactly one station per definition: Forge, Peddler, Star Table, Hall and a seam per biome plus the Traversal', () => {
    const floor = hearthFloor();
    const ids = floor.stations!.map((s) => s.id).sort();
    expect(ids).toEqual(HEARTH_STATIONS.map((s) => s.id).sort());
    const kinds = HEARTH_STATIONS.map((s) => s.kind);
    for (const k of ['forge', 'peddler', 'starTable', 'hall'] as const) expect(kinds.filter((x) => x === k)).toHaveLength(1);
    const seamTargets = HEARTH_STATIONS.filter((s) => s.kind === 'seam').map((s) => s.target);
    expect(seamTargets).toEqual([...SEAMS.map((s) => s.biomeId), TRAVERSAL.id]);
  });

  it('has no doors, hazards, secrets, encounters or boss room', () => {
    const floor = hearthFloor();
    const banned = new Set<number>([Tile.DoorOpen, Tile.DoorClosed, Tile.SecretWall, Tile.Hazard, Tile.Wax, Tile.Rift]);
    expect(Array.from(floor.map.tiles).filter((t) => banned.has(t))).toEqual([]);
    expect(floor.rooms).toHaveLength(1);
    const room = floor.rooms[0];
    expect(room.type).toBe('start');
    expect(room.doors).toEqual([]);
    expect(room.waves).toEqual([]);
    expect(room.spawnPoints).toEqual([]);
    expect(floor.bossRoom).toBe(-1);
    expect(floor.rift).toBe(false);
  });

  it('every station is reachable on foot, stations sit apart so prompts never compete, and the arrival is clear of every prompt', () => {
    const floor = hearthFloor();
    const start = floor.rooms[floor.startRoom];
    const reach = walkableFrom(floor, start.cx, start.cy);
    expect(HEARTH_RULES.minStationSpacing).toBeGreaterThan(2 * ROOMS.interactRadius);
    expect(HEARTH_RULES.arrivalClearance).toBeGreaterThan(ROOMS.interactRadius);
    const st = floor.stations!;
    for (const s of st) {
      expect(floor.map.get(s.x, s.y), s.id).toBe(Tile.Floor);
      expect(reach.has(s.y * floor.width + s.x), `${s.id} reachable`).toBe(true);
      expect(Math.hypot(s.x - start.cx, s.y - start.cy), `${s.id} vs arrival`).toBeGreaterThanOrEqual(HEARTH_RULES.arrivalClearance);
    }
    for (let i = 0; i < st.length; i++) {
      for (let j = i + 1; j < st.length; j++) {
        expect(Math.hypot(st[i].x - st[j].x, st[i].y - st[j].y), `${st[i].id} vs ${st[j].id}`).toBeGreaterThanOrEqual(HEARTH_RULES.minStationSpacing);
      }
    }
  });

  it('validateFloor reports a station walled off from the arrival', () => {
    const floor = hearthFloor();
    const s = floor.stations![0];
    for (const [dx, dy] of NEIGHBORS) floor.map.set(s.x + dx, s.y + dy, Tile.Wall);
    expect(validateFloor(floor).join('; ')).toContain(s.id);
  });
});

describe('A World on the Hearth floor (spec §9 risk: no boss-room assumptions)', () => {
  it('places one reusable station interactable per station, and no start-kit choices', () => {
    const w = hearthWorld();
    expect(w.run.floorIndex).toBe(0);
    const stations = w.interactables.filter((i) => i.kind === 'station');
    expect(stations.map((i) => i.itemId).sort()).toEqual(HEARTH_STATIONS.map((s) => s.id).sort());
    expect(w.interactables.length).toBe(stations.length);
    for (const it of stations) {
      const s = w.floor.stations!.find((x) => x.id === it.itemId)!;
      expect([it.x, it.y]).toEqual([s.x + 0.5, s.y + 0.5]);
    }
  });

  it('walking to each station with the real controller shows its prompt; Interact reports it and leaves it available', () => {
    const w = hearthWorld();
    const ev = record(w, ['interactPrompt', 'interact']);
    for (const s of w.floor.stations!) {
      expect(walkTo(w, s.x, s.y), `reach ${s.id}`).toBe(true);
      const it = w.interactables.find((i) => i.itemId === s.id)!;
      const prompts = ev.interactPrompt as Array<{ id: number | null }>;
      expect(prompts[prompts.length - 1].id, `${s.id} prompt`).toBe(it.id);
      const before = ev.interact.length;
      w.update(DT, { ...EMPTY_INPUT, aimX: w.player.x, aimY: w.player.y + 1, interactPressed: true });
      expect(ev.interact.length).toBe(before + 1);
      expect((ev.interact[ev.interact.length - 1] as { interactable: Interactable }).interactable.itemId).toBe(s.id);
      expect(it.used, `${s.id} stays available`).toBe(false);
    }
  });

  it('60 s of input with every hero, cast held and strike, dash and interact pressed: no throw, no damage, no cast, no victory', () => {
    for (const c of CHARACTERS) {
      const w = hearthWorld(c.id, 7);
      const ev = record(w, ['cast', 'playerStrike', 'playerHurt', 'victory', 'floorComplete', 'playerDash']);
      const input: SimInput = { ...EMPTY_INPUT, castHeld: true };
      for (let tick = 0; tick < 60 * 60; tick++) {
        const t = tick * DT;
        input.moveX = Math.cos(t * 0.9);
        input.moveY = Math.sin(t * 0.6);
        input.aimX = w.player.x + Math.cos(t * 2);
        input.aimY = w.player.y + Math.sin(t * 2);
        input.strikePressed = tick % 30 === 0;
        input.dashPressed = tick % 90 === 45;
        input.interactPressed = tick % 120 === 60;
        w.update(DT, input);
      }
      expect(ev.cast, c.id).toHaveLength(0);
      expect(ev.playerStrike, c.id).toHaveLength(0);
      expect(ev.playerHurt, c.id).toHaveLength(0);
      expect(ev.victory.length + ev.floorComplete.length, c.id).toBe(0);
      expect(ev.playerDash.length, `${c.id} can still dash`).toBeGreaterThan(0);
      expect(w.player.hp, c.id).toBe(w.player.maxHp);
      expect(w.activeProjectiles, c.id).toBe(0);
      expect(w.gameOver || w.victory || w.floorComplete, c.id).toBe(false);
      expect(w.actors.filter((a) => a.alive && a.team !== TEAM_PLAYER), c.id).toHaveLength(0);
      expect(w.interactables.every((i) => !i.used), c.id).toBe(true);
    }
  });

  it('a normal floor is untouched: casting still works outside the Hearth', () => {
    const w = new World(generateFloor(4242, BIOME_BY_ID.get(RUN_PLAN[0].biomeId)!), new RunState(4242, 'char.kaizz', [], [], 0, [RUN_PLAN[0]]));
    const ev = record(w, ['cast']);
    for (let i = 0; i < 30; i++) w.update(DT, { ...EMPTY_INPUT, aimX: w.player.x + 3, aimY: w.player.y, castHeld: true });
    expect(ev.cast.length).toBeGreaterThan(0);
  });
});
