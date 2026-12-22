import { describe, expect, it } from 'vitest';
import { BIOMES } from '../src/data/biomes';
import { biomeLook, VALUE_BANDS } from '../src/data/artDirection';
import { BIOME_BOUNDARY, BOUNDARY, boundaryKit } from '../src/data/boundary';
import { QUALITY_PRESETS } from '../src/data/quality';
import { kindExtent, planBoundary, type BoundaryPlan } from '../src/render/boundary';
import { kindGeometry } from '../src/render/boundaryView';
import { FRAG } from '../src/render/finalPass';
import { ISO } from '../src/render/isoCamera';
import { generateFloor, type Floor } from '../src/world/dungeon';
import { Tile, type TileMap } from '../src/world/tilemap';

/**
 * World boundary system (docs/world/WORLD_BOUNDARY_SYSTEM.md §2–§4): the pure planner that dresses the wall mass and
 * the space past the map. These tests check its rules with their own geometry, not the planner's helpers.
 */
const BIOMES_ALL = BIOMES.filter((b) => b.implemented);
const SEEDS = [8919, 16838];
const floors = new Map<string, Floor>();
function floorOf(biomeId: string, seed: number): Floor {
  const key = `${biomeId}:${seed}`;
  if (!floors.has(key)) floors.set(key, generateFloor(seed, BIOMES.find((b) => b.id === biomeId)!));
  return floors.get(key)!;
}
function plan(biomeId: string, seed: number, preset: (typeof QUALITY_PRESETS)[number] = 'medium'): BoundaryPlan {
  const floor = floorOf(biomeId, seed);
  return planBoundary(floor, boundaryKit(biomeId), { preset, pitchDeg: ISO.pitchDeg, groundY: biomeLook(biomeId).terrain.groundY });
}

/** Tiles the boundary must keep clear of and never hide: walkable space, doors and secret walls. */
function isSource(t: number): boolean {
  return t !== Tile.Wall;
}
function sourceAt(map: TileMap, x: number, y: number): boolean {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  return map.inBounds(tx, ty) && isSource(map.get(tx, ty));
}

describe('World boundary data (one kit per biome)', () => {
  it('every implemented biome, the Hearth included, has its own kit with silhouettes and transitions', () => {
    const seen = new Set<string>();
    for (const b of BIOMES_ALL) {
      const kit = BIOME_BOUNDARY[b.id];
      expect(kit, b.id).toBeTruthy();
      expect(kit.kinds.length, `${b.id} kinds`).toBeGreaterThanOrEqual(3);
      expect(kit.kinds.some((k) => k.layer === 'mass'), `${b.id} silhouette kind`).toBe(true);
      expect(kit.kinds.some((k) => k.layer === 'transition'), `${b.id} transition kind`).toBe(true);
      for (const k of kit.kinds) {
        expect(seen.has(k.id), `kind ${k.id} reused`).toBe(false);
        seen.add(k.id);
        expect(k.parts.length, k.id).toBeGreaterThan(0);
        expect(k.bands[0], `${k.id} starts at d >= ${BOUNDARY.minDistance}`).toBeGreaterThanOrEqual(BOUNDARY.minDistance);
        // Glows are steady decor accents: under the decor emissive cap, so they never compete with spells and threats.
        if (k.glow) expect(k.glow.intensity, `${k.id} glow`).toBeLessThanOrEqual(VALUE_BANDS.emissiveMax.decor);
      }
    }
  });

  it('the boundary reaches past the camera footprint at 21:9 with look-ahead, shake and the ground below the floor', () => {
    const pitch = (ISO.pitchDeg * Math.PI) / 180;
    const halfUp = ISO.viewHeight / 2 / Math.sin(pitch);
    const halfRight = (ISO.viewHeight / 2) * (21 / 9);
    const deepest = Math.min(...BIOMES_ALL.map((b) => biomeLook(b.id).terrain.groundY));
    const reach = (halfRight + halfUp) / Math.SQRT2 + -deepest / Math.tan(pitch) + ISO.lookAheadMax + ISO.shakeMaxOffset;
    expect(BOUNDARY.margin).toBeGreaterThanOrEqual(Math.ceil(reach));
  });
});

