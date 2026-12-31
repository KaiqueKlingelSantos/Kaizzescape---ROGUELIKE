import { LANDMARKS, type LandmarkSpec } from '../data/surfaces';
import type { Floor, Room } from '../world/dungeon';
import { Tile } from '../world/tilemap';

/**
 * Focal pieces of a floor (docs/visual-overhaul/BIOME_REDESIGN.md §3): one per room when it fits (a very wide room
 * may take a second), against a far wall,
 * so the camera sees its face and the fight never happens behind it. Pure and seeded by the floor: it reads the map
 * and changes nothing in it.
 */
export interface Landmark {
  spec: LandmarkSpec;
  room: number;
  /** Middle of the piece on the wall line (tiles). */
  x: number;
  y: number;
  /** Turn around the vertical axis: 0 faces +y (against the room's top wall), π/2 faces +x (against its left wall). */
  rot: number;
  s: number;
}

const isOpen = (tile: number) => tile !== Tile.Wall && tile !== Tile.SecretWall;
const SCALES = [1, 0.88, 0.76] as const;
/** Wall cells kept on both sides, so a piece never leans over a door. */
const SIDE_MARGIN = 0.6;

function hash(a: number, b: number, seed: number): number {
  let h = Math.imul(a * 374761393 + b * 668265263 + seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Whether `spec` at scale `s` fits centered `along` the room's top (`top`) or left wall. `tanPitch`: camera pitch. */
export function landmarkFits(floor: Floor, room: Room, spec: LandmarkSpec, along: number, top: boolean, s: number, tanPitch: number): boolean {
  const { map } = floor;
  const line = top ? room.y : room.x;
  /** Tile at `a` along the wall and `b` tiles behind it (−1 is the first row of the room). */
  const at = (a: number, b: number) => (top ? map.get(Math.floor(a), Math.floor(line - b - 0.001)) : map.get(Math.floor(line - b - 0.001), Math.floor(a)));
  const half = spec.halfWidth * s + SIDE_MARGIN;
  const depth = spec.depth * s;
  for (let a = along - half; a <= along + half + 0.01; a += 0.5) {
    const before = at(a, -0.5);
    if (before !== Tile.Floor && before !== Tile.Obstacle && before !== Tile.Rift) return false;
    for (let b = 0.5; b <= depth + 0.5; b += 0.5) if (at(a, b) !== Tile.Wall) return false;
  }
  // What it hides lies up-screen, along (−1, −1) behind it: no walkable tile's middle may be in that strip.
  const run = (spec.height * s) / tanPitch * Math.SQRT1_2;
  const inner = spec.halfWidth * s + 0.01;
  for (let b = Math.floor(depth); b <= depth + run + 1; b++) for (let a = Math.floor(along - inner - run) - 1; a <= along + inner; a++) {
    if (!isOpen(at(a + 0.5, b + 0.5))) continue;
    const back = b + 0.5 - depth;
    const cross = a + 0.5 + back;
    if (back > 0 && back <= run && Math.abs(cross - along) <= inner) return false;
  }
  return true;
}

export function planLandmarks(floor: Floor, pitchDeg: number): Landmark[] {
  const specs = LANDMARKS[floor.biomeId];
  if (!specs || floor.kind === 'hub') return [];
  const tanPitch = Math.tan((pitchDeg * Math.PI) / 180);
  const out: Landmark[] = [];
  const used = new Map<string, number>();
  for (const room of floor.rooms) {
    // The least used piece first, so a floor shows every variation before repeating one.
    const options = specs.filter((sp) => sp.rooms.includes(room.type))
      .map((sp, i) => ({ sp, key: (used.get(sp.id) ?? 0) + hash(room.index, i, floor.seed) * 0.9 + (sp.fallback ? 1000 : 0) }))
      .sort((a, b) => a.key - b.key).map((o) => o.sp);
    const found = place(floor, room, options, tanPitch, [true, false]);
    if (!found) continue;
    const beside = options.filter((o) => found.spec.second && o.second && o.id !== found.spec.id);
    const second = beside.length ? place(floor, room, beside, tanPitch, [found.rot !== 0]) : null;
    for (const m of second ? [found, second] : [found]) {
      used.set(m.spec.id, (used.get(m.spec.id) ?? 0) + 1);
      out.push(m);
    }
  }
  return out;
}

/** The best fit on one of `walls` (true: the room's top wall, false: its left one). */
function place(floor: Floor, room: Room, options: readonly LandmarkSpec[], tanPitch: number, walls: readonly boolean[]): Landmark | null {
  const tries = [false, true].flatMap((small) => SCALES.flatMap((s) => options.filter((o) => !!o.fallback === small).map((spec) => ({ s, spec }))));
  for (const { s, spec } of tries) {
    let best: Landmark | null = null;
    let bestScore = Infinity;
    for (const top of walls) {
      const from = top ? room.x : room.y;
      const size = top ? room.w : room.h;
      for (let i = 1; i < size * 2; i++) {
        const along = from + i / 2;
        // Near the middle of the wall; a seeded nudge picks the wall when both are free.
        const score = Math.abs(along - (from + size / 2)) + (hash(room.index, top ? 1 : 2, floor.seed) < 0.5 ? 0 : 0.8);
        if (score >= bestScore || !landmarkFits(floor, room, spec, along, top, s, tanPitch)) continue;
        bestScore = score;
        best = { spec, room: room.index, x: top ? along : room.x, y: top ? room.y : along, rot: top ? 0 : Math.PI / 2, s };
      }
    }
    if (best) return best;
  }
  return null;
}

/** A local point of a landmark on the floor plan. */
export function landmarkPoint(m: Landmark, x: number, z: number): { x: number; y: number } {
  const c = Math.cos(m.rot);
  const n = Math.sin(m.rot);
  return { x: m.x + (x * c + z * n) * m.s, y: m.y + (-x * n + z * c) * m.s };
}

/** Whether a tile lies under a landmark (with `pad` tiles around it): scenery keeps out of there. */
export function underLandmark(m: Landmark, x: number, y: number, pad: number): boolean {
  const dx = (x + 0.5 - m.x) / m.s;
  const dy = (y + 0.5 - m.y) / m.s;
  const c = Math.cos(m.rot);
  const n = Math.sin(m.rot);
  const lx = dx * c - dy * n;
  const lz = dx * n + dy * c;
  return Math.abs(lx) <= m.spec.halfWidth + pad && lz <= pad && lz >= -m.spec.depth - pad;
}
