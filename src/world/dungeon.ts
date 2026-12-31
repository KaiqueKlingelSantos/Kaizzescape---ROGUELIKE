import { SECRET_SCENES, type SceneSpot } from '../data/secrets';
import { Rng, streamFor } from '../core/rng';
import { ENCOUNTERS } from '../data/balance';
import type { BiomeDef } from '../data/biomes';
import { getEnemy, type Archetype } from '../data/enemies';
import { EXPLORE, EXPLORE_DEFAULT, type ExploreTable } from '../data/exploration';
import { ROOM_SHAPES, SHAPE_RULES, type RoomShapeId, type ShapedRoomType, WAY_STYLES } from '../data/roomShapes';
import { floorKindOf, type FloorKind } from '../data/runPlan';
import { dressEvents, shutGates, validateForks, weaveForks, type ForkLink } from './explore';
import { generateHubFloor, validateHubFloor, type HubStation } from './hub';
import { stageMechanism, type MechanismSpec } from './mechanism';
import { stageTraces, type TraceSpots } from './traces';
import { planProps, type PropSpec } from './props';
import { planShape } from './roomShapes';
import { shapeWays } from './ways';
import { Tile, TileMap } from './tilemap';

/**
 * Floor generation in deterministic stages:
 *  1. Abstract graph (critical path start → boss, then branches with constraints).
 *     Biomes with exploration (data/exploration.ts) then get forks that rejoin the path (world/explore.ts).
 *  2. Grid embedding (one room per coarse cell ⇒ rooms can never overlap) + corridor carving.
 *  3. Population (obstacles, hazards, spawn points, encounter waves from budgets, rewards).
 *  4. Validation (connectivity, secrecy, single boss entrance, spawn counts) with bounded retries.
 *  5. Room shapes (biomes with a shape table): fight rooms of the valid floor are reshaped and laid out again.
 *  6. Destructible objects (biomes with an object table, world/props.ts): added to the finished floor.
 */
export type RoomType = 'start' | 'combat' | 'elite' | 'treasure' | 'shop' | 'event' | 'secret' | 'boss';
export type RewardType = 'none' | 'gold' | 'sigil' | 'heal' | 'relic' | 'chest' | 'shop' | 'shrine' | 'victory';
export type Dir = 'n' | 's' | 'e' | 'w';

export interface DoorDef {
  tiles: Array<{ x: number; y: number }>;
  toRoom: number;
  secret: boolean;
  dir: Dir;
}

export interface SpawnSlot {
  enemyId: string;
  elite: boolean;
  x: number;
  y: number;
}

export interface Room {
  index: number;
  type: RoomType;
  depth: number;
  onCriticalPath: boolean;
  gx: number;
  gy: number;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  doors: DoorDef[];
  spawnPoints: Array<{ x: number; y: number }>;
  waves: SpawnSlot[][];
  reward: RewardType;
  neighbors: number[];
  /** The room's shape (stage 5); undefined for a plain rectangle. */
  shape?: RoomShapeId;
  /** Tile indices of the obstacles the shape placed, for presentation to dress. */
  shapeCells?: number[];
  /** Those of `shapeCells` that stand alone as columns; the rest belong to a run (ridge, tomb wall, altar). */
  shapePillars?: number[];
  /** Event rooms of a biome with exploration: what waits here (data/events.ts). Without one, the old shrine stands. */
  eventId?: string;
  /** Secret rooms: how it is staged (data/secrets.ts) and the tile each of its pieces stands on. */
  scene?: { id: string; cells: { tile: number; piece: number }[] };
}

export interface Floor {
  seed: number;
  biomeId: string;
  /** 'heart': the Prison Heart, an antechamber and the throne arena only (spec §3.2 "Final"). */
  kind: FloorKind;
  /** The floor's secret room is the rift and holds the biome's `riftBoss` (spec C7c: the Void rift, Your Echo). */
  rift: boolean;
  width: number;
  height: number;
  map: TileMap;
  rooms: Room[];
  startRoom: number;
  /** Index of the boss room; -1 on the Hearth ('hub'), which has none. */
  bossRoom: number;
  attempts: number;
  /** Destructible objects (world/props.ts); empty in biomes without a table, the Prison Heart and the Hearth. */
  props: PropSpec[];
  /** The Hearth's stations ('hub' floors only, world/hub.ts). */
  stations?: HubStation[];
  /** Side rooms that rejoin the path; only on floors generated with exploration. */
  forks?: ForkLink[];
  /** What else opens the secret wall (world/mechanism.ts). */
  mechanism?: MechanismSpec;
  /** Columns that stand along the ways (world/ways.ts): Obstacle tiles outside every room. */
  columns?: number[];
  /** Where something may have been left along the way (world/traces.ts). */
  traces?: TraceSpots;
}

/** Run-dependent generation options (pure data: the same seed and options always give the same floor). */
export interface FloorOptions {
  /** The run's rift is open: a biome with a `riftBoss` always gets a secret room holding it. Ignored by other biomes. */
  rift?: boolean;
  /**
   * Run the room-shape stage (default true). `false` gives the same floor with every room left a rectangle: the
   * graph, rooms, encounters and rewards are identical, so measurements can compare the two (W3b).
   */
  shapes?: boolean;
  /** Give the ways between rooms the manner of their world (default: as `shapes`). Rooms and what they hold do not depend on it. */
  ways?: boolean;
  /**
   * Forks, root gates and events, in biomes with a table (data/exploration.ts); other biomes ignore it. `seenEvents` are
   * the events this run has already met. Missing: `EXPLORE_DEFAULT`.
   */
  explore?: false | { seenEvents: readonly string[] };
}

