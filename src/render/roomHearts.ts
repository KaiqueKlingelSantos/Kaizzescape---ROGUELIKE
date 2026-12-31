import type { Floor, Room } from '../world/dungeon';
import { Tile } from '../world/tilemap';

/**
 * Where the figure of each fight room lies (docs/visual-overhaul/BIOME_REDESIGN.md §12): near the middle, wherever the
 * most ground is free of walls, chasms, water and hazards. Presentation only: it reads the finished floor.
 */
export interface RoomHeart {
  room: number;
  /** Center and outer radius (m). */
  x: number;
  y: number;
  radius: number;
  /** An elite's figure is lit. */
  lit: boolean;
}

export const HEART_RADIUS = [2.3, 4.2] as const;
/** The most one floor can show: the length of the shader's list. */
export const MAX_HEARTS = 12;
/** How far (m) a figure may move from the room's middle, in steps of half a meter. */
const REACH = 3;
/** Free ground (m) between the figure and what bounds it. */
const MARGIN = 0.2;
/** Meters of radius a figure gives up to lie one meter nearer the middle. */
const CENTERING = 0.35;

/** Distance (m) from a point to the nearest tile that is neither floor nor furniture, at most `max`. */
function clearance(floor: Floor, x: number, y: number, max: number): number {
  const tx = Math.floor(x), ty = Math.floor(y), n = Math.ceil(max);
  let best = max * max;
  for (let j = ty - n; j <= ty + n; j++) for (let i = tx - n; i <= tx + n; i++) {
    const tile = floor.map.get(i, j);
    if (tile === Tile.Floor || tile === Tile.Obstacle) continue;
    const dx = Math.max(i - x, 0, x - i - 1), dy = Math.max(j - y, 0, y - j - 1);
    best = Math.min(best, dx * dx + dy * dy);
  }
  return Math.sqrt(best);
}

function heartOf(floor: Floor, room: Room): RoomHeart | null {
  let best: RoomHeart | null = null, bestScore = -Infinity;
  for (let dy = -REACH; dy <= REACH; dy += 0.5) for (let dx = -REACH; dx <= REACH; dx += 0.5) {
    const off = Math.hypot(dx, dy);
    if (off > REACH) continue;
    // Not worth measuring: even the largest figure would score less here.
    if (HEART_RADIUS[1] - off * CENTERING <= bestScore) continue;
    const x = room.cx + 0.5 + dx, y = room.cy + 0.5 + dy;
    const radius = Math.min(HEART_RADIUS[1], clearance(floor, x, y, HEART_RADIUS[1] + MARGIN) - MARGIN);
    const score = radius - off * CENTERING;
    if (radius < HEART_RADIUS[0] || score <= bestScore) continue;
    bestScore = score;
    best = { room: room.index, x, y, radius, lit: room.type === 'elite' };
  }
  return best;
}

export function planHearts(floor: Floor): RoomHeart[] {
  const hearts: RoomHeart[] = [];
  for (const room of floor.rooms) {
    if (room.type !== 'combat' && room.type !== 'elite') continue;
    const heart = heartOf(floor, room);
    if (heart && hearts.length < MAX_HEARTS) hearts.push(heart);
  }
  return hearts;
}
