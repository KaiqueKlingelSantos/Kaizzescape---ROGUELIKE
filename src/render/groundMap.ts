import type { SurfaceLook } from '../data/surfaces';
import type { Floor } from '../world/dungeon';
import { Tile } from '../world/tilemap';
import type { CompositionPlan } from './composition';
import { landmarkPoint, type Landmark } from './landmarks';
import type { RoomHeart } from './roomHearts';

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

const isWall = (t: number) => t === Tile.Wall || t === Tile.SecretWall;

export function bakeGroundMap(floor: Floor, plan: CompositionPlan, look: SurfaceLook, lights: readonly GroundLight[], landmarks: readonly Landmark[], hearts: readonly RoomHeart[] = []): GroundMap {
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
    for (let py = y0; py <= y1; py++) {
      const dy = (py + 0.5) / T - y;
      for (let px = x0; px <= x1; px++) {
        const dx = (px + 0.5) / T - x;
        const k = Math.sqrt(dx * dx + dy * dy) / radius;
        if (k < 1) f(py * width + px, k);
      }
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
  // The figure at the heart of a fight room is whole nearly to its rim; the ground takes back the rest.
  for (const h of hearts) disc(h.x, h.y, h.radius + 0.6, (i, k) => { paving[i] = Math.max(paving[i], 0.97 * (1 - k ** 8)); });
  for (const l of lights) disc(l.x, l.y, l.radius, (i, k) => { (l.warm ? warm : cool)[i] += l.strength * (1 - k * k) ** 2; });

  // Openness, tile by tile: only the walls within reach of a tile can shade it, and most tiles have none or are one.
  const walls = new Float64Array(25 * 2);
  for (let ty = 0; ty < map.height; ty++) for (let tx = 0; tx < map.width; tx++) {
    let n = 0;
    const inside = isWall(map.get(tx, ty));
    if (!inside) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      if (!isWall(map.get(tx + dx, ty + dy))) continue;
      walls[n * 2] = tx + dx;
      walls[n * 2 + 1] = ty + dy;
      n++;
    }
    for (let sy = 0; sy < T; sy++) for (let sx = 0; sx < T; sx++) {
      const px = tx * T + sx, py = ty * T + sy;
      const x = (px + 0.5) / T, y = (py + 0.5) / T;
      let near = inside ? 0 : CONTACT_REACH * CONTACT_REACH;
      for (let w = 0; w < n; w++) {
        const ex = Math.max(walls[w * 2] - x, 0, x - walls[w * 2] - 1);
        const ey = Math.max(walls[w * 2 + 1] - y, 0, y - walls[w * 2 + 1] - 1);
        near = Math.min(near, ex * ex + ey * ey);
      }
      const i = py * width + px;
      const open = Math.sqrt(near) / CONTACT_REACH;
      data[i * 4] = Math.min(255, cool[i] * 170);
      data[i * 4 + 1] = Math.min(255, warm[i] * 170);
      data[i * 4 + 2] = Math.min(255, paving[i] * 255);
      data[i * 4 + 3] = Math.round(255 * open * (2 - open));
    }
  }
  return { data, width, height };
}
