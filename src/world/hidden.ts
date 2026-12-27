import { Tile } from './tilemap';
import type { DoorDef, Floor } from './dungeon';

/**
 * What a floor hides behind its breakable wall (docs/world-interaction/SECRET_DISCOVERY_DESIGN.md §3): the ground one
 * reaches from the secret room without crossing that wall, and the walls round it. Read once per floor.
 */
export interface HiddenGround {
  /** Per tile: 0 when it is seen from the start, else its steps inward from the wall (1 is just behind it). */
  steps: Int16Array;
  /** The most steps of any tile. */
  last: number;
  room: number;
  /** The middle tile of the breakable wall, and the side of the outer room it stands on. */
  door: { x: number; y: number; dir: DoorDef['dir'] };
}

/** How far (tiles) the walls and what stands behind them belong to the ground beside them. */
const SKIRT = 4;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** The breakable wall of a floor, whether or not it still stands. */
export function secretDoor(floor: Floor): (HiddenGround['door'] & { room: number }) | null {
  const room = floor.rooms.find((r) => r.type === 'secret');
  if (!room) return null;
  // Both ends of the way in are marked secret; the wall is the outer room's.
  for (const r of floor.rooms) {
    const d = r.index !== room.index && r.doors.find((o) => o.secret && o.toRoom === room.index);
    if (d) return { x: d.tiles[1].x, y: d.tiles[1].y, dir: d.dir, room: room.index };
  }
  return null;
}

export function hiddenGround(floor: Floor): HiddenGround | null {
  const door = secretDoor(floor);
  if (!door || floor.map.get(door.x, door.y) !== Tile.SecretWall) return null;
  const { map } = floor, { width } = map;
  const at = (x: number, y: number) => (map.inBounds(x, y) ? y * width + x : -1);
  const solid = (i: number) => map.tiles[i] === Tile.Wall || map.tiles[i] === Tile.SecretWall;
  const steps = new Int16Array(map.tiles.length);
  const [ox, oy] = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[door.dir];

  let last = 0;
  let ring = [at(door.x + ox, door.y + oy)];
  steps[ring[0]] = 1;
  const inside: number[] = [];
  while (ring.length) {
    const next: number[] = [];
    for (const i of ring) {
      inside.push(i);
      last = Math.max(last, steps[i]);
      for (const [dx, dy] of SIDES) {
        const j = at((i % width) + dx, ((i / width) | 0) + dy);
        if (j < 0 || steps[j] || solid(j)) continue;
        steps[j] = steps[i] + 1;
        next.push(j);
      }
    }
    ring = next;
  }

  // Every wall belongs to the nearest ground; one between two places to the ground seen from the start.
  const owner = new Int16Array(steps.length).fill(-1);
  let front: number[] = [];
  for (let i = 0; i < owner.length; i++) if (!solid(i) || map.tiles[i] === Tile.SecretWall) { owner[i] = steps[i]; front.push(i); }
  front.sort((a, b) => Number(owner[a] > 0) - Number(owner[b] > 0) || owner[a] - owner[b]);
  for (let d = 0; d < SKIRT; d++) {
    const next: number[] = [];
    for (const i of front) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const j = at((i % width) + dx, ((i / width) | 0) + dy);
      if (j < 0 || owner[j] >= 0) continue;
      owner[j] = owner[i];
      next.push(j);
    }
    front = next.sort((a, b) => Number(owner[a] > 0) - Number(owner[b] > 0) || owner[a] - owner[b]);
  }
  for (let i = 0; i < steps.length; i++) if (owner[i] > 0) steps[i] = owner[i];
  return { steps, last, room: door.room, door: { x: door.x, y: door.y, dir: door.dir } };
}

export interface TrailSpot { x: number; y: number; /** Turn that sets its back to the wall (rad). */ turn: number }

/** Least tiles between two things left along the way. */
const TRAIL_GAP = 2.5;

/**
 * Where something can lie on the way from the breakable wall to the secret room: against the walls that stand tall
 * before the camera (north and west), clear of both ends. Only looks at the floor: nothing here is ever solid.
 */
export function trailSpots(floor: Floor, hidden: HiddenGround): TrailSpot[] {
  const { map } = floor, { width } = map, room = floor.rooms[hidden.room];
  const near: Array<TrailSpot & { step: number }> = [], out: TrailSpot[] = [];
  for (let i = 0; i < map.tiles.length; i++) {
    const step = hidden.steps[i], x = i % width, y = (i / width) | 0;
    if (step < 2 || map.tiles[i] !== Tile.Floor || (x >= room.x && x < room.x + room.w && y >= room.y && y < room.y + room.h)) continue;
    const north = map.get(x, y - 1) === Tile.Wall, west = map.get(x - 1, y) === Tile.Wall;
    // In a corner a thing would have its side in the other wall.
    if (north !== west) near.push({ x, y, turn: north ? 0 : Math.PI / 2, step });
  }
  near.sort((a, b) => a.step - b.step || a.y - b.y || a.x - b.x);
  for (const { x, y, turn } of near) if (out.every((o) => Math.hypot(o.x - x, o.y - y) >= TRAIL_GAP)) out.push({ x, y, turn });
  return out;
}
