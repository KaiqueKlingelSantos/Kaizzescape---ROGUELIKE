import { BOUNDARY, presetAllows, type BiomeBoundary, type BoundaryKind, type BoundaryLayer } from '../data/boundary';
import type { QualityPreset } from '../data/quality';
import type { Floor } from '../world/dungeon';
import { Tile, type TileMap } from '../world/tilemap';

/**
 * World boundary planner (docs/world/PROCEDURAL_BOUNDARY_GENERATION.md): where every boundary piece of a floor goes.
 * Pure and seeded by the floor (no three.js, no simulation access): the same floor and preset always give the same
 * plan, and a lower preset keeps a subset of a higher one's pieces. Runs once at floor load; allocations here are
 * load-time only.
 */
export interface BoundaryPiece {
  /** Sim position (meters) of the piece's origin. */
  x: number;
  y: number;
  /** World height of the origin (the ground plane minus `sink`, plus any lift). */
  base: number;
  s: number;
  rot: number;
  tiltX: number;
  tiltZ: number;
  /** Per-instance brightness multiplier. */
  shade: number;
}
export interface BoundaryPlan {
  /** Grid origin (tiles; −margin) and size of the distance field, which covers the map plus the margin. */
  ox: number;
  oy: number;
  w: number;
  h: number;
  /** Chebyshev distance (tiles) to the nearest walkable, door or secret-wall tile; 0 on those; saturates at 255. */
  dist: Uint8Array;
  /** Pieces per kind, in the kit's kind order. */
  pieces: BoundaryPiece[][];
}
export interface BoundaryOptions {
  preset: QualityPreset;
  /** The camera's pitch (ISO.pitchDeg): it sets how far a tall piece's view shadow reaches. */
  pitchDeg: number;
  /** The biome's ground plane height (BIOME_LOOK terrain.groundY). */
  groundY: number;
}

/** Conservative bounds of a kind at scale 1: its top above the origin and its radius around it, lean included. */
export function kindExtent(kind: BoundaryKind): { top: number; radius: number } {
  let top = 0;
  let radius = 0;
  for (const p of kind.parts) {
    const hx = p.size[0] / 2;
    const hy = p.size[1] / 2;
    const hz = p.size[2] / 2;
    const turned = !!p.rot && (p.rot[0] !== 0 || p.rot[2] !== 0 || p.rot[1] !== 0);
    const r = Math.hypot(hx, hy, hz);
    top = Math.max(top, p.at[1] + (turned ? r : hy));
    radius = Math.max(radius, Math.hypot(p.at[0], p.at[2]) + (turned ? r : Math.hypot(hx, hz)));
  }
  return { top, radius: radius + top * Math.sin(kind.tilt ?? 0) };
}

