import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ELEMENT_IDS } from '../src/data/elements';
import { UNDOING, undoingOf } from '../src/data/undoing';
import { applyActorShader, createActorUniforms } from '../src/render/actorShader';
import { undoBody, type Undone } from '../src/render/undoing';

/** docs/combat-overhaul/COMBAT_ART_DIRECTION.md, "Mortes por elemento". */
const body = (el: Parameters<typeof undoingOf>[0], k: number): Undone => undoBody(undoingOf(el), k, { wide: 1, tall: 1, lift: 0, turn: 0, gone: 0, shake: 0 });
const ALL = [null, ...ELEMENT_IDS] as const;

describe('a body comes undone by what ended it', () => {
  it('every element has its own way, and no two are alike', () => {
    const seen = new Set(ALL.map((el) => {
      const { way, cells } = undoingOf(el), end = body(el, 1);
      return JSON.stringify([way, cells, end.wide.toFixed(1), end.tall.toFixed(1), Math.sign(end.lift), end.turn > 0, undoingOf(el).shake > 0]);
    }));
    expect(seen.size).toBe(ALL.length);
    expect(Object.keys(UNDOING)).toHaveLength(ELEMENT_IDS.length + 1);
  });
  it('starts whole and ends with nothing left, never growing back', () => {
    for (const el of ALL) {
      expect(body(el, 0), String(el)).toEqual({ wide: 1, tall: 1, lift: 0, turn: 0, gone: 0, shake: 0 });
      expect(body(el, 1).gone, String(el)).toBeGreaterThanOrEqual(1);
      let last = 0;
      for (let k = 0; k <= 1; k += 0.02) { const { gone } = body(el, k); expect(gone, String(el)).toBeGreaterThanOrEqual(last); last = gone; }
    }
  });
  it('ice holds the body still before it breaks', () => {
    expect(body('ice', 0.3)).toMatchObject({ gone: 0, wide: 1, tall: 1 });
    expect(body('fire', 0.3).gone).toBeGreaterThan(0);
  });
  it('throws no more into the air than a death did before', () => {
    for (const el of ALL) expect(undoingOf(el).dust.share, String(el)).toBeLessThanOrEqual(1);
  });
  it('is one program for every body, whole or not', () => {
    const src = (u = createActorUniforms(1, 1)): string => {
      const m = new THREE.MeshStandardMaterial(), s = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
      applyActorShader(m, u);
      m.onBeforeCompile(s as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
      expect(s.uniforms.uKzsUndoing).toBe(u.uKzsUndoing);
      return s.fragmentShader;
    };
    expect(src()).toBe(src());
    expect(src()).toContain('uKzsUndoing');
  });
});
