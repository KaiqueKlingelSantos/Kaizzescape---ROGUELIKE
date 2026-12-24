import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BIOMES } from '../src/data/biomes';
import { SURFACE_LOOK, type SurfaceLook } from '../src/data/surfaces';
import { arenaFloorCode } from '../src/render/arenaFloors';
import { applySurface, surfaceShared } from '../src/render/surfaceShader';
import { LevelView } from '../src/render/level';
import { generateFloor } from '../src/world/dungeon';

/** The figure in each boss room's floor (docs/visual-overhaul/BIOME_REDESIGN.md §11). */
const biomes = [...BIOMES];
const fights = biomes.filter((b) => b.bossId);
const floorOf = (id: string) => SURFACE_LOOK[id]!.dais!;
const hsl = (hex: number) => new THREE.Color(hex).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
const light = (hex: number) => { const c = new THREE.Color(hex); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; };
const groundCode = (look: SurfaceLook) => {
  const shared = surfaceShared({ data: new Uint8Array(4), width: 1, height: 1 } as never, 1, 1, look, { x: 3, y: 4 });
  const m = applySurface(new THREE.MeshStandardMaterial(), shared, look, 'ground');
  const shader = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  m.onBeforeCompile(shader as never, null as never);
  return shader;
};

describe('boss arena floors', () => {
  it('every biome with a boss has a figure of its own, no two the same', () => {
    expect(fights.length).toBeGreaterThanOrEqual(6);
    expect(new Set(fights.map((b) => floorOf(b.id)?.figure)).size).toBe(fights.length);
    for (const b of fights) expect(floorOf(b.id), b.id).toBeDefined();
  });

  it('frames the fight and stops before walls and doors', () => {
    for (const b of fights) {
      expect(floorOf(b.id).radius, b.id).toBeGreaterThanOrEqual(8.5);
      expect(floorOf(b.id).radius, b.id).toBeLessThanOrEqual(10);
    }
  });

  it('gives less than half of a telegraph\'s light, in a color that is not one of danger', () => {
    for (const b of fights) {
      const { color, strength } = floorOf(b.id).inlay;
      expect(strength, b.id).toBeLessThan(0.5);
      const { h, s } = hsl(color);
      const deg = h * 360;
      // Danger runs from hostile magenta (330°) over red to telegraph orange (about 20°).
      const fromDanger = deg >= 330 || deg <= 20 ? 0 : Math.min(deg - 20, 330 - deg);
      expect(fromDanger >= 25 || s < 0.45, `${b.id} ${deg.toFixed(0)}° s ${s.toFixed(2)}`).toBe(true);
    }
  });

  it('keeps its two tones near the paving around it: no black that reads as a hole, no white that hides a telegraph', () => {
    for (const b of fights) {
      const look = SURFACE_LOOK[b.id]!;
      const [dark, pale] = floorOf(b.id).tones ?? look.slab;
      expect(light(dark), b.id).toBeGreaterThan(light(look.slab[0]) * 0.33);
      expect(light(pale), b.id).toBeLessThan(light(look.slab[1]) * 1.35);
      expect(light(pale) / light(dark), b.id).toBeGreaterThan(1.05);
    }
  });

  it('is centered where the simulation puts the middle of the arena', () => {
    for (const b of fights) {
      const f = generateFloor(8919, b), view = new LevelView(f, b), room = f.rooms[f.bossRoom];
      const shared = (view as unknown as { sculpted: { shared: Record<string, { value: THREE.Vector2 }> } }).sculpted.shared;
      expect(shared.kzsDais.value.toArray(), b.id).toEqual([room.cx + 0.5, room.cy + 0.5]);
      view.dispose();
    }
  }, 30_000);

  it('a floor without a boss pays nothing for it', () => {
    for (const b of biomes) {
      const shader = groundCode(SURFACE_LOOK[b.id]!);
      expect(shader.fragmentShader.includes('kzsDais'), b.id).toBe(!!b.bossId);
      expect('kzsDais' in shader.uniforms, b.id).toBe(!!b.bossId);
    }
  });

  it('writes one slab function and one light function per figure, with float literals only', () => {
    for (const b of fights) {
      const code = arenaFloorCode(floorOf(b.id));
      expect(code.match(/vec2 kzsSlabAt\(/g), b.id).toHaveLength(1);
      expect(code.match(/float kzsInlay\(/g), b.id).toHaveLength(1);
      expect(code, b.id).not.toMatch(/undefined|NaN/);
      expect((code.match(/\{/g) ?? []).length, b.id).toBe((code.match(/\}/g) ?? []).length);
    }
  });
});