export const GEN = {
  cell: 26,
  pathMin: 4,
  pathMax: 6,
  maxAttempts: 40,
  minSpawnPoints: 6,
  doorClearance: 5,
  /** Chance of a hazard patch in a non-boss room; the shape stage re-rolls it on the shaped room with the same chance. */
  hazardChance: 0.45,
} as const;

export interface GNode {
  type: RoomType;
  depth: number;
  parent: number;
  gx: number;
  gy: number;
  critical: boolean;
}

const DIRS: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const cellKey = (x: number, y: number) => `${x},${y}`;

// ---------------------------------------------------------------- stage 1: graph + embedding
function freeNeighbors(occupied: Set<string>, gx: number, gy: number): Array<[number, number]> {
  return DIRS.map(([dx, dy]) => [gx + dx, gy + dy] as [number, number]).filter(([x, y]) => !occupied.has(cellKey(x, y)));
}

/** `forceSecret`: the secret room is required (the rift). The same numbers are drawn either way. */
function buildGraph(rng: Rng, forceSecret = false): GNode[] | null {
  const nodes: GNode[] = [{ type: 'start', depth: 0, parent: -1, gx: 0, gy: 0, critical: true }];
  const occupied = new Set([cellKey(0, 0)]);
  const pathLength = rng.int(GEN.pathMin, GEN.pathMax + 1);

  for (let i = 1; i <= pathLength + 1; i++) {
    const prev = nodes[i - 1];
    const options = rng.shuffle(freeNeighbors(occupied, prev.gx, prev.gy));
    // Prefer cells that keep room to grow (avoid painting into a corner).
    const next = options.find(([x, y]) => freeNeighbors(occupied, x, y).length >= 2) ?? options[0];
    if (!next) return null;
    occupied.add(cellKey(next[0], next[1]));
    nodes.push({ type: i === pathLength + 1 ? 'boss' : 'combat', depth: i, parent: i - 1, gx: next[0], gy: next[1], critical: true });
  }

  const pathEnd = pathLength; // index of last combat room on the path
  const branches: Array<{ type: RoomType; minIdx: number; required: boolean }> = [
    { type: 'shop', minIdx: 1, required: true },
    { type: 'treasure', minIdx: 2, required: true },
    { type: 'elite', minIdx: 2, required: true },
    { type: 'event', minIdx: 1, required: false },
    { type: 'combat', minIdx: 1, required: false },
  ];
  if (rng.chance(0.5)) branches.push({ type: 'treasure', minIdx: 3, required: false });
  if (rng.chance(0.85) || forceSecret) branches.push({ type: 'secret', minIdx: 1, required: forceSecret });

  for (const b of branches) {
    const parents: number[] = [];
    for (let i = b.minIdx; i <= pathEnd; i++) if (freeNeighbors(occupied, nodes[i].gx, nodes[i].gy).length > 0) parents.push(i);
    if (parents.length === 0) {
      if (b.required) return null;
      continue;
    }
    const p = rng.pick(parents);
    const [gx, gy] = rng.pick(freeNeighbors(occupied, nodes[p].gx, nodes[p].gy));
    occupied.add(cellKey(gx, gy));
    nodes.push({ type: b.type, depth: nodes[p].depth + 1, parent: p, gx, gy, critical: false });
  }
  return nodes;
}

// ---------------------------------------------------------------- stage 2: carving
/** `secretArena`: the biome hides a boss in its secret room, which then needs space to fight in. */
function roomSize(type: RoomType, rng: Rng, secretArena: boolean): [number, number] {
  switch (type) {
    case 'boss': return [22, 22];
    case 'start': return [11, 11];
    case 'combat': return [rng.int(13, 20), rng.int(13, 20)];
    case 'elite': return [rng.int(15, 20), rng.int(15, 20)];
    case 'secret': {
      // Draw the same numbers either way, so the rest of the layout does not depend on the secret boss.
      const size: [number, number] = [rng.int(7, 10), rng.int(7, 10)];
      return secretArena ? [16, 16] : size;
    }
    default: return [rng.int(9, 12), rng.int(9, 12)];
  }
}

/** `forks`: side rooms joined to the path a second time; each grows to `forkSide` so two doors and its content fit. */
function carveRooms(nodes: GNode[], rng: Rng, secretArena: boolean, forks: readonly ForkLink[] = [], forkSide = 0): { map: TileMap; rooms: Room[] } {
  const minGx = Math.min(...nodes.map((n) => n.gx));
  const minGy = Math.min(...nodes.map((n) => n.gy));
  const spanX = Math.max(...nodes.map((n) => n.gx)) - minGx + 1;
  const spanY = Math.max(...nodes.map((n) => n.gy)) - minGy + 1;
  const map = new TileMap(spanX * GEN.cell + 2, spanY * GEN.cell + 2);
  const rooms: Room[] = nodes.map((n, index) => {
    const gx = n.gx - minGx;
    const gy = n.gy - minGy;
    const size = roomSize(n.type, rng, secretArena);
    const [w, h] = forks.some((f) => f.via === index) ? size.map((s) => Math.max(s, forkSide)) : size;
    const x = 1 + gx * GEN.cell + 2 + rng.int(0, GEN.cell - 4 - w + 1);
    const y = 1 + gy * GEN.cell + 2 + rng.int(0, GEN.cell - 4 - h + 1);
    for (let ty = y; ty < y + h; ty++) {
      for (let tx = x; tx < x + w; tx++) {
        map.set(tx, ty, Tile.Floor);
        map.roomOf[ty * map.width + tx] = index;
      }
    }
    return {
      index, type: n.type, depth: n.depth, onCriticalPath: n.critical, gx, gy, x, y, w, h,
      cx: x + Math.floor(w / 2), cy: y + Math.floor(h / 2),
      doors: [], spawnPoints: [], waves: [], reward: 'none', neighbors: [],
    };
  });
  nodes.forEach((n, i) => {
    if (n.parent >= 0) carveCorridor(map, rooms[n.parent], rooms[i], n.type === 'secret');
  });
  for (const f of forks) carveCorridor(map, rooms[f.via], rooms[f.to], false);
  for (const room of rooms) sealRoom(map, room);
  shutGates(map, rooms, forks);
  return { map, rooms };
}

