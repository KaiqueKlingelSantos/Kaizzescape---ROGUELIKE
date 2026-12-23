import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BIOME_LOOK } from '../src/data/artDirection';
import { BIOME_BOUNDARY } from '../src/data/boundary';
import { blackWater, waterTile } from '../src/render/blackWater';
import { LEVEL_KITS } from '../src/render/kits';

const kit = LEVEL_KITS['biome.abyssal_catacombs'];
const box = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!; };

// Tombs are built on the grid: what the player bumps into and what they see are the same square.
describe('Catacomb pieces', () => {
  it('stand on the grid and stay inside their tile', () => {
    expect(kit.square).toBe(true);
    for (const [name, g] of [['column', kit.pillar(true)], ['sarcophagus', kit.obstacle(1, true)], ['tomb wall', kit.run(true)]] as const) {
      const b = box(g);
      expect(Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z), name).toBeLessThanOrEqual(0.72);
    }
    // Low enough to see a fighter behind them from the isometric camera.
    expect(box(kit.run(true)).max.y).toBeLessThan(1.15);
    expect(box(kit.obstacle(1, true)).max.y).toBeLessThan(1.15);
  });

  it('the raised wax covers its tile and is as tall as the wall the Twins raise', () => {
    const b = box(kit.raised());
    expect(b.max.x - b.min.x).toBeGreaterThan(0.9);
    expect(b.max.y).toBeCloseTo(1.2, 1);
  });

  it('draws the boundary itself wherever the piece is not a light', () => {
    for (const p of BIOME_BOUNDARY['biome.abyssal_catacombs'].kinds) {
      if (p.glow) expect(kit.boundary[p.id], p.id).toBeUndefined();
      else expect(kit.boundary[p.id], p.id).toBeDefined();
    }
  });
});

describe('Black Water', () => {
  const look = BIOME_LOOK['biome.abyssal_catacombs'];
  const source = (calm: boolean) => {
    const w = blackWater(look, calm);
    const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    w.material.onBeforeCompile(shader as never, null as never);
    return { ...w, shader };
  };

  it('covers its tile exactly, lying flat', () => {
    const b = box(waterTile());
    expect([b.min.x, b.max.x, b.min.z, b.max.z]).toEqual([-0.5, 0.5, -0.5, 0.5]);
    expect(b.max.y - b.min.y).toBeCloseTo(0, 6);
  });

  it('moves with the level clock, and Low gets its own calmer program', () => {
    const rich = source(false), calm = source(true);
    expect(rich.shader.uniforms.kzsWater).toBe(rich.time);
    expect(rich.shader.fragmentShader).toContain('kzsRipple( vKzsAt )');
    expect(calm.shader.fragmentShader.length).toBeLessThan(rich.shader.fragmentShader.length);
    expect(rich.material.customProgramCacheKey()).not.toBe(calm.material.customProgramCacheKey());
  });
});
