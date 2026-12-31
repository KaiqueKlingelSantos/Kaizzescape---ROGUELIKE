import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ACTOR_LOOK } from '../src/data/artDirection';
import { applyActorShader, createActorUniforms } from '../src/render/actorShader';
import { closeStruck, glyphTurn, strikeAt, unstruck } from '../src/render/struck';

/** docs/combat-overhaul/COMBAT_ART_DIRECTION.md, "O golpe que entra no chefe" and "O glifo e o pavio". */
const DT = 1 / 60;
describe('the sign of a blow on a boss', () => {
  it('opens at once where it was struck, holds, and closes for good', () => {
    const s = unstruck();
    strikeAt(s, 1, 2, 3, false);
    closeStruck(s, DT);
    expect([s.x, s.y, s.z]).toEqual([1, 2, 3]);
    expect(s.open).toBeCloseTo(ACTOR_LOOK.struck.open);
    for (let t = 0; t < 0.8; t += DT) closeStruck(s, DT);
    expect(s.open).toBe(0);
  });
  it('does not blink under a held spell: four blows a second keep it open', () => {
    const s = unstruck();
    let least = 1;
    for (let i = 0; i < 240; i++) { if (i % 15 === 0) strikeAt(s, 0, 1, 0, false); closeStruck(s, DT); least = Math.min(least, s.open); }
    expect(least).toBeCloseTo(ACTOR_LOOK.struck.open);
  });
  it('moves to the next place instead of jumping, and a critical opens it wider', () => {
    const s = unstruck();
    strikeAt(s, 0, 1, 0, false); closeStruck(s, DT);
    strikeAt(s, 1, 1, 0, true); closeStruck(s, DT);
    expect(s.x).toBeGreaterThan(0);
    expect(s.x).toBeLessThan(0.4);
    expect(s.open).toBeCloseTo(1);
    strikeAt(s, 1, 1, 0, false); closeStruck(s, DT);
    expect(s.open).toBeCloseTo(1);
  });
  it('is the same program for every body', () => {
    const m = new THREE.MeshStandardMaterial(), u = createActorUniforms(1, 1);
    const s = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
    applyActorShader(m, u);
    m.onBeforeCompile(s as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
    expect(s.uniforms.uKzsStruck).toBe(u.uKzsStruck);
    expect(s.fragmentShader).toContain('uKzsStruckColor *');
  });
});
describe('the turn of a glyph', () => {
  it('does not jump when the fuse is lit, and is fastest at the end', () => {
    const at = (t: number): number => glyphTurn(0, t, Math.max(0, t - 1));
    const step = (t: number): number => at(t + DT) - at(t);
    expect(step(1)).toBeLessThan(step(0.9) * 2);
    expect(step(1.4)).toBeGreaterThan(step(0.9) * 10);
  });
});