function carveFloor(map: TileMap, x: number, y: number): void {
  if (map.get(x, y) === Tile.Wall && map.roomOf[y * map.width + x] < 0) map.set(x, y, Tile.Floor);
}

/** The tiles just outside a room that are not walls or its own doors: openings a closed door would not seal. */
function gapsAround(map: TileMap, room: Room): Array<{ x: number; y: number }> {
  const gaps: Array<{ x: number; y: number }> = [];
  const test = (x: number, y: number) => {
    if (map.get(x, y) !== Tile.Wall && !room.doors.some((d) => d.tiles.some((t) => t.x === x && t.y === y))) gaps.push({ x, y });
  };
  for (let x = room.x - 1; x <= room.x + room.w; x++) { test(x, room.y - 1); test(x, room.y + room.h); }
  for (let y = room.y; y < room.y + room.h; y++) { test(room.x - 1, y); test(room.x + room.w, y); }
  return gaps;
}

/**
 * Walls every gap around a room. A room at the near edge of its cell touches the 3-wide bend of its corridor, which
 * then ran along the room's side and opened it beside the door; the bend keeps the 2 tiles away from the room.
 */
function sealRoom(map: TileMap, room: Room): void {
  for (const g of gapsAround(map, room)) map.set(g.x, g.y, Tile.Wall);
}

function carveCorridor(map: TileMap, a: Room, b: Room, secret: boolean): void {
  const horizontal = a.gx !== b.gx;
  const [first, second] = (horizontal ? a.gx < b.gx : a.gy < b.gy) ? [a, b] : [b, a];
  const doorFirst: DoorDef = { tiles: [], toRoom: second.index, secret: false, dir: horizontal ? 'e' : 's' };
  const doorSecond: DoorDef = { tiles: [], toRoom: first.index, secret: false, dir: horizontal ? 'w' : 'n' };

  if (horizontal) {
    const bx = 1 + second.gx * GEN.cell;
    for (let x = first.x + first.w; x <= bx; x++) for (let d = -1; d <= 1; d++) carveFloor(map, x, first.cy + d);
    for (let y = Math.min(first.cy, second.cy) - 1; y <= Math.max(first.cy, second.cy) + 1; y++) for (let d = -1; d <= 1; d++) carveFloor(map, bx + d, y);
    for (let x = bx; x <= second.x - 1; x++) for (let d = -1; d <= 1; d++) carveFloor(map, x, second.cy + d);
    for (let d = -1; d <= 1; d++) {
      doorFirst.tiles.push({ x: first.x + first.w, y: first.cy + d });
      doorSecond.tiles.push({ x: second.x - 1, y: second.cy + d });
    }
  } else {
    const by = 1 + second.gy * GEN.cell;
    for (let y = first.y + first.h; y <= by; y++) for (let d = -1; d <= 1; d++) carveFloor(map, first.cx + d, y);
    for (let x = Math.min(first.cx, second.cx) - 1; x <= Math.max(first.cx, second.cx) + 1; x++) for (let d = -1; d <= 1; d++) carveFloor(map, x, by + d);
    for (let y = by; y <= second.y - 1; y++) for (let d = -1; d <= 1; d++) carveFloor(map, second.cx + d, y);
    for (let d = -1; d <= 1; d++) {
      doorFirst.tiles.push({ x: first.cx + d, y: first.y + first.h });
      doorSecond.tiles.push({ x: second.cx + d, y: second.y - 1 });
    }
  }

  // The secret room hides behind a breakable wall on its parent's side.
  const parentDoor = secret ? (first === a ? doorFirst : doorSecond) : null;
  for (const door of [doorFirst, doorSecond]) {
    const hidden = door === parentDoor;
    door.secret = secret;
    for (const t of door.tiles) map.set(t.x, t.y, hidden ? Tile.SecretWall : Tile.DoorOpen);
  }
  first.doors.push(doorFirst);
  second.doors.push(doorSecond);
  first.neighbors.push(second.index);
  second.neighbors.push(first.index);
}

// ---------------------------------------------------------------- stage 3: population
let floodMarks = new Uint32Array(0);
let floodMark = 0;
function roomFloodCount(map: TileMap, room: Room, startX: number, startY: number): number {
  // One mark per tile, renewed by a new number instead of a new set: this runs dozens of times per floor.
  if (floodMarks.length < map.tiles.length) floodMarks = new Uint32Array(map.tiles.length);
  const mark = ++floodMark, seen = floodMarks;
  let count = 0;
  const stack = [startY * map.width + startX];
  while (stack.length) {
    const idx = stack.pop()!;
    if (seen[idx] === mark) continue;
    const x = idx % map.width;
    const y = (idx / map.width) | 0;
    if (x < room.x || y < room.y || x >= room.x + room.w || y >= room.y + room.h) continue;
    if (!map.isWalkableTile(map.tiles[idx])) continue;
    seen[idx] = mark;
    count++;
    stack.push(idx + 1, idx - 1, idx + map.width, idx - map.width);
  }
  return count;
}

