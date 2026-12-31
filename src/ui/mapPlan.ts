import type { Floor, RoomType } from '../world/dungeon';
import { Tile } from '../world/tilemap';

/**
 * The plan of a floor as the map draws it (docs/world-map-overhaul/PROJETO.md §4): the ground of every room and
 * corridor in runs of tiles, their outlines, and which rooms each corridor joins. Pure; worked out once per floor.
 */

/** A run of tiles: x, y and length along x. */
export type Strip = readonly [number, number, number];
/** A straight piece of outline, in tile corners. */
export type Edge = readonly [number, number, number, number];

export interface RoomPlan {
  ground: Strip[];
  edges: Edge[];
  /** What stands on it, and what harms, for the detailed map. */
  blocks: Strip[];
  hazard: Strip[];
}

export interface CorridorPlan {
  ground: Strip[];
  edges: Edge[];
  /** The rooms it opens onto. The way behind a secret wall names only the secret room. */
  rooms: number[];
}

export interface MapPlan {
  rooms: RoomPlan[];
  corridors: CorridorPlan[];
}

const plans = new WeakMap<Floor, MapPlan>();

export function planOf(floor: Floor): MapPlan {
  let plan = plans.get(floor);
  if (!plan) plans.set(floor, plan = { rooms: floor.rooms.map((r) => roomPlan(floor, r.index)), corridors: corridorsOf(floor) });
  return plan;
}

function strips(x0: number, y0: number, x1: number, y1: number, has: (x: number, y: number) => boolean): Strip[] {
  const out: Strip[] = [];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    if (!has(x, y)) continue;
    const from = x;
    while (x + 1 < x1 && has(x + 1, y)) x++;
    out.push([from, y, x - from + 1]);
  }
  return out;
}

function roomPlan({ map, rooms }: Floor, index: number): RoomPlan {
  const r = rooms[index];
  const of = (ok: (t: number) => boolean) => strips(r.x, r.y, r.x + r.w, r.y + r.h, (x, y) => ok(map.get(x, y)));
  const ground = of((t) => t !== Tile.Wall && t !== Tile.Rift);
  return { ground, edges: outline(ground), blocks: of((t) => t === Tile.Obstacle), hazard: of((t) => t === Tile.Hazard) };
}

/** Connected ground outside every room. A secret wall ends it, so what lies behind is a corridor of the secret room alone. */
function corridorsOf({ map, rooms }: Floor): CorridorPlan[] {
  const { width: w, height: h, tiles } = map;
  const roomAt = (x: number, y: number) => rooms.findIndex((r) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h);
  const way = (i: number) => tiles[i] !== Tile.Wall && tiles[i] !== Tile.SecretWall;
  const seen = new Uint8Array(tiles.length);
  const out: CorridorPlan[] = [];
  for (let i = 0; i < tiles.length; i++) {
    if (seen[i] || !way(i) || roomAt(i % w, (i / w) | 0) >= 0) continue;
    const cells = new Set<number>(), beside = new Set<number>(), todo = [i];
    seen[i] = 1;
    while (todo.length) {
      const c = todo.pop()!;
      cells.add(c);
      for (const n of [c + 1, c - 1, c + w, c - w]) {
        if (n < 0 || n >= tiles.length || !way(n)) continue;
        const room = roomAt(n % w, (n / w) | 0);
        if (room >= 0) beside.add(room);
        else if (!seen[n]) { seen[n] = 1; todo.push(n); }
      }
    }
    const ground = strips(0, 0, w, h, (x, y) => cells.has(y * w + x) && tiles[y * w + x] !== Tile.Rift);
    out.push({ ground, edges: outline(ground), rooms: [...beside].sort((a, b) => a - b) });
  }
  return out;
}

/** The boundary of a set of strips, straight stretches merged. */
export function outline(ground: readonly Strip[]): Edge[] {
  const cells = new Set<string>();
  for (const [x, y, n] of ground) for (let i = 0; i < n; i++) cells.add(`${x + i},${y}`);
  // Lines by the axis they run along, as unit pieces: 'h' at height y from x, 'v' at x from y.
  const lines = new Map<string, number[]>();
  const add = (key: string, at: number) => { const l = lines.get(key); if (l) l.push(at); else lines.set(key, [at]); };
  for (const c of cells) {
    const [x, y] = c.split(',').map(Number);
    if (!cells.has(`${x},${y - 1}`)) add(`h${y}`, x);
    if (!cells.has(`${x},${y + 1}`)) add(`h${y + 1}`, x);
    if (!cells.has(`${x - 1},${y}`)) add(`v${x}`, y);
    if (!cells.has(`${x + 1},${y}`)) add(`v${x + 1}`, y);
  }
  const out: Edge[] = [];
  for (const [key, at] of lines) {
    const k = Number(key.slice(1)), level = key[0] === 'h';
    at.sort((a, b) => a - b);
    for (let i = 0; i < at.length; i++) {
      const from = at[i];
      while (at[i + 1] === at[i] + 1) i++;
      const to = at[i] + 1;
      out.push(level ? [from, k, to, k] : [k, from, k, to]);
    }
  }
  return out;
}

/** Whether the map may show a corridor. `read`: the hero has read the whole floor. */
export function corridorKnown(rooms: readonly number[], known: (room: number) => 'visited' | 'adjacent' | 'hidden', read: boolean): boolean {
  if (rooms.some((r) => known(r) === 'hidden')) return false;
  return read || rooms.some((r) => known(r) === 'visited');
}

/** The line under the chart for a room: once its fight is won, it no longer warns of foes. */
export function roomLine(type: RoomType, cleared: boolean): `map.room.${RoomType | 'won'}` {
  return cleared && (type === 'combat' || type === 'elite' || type === 'boss') ? 'map.room.won' : `map.room.${type}`;
}
