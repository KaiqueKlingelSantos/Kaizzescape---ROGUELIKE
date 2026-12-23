import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SURFACE_LOOK } from '../src/data/surfaces';
import type { GroundMap } from '../src/render/groundMap';
import { applySurface, surfaceShared, type SurfaceShared } from '../src/render/surfaceShader';

// The colors of a biome's ground are constants in its shader, and three.js shares programs by cache key: two biomes
// under one key would draw the second floor in the colors of the first (Hearth stone on the Forest floor).
describe('environment surface shader', () => {
  const key = (id: string, kind: 'ground' | 'solid', relief = false) =>
    applySurface(new THREE.MeshStandardMaterial(), {} as SurfaceShared, SURFACE_LOOK[id]!, kind, relief).customProgramCacheKey();

  it('gives every biome its own ground program, and shares it between floors of the same biome', () => {
    const ids = Object.keys(SURFACE_LOOK);
    expect(ids.length).toBeGreaterThan(1);
    expect(new Set(ids.map((id) => key(id, 'ground'))).size).toBe(ids.length);
    for (const id of ids) expect(key(id, 'ground')).toBe(key(id, 'ground'));
  });

  it('lights the shaded side of painted pieces with the air of the biome, as a uniform (not in the shared program)', () => {
    const forest = SURFACE_LOOK['biome.forgotten_forest']!;
    const shared = surfaceShared({ data: new Uint8Array(4), width: 1, height: 1 } as GroundMap, 1, 1, forest);
    expect(shared.kzsAir.value.getHex()).toBe(forest.air);
    // Enough to leave near black (8-bit 20), too little to read as light.
    const max = Math.max(...new THREE.Color(forest.air).toArray());
    expect(max).toBeGreaterThan(0.007);
    expect(max).toBeLessThan(0.03);
  });

  it('keeps relief apart, and shares the painted-piece program across biomes (its look is all uniforms)', () => {
    const [a, b] = Object.keys(SURFACE_LOOK);
    expect(key(a, 'ground', true)).not.toBe(key(a, 'ground', false));
    expect(key(a, 'solid')).toBe(key(b, 'solid'));
  });
});
