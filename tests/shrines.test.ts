import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SHRINES, shrineLook } from '../src/data/shrines';
import { MECHANISMS } from '../src/data/mechanisms';
import { disposeRig } from '../src/render/dispose';
import { buildShrine, poseShrine } from '../src/render/shrines';
import { STRING_TABLES as STRINGS, type StringKey } from '../src/ui/i18n';

/** docs/world-interaction/BIOME_INTERACTIONS.md */
const worlds = MECHANISMS.map((m) => m.biome), forms = worlds.map((b) => shrineLook(b).form);
const shape = (r: ReturnType<typeof buildShrine>) => {
  r.root.updateMatrixWorld(true);
  const out: number[] = [], v = new THREE.Vector3();
  r.root.traverseVisible((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const p = m.geometry.getAttribute('position'); for (let i = 0; i < p.count; i += 7) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); out.push(v.x, v.y, v.z); } });
  return out;
};
const moved = (a: number[], b: number[]) => a.length !== b.length || a.some((x, i) => Math.abs(x - b[i]) > 0.02);

describe('the shrines', () => {
  it('are one of a kind in each world, with a voice and words of their own in both languages', () => {
    expect(Object.keys(SHRINES).sort()).toEqual([...worlds].sort());
    expect(new Set(forms).size).toBe(5);
    expect(new Set(worlds.map((b) => shrineLook(b).voice)).size).toBe(5);
    for (const lang of ['en', 'pt'] as const) {
      const said = forms.map((f) => STRINGS[lang][`shrine.${f}.title` as StringKey]);
      expect(new Set(said).size).toBe(5);
      for (const f of forms) {
        const body = STRINGS[lang][`shrine.${f}.body` as StringKey];
        expect(body).toContain('{hp}');
        expect(body).toMatch(lang === 'en' ? /one of three relics/ : /uma entre três relíquias/);
        if (f !== 'roots') expect(body + STRINGS[lang][`shrine.${f}.title` as StringKey]).not.toMatch(/root|raiz|raíz/i);
      }
    }
  });

  it.each(forms)('%s: answers by moving, ends changed, and fits where the old one stood', (form) => {
    const r = buildShrine(form);
    r.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(r.root, true);
    expect(Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z)).toBeLessThan(1.05);
    expect(box.min.y).toBeGreaterThan(-0.15);
    expect(box.max.y).toBeGreaterThan(1.1);
    expect(box.max.y).toBeLessThan(2);
    let tris = 0, meshes = 0;
    r.root.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; meshes++; tris += (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3; for (const k of ['position', 'normal', 'color', 'aGlow']) expect([...m.geometry.getAttribute(k).array].every(Number.isFinite), k).toBe(true); });
    expect(tris).toBeLessThanOrEqual(3700);
    expect(meshes).toBeLessThanOrEqual(8);
    poseShrine(r, form, 0, 0);
    const rest = shape(r);
    poseShrine(r, form, 0.5, 0);
    const half = shape(r);
    poseShrine(r, form, 1, 0);
    const end = shape(r);
    expect(moved(rest, half)).toBe(true);
    expect(moved(half, end)).toBe(true);
    expect(moved(rest, end)).toBe(true);
    expect(r.parts.float.visible).toBe(false);
    disposeRig(r);
  });
});