function countWalkable(map: TileMap, room: Room): number {
  let n = 0;
  for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) if (map.walkableAt(x, y)) n++;
  return n;
}

function nearDoor(room: Room, x: number, y: number, clearance: number): boolean {
  for (const door of room.doors) for (const t of door.tiles) if ((t.x - x) ** 2 + (t.y - y) ** 2 < clearance * clearance) return true;
  return false;
}

function placeObstacles(map: TileMap, room: Room, rng: Rng, hazardChance: number): void {
  if (room.type !== 'combat' && room.type !== 'elite' && room.type !== 'boss') return;
  const clusters = room.type === 'boss' ? 4 : rng.int(2, 6);
  const shapes: Array<Array<[number, number]>> = [
    [[0, 0]],
    [[0, 0], [1, 0], [0, 1], [1, 1]],
    [[0, 0], [1, 0], [2, 0]],
    [[0, 0], [0, 1], [0, 2]],
  ];
  for (let c = 0; c < clusters; c++) {
    const shape = room.type === 'boss' ? shapes[1] : rng.pick(shapes);
    const ox = room.type === 'boss' ? (c % 2 === 0 ? room.x + 4 : room.x + room.w - 6) : rng.int(room.x + 2, room.x + room.w - 4);
    const oy = room.type === 'boss' ? (c < 2 ? room.y + 4 : room.y + room.h - 6) : rng.int(room.y + 2, room.y + room.h - 4);
    const cells = shape.map(([dx, dy]) => [ox + dx, oy + dy] as [number, number]);
    const blocked = cells.some(([x, y]) => map.get(x, y) !== Tile.Floor || nearDoor(room, x, y, 3.5) || Math.hypot(x - room.cx, y - room.cy) < 2.5);
    if (blocked) continue;
    for (const [x, y] of cells) map.set(x, y, Tile.Obstacle);
    const door = room.doors[0].tiles[1];
    const entry = stepInside(room, door.x, door.y);
    if (roomFloodCount(map, room, entry.x, entry.y) !== countWalkable(map, room)) {
      for (const [x, y] of cells) map.set(x, y, Tile.Floor); // would split the room: revert
    }
  }
  if (room.type !== 'boss' && rng.chance(hazardChance)) {
    const hw = rng.int(3, 5);
    const hh = rng.int(3, 5);
    const hx = rng.int(room.x + 2, room.x + room.w - hw - 1);
    const hy = rng.int(room.y + 2, room.y + room.h - hh - 1);
    for (let y = hy; y < hy + hh; y++) {
      for (let x = hx; x < hx + hw; x++) {
        const corner = (x === hx || x === hx + hw - 1) && (y === hy || y === hy + hh - 1);
        if (!corner && map.get(x, y) === Tile.Floor && !nearDoor(room, x, y, 3) && !nearChasm(map, x, y)) map.set(x, y, Tile.Hazard);
      }
    }
  }
}

function nearChasm(map: TileMap, x: number, y: number): boolean {
  const r = SHAPE_RULES.chasmApart;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (map.get(x + dx, y + dy) === Tile.Rift) return true;
  return false;
}

function stepInside(room: Room, x: number, y: number): { x: number; y: number } {
  return { x: Math.min(Math.max(x, room.x), room.x + room.w - 1), y: Math.min(Math.max(y, room.y), room.y + room.h - 1) };
}

function findSpawnPoints(map: TileMap, room: Room, rng: Rng): void {
  const candidates: Array<{ x: number; y: number }> = [];
  for (let y = room.y + 1; y < room.y + room.h - 1; y++) {
    for (let x = room.x + 1; x < room.x + room.w - 1; x++) {
      if (map.get(x, y) !== Tile.Floor) continue;
      if (nearDoor(room, x, y, GEN.doorClearance)) continue;
      if (!map.circleFree(x + 0.5, y + 0.5, 0.9, (t) => map.isWalkableTile(t))) continue;
      candidates.push({ x: x + 0.5, y: y + 0.5 });
    }
  }
  rng.shuffle(candidates);
  for (const c of candidates) {
    if (room.spawnPoints.every((p) => Math.hypot(p.x - c.x, p.y - c.y) >= 2.5)) room.spawnPoints.push(c);
    if (room.spawnPoints.length >= 16) break;
  }
}

/** Share of a fight room's budget that its second wave spends. */
const SECOND_WAVE = 0.45;

/** Encounter budget grows with depth; elites spend part of it on one empowered enemy. */
export function encounterBudget(depth: number, type: RoomType): number {
  const base = 6 + depth * 2.4;
  return type === 'elite' ? base * 0.8 : base;
}

/** Enemies that fight from behind the front line count toward a wave's ranged share. */
function isBackLine(archetype: Archetype): boolean {
  return archetype === 'ranged' || archetype === 'summoner' || archetype === 'support';
}