function hash(x: number, y: number, salt: number, seed: number): number {
  let h = Math.imul(x * 374761393 + y * 668265263 + salt * 982451653 + seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise in [0, 1] (bilinear over a hashed lattice of `cell` meters). */
function valueNoise(x: number, y: number, cell: number, seed: number): number {
  const gx = x / cell;
  const gy = y / cell;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash(x0, y0, 71, seed);
  const b = hash(x0 + 1, y0, 71, seed);
  const c = hash(x0, y0 + 1, 71, seed);
  const d = hash(x0 + 1, y0 + 1, 71, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

const isSource = (t: number): boolean => t !== Tile.Wall;

/** Multi-source BFS (8-connected) from every non-wall tile over the map plus `margin` on each side. */
function smoothstep(e0: number, e1: number, v: number): number {
  const k = Math.min(1, Math.max(0, (v - e0) / (e1 - e0)));
  return k * k * (3 - 2 * k);
}

export function boundaryDistance(map: TileMap, margin: number): { dist: Uint8Array; w: number; h: number } {
  const w = map.width + margin * 2;
  const h = map.height + margin * 2;
  const dist = new Uint8Array(w * h).fill(255);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
    if (!isSource(map.tiles[y * map.width + x])) continue;
    const i = (y + margin) * w + (x + margin);
    dist[i] = 0;
    queue[tail++] = i;
  }
  while (head < tail) {
    const i = queue[head++];
    const x = i % w;
    const y = (i / w) | 0;
    const nd = dist[i] + 1;
    if (nd >= 255) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (dist[j] <= nd) continue;
      dist[j] = nd;
      queue[tail++] = j;
    }
  }
  return { dist, w, h };
}

const STEP_A = 0.1;
const STEP_L = 0.2;

/**
 * How far (meters) the ground stays clear of walkable tiles along the camera's view direction (−1, −1)/√2 from
 * (x, y), over a strip `half` meters to each side; Infinity within `reach`. -1 if the footprint itself (the square
 * of half-size `half` around the point) touches walkable space. Rows the distance field proves clear are skipped,
 * which never changes the result: a sample `m` meters from a tile at distance D is at least D − m − 1 tiles away.
 */
function viewClearance(map: TileMap, field: { dist: Uint8Array; w: number; h: number }, x: number, y: number, half: number, reach: number): number {
  const k = Math.SQRT1_2;
  const lw = half + 0.3;
  const m = BOUNDARY.margin;
  let clearTo = -Infinity;
  for (let a = -half - 0.3; a <= reach; a += STEP_A) {
    if (a < clearTo) continue;
    const cx = Math.floor(x - a * k) + m;
    const cy = Math.floor(y - a * k) + m;
    if (cx >= 0 && cy >= 0 && cx < field.w && cy < field.h) {
      const span = (field.dist[cy * field.w + cx] - 1) / k - lw;
      if (span > 0) { clearTo = a + span; continue; }
    }
    for (let l = -lw; l <= lw; l += STEP_L) {
      const tx = Math.floor(x - (a + l) * k);
      const ty = Math.floor(y - (a - l) * k);
      if (map.inBounds(tx, ty) && isSource(map.tiles[ty * map.width + tx])) return a <= 0.3 ? -1 : a;
    }
  }
  return Infinity;
}

const LAYERS: readonly BoundaryLayer[] = ['mass', 'transition', 'detail'];
const LAYER_SALT: Record<BoundaryLayer, number> = { mass: 11, transition: 23, detail: 37 };

export function planBoundary(floor: Floor, kit: BiomeBoundary, opts: BoundaryOptions): BoundaryPlan {
  const { map, seed } = floor;
  const margin = BOUNDARY.margin;
  const field = boundaryDistance(map, margin);
  const { dist, w, h } = field;
  const pieces: BoundaryPiece[][] = kit.kinds.map(() => []);
  const extents = kit.kinds.map(kindExtent);
  const tanP = Math.tan((opts.pitchDeg * Math.PI) / 180);
  const presetMul = BOUNDARY.density[opts.preset];
  for (const layer of LAYERS) {
    const kinds = kit.kinds.map((_, i) => i).filter((i) => kit.kinds[i].layer === layer);
    if (kinds.length === 0) continue;
    const step = kit.spacing[layer];
    const salt = LAYER_SALT[layer];
    const n = Math.ceil(w / step);
    const m = Math.ceil(h / step);
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      // One candidate per lattice cell, jittered inside it.
      const x = -margin + (i + 0.15 + hash(i, j, salt, seed) * 0.7) * step;
      const y = -margin + (j + 0.15 + hash(i, j, salt + 1, seed) * 0.7) * step;
      const gx = Math.floor(x) + margin;
      const gy = Math.floor(y) + margin;
      if (gx < 0 || gy < 0 || gx >= w || gy >= h) continue;
      const d = dist[gy * w + gx];
      if (d < BOUNDARY.minDistance) continue;
      // Kind by weight among the layer's kinds eligible at this distance (independent of the preset).
      let total = 0;
      for (const k of kinds) if (d >= kit.kinds[k].bands[0] && d <= kit.kinds[k].bands[1]) total += kit.kinds[k].weight;
      if (total <= 0) continue;
      let pick = hash(i, j, salt + 2, seed) * total;
      let kindIndex = -1;
      for (const k of kinds) {
        const kd = kit.kinds[k];
        if (d < kd.bands[0] || d > kd.bands[1]) continue;
        pick -= kd.weight;
        if (pick < 0) { kindIndex = k; break; }
      }
      if (kindIndex < 0) continue;
      const kind = kit.kinds[kindIndex];
      if (!presetAllows(kind, opts.preset)) continue;
      const grove = valueNoise(x, y, kit.cluster.scale, seed);
      const g = Math.min(1, Math.max(0, (grove - 0.2) / 0.6));
      const clusterF = 1 - kit.cluster.amount + kit.cluster.amount * g * g * (3 - 2 * g) * 1.4;
      const farF = d > kit.far.from ? kit.far.mul : 1;
      if (hash(i, j, salt + 3, seed) >= kind.density * clusterF * farF * presetMul) continue;
      const ext = extents[kindIndex];
      let s = kind.scale[0] + hash(i, j, salt + 4, seed) * (kind.scale[1] - kind.scale[0]);
      const lift = kind.lift ? kind.lift[0] + hash(i, j, salt + 5, seed) * (kind.lift[1] - kind.lift[0]) : 0;
      const base = opts.groundY - kind.sink + lift;
      // Occlusion rule (WORLD_BOUNDARY_SYSTEM §2.3): the strip the piece hides in the view must not reach walkable tiles.
      const rMax = ext.radius * kind.scale[1];
      const topMax = base + ext.top * kind.scale[1];
      if (d <= Math.ceil(rMax + Math.max(0, topMax) / tanP) + 2) {
        const c = viewClearance(map, field, x, y, rMax, Math.max(0, topMax) / tanP + rMax + 1);
        if (c < 0) continue;
        if (Number.isFinite(c)) {
          const room = c - BOUNDARY.occlusionMargin;
          const fits = (sv: number) => Math.max(0, base + ext.top * sv) / tanP + ext.radius * sv <= room;
          if (!fits(s)) {
            // Shrink to fit: top(s) / tan + r(s) <= room, with top(s) = base + top·s and r(s) = radius·s.
            s = Math.min(s, (room * tanP - base) / (ext.top + ext.radius * tanP), room / ext.radius);
            if (s < kind.scale[0] || !fits(s)) continue;
          }
        }
      }
      pieces[kindIndex].push({
        x, y, base, s,
        rot: hash(i, j, salt + 6, seed) * Math.PI * 2,
        tiltX: (hash(i, j, salt + 7, seed) - 0.5) * 2 * (kind.tilt ?? 0),
        tiltZ: (hash(i, j, salt + 8, seed) - 0.5) * 2 * (kind.tilt ?? 0),
        // Pieces next to the rooms sit in the plateau's shadow (same nearShade as the ground), so the play
        // floor stays the brightest value on screen (WORLD_BOUNDARY_SYSTEM A8); far pieces keep full value.
        shade: (0.85 + hash(i, j, salt + 9, seed) * 0.27) * (kit.ground.nearShade + (1 - kit.ground.nearShade) * smoothstep(2, 7, d)),
      });
    }
  }
  return { ox: -margin, oy: -margin, w, h, dist, pieces };
}
