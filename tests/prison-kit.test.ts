import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BIOME_BY_ID } from '../src/data/biomes';
import { BIOME_BOUNDARY } from '../src/data/boundary';
import { BOSS_RULES } from '../src/data/balance';
import { LANDMARKS, SURFACE_LOOK } from '../src/data/surfaces';
import { ISO } from '../src/render/isoCamera';
import { LEVEL_KITS } from '../src/render/kits';
import { throneModel } from '../src/render/kits/prisonKit';
import { planLandmarks } from '../src/render/landmarks';
import { LevelView } from '../src/render/level';
import { triangles } from '../src/render/sculpt';
import { applySurface, surfaceShared } from '../src/render/surfaceShader';
import { generateFloor } from '../src/world/dungeon';

/** The Prison Heart's building pieces and the throne arena (docs/visual-overhaul/BIOME_REDESIGN.md §10). */
const ID = 'biome.prison_heart';
const kit = LEVEL_KITS[ID];
const look = SURFACE_LOOK[ID];
const biome = BIOME_BY_ID.get(ID)!;
const box = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!; };
const litShare = (g: THREE.BufferGeometry) => { const c = g.getAttribute('color'); let n = 0; for (let i = 0; i < c.count; i++) if (Math.max(c.getX(i), c.getY(i), c.getZ(i)) >= 1.9) n++; return n / c.count; };
/** Mean luminance of the painted (unlit) faces. */
const value = (g: THREE.BufferGeometry) => { const c = g.getAttribute('color'); let s = 0, n = 0; for (let i = 0; i < c.count; i++) { if (c.getX(i) >= 1.9) continue; s += 0.2126 * c.getX(i) + 0.7152 * c.getY(i) + 0.0722 * c.getZ(i); n++; } return s / n; };

describe('Prison Heart pieces', () => {
  it('stand on the grid and stay inside their tile', () => {
    expect(kit.square).toBe(true);
    for (const [name, g] of [['column', kit.pillar(true)], ['reel', kit.obstacle(0, true)], ['capstan', kit.obstacle(1, true)], ['low run', kit.run(true)]] as const) {
      const b = box(g);
      expect(Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z), name).toBeLessThanOrEqual(0.72);
    }
    expect(box(kit.run(true)).max.y).toBeLessThan(1.15);
    for (const k of [0, 1] as const) expect(box(kit.obstacle(k, true)).max.y).toBeGreaterThan(0.95);
  });

  it('walls keep their height and hold no light', () => {
    for (const g of [kit.wallHigh(false, true), kit.wallHigh(true, true)]) {
      expect(box(g).max.y).toBeGreaterThan(1.4);
      expect(box(g).max.y).toBeLessThan(1.95);
      expect(litShare(g)).toBe(0);
    }
    expect(litShare(kit.wallLow(true))).toBe(0);
  });

  it("the closing hand fills its tile, stands as tall as before and as dark as the room's walls", () => {
    const g = kit.raised(), b = box(g);
    expect(b.max.y).toBeGreaterThan(1.8);
    expect(b.max.y).toBeLessThan(2.05);
    for (const v of [b.max.x, -b.min.x, b.max.z, -b.min.z]) { expect(v).toBeGreaterThan(0.42); expect(v).toBeLessThan(0.56); }
    expect(value(g)).toBeLessThan(value(kit.wallHigh(false, true)) * 1.15);
    expect(litShare(g)).toBe(0);
    // Up to 340 tiles of it stand at once.
    expect(triangles(g)).toBeLessThanOrEqual(150);
  });

  it('draws the boundary itself wherever the piece is not a light', () => {
    for (const p of BIOME_BOUNDARY[ID].kinds) {
      if (p.glow) expect(kit.boundary[p.id], p.id).toBeUndefined();
      else {
        // A floor has over a thousand of them, and the hand's 340 blocks come on top (RENDER_BUDGET.md §2.5).
        expect(triangles(kit.boundary[p.id](true)), p.id).toBeLessThanOrEqual(470);
        expect(triangles(kit.boundary[p.id](false)), p.id).toBeLessThan(triangles(kit.boundary[p.id](true)));
      }
    }
  });
});

describe('the throne arena', () => {
  const floors = Array.from({ length: 40 }, (_, i) => generateFloor(i * 977 + 1, biome));

  it('carries a focal piece on both far walls, two different ones, and the antechamber has its own', () => {
    let large = 0;
    for (const f of floors) {
      const marks = planLandmarks(f, ISO.pitchDeg);
      const arena = marks.filter((m) => m.room === f.bossRoom);
      expect(arena.map((m) => m.rot).sort(), `seed ${f.seed}`).toEqual([0, Math.PI / 2]);
      expect(new Set(arena.map((m) => m.spec.id)).size).toBe(2);
      if (arena.every((m) => !m.spec.fallback)) large++;
      expect(marks.filter((m) => m.room === f.startRoom)).toHaveLength(1);
    }
    expect(large / floors.length).toBeGreaterThan(0.45);
  });

  it('only the arena doubles its pieces', () => {
    for (const [id, specs] of Object.entries(LANDMARKS)) for (const sp of specs) if (sp.second) { expect(id).toBe(ID); expect(sp.rooms).toContain('boss'); }
  });

  it('has a reel set into its floor, centered under the throne, with no ring where the reel telegraph lies', () => {
    const dais = look.dais!;
    expect(dais.rings.at(-1)!).toBeGreaterThan(8);
    expect(dais.rings.at(-1)!).toBeLessThanOrEqual(10);
    for (const r of dais.rings) expect(Math.abs(r - BOSS_RULES.sovereign.throne.reelRadius)).toBeGreaterThan(0.6);
    expect(dais.inlay.strength).toBeLessThan(0.5);
    const f = floors[3], view = new LevelView(f, biome);
    const room = f.rooms[f.bossRoom];
    const shared = (view as unknown as { sculpted: { shared: Record<string, { value: THREE.Vector2 }> } }).sculpted.shared;
    // The simulation hangs the throne over the middle of the room's center tile (sim/arena.ts lowerThrone).
    expect(shared.kzsDais.value.toArray()).toEqual([room.cx + 0.5, room.cy + 0.5]);
    view.dispose();
  });

  it('no other biome pays for it: their ground code has no reel in it', () => {
    for (const [id, l] of Object.entries(SURFACE_LOOK)) {
      const shared = surfaceShared({ data: new Uint8Array(4), width: 1, height: 1 } as never, 1, 1, l, { x: 3, y: 4 });
      const m = applySurface(new THREE.MeshStandardMaterial(), shared, l, 'ground');
      const shader = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
      m.onBeforeCompile(shader as never, null as never);
      expect(shader.fragmentShader.includes('kzsDais'), id).toBe(id === ID);
    }
  });
});

describe('the throne', () => {
  it('is a painted seat and its light: two meshes, hung from above, clear of the heads below', () => {
    const g = throneModel(0xb8ffc8);
    const seat = box(g.seat), light = box(g.light);
    expect(litShare(g.seat)).toBe(0);
    expect(seat.min.y).toBeGreaterThan(-0.75);
    expect(seat.max.y).toBeGreaterThan(5);
    expect(Math.max(seat.max.x, -seat.min.x, light.max.x, -light.min.x)).toBeLessThan(1.4);
    expect(triangles(g.seat) + triangles(g.light)).toBeLessThan(2500);
  });
});