describe('Final grade keeps the dark tones (cause 5 of the investigation)', () => {
  it('applies lift after contrast, on a clamped value, so the lift is the real black level', () => {
    const contrast = FRAG.indexOf('uContrast + 0.5');
    const lift = FRAG.indexOf('uLift * ( 1.0 - g )');
    expect(contrast).toBeGreaterThan(0);
    expect(lift, 'lift after contrast').toBeGreaterThan(contrast);
    expect(FRAG).toMatch(/max\( \( g - 0\.5 \) \* uContrast \+ 0\.5, vec3\( 0\.0 \) \)/);
  });
});

describe('Boundary planner rules', () => {
  for (const b of BIOMES_ALL) {
    it(`${b.id}: pieces stay at d >= 2, never hide walkable space from the camera, and fill the wall mass`, () => {
      const p = plan(b.id, SEEDS[0]);
      const floor = floorOf(b.id, SEEDS[0]);
      const kit = boundaryKit(b.id);
      const t = Math.tan((ISO.pitchDeg * Math.PI) / 180);
      let total = 0;
      const bad: string[] = [];
      p.pieces.forEach((list, k) => {
        const ext = kindExtent(kit.kinds[k]);
        for (const piece of list) {
          total++;
          // Not on or next to walkable space (Chebyshev ring of 1 tile around the piece's cell).
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            if (sourceAt(floor.map, piece.x + dx, piece.y + dy)) bad.push(`${kit.kinds[k].id} next to walkable at ${piece.x.toFixed(1)},${piece.y.toFixed(1)}`);
          }
          // The strip the piece covers on the ground in the view (toward -x/-y), widened by its radius.
          const top = piece.base + ext.top * piece.s;
          const r = ext.radius * piece.s;
          const len = Math.max(0, top) / t + r;
          for (let a = -r; a <= len && bad.length < 5; a += 0.2) {
            for (let l = -r; l <= r; l += 0.2) {
              const x = piece.x - (a + l) / Math.SQRT2;
              const y = piece.y - (a - l) / Math.SQRT2;
              if (sourceAt(floor.map, x, y)) { bad.push(`${kit.kinds[k].id} (top ${top.toFixed(2)}, r ${r.toFixed(2)}) hides walkable ground at ${x.toFixed(1)},${y.toFixed(1)}`); break; }
            }
          }
        }
      });
      expect(bad.slice(0, 5)).toEqual([]);
      expect(total).toBeGreaterThan(200);
    }, 30000);
  }

  it('fills the space around rooms: most wall cells 3–10 tiles out have a mass piece within 2.5 m (no black pits)', () => {
    for (const b of BIOMES_ALL) {
      const p = plan(b.id, SEEDS[0]);
      const kit = boundaryKit(b.id);
      const grid = new Uint8Array(p.w * p.h);
      p.pieces.forEach((list, k) => {
        if (kit.kinds[k].layer !== 'mass') return;
        for (const q of list) {
          const r = 2.5;
          for (let y = Math.floor(q.y - r); y <= q.y + r; y++) for (let x = Math.floor(q.x - r); x <= q.x + r; x++) {
            const gx = x - p.ox;
            const gy = y - p.oy;
            if (gx >= 0 && gy >= 0 && gx < p.w && gy < p.h && Math.hypot(x + 0.5 - q.x, y + 0.5 - q.y) <= r) grid[gy * p.w + gx] = 1;
          }
        }
      });
      let cells = 0;
      let covered = 0;
      for (let i = 0; i < p.dist.length; i++) {
        if (p.dist[i] < 3 || p.dist[i] > 10) continue;
        cells++;
        covered += grid[i];
      }
      expect(covered / cells, `${b.id} mass coverage`).toBeGreaterThanOrEqual(0.7);
    }
  });

  it('shades pieces next to the rooms darker than far pieces, so the play floor stays the brightest value (A8)', () => {
    for (const b of BIOMES_ALL) {
      const p = plan(b.id, SEEDS[0]);
      const kit = boundaryKit(b.id);
      const near: number[] = [];
      const far: number[] = [];
      for (const list of p.pieces) for (const q of list) {
        const d = p.dist[(Math.floor(q.y) - p.oy) * p.w + (Math.floor(q.x) - p.ox)];
        if (d <= 4) near.push(q.shade); else if (d >= 9) far.push(q.shade);
      }
      const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
      expect(near.length, b.id).toBeGreaterThan(20);
      expect(far.length, b.id).toBeGreaterThan(20);
      expect(mean(near) / mean(far), b.id).toBeLessThanOrEqual(kit.ground.nearShade + 0.15);
    }
  });

  it('is deterministic per floor and differs between floors', () => {
    const a = JSON.stringify(plan('biome.forgotten_forest', SEEDS[0]).pieces);
    const again = JSON.stringify(plan('biome.forgotten_forest', SEEDS[0]).pieces);
    const other = JSON.stringify(plan('biome.forgotten_forest', SEEDS[1]).pieces);
    expect(again).toBe(a);
    expect(other).not.toBe(a);
  });

  it('lower presets place a subset of the higher presets (same pieces, fewer of them)', () => {
    for (const b of ['biome.forgotten_forest', 'biome.void_dimension']) {
      const keyed = QUALITY_PRESETS.map((q) => {
        const p = plan(b, SEEDS[1], q);
        return new Set(p.pieces.flatMap((list, k) => list.map((x) => `${k}:${x.x.toFixed(3)}:${x.y.toFixed(3)}:${x.s.toFixed(3)}`)));
      });
      for (let i = 1; i < keyed.length; i++) {
        expect(keyed[i - 1].size, `${b} ${QUALITY_PRESETS[i - 1]} <= ${QUALITY_PRESETS[i]}`).toBeLessThanOrEqual(keyed[i].size);
        for (const k of keyed[i - 1]) expect(keyed[i].has(k), `${b} ${QUALITY_PRESETS[i - 1]} piece kept at ${QUALITY_PRESETS[i]}`).toBe(true);
      }
      expect(keyed[0].size, `${b} low still dresses the boundary`).toBeGreaterThan(keyed[2].size * 0.3);
    }
  });

  it('the distance field covers the map plus the margin, with walkable tiles at 0', () => {
    const floor = floorOf('biome.crimson_citadel', SEEDS[0]);
    const p = plan('biome.crimson_citadel', SEEDS[0]);
    expect(p.ox).toBe(-BOUNDARY.margin);
    expect(p.w).toBe(floor.map.width + BOUNDARY.margin * 2);
    for (let y = 0; y < floor.map.height; y += 7) for (let x = 0; x < floor.map.width; x += 7) {
      const d = p.dist[(y - p.oy) * p.w + (x - p.ox)];
      if (isSource(floor.map.get(x, y))) expect(d).toBe(0);
      else expect(d).toBeGreaterThan(0);
    }
  });
});