function rollWave(biome: BiomeDef, depth: number, budget: number, rng: Rng): string[] {
  const pool = biome.encounters.filter((e) => e.minDepth <= depth);
  const picked: string[] = [];
  let remaining = budget;
  let ranged = 0;
  for (let guard = 0; guard < 40 && remaining >= 2; guard++) {
    const affordable = pool.filter((e) => getEnemy(e.enemyId).cost <= remaining);
    if (affordable.length === 0) break;
    const maxRanged = Math.ceil((picked.length + 1) * 0.4);
    const weights = affordable.map((e) => {
      const def = getEnemy(e.enemyId);
      if (isBackLine(def.archetype) && ranged >= maxRanged) return 0;
      // A support (Lantern Stag) has nothing to do alone: a wave never leads with one.
      if (picked.length === 0 && def.archetype === 'support') return 0;
      if (picked.length === 0 && def.archetype !== 'melee' && def.archetype !== 'tank') return e.weight * 0.3; // lead with pressure
      return e.weight;
    });
    const choice = affordable[rng.weightedIndex(weights)];
    const def = getEnemy(choice.enemyId);
    if (isBackLine(def.archetype)) ranged++;
    picked.push(choice.enemyId);
    remaining -= def.cost;
  }
  if (picked.length === 0) picked.push(pool[0]?.enemyId ?? biome.encounters[0].enemyId);
  return picked;
}

/** One wave of `biome`: a squad and its fillers where the world has them, else foes picked one at a time. */
function rollGroup(biome: BiomeDef, depth: number, budget: number, scaled: boolean, rng: Rng): string[] {
  const squads = biome.squads;
  if (!squads) return rollWave(biome, depth, budget, rng);
  const price = (ids: readonly string[]) => ids.reduce((sum, id) => sum + getEnemy(id).cost, 0);
  const open = squads.groups.filter((g) => g.minDepth <= depth);
  const purse = scaled ? budget * ENCOUNTERS.squadBudget : budget;
  const least = Math.min(...open.map((g) => price(g.foes)));
  const fits = open.filter((g) => price(g.foes) <= Math.max(purse, least + ENCOUNTERS.squadSlack));
  const wave = [...fits[rng.weightedIndex(fits.map((g) => g.weight))].foes];
  if (!scaled) return wave;
  for (let left = purse - price(wave); wave.length < ENCOUNTERS.maxWave;) {
    const joins = squads.fillers.filter((id) => getEnemy(id).cost <= left);
    if (joins.length === 0) break;
    const id = rng.pick(joins);
    wave.push(id);
    left -= getEnemy(id).cost;
  }
  return wave;
}

function assignSpawns(room: Room, enemyIds: string[], eliteFirst: boolean, rng: Rng): SpawnSlot[] {
  const points = rng.shuffle([...room.spawnPoints]);
  return enemyIds.map((enemyId, i) => {
    const p = points[i % points.length];
    const jitter = i >= points.length ? 0.6 : 0;
    return { enemyId, elite: eliteFirst && i === 0, x: p.x + jitter, y: p.y + jitter };
  });
}

/** One more wave for a fight room, as strong as its second one (an event's harder next fight, sim/explore.ts). */
export function addWave(room: Room, biome: BiomeDef, rng: Rng): void {
  room.waves.push(assignSpawns(room, rollGroup(biome, room.depth, encounterBudget(room.depth, 'combat') * SECOND_WAVE, true, rng), false, rng));
}

/** An elite joins the room's first wave. */
export function addElite(room: Room, biome: BiomeDef, rng: Rng): void {
  room.waves[0].push(...assignSpawns(room, [pickElite(biome, room.depth, rng)], true, rng));
}

function pickElite(biome: BiomeDef, depth: number, rng: Rng): string {
  const elites = biome.encounters.filter((e) => getEnemy(e.enemyId).cost >= 3 && e.minDepth <= depth + 1);
  return elites.length ? rng.pick(elites).enemyId : biome.encounters[0].enemyId;
}

/** `secretBoss`: the bosses waiting in the secret room (the biome's secret boss, or its rift boss), if any. */
function populate(map: TileMap, rooms: Room[], biome: BiomeDef, seed: number, secretBoss: readonly string[] | undefined): void {
  const layoutRng = streamFor(seed, 'layout');
  const encounterRng = streamFor(seed, 'encounters');
  const rewardRng = streamFor(seed, 'rewards');
  for (const room of rooms) {
    placeObstacles(map, room, layoutRng, GEN.hazardChance);
    findSpawnPoints(map, room, layoutRng);
    const budget = encounterBudget(room.depth, room.type);
    if (room.type === 'combat') {
      room.waves = [
        assignSpawns(room, rollGroup(biome, room.depth, budget * 0.55, true, encounterRng), false, encounterRng),
        assignSpawns(room, rollGroup(biome, room.depth, budget * SECOND_WAVE, true, encounterRng), false, encounterRng),
      ];
      room.reward = (['sigil', 'sigil', 'gold', 'gold', 'heal'] as RewardType[])[rewardRng.int(0, 5)];
    } else if (room.type === 'elite') {
      const eliteId = pickElite(biome, room.depth, encounterRng);
      room.waves = [assignSpawns(room, [eliteId, ...rollGroup(biome, room.depth, budget * 0.7, false, encounterRng)], true, encounterRng)];
      room.reward = 'relic';
    } else if (room.type === 'boss') {
      // A two-actor boss (the Hollow Sovereign's Crown and Mantle) enters together; the partner stands below.
      const pair = getEnemy(biome.bossId).boss?.pair;
      room.waves = [[
        { enemyId: biome.bossId, elite: false, x: room.cx + 0.5, y: room.y + 6.5 },
        ...(pair ? [{ enemyId: pair, elite: false, x: room.cx + 0.5, y: room.y + 9.5 }] : []),
      ]];
      room.reward = 'victory';
    } else if (room.type === 'secret' && secretBoss?.length) {
      // The secret boss waits in the secret room and guards its chest and cursed relics.
      const ids = secretBoss;
      room.waves = [ids.map((enemyId, i) => ({ enemyId, elite: false, x: room.cx + 0.5 + (i - (ids.length - 1) / 2) * 6, y: room.cy + 0.5 - 2 }))];
      room.reward = 'chest';
    } else {
      room.reward = ({ start: 'none', treasure: 'chest', shop: 'shop', event: 'shrine', secret: 'chest' } as Record<string, RewardType>)[room.type] ?? 'none';
    }
  }
}

