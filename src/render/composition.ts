import { COMPOSITION } from '../data/artDirection';
import type { Floor, Room } from '../world/dungeon';
import { Tile } from '../world/tilemap';
import { hubInlay, threadCurve } from './hubInlay';

/**
 * Level composition planner (art bible §6.4): readable flagstone paths from each room's center to its
 * doors, a square focal plaza, pebble clusters framing the walls, and decor rules (door keepout, grass
 * thinning toward the fight area). Pure and seeded: the same floor always gets the same plan, built once
 * at floor load (allocations here are load-time only, never per frame).
 */
export interface Stone { x: number; y: number; size: number; rot: number }
export interface Pebble { x: number; y: number; size: number }
export interface CompositionPlan {
  stones: Stone[];
  pebbles: Pebble[];
  /** Per tile: 1 where decor (grass, mushrooms, pebbles) is not allowed. */
  decorKeepout: Uint8Array;
  /** Per tile: grass density multiplier (1 at the room edge, `grassAtCenter` at the center). */
  grassScale: Float32Array;
}

function hash(x: number, y: number, salt: number, seed: number): number {
  let h = Math.imul(x * 374761393 + y * 668265263 + salt * 982451653 + seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Tiles of an L-shaped path from the room center to a door; the last leg meets the door head-on. */
export function pathCells(room: Room, doorX: number, doorY: number, dir: 'n' | 's' | 'e' | 'w'): Array<[number, number]> {
  const cx = Math.floor(room.cx);
  const cy = Math.floor(room.cy);
  const out: Array<[number, number]> = [];
  const vertical = dir === 'n' || dir === 's';
  let x = cx;
  let y = cy;
  out.push([x, y]);
  // First leg runs along the door wall's axis, second leg straight into the door.
  if (vertical) {
    while (x !== doorX) { x += Math.sign(doorX - x); out.push([x, y]); }
    while (y !== doorY) { y += Math.sign(doorY - y); out.push([x, y]); }
  } else {
    while (y !== doorY) { y += Math.sign(doorY - y); out.push([x, y]); }
    while (x !== doorX) { x += Math.sign(doorX - x); out.push([x, y]); }
  }
  return out;
}

/** Steps in BFS order: straight moves first, then diagonals (a diagonal never cuts a wall corner). */
const STEPS: ReadonlyArray<readonly [number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];

/**
 * The Hearth's worn paths (spec H3b): the shortest 8-connected walk over floor tiles from the arrival to each
 * station, one per `floor.stations` entry and in that order (first cell the arrival, last the station's tile).
 * Empty for any other floor.
 */
export function hubPaths(floor: Floor): Array<Array<[number, number]>> {
  if (floor.kind !== 'hub' || !floor.stations?.length) return [];
  const { map } = floor;
  const W = map.width;
  const start = floor.rooms[0];
  const isFloor = (x: number, y: number) => map.get(x, y) === Tile.Floor;
  const from = new Int32Array(map.tiles.length).fill(-1);
  const origin = start.cy * W + start.cx;
  from[origin] = origin;
  const queue = [origin];
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q];
    const x = i % W;
    const y = (i / W) | 0;
    for (const [dx, dy] of STEPS) {
      const nx = x + dx;
      const ny = y + dy;
      if (!isFloor(nx, ny)) continue;
      if (dx !== 0 && dy !== 0 && (!isFloor(nx, y) || !isFloor(x, ny))) continue;
      const n = ny * W + nx;
      if (from[n] >= 0) continue;
      from[n] = i;
      queue.push(n);
    }
  }
  return floor.stations.map((s) => {
    const out: Array<[number, number]> = [];
    let i = s.y * W + s.x;
    if (from[i] < 0) return out;
    for (;;) {
      out.push([i % W, (i / W) | 0]);
      if (i === origin) break;
      i = from[i];
    }
    return out.reverse();
  });
}

