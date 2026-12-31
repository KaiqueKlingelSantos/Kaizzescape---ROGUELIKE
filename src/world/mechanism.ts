import type { Rng } from '../core/rng';
import { MECHANISM_RULES as R, mechanismOf } from '../data/mechanisms';
import type { Floor, Room } from './dungeon';
import { secretDoor } from './hidden';
import { Tile } from './tilemap';

/** A floor's mechanism (docs/world-interaction/ENVIRONMENTAL_MECHANISMS.md): what it is, where, and its parts' order. */
export interface MechanismSpec {
  id: string;
  room: number;
  tiles: number[];
  /** Part indexes in the order they are rung or stepped on. */
  order: number[];
}

/**
 * Places the mechanism in the room that has the secret wall. Runs after everything else on the floor, from a stream of
 * its own. Posts take their tile; if the floor would no longer pass, or a part finds no spot, there is no mechanism.
 */
export function stageMechanism(floor: Floor, rng: Rng, valid: (floor: Floor) => boolean): void {
  const def = floor.kind === 'floor' ? mechanismOf(floor.biomeId) : undefined, door = secretDoor(floor);
  if (!def || !door || !rng.chance(R.chance)) return;
  const { map } = floor, { width } = map;
  const room = floor.rooms.find((r) => r.index !== door.room && r.doors.some((d) => d.secret && d.toRoom === door.room))!;
  if (room.type === 'boss' || room.type === 'start') return;
  const reached = walkable(floor, room);
  const tiles: number[] = [];
  for (const t of rng.shuffle(spots(floor, room, def.part === 'post', reached))) {
    if (tiles.length === def.parts) break;
    if (tiles.every((o) => { const d = Math.hypot((o % width) - (t % width), ((o / width) | 0) - ((t / width) | 0)); return d >= R.apart[def.part] && d <= R.within; })) tiles.push(t);
  }
  const order = rng.shuffle(tiles.map((_, i) => i));
  if (tiles.length < def.parts) return;
  if (def.part === 'post') {
    for (const t of tiles) map.tiles[t] = Tile.Obstacle;
    const after = walkable(floor, room);
    if (!valid(floor) || reached.size - after.size !== tiles.length) {
      for (const t of tiles) map.tiles[t] = Tile.Floor;
      return;
    }
  }
  floor.mechanism = { id: def.id, room: room.index, tiles, order };
}

/** Every tile one can walk to from the middle of the room, with the secret wall standing. */
export function walkable({ map }: Floor, room: Room): Set<number> {
  const from = room.cy * map.width + room.cx, seen = new Set([from]), todo = [from];
  while (todo.length) {
    const i = todo.pop()!;
    for (const j of [i + 1, i - 1, i + map.width, i - map.width]) if (!seen.has(j) && map.isWalkableTile(map.tiles[j])) { seen.add(j); todo.push(j); }
  }
  return seen;
}

/** Free tiles of a room, clear of its doors, goods, objects and foes' spots: by a wall for a `post`, else in the open. */
export function spots(floor: Floor, room: Room, post: boolean, reached: ReadonlySet<number>): number[] {
  const { map } = floor, w = map.width, out: number[] = [];
  const middle = room.type === 'combat' || room.type === 'elite' ? R.fromMiddle : R.fromGoods;
  const doors = room.doors.flatMap((d) => d.tiles);
  for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) {
    const i = y * w + x;
    if (map.tiles[i] !== Tile.Floor || map.roomOf[i] !== room.index || !reached.has(i)) continue;
    if (Math.hypot(room.cx - x, room.cy - y) < middle || doors.some((d) => Math.hypot(d.x - x, d.y - y) < R.fromDoor)) continue;
    if (floor.props.some((p) => Math.hypot(p.x - x - 0.5, p.y - y - 0.5) < R.fromProp)) continue;
    if (room.spawnPoints.some((s) => Math.hypot(s.x - x - 0.5, s.y - y - 0.5) < R.fromSpawn)) continue;
    let open = 0, walls = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const t = map.get(x + dx, y + dy);
      if (t === Tile.Floor) open++;
      else if (t === Tile.Wall && (!dx || !dy)) walls++;
    }
    // A post has its back to one wall and nothing else near; a plate has clean floor all round.
    if (post ? walls === 1 && open === 6 : open === 9) out.push(i);
  }
  return out;
}
