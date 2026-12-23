import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ACTOR_LOOK } from '../src/data/artDirection';
import { applyActorShader, createActorUniforms } from '../src/render/actorShader';
import { fieldSheet, fxClock, fxMaterial, glyphSheet, tailCone, waveSheet, type FxSurface } from '../src/render/fxMaterials';

const SURFACES: FxSurface[] = ['wave', 'field', 'glyph', 'halo', 'tail'];
type Shader = { uniforms: Record<string, unknown>; vertexShader: string; fragmentShader: string };
const compile = (m: THREE.Material, lib: { vertexShader: string; fragmentShader: string }): Shader => {
  const s: Shader = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
  m.onBeforeCompile(s as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
  return s;
};

describe('magic surfaces', () => {
  it('patch the basic material: the shape reaches alpha, and every surface has its own program', () => {
    for (const id of SURFACES) {
      const s = compile(fxMaterial(id), THREE.ShaderLib.basic);
      expect(s.vertexShader, id).toMatch(/vFxP = /);
      expect(s.fragmentShader, id).toMatch(/diffuseColor\.a \*?=/);
      expect(s.uniforms.uFxTime, id).toBe(fxClock);
    }
    expect(new Set(SURFACES.map((id) => fxMaterial(id).customProgramCacheKey())).size).toBe(SURFACES.length);
  });

  it('add light and never write depth, so no effect can cut an enemy or a telegraph out of the picture', () => {
    for (const id of SURFACES) {
      const m = fxMaterial(id, 0.5);
      expect([m.blending, m.depthWrite, m.transparent, m.opacity], id).toEqual([THREE.AdditiveBlending, false, true, 0.5]);
    }
  });

  it('keep the radius of the thing they show: sheets reach exactly 1 m, a tail is 1 m long', () => {
    for (const make of [waveSheet, fieldSheet, glyphSheet]) {
      const g = make();
      g.computeBoundingBox();
      expect(g.boundingBox!.max.x).toBeCloseTo(1, 5);
      expect(g.boundingBox!.max.y).toBeCloseTo(0, 5);
    }
    const t = tailCone();
    t.computeBoundingBox();
    expect(t.boundingBox!.min.x).toBeCloseTo(-1, 5);
    expect(t.boundingBox!.max.x).toBeCloseTo(0, 5);
  });
});

describe('hit flash on painted creatures', () => {
  it('is tinted by the paint, so a big pale boss does not turn into a white shape', () => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true });
    applyActorShader(m, createActorUniforms(0xffffff, 0.5));
    const f = compile(m, THREE.ShaderLib.physical).fragmentShader;
    expect(f).toContain('#ifdef USE_COLOR');
    // `vColor` is a vec4 in some variants.
    expect(f).toContain('clamp( vColor.rgb *');
    expect(f).toContain('totalEmissiveRadiance *= kzsTone');
    expect(ACTOR_LOOK.hitFlash.bossScale).toBeLessThan(1);
  });
});