export function planComposition(floor: Floor): CompositionPlan {
  const C = COMPOSITION;
  const { map, seed } = floor;
  const W = map.width;
  const stones: Stone[] = [];
  const pebbles: Pebble[] = [];
  const decorKeepout = new Uint8Array(map.tiles.length);
  const grassScale = new Float32Array(map.tiles.length).fill(1);
  const paved = new Uint8Array(map.tiles.length);
  const isFloor = (x: number, y: number) => map.get(x, y) === Tile.Floor;

  // Door keepout (every door, secret ones included, so decor never hints at or blocks a door).
  const k = C.doorKeepout;
  const kr = Math.ceil(k);
  for (const room of floor.rooms) {
    for (const d of room.doors) {
      for (const t of d.tiles) {
        for (let dy = -kr; dy <= kr; dy++) {
          for (let dx = -kr; dx <= kr; dx++) {
            if (Math.hypot(dx, dy) > k) continue;
            const x = t.x + dx;
            const y = t.y + dy;
            if (x >= 0 && y >= 0 && x < W && y < map.height) decorKeepout[y * W + x] = 1;
          }
        }
      }
    }
  }

  // The Hearth: no decor on a station's prompt or on the arrival (the prompt and the hero stay unobstructed).
  if (floor.kind === 'hub') {
    const r = C.hub.keepout;
    const rr = Math.ceil(r);
    const spots = [...(floor.stations ?? []).map((s) => [s.x, s.y] as const), [floor.rooms[0].cx, floor.rooms[0].cy] as const];
    for (const [sx, sy] of spots) {
      for (let dy = -rr; dy <= rr; dy++) {
        for (let dx = -rr; dx <= rr; dx++) {
          const x = sx + dx;
          const y = sy + dy;
          if (Math.hypot(dx, dy) <= r && x >= 0 && y >= 0 && x < W && y < map.height) decorKeepout[y * W + x] = 1;
        }
      }
    }
  }

  // Nor on its inlay: the wheel around the fire and the threads to the seams.
  const inlay = hubInlay(floor);
  if (inlay) {
    const clear = (px: number, py: number, r: number) => {
      for (let y = Math.floor(py - r); y <= py + r; y++) for (let x = Math.floor(px - r); x <= px + r; x++) if (isFloor(x, y)) decorKeepout[y * W + x] = 1;
    };
    clear(inlay.center[0], inlay.center[1], inlay.radius);
    for (const t of inlay.threads) {
      const curve = threadCurve(t);
      for (const p of curve.getSpacedPoints(Math.ceil(curve.getLength() / 0.4))) clear(p.x, p.z, C.hub.inlay);
    }
  }

  // Grass thins toward each room's center.
  const cr = C.centerClear.radius;
  for (const room of floor.rooms) {
    for (let y = room.y; y < room.y + room.h; y++) {
      for (let x = room.x; x < room.x + room.w; x++) {
        const d = Math.hypot(x + 0.5 - room.cx, y + 0.5 - room.cy);
        if (d < cr) grassScale[y * W + x] = lerp(C.centerClear.grassAtCenter, 1, d / cr);
      }
    }
  }

  const addStone = (x: number, y: number, size: number, rot: number) => {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    if (!isFloor(tx, ty)) return;
    stones.push({ x, y, size, rot });
    paved[ty * W + tx] = 1;
  };

  /** Worn path stones on one cell: `stonesPerCell` chances, each kept with probability `worn`. */
  const paveCell = (x: number, y: number) => {
    for (let s = 0; s < C.paths.stonesPerCell; s++) {
      if (hash(x, y, 10 + s, seed) > C.paths.worn) continue;
      const j = C.paths.jitter;
      const px = x + 0.25 + 0.5 * (s % 2) + (hash(x, y, 20 + s, seed) - 0.5) * j * 2;
      const py = y + 0.5 + (hash(x, y, 30 + s, seed) - 0.5) * (0.5 + j);
      addStone(px, py, lerp(C.paths.size[0], C.paths.size[1], hash(x, y, 40 + s, seed)), (hash(x, y, 50 + s, seed) - 0.5) * 0.6);
    }
  };

  for (const room of floor.rooms) {
    // The boss arena's hazards change at runtime: paving would cover them. Secret rooms stay unmarked.
    if (room.type === 'boss' || room.type === 'secret') continue;
    // Focal plaza: grid-aligned square stones, never a ring (rings read as telegraph outlines).
    if (C.plaza.roomTypes.includes(room.type)) {
      const hs = C.plaza.halfSize;
      const cx = Math.floor(room.cx);
      const cy = Math.floor(room.cy);
      for (let y = cy - hs; y <= cy + hs; y++) {
        for (let x = cx - hs; x <= cx + hs; x++) {
          if (hash(x, y, 1, seed) > C.plaza.fill) continue;
          addStone(x + 0.5 + (hash(x, y, 2, seed) - 0.5) * 0.08, y + 0.5 + (hash(x, y, 3, seed) - 0.5) * 0.08, 0.86, (hash(x, y, 4, seed) - 0.5) * 0.06);
        }
      }
    }
    // Worn paths to every visible door (never toward a secret door: that would give it away).
    for (const d of room.doors) {
      if (d.secret || d.tiles.length === 0) continue;
      const mid = d.tiles[d.tiles.length >> 1];
      for (const [x, y] of pathCells(room, mid.x, mid.y, d.dir)) paveCell(x, y);
    }
  }

  // The Hearth's worn paths: each cell paved once, however many paths cross it.
  const walked = new Uint8Array(map.tiles.length);
  for (const path of hubPaths(floor)) {
    for (const [x, y] of path) {
      const i = y * W + x;
      if (walked[i]) continue;
      walked[i] = 1;
      paveCell(x, y);
    }
  }

  // Pebble clusters at wall bases, pushed toward the wall they frame.
  const dirs: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let i = 0; i < map.tiles.length; i++) {
    if (map.tiles[i] !== Tile.Floor || decorKeepout[i] || paved[i]) continue;
    // Boss arena edges become thorn hazards at runtime; pebbles there would sit on the hazard.
    const owner = map.roomOf[i];
    if (owner >= 0 && floor.rooms[owner].type === 'boss') continue;
    const x = i % W;
    const y = (i / W) | 0;
    let wx = 0;
    let wy = 0;
    for (const [dx, dy] of dirs) if (map.get(x + dx, y + dy) === Tile.Wall) { wx += dx; wy += dy; }
    if (wx === 0 && wy === 0) continue;
    if (hash(x, y, 60, seed) > C.edge.chance) continue;
    const n = Math.round(lerp(C.edge.pebbles[0], C.edge.pebbles[1], hash(x, y, 61, seed)));
    for (let p = 0; p < n; p++) {
      const px = x + 0.5 + Math.sign(wx) * 0.3 + (hash(x, y, 70 + p, seed) - 0.5) * 0.5;
      const py = y + 0.5 + Math.sign(wy) * 0.3 + (hash(x, y, 80 + p, seed) - 0.5) * 0.5;
      if (!isFloor(Math.floor(px), Math.floor(py))) continue;
      pebbles.push({ x: px, y: py, size: lerp(C.edge.size[0], C.edge.size[1], hash(x, y, 90 + p, seed)) });
    }
  }
  return { stones, pebbles, decorKeepout, grassScale };
}