describe('Boundary geometry LOD (MOBILE_BOUNDARY_OPTIMIZATION.md §3)', () => {
  it('the Low geometry halves every heavy kind (over 100 triangles), never adds faces, and keeps silhouette sizes', () => {
    const tris = (g: { getAttribute(n: string): { count: number } }) => g.getAttribute('position').count / 3;
    let heavy = 0;
    for (const b of BIOMES_ALL) {
      for (const kind of boundaryKit(b.id).kinds) {
        const g0 = kindGeometry(kind, 0);
        const g1 = kindGeometry(kind, 1);
        expect(tris(g1), kind.id).toBeLessThanOrEqual(tris(g0));
        if (tris(g0) > 100) { heavy++; expect(tris(g1) / tris(g0), kind.id).toBeLessThanOrEqual(0.5); }
        const s0 = g0.boundingBox!.getSize(g0.boundingBox!.min.clone());
        const s1 = g1.boundingBox!.getSize(g1.boundingBox!.min.clone());
        expect(s1.y / s0.y, kind.id).toBeGreaterThan(0.85);
        expect(Math.max(s1.x, s1.z) / Math.max(s0.x, s0.z), kind.id).toBeGreaterThan(0.8);
        g0.dispose();
        g1.dispose();
      }
    }
    expect(heavy).toBeGreaterThanOrEqual(4);
  });
});
