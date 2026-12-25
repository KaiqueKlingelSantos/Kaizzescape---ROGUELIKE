import type { Rng } from '../core/rng';
import { getEvent } from '../data/events';
import type { ExploreTable, ForkRules } from '../data/exploration';
import type { Floor, GNode, Room, RoomType } from './dungeon';
import { Tile, type TileMap } from './tilemap';

/**
 * Exploration stages of the floor generator (docs/biome-exploration/ARCHITECTURE.md §4–§5): forks that rejoin the
 * path, the root gates on them, and what waits in each event room. Pure data, like the rest of src/world.
 *
 * A fork uses the grid the rooms already sit on. Where the path turns a corner, rooms `from`, `skips` and `to` fill
 * three cells of a 2 × 2 square; the room in the fourth cell touches both ends. Joining it to both lets the hero trade
 * one fight of the path for the side room. No room is added and no way is ever cut: without its forks, a floor is the
 * tree it always was.
 */
export interface ForkLink {
  from: number;
  /** The side room, off the path. */
  via: number;
  to: number;
  /** The fight of the path that the side room lets the hero pass by. */
  skips: number;
  /** Roots hold the side room's far door: it does not seal on entry, so passing through it has a price. */
  gated: boolean;
}

const SEALING: ReadonlySet<RoomType> = new Set<RoomType>(['combat', 'elite', 'boss']);

/** Rooms that shut their doors on entry. A fork through one is paid for with its fight. */
export function seals(room: { type: RoomType }): boolean {
  return SEALING.has(room.type);
}

/** Rooms that may be moved beside a corner. The shop and the secret stay where the graph put them. */
const MOVABLE: ReadonlySet<RoomType> = new Set<RoomType>(['treasure', 'elite', 'event', 'combat']);

/** Joins side rooms to corners of the path, moving a room into the fourth cell where it is free. Edits `nodes`. */
export function weaveForks(nodes: GNode[], rng: Rng, rules: ForkRules): ForkLink[] {
  const path = nodes.filter((n) => n.critical);
  const fights = path.filter((n) => n.type === 'combat').length;
  const max = Math.min(fights >= rules.longPath ? rules.max.long : rules.max.short, fights - rules.minFights);
  const at = (gx: number, gy: number) => nodes.findIndex((n) => n.gx === gx && n.gy === gy);
  const corners: number[] = [];
  for (let i = 1; i + 2 < path.length - 1; i++) if (path[i].gx !== path[i + 2].gx && path[i].gy !== path[i + 2].gy) corners.push(i);
  rng.shuffle(corners);
  const forks: ForkLink[] = [];
  const used = new Set<number>();
  for (const i of corners) {
    if (forks.length >= max) break;
    if (used.has(i) || used.has(i + 1) || used.has(i + 2)) continue;
    const [a, corner, b] = [nodes[i], nodes[i + 1], nodes[i + 2]];
    const gx = a.gx + b.gx - corner.gx;
    const gy = a.gy + b.gy - corner.gy;
    let via = at(gx, gy);
    if (via >= 0) {
      if (nodes[via].critical || nodes[via].type === 'secret') continue;
    } else {
      const movable = nodes.map((_, k) => k).filter((k) => !nodes[k].critical && MOVABLE.has(nodes[k].type) && !used.has(k));
      if (movable.length === 0) continue;
      via = rng.pick(movable);
      nodes[via].gx = gx;
      nodes[via].gy = gy;
    }
    nodes[via].parent = i;
    nodes[via].depth = a.depth + 1;
    for (const k of [i, i + 1, i + 2, via]) used.add(k);
    forks.push({ from: i, via, to: i + 2, skips: i + 1, gated: !seals(nodes[via]) });
  }
  return forks;
}

/** Roots across the side room's door toward the path ahead. */
export function shutGates(map: TileMap, rooms: Room[], forks: readonly ForkLink[]): void {
  for (const f of forks) if (f.gated) for (const t of gateTiles(rooms, f)) map.set(t.x, t.y, Tile.Gate);
}

export function gateTiles(rooms: readonly Room[], fork: ForkLink): Array<{ x: number; y: number }> {
  return rooms[fork.via].doors.find((d) => d.toRoom === fork.to)?.tiles ?? [];
}

/** Draws what waits in each event room. An event this run has met is not drawn again, unless it may repeat. */
export function dressEvents(rooms: Room[], table: ExploreTable, rng: Rng, seen: readonly string[]): void {
  const weights = table.events.map((e) => (getEvent(e.id).repeat === 'run' && seen.includes(e.id) ? 0 : e.weight));
  for (const room of rooms) {
    if (room.type !== 'event') continue;
    const i = rng.weightedIndex(weights);
    room.eventId = table.events[i].id;
    if (getEvent(room.eventId).repeat === 'run') weights[i] = 0;
  }
}

/** The rules of ARCHITECTURE.md §4.4 that `validateFloor` does not already prove (it walks with every gate shut). */
export function validateForks(floor: Floor): string[] {
  const errors: string[] = [];
  const { map, rooms } = floor;
  for (const f of floor.forks ?? []) {
    const name = `fork ${f.from}-${f.via}-${f.to}`;
    const path = [rooms[f.from], rooms[f.skips], rooms[f.to]];
    if (path.some((r) => !r.onCriticalPath || r.type !== 'combat')) errors.push(`${name} touches the start, the boss or a side room`);
    if (rooms[f.via].onCriticalPath || rooms[f.via].type === 'secret') errors.push(`${name} runs through the path or the secret`);
    if (f.gated === seals(rooms[f.via])) errors.push(`${name} is ${f.gated ? 'gated though it seals' : 'free'}`);
    const tiles = gateTiles(rooms, f);
    if (tiles.length === 0 || tiles.some((t) => (map.get(t.x, t.y) === Tile.Gate) !== f.gated)) errors.push(`${name} has the wrong door`);
    if (!joined(floor, f)) errors.push(`${name} does not rejoin the path`);
  }
  return errors;
}

/** True if the hero gets from `from` to `to` through the side room alone, its gate open. */
function joined(floor: Floor, f: ForkLink): boolean {
  const { map, rooms } = floor;
  const seen = new Uint8Array(map.tiles.length);
  const stack = [rooms[f.via].cy * map.width + rooms[f.via].cx];
  const met = new Set<number>();
  while (stack.length) {
    const i = stack.pop()!;
    const t = map.tiles[i];
    if (seen[i] || !(map.isWalkableTile(t) || t === Tile.Gate)) continue;
    seen[i] = 1;
    const r = map.roomOf[i];
    if (r >= 0 && r !== f.via) { met.add(r); continue; }
    stack.push(i + 1, i - 1, i + map.width, i - map.width);
  }
  return met.has(f.from) && met.has(f.to) && !met.has(f.skips);
}