// ---------------------------------------------------------------- stage 4: validation
function reachableRooms(map: TileMap, start: Room, rooms: Room[], secretPassable: boolean): Set<number> {
  const seen = new Uint8Array(map.width * map.height);
  const stack = [start.cy * map.width + start.cx];
  const found = new Set<number>();
  while (stack.length) {
    const idx = stack.pop()!;
    if (seen[idx]) continue;
    const t = map.tiles[idx];
    const passable = map.isWalkableTile(t) || (secretPassable && t === Tile.SecretWall);
    if (!passable) continue;
    seen[idx] = 1;
    const r = map.roomOf[idx];
    if (r >= 0) found.add(r);
    stack.push(idx + 1, idx - 1, idx + map.width, idx - map.width);
  }
  void rooms;
  return found;
}

export function validateFloor(floor: Floor): string[] {
  // The Hearth has its own invariants: one room, no boss room, its stations reachable and apart (world/hub.ts).
  if (floor.kind === 'hub') return validateHubFloor(floor);
  const errors: string[] = [];
  const { map, rooms } = floor;
  const start = rooms[floor.startRoom];
  const all = reachableRooms(map, start, rooms, true);
  const visible = reachableRooms(map, start, rooms, false);
  for (const room of rooms) {
    if (!all.has(room.index)) errors.push(`room ${room.index} (${room.type}) unreachable`);
    if (room.type === 'secret' && visible.has(room.index)) errors.push(`secret room ${room.index} reachable without breaking a wall`);
    if (room.type !== 'secret' && !visible.has(room.index)) errors.push(`room ${room.index} (${room.type}) only reachable through a secret wall`);
    if ((room.type === 'combat' || room.type === 'elite') && room.spawnPoints.length < GEN.minSpawnPoints) errors.push(`room ${room.index} has ${room.spawnPoints.length} spawn points`);
    for (const wave of room.waves) for (const s of wave) if (!map.walkableAt(s.x, s.y)) errors.push(`spawn off-floor in room ${room.index}`);
    if (map.get(room.cx, room.cy) !== Tile.Floor) errors.push(`room ${room.index} center blocked`);
    if (gapsAround(map, room).length) errors.push(`room ${room.index} (${room.type}) is open beside its doors`);
  }
  const boss = rooms[floor.bossRoom];
  if (boss.doors.length !== 1) errors.push(`boss room has ${boss.doors.length} entrances`);
  const counts = (t: RoomType) => rooms.filter((r) => r.type === t).length;
  errors.push(...validateForks(floor));
  if (floor.rift) {
    // The rift: exactly one secret room, and it holds the rift boss.
    const secrets = rooms.filter((r) => r.type === 'secret');
    if (secrets.length !== 1 || secrets[0].waves.length === 0) errors.push('the rift needs exactly one secret room with its boss');
  }
  if (floor.kind === 'heart') {
    // The Prison Heart: exactly the antechamber and the throne arena.
    if (rooms.length !== 2 || counts('start') !== 1 || counts('boss') !== 1) errors.push('the Prison Heart needs exactly a start and a boss room');
    return errors;
  }
  if (counts('start') !== 1 || counts('boss') !== 1 || counts('shop') !== 1) errors.push('room type counts invalid');
  if (counts('treasure') < 1 || counts('elite') < 1) errors.push('missing treasure or elite room');
  return errors;
}

/**
 * `kind` defaults to the biome's run-plan kind, so the Prison Heart always gets its boss-only layout. `opts.rift`
 * (the run's rift is open) gives a biome with a `riftBoss` a secret room that holds it; a floor without the rift is
 * exactly the floor generated before the rift existed.
 */
