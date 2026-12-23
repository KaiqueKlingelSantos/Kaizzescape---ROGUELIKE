import type { SurfaceLook } from '../data/surfaces';
import type { Floor } from '../world/dungeon';
import { Tile } from '../world/tilemap';
import type { CompositionPlan } from './composition';
import { landmarkPoint, type Landmark } from './landmarks';

/**
 * The ground map of a floor: a small texture over the whole map that the surface shader reads once per pixel.
 * R: living light, G: lamp light, B: paving, A: openness (dark at the foot of walls). Baked at floor load, so
 * localized light costs no light source and no draw call.
 */
export interface GroundLight { x: number; y: number; radius: number; strength: number; warm: boolean }
export interface GroundMap { data: Uint8Array; width: number; height: number }

export const TEXELS_PER_TILE = 3;
/** How far (tiles) the shade at a wall's foot reaches into the floor. */
const CONTACT_REACH = 1.15;

export function bakeGroundMap(floor: Floor, plan: CompositionPlan, look: SurfaceLook, lights: readonly GroundLight[], landmarks: readonly Landmark[]): GroundMap {
  const { map } = floor;
  const T = TEXELS_PER_TILE;
  const width = map.width * T;
  const height = map.height * T;
  const paving = new Float32Array(width * height).fill(look.strayPaving);
  const cool = new Float32Array(width * height);
  const warm = new Float32Array(width * height);
  const data = new Uint8Array(width * height * 4);

  /** Runs `f(index, distance / radius)` on the texels within `radius` tiles of (x, y). */
  const disc = (x: number, y: number, radius: number, f: (i: number, k: number) => void) => {
    const x0 = Math.max(0, Math.floor((x - radius) * T));
    const x1 = Math.min(width - 1, Math.ceil((x + radius) * T));
    const y0 = Math.max(0, Math.floor((y - radius) * T));
    const y1 = Math.min(height - 1, Math.ceil((y + radius) * T));
    for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
      const k = Math.hypot((px + 0.5) / T - x, (py + 0.5) / T - y) / radius;
      if (k < 1) f(py * width + px, k);
    }
  };

  for (const room of floor.rooms) {
    const amount = look.paving[room.type];
    disc(room.cx + 0.5, room.cy + 0.5, Math.min(room.w, room.h) * 0.62, (i, k) => {
      paving[i] = Math.max(paving[i], amount * (1 - k * k * k));
    });
  }
  for (const s of plan.stones) disc(s.x, s.y, 1.15, (i, k) => { paving[i] = Math.max(paving[i], 0.92 * (1 - k * k)); });
  for (const m of landmarks) {
    const p = landmarkPoint(m, 0, 0.8);
    disc(p.x, p.y, m.spec.halfWidth * m.s + 0.8, (i, k) => { paving[i] = Math.max(paving[i], 0.95 * (1 - k * k)); });
  }
  for (const l of lights) disc(l.x, l.y, l.radius, (i, k) => { (l.warm ? warm : cool)[i] += l.strength * (1 - k * k) ** 2; });

  const solid = (x: number, y: number) => { const t = map.get(x, y); return t === Tile.Wall || t === Tile.SecretWall; };
  for (let py = 0; py < height; py++) for (let px = 0; px < width; px++) {
    const x = (px + 0.5) / T;
    const y = (py + 0.5) / T;
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    let near = CONTACT_REACH;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      if (!solid(tx + dx, ty + dy)) continue;
      const ex = Math.max(tx + dx - x, 0, x - (tx + dx + 1));
      const ey = Math.max(ty + dy - y, 0, y - (ty + dy + 1));
      near = Math.min(near, Math.hypot(ex, ey));
    }
    const i = py * width + px;
    const open = near / CONTACT_REACH;
    data[i * 4] = Math.min(255, cool[i] * 170);
    data[i * 4 + 1] = Math.min(255, warm[i] * 170);
    data[i * 4 + 2] = Math.min(255, paving[i] * 255);
    data[i * 4 + 3] = Math.round(255 * open * (2 - open));
  }
  return { data, width, height };
}
