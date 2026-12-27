import type { Rng } from '../core/rng';
import { TRACE_RULES as R, tracesOf } from '../data/traces';
import type { Floor, Room } from './dungeon';
import { spots, walkable } from './mechanism';
import { Tile } from './tilemap';

export interface TraceSpot { room: number; tile: number }

/** Where something may have been left on a floor (docs/world-interaction/NARRATIVE_DISCOVERIES.md §2). */
export interface TraceSpots {
  way: TraceSpot | null;
  /** In the room before the boss. */
  boss: TraceSpot | null;
  /** The world's traces (their place in its list), first choice first. */
  order: number[];
}

const WAY = new Set<Room['type']>(['combat', 'elite', 'treasure', 'event']);

/** Runs last, from a stream of its own, and takes no tile: the floor passes as it did. */
export function stageTraces(floor: Floor, rng: Rng): void {
  const own = tracesOf(floor.biomeId);
  if (floor.kind !== 'floor' || own.length === 0) return;
  const order = rng.shuffle(own.map((_, i) => i));
  const way = rng.chance(R.onTheWay), boss = rng.chance(R.beforeBoss);
  const before = floor.rooms.find((r) => r.type !== 'start' && r.doors.some((d) => !d.secret && d.toRoom === floor.bossRoom));
  const spot = before && boss ? place(floor, before, rng) : null;
  let found: TraceSpot | null = null;
  if (way) for (const room of rng.shuffle(floor.rooms.filter((r) => WAY.has(r.type) && r !== before))) if ((found = place(floor, room, rng))) break;
  if (found || spot) floor.traces = { way: found, boss: spot, order };
}

/** Against a wall away from the camera, so nothing stands before it. */
export function place(floor: Floor, room: Room, rng: Rng): TraceSpot | null {
  const { map } = floor, w = map.width, parts = floor.mechanism?.tiles ?? [];
  const free = spots(floor, room, true, walkable(floor, room)).filter((i) => (map.tiles[i - 1] === Tile.Wall || map.tiles[i - w] === Tile.Wall)
    && parts.every((p) => Math.hypot((p % w) - (i % w), ((p / w) | 0) - ((i / w) | 0)) >= R.fromMechanism));
  return free.length ? { room: room.index, tile: rng.pick(free) } : null;
}