export function generateFloor(seed: number, biome: BiomeDef, kind: FloorKind = floorKindOf(biome.id), opts: FloorOptions = {}): Floor {
  if (kind === 'heart') return generateHeartFloor(seed, biome);
  if (kind === 'hub') {
    const hub = generateHubFloor(seed, biome);
    const errors = validateHubFloor(hub);
    if (errors.length) throw new Error(`The Hearth layout is invalid: ${errors.join('; ')}`);
    return hub;
  }
  const rift = !!opts.rift && !!biome.riftBoss?.length;
  const secretBoss = rift ? biome.riftBoss : biome.secretBoss;
  const wanted = opts.explore ?? (EXPLORE_DEFAULT ? { seenEvents: [] } : false);
  const table: ExploreTable | undefined = wanted ? EXPLORE[biome.id] : undefined;
  const graphRng = streamFor(seed, 'graph');
  for (let attempt = 1; attempt <= GEN.maxAttempts; attempt++) {
    const nodes = buildGraph(graphRng, rift);
    if (!nodes) continue;
    const attemptSeed = (seed + attempt * 7919) >>> 0;
    const forks = table ? weaveForks(nodes, streamFor(attemptSeed, 'explore.graph'), table.forks) : undefined;
    if (table && forks!.length === 0 && attempt <= table.forks.requiredUntilAttempt) continue;
    const { map, rooms } = carveRooms(nodes, graphRng, !!secretBoss?.length, forks, table?.forks.minRoomSide);
    populate(map, rooms, biome, attemptSeed, secretBoss);
    const floor: Floor = {
      seed, biomeId: biome.id, kind, rift, width: map.width, height: map.height, map, rooms,
      startRoom: 0, bossRoom: rooms.findIndex((r) => r.type === 'boss'), attempts: attempt, props: [],
      ...(forks ? { forks } : {}),
    };
    if (validateFloor(floor).length === 0) {
      if (table && wanted) dressEvents(rooms, table, streamFor(attemptSeed, 'explore.rooms'), wanted.seenEvents);
      if (opts.shapes !== false) shapeRooms(floor, biome, attemptSeed);
      const manner = WAY_STYLES[biome.id];
      if (manner && (opts.ways ?? opts.shapes) !== false) shapeWays(floor, manner, streamFor(attemptSeed, 'ways'), (f) => validateFloor(f).length === 0);
      stageSecret(floor, streamFor(attemptSeed, 'secret.scene'));
      floor.props = planProps(floor);
      stageMechanism(floor, streamFor(attemptSeed, 'mechanism'), (f) => validateFloor(f).length === 0);
      stageTraces(floor, streamFor(attemptSeed, 'traces'));
      return floor;
    }
  }
  throw new Error(`Floor generation failed for seed ${seed} after ${GEN.maxAttempts} attempts`);
}

/** The tile of a scene's spot: [side, deep] from the middle of `room`, deep away from its way in. */
export function sceneSpot(room: Room, [side, deep]: SceneSpot): { x: number; y: number } {
  const [ix, iy] = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] }[room.doors[0].dir];
  return { x: room.cx + ix * deep - iy * side, y: room.cy + iy * deep + ix * side };
}

/**
 * Stages the secret room (docs/world-interaction/SECRET_DISCOVERY_DESIGN.md §6). Runs last, from a stream of its own, so
 * nothing else on the floor depends on it. A piece without room is left out; if the floor would no longer pass, all are.
 */
function stageSecret(floor: Floor, rng: Rng): void {
  const room = floor.rooms.find((r) => r.type === 'secret'), { map } = floor;
  const scenes = SECRET_SCENES.filter((s) => s.biome === floor.biomeId);
  if (!room || room.waves.length || !scenes.length) return;
  const scene = rng.pick(scenes);
  const cells: { tile: number; piece: number }[] = [];
  scene.pieces.forEach(({ at }, piece) => {
    const { x, y } = sceneSpot(room, at);
    if (map.get(x, y) !== Tile.Floor || map.roomOf[y * map.width + x] !== room.index) return;
    map.set(x, y, Tile.Obstacle);
    cells.push({ tile: y * map.width + x, piece });
  });
  if (validateFloor(floor).length) for (const c of cells.splice(0)) map.tiles[c.tile] = Tile.Floor;
  room.scene = { id: scene.id, cells };
}

// ---------------------------------------------------------------- stage 5: room shapes
/**
 * World Evolution W3b (docs/world/PROCEDURAL_GENERATION.md §4). Runs on a floor that already passed validation, so
 * the graph, rooms, encounters (enemy ids, elites) and rewards are exactly those of the plain floor: `shapes: false`
 * returns that plain floor. Each room the biome's table names draws a shape from its own stream (`shape.<index>`),
 * which no other stage reads. A plan whose main feature the doors would mostly erase is skipped. Otherwise the room
 * is cleared back to plain floor, masked (src/world/roomShapes.ts), then its obstacles, hazard patch and spawn points
 * are laid out again and its waves keep their enemies on the new spawn points. A try that leaves a door cut off from
 * part of the room, too few spawn points or a blocked center is discarded; after `SHAPE_RULES.attempts` tries the
 * room is restored as it was and stays a rectangle.
 */
