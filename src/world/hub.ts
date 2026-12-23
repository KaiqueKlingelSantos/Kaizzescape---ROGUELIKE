import type { BiomeDef } from '../data/biomes';
import { HEARTH_LAYOUT, HEARTH_RULES, HEARTH_STATIONS } from '../data/hearth';
import type { Floor, Room } from './dungeon';
import { Tile, TileMap } from './tilemap';

/**
 * The Weavers' Hearth floor (spec HUB_AND_PROGRESSION D11, step H3): read from the authored `HEARTH_LAYOUT`, so every
 * seed gives the same floor. One room covers the whole walkable area; it has no doors, waves, spawn points or boss
 * room, and its stations are listed on the floor for the room director to place.
 */

/** A station's spot on the hub floor (tile coordinates of the floor tile its prompt sits on). */
export interface HubStation {
  id: string;
  x: number;
  y: number;
}

const ARRIVAL = '@';
const WALL = '#';
const PROP = 'o';
const FLOOR = '.';

export function generateHubFloor(seed: number, biome: BiomeDef, layout: readonly string[] = HEARTH_LAYOUT): Floor {
  const height = layout.length;
  const width = layout[0]?.length ?? 0;
  const map = new TileMap(width, height);
  const byGlyph = new Map(HEARTH_STATIONS.map((s) => [s.glyph, s.id]));
  const stations: HubStation[] = [];
  let arrival: { x: number; y: number } | null = null;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    const row = layout[y];
    if (row.length !== width) throw new Error(`Hearth layout row ${y} is ${row.length} wide, expected ${width}`);
    for (let x = 0; x < width; x++) {
      const c = row[x];
      if (c === WALL) continue;
      if (c === PROP) map.set(x, y, Tile.Obstacle);
      else if (c === FLOOR || c === ARRIVAL || byGlyph.has(c)) map.set(x, y, Tile.Floor);
      else throw new Error(`Unknown Hearth layout glyph '${c}' at ${x},${y}`);
      map.roomOf[y * width + x] = 0;
      if (c === ARRIVAL) arrival = { x, y };
      const id = byGlyph.get(c);
      if (id) stations.push({ id, x, y });
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  if (!arrival) throw new Error('The Hearth layout has no arrival (@)');
  const room: Room = {
    index: 0, type: 'start', depth: 0, onCriticalPath: true, gx: 0, gy: 0,
    x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1,
    // The room's "center" is the arrival: the World spawns the player there.
    cx: arrival.x, cy: arrival.y,
    doors: [], spawnPoints: [], waves: [], reward: 'none', neighbors: [],
  };
  return {
    seed, biomeId: biome.id, kind: 'hub', rift: false, width, height, map, rooms: [room],
    startRoom: 0, bossRoom: -1, attempts: 1, props: [], stations,
  };
}

const BANNED_TILES: ReadonlySet<number> = new Set([Tile.DoorOpen, Tile.DoorClosed, Tile.SecretWall, Tile.Hazard, Tile.Wax, Tile.Rift]);

/** The hub's invariants (validateFloor's 'hub' branch); each error names what is wrong. */
export function validateHubFloor(floor: Floor): string[] {
  const errors: string[] = [];
  const { map, rooms } = floor;
  if (rooms.length !== 1 || rooms[0].type !== 'start') errors.push('the Hearth needs exactly one start room');
  if (floor.bossRoom !== -1) errors.push('the Hearth has no boss room');
  const start = rooms[floor.startRoom];
  if (!start) return [...errors, 'the Hearth has no arrival room'];
  if (start.doors.length || start.waves.length || start.spawnPoints.length) errors.push('the Hearth has no doors or encounters');
  if (map.get(start.cx, start.cy) !== Tile.Floor) errors.push('the Hearth arrival is blocked');
  for (let i = 0; i < map.tiles.length; i++) {
    if (BANNED_TILES.has(map.tiles[i])) {
      errors.push(`the Hearth has a door, secret or hazard tile at ${i % map.width},${(i / map.width) | 0}`);
      break;
    }
  }
  const reach = reachableTiles(map, start.cx, start.cy);
  const stations = floor.stations ?? [];
  for (const def of HEARTH_STATIONS) {
    const n = stations.filter((s) => s.id === def.id).length;
    if (n !== 1) errors.push(`station ${def.id} appears ${n} times`);
  }
  for (const s of stations) {
    if (map.get(s.x, s.y) !== Tile.Floor) errors.push(`station ${s.id} is not on a floor tile`);
    else if (!reach[s.y * map.width + s.x]) errors.push(`station ${s.id} is unreachable from the arrival`);
    if (Math.hypot(s.x - start.cx, s.y - start.cy) < HEARTH_RULES.arrivalClearance) errors.push(`station ${s.id} is too close to the arrival`);
  }
  for (let i = 0; i < stations.length; i++) {
    for (let j = i + 1; j < stations.length; j++) {
      const a = stations[i];
      const b = stations[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) < HEARTH_RULES.minStationSpacing) errors.push(`stations ${a.id} and ${b.id} are too close`);
    }
  }
  return errors;
}

/** Walkable tiles reachable on foot from (sx, sy), 4-connected. */
function reachableTiles(map: TileMap, sx: number, sy: number): Uint8Array {
  const seen = new Uint8Array(map.width * map.height);
  if (!map.isWalkableTile(map.get(sx, sy))) return seen;
  const stack = [sy * map.width + sx];
  seen[stack[0]] = 1;
  while (stack.length) {
    const idx = stack.pop()!;
    const x = idx % map.width;
    const y = (idx / map.width) | 0;
    const next = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
    for (const [nx, ny] of next) {
      const n = ny * map.width + nx;
      if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height || seen[n]) continue;
      if (!map.isWalkableTile(map.get(nx, ny))) continue;
      seen[n] = 1;
      stack.push(n);
    }
  }
  return seen;
}