function shapeRooms(floor: Floor, biome: BiomeDef, seed: number): void {
  const table = ROOM_SHAPES[biome.id];
  if (!table) return;
  const { map } = floor;
  for (const room of floor.rooms) {
    const entries = table[room.type as ShapedRoomType];
    if (!entries?.length) continue;
    const rng = streamFor(seed, `shape.${room.index}`);
    // Shapes in a weighted random order without repeats: a room whose doors rule one shape out tries the others.
    const weights = entries.map((e) => e.weight);
    const order: RoomShapeId[] = [];
    while (order.length < entries.length) {
      const i = rng.weightedIndex(weights);
      order.push(entries[i].id);
      weights[i] = 0;
    }
    const saved = saveRoom(map, room);
    let kept = false;
    for (let attempt = 0; attempt < SHAPE_RULES.attempts && !kept; attempt++) {
      const shape = order[attempt % order.length];
      const plan = planShape(shape, room, rng);
      if (plan.keptShare < SHAPE_RULES.minKept || plan.keptCore < SHAPE_RULES.minCore[shape]) continue;
      clearRoom(map, room);
      const cells = plan.cells;
      for (const c of cells) {
        map.set(c.x, c.y, c.tile);
        if (c.tile === Tile.Wall) map.roomOf[c.y * map.width + c.x] = -1; // walls belong to no room (tilemap.ts)
      }
      if (!doorsReachAll(map, room)) continue;
      const fight = room.type === 'combat' || room.type === 'elite' || room.type === 'boss';
      room.spawnPoints = [];
      // A flooded room already has its hazard: no second patch, and its doors must stay joined over dry floor.
      const flooded = cells.some((c) => c.tile === Tile.Hazard);
      if (fight && room.type !== 'boss') placeObstacles(map, room, rng, flooded ? 0 : GEN.hazardChance);
      if (flooded && !doorsJoinedDry(map, room)) continue;
      findSpawnPoints(map, room, rng);
      if ((fight && room.spawnPoints.length < GEN.minSpawnPoints) || map.get(room.cx, room.cy) !== Tile.Floor) continue;
      // A boss keeps the place it was given; everyone else takes a new spawn point.
      if (fight && room.type !== 'boss') room.waves = saved.waves.map((wave) => assignSpawns(room, wave.map((s) => s.enemyId), wave[0]?.elite ?? false, rng));
      room.shape = shape;
      room.shapeCells = cells.filter((c) => c.tile === Tile.Obstacle).map((c) => c.y * map.width + c.x);
      room.shapePillars = cells.filter((c) => c.pillar).map((c) => c.y * map.width + c.x);
      kept = true;
    }
    if (!kept) restoreRoom(map, room, saved);
  }
}

interface SavedRoom {
  tiles: Uint8Array;
  owners: Int16Array;
  spawnPoints: Room['spawnPoints'];
  waves: SpawnSlot[][];
}

function saveRoom(map: TileMap, room: Room): SavedRoom {
  const tiles = new Uint8Array(room.w * room.h);
  const owners = new Int16Array(room.w * room.h);
  for (let y = 0; y < room.h; y++) {
    for (let x = 0; x < room.w; x++) {
      const idx = (room.y + y) * map.width + room.x + x;
      tiles[y * room.w + x] = map.tiles[idx];
      owners[y * room.w + x] = map.roomOf[idx];
    }
  }
  return { tiles, owners, spawnPoints: room.spawnPoints, waves: room.waves };
}

function restoreRoom(map: TileMap, room: Room, saved: SavedRoom): void {
  for (let y = 0; y < room.h; y++) {
    for (let x = 0; x < room.w; x++) {
      const idx = (room.y + y) * map.width + room.x + x;
      map.tiles[idx] = saved.tiles[y * room.w + x];
      map.roomOf[idx] = saved.owners[y * room.w + x];
    }
  }
  room.spawnPoints = saved.spawnPoints;
  room.waves = saved.waves;
  room.shape = undefined;
  room.shapeCells = undefined;
  room.shapePillars = undefined;
}

/** Back to the carved rectangle: plain floor owned by the room (fight rooms hold only floor, obstacles and hazards). */
function clearRoom(map: TileMap, room: Room): void {
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      map.set(x, y, Tile.Floor);
      map.roomOf[y * map.width + x] = room.index;
    }
  }
}

/** True if every door reaches the room's center over plain floor, never stepping on the hazard. */
function doorsJoinedDry(map: TileMap, room: Room): boolean {
  const seen = new Set<number>();
  const stack: Array<[number, number]> = [[room.cx, room.cy]];
  while (stack.length) {
    const [x, y] = stack.pop()!;
    const i = y * map.width + x;
    if (seen.has(i) || x < room.x || y < room.y || x >= room.x + room.w || y >= room.y + room.h || map.get(x, y) !== Tile.Floor) continue;
    seen.add(i);
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return room.doors.every((d) => {
    const s = stepInside(room, d.tiles[1].x, d.tiles[1].y);
    return seen.has(s.y * map.width + s.x);
  });
}

/** True if every walkable tile of the room is reached from every door without leaving the room. */
function doorsReachAll(map: TileMap, room: Room): boolean {
  const total = countWalkable(map, room);
  return room.doors.every((d) => {
    const entry = stepInside(room, d.tiles[1].x, d.tiles[1].y);
    return roomFloodCount(map, room, entry.x, entry.y) === total;
  });
}

/**
 * The Prison Heart: an antechamber (start) and the throne arena (boss), one corridor apart, in a direction drawn
 * from the floor seed. No encounters, shop or secret room; the antechamber holds a healing thread (rooms.ts).
 */
function generateHeartFloor(seed: number, biome: BiomeDef): Floor {
  const graphRng = streamFor(seed, 'graph');
  for (let attempt = 1; attempt <= GEN.maxAttempts; attempt++) {
    const [dx, dy] = graphRng.pick(DIRS);
    const nodes: GNode[] = [
      { type: 'start', depth: 0, parent: -1, gx: 0, gy: 0, critical: true },
      { type: 'boss', depth: 1, parent: 0, gx: dx, gy: dy, critical: true },
    ];
    const { map, rooms } = carveRooms(nodes, graphRng, false);
    populate(map, rooms, biome, (seed + attempt * 7919) >>> 0, undefined);
    rooms[0].reward = 'heal';
    const floor: Floor = { seed, biomeId: biome.id, kind: 'heart', rift: false, width: map.width, height: map.height, map, rooms, startRoom: 0, bossRoom: 1, attempts: attempt, props: [] };
    if (validateFloor(floor).length === 0) return floor;
  }
  throw new Error(`Prison Heart generation failed for seed ${seed} after ${GEN.maxAttempts} attempts`);
}
