import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { RARITY_HEX } from '../src/render/entities';
import { buildProp, LEGENDARY_LIGHT } from '../src/render/interactables';
import { buildProp as fromModels, type ModelRig } from '../src/render/models';
import { disposeRig } from '../src/render/dispose';

/** Meshes per kind: at most one more than the primitives they replaced. */
const MESHES: Record<string, number> = {
  chest: 5, shrine: 4, exitPortal: 3, fusionLoom: 10, sigilChoice: 4, relicChoice: 4, shopSigil: 4, shopRelic: 4, shopHeal: 4, pathKnot: 4,
};
const KINDS = Object.keys(MESHES);
/** Half-width on the floor and top, in meters, of the model at rest. */
const SIZE: Record<string, { reach: number; top: readonly [number, number] }> = {
  chest: { reach: 0.75, top: [0.66, 0.9] },
  shrine: { reach: 0.8, top: [1.2, 1.5] },
  exitPortal: { reach: 1.3, top: [2.3, 2.7] },
  fusionLoom: { reach: 0.8, top: [1.7, 2.1] },
};
const PEDESTAL = { reach: 0.5, top: [1.15, 1.4] } as const;

const meshes = (r: ModelRig) => { const out: THREE.Mesh[] = []; r.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh); }); return out; };
const geometryOf = (o: THREE.Object3D) => (o as THREE.Mesh).geometry;

/** What the player walks up to and uses (render/interactables.ts). */
describe('interactables', () => {
  it.each(KINDS)('%s: finite, painted, inside the triangle and mesh budgets', (kind) => {
    const r = buildProp(kind, 0x4aa8ff);
    const all = meshes(r);
    expect(all.length).toBeLessThanOrEqual(MESHES[kind]);
    let tris = 0;
    for (const m of all) {
      const g = m.geometry;
      tris += (g.index?.count ?? g.getAttribute('position').count) / 3;
      for (const k of ['position', 'normal', 'color', 'aGlow']) expect([...g.getAttribute(k).array].every(Number.isFinite), k).toBe(true);
      expect((m.material as THREE.MeshStandardMaterial).vertexColors).toBe(true);
      const c = g.getAttribute('color').array;
      expect(new Set(Array.from({ length: 200 }, (_, i) => c[Math.floor((i / 200) * c.length)].toFixed(3))).size, 'more than one tone').toBeGreaterThan(1);
    }
    expect(tris).toBeLessThanOrEqual(2500);
  });

  it.each(KINDS)('%s: keeps its footprint and height', (kind) => {
    const r = buildProp(kind, 0xffffff);
    r.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(r.root, true);
    const { reach, top } = SIZE[kind] ?? PEDESTAL;
    expect(Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z)).toBeLessThan(reach);
    expect(box.min.y).toBeGreaterThan(-0.15);
    expect(box.max.y).toBeGreaterThan(top[0]);
    expect(box.max.y).toBeLessThan(top[1]);
  });

  it('the knot of paths floats its own thing, not a sigil', () => {
    expect(geometryOf(buildProp('pathKnot', 0x7cf3ff).parts.float)).not.toBe(geometryOf(buildProp('sigilChoice', 0x7cf3ff).parts.float));
  });

  it('keeps the parts the view animates, at their pivots', () => {
    const chest = buildProp('chest', 0xffd27a);
    expect(chest.parts.lid.position.toArray()).toEqual([0, 0.5, -0.3]);
    // Opened (entities.ts turns it by −1.9), the lid clears the coffer and stands behind it.
    chest.parts.lid.rotation.x = -1.9;
    chest.root.updateMatrixWorld(true);
    const lid = new THREE.Box3().setFromObject(chest.parts.lid, true);
    expect(lid.max.y).toBeGreaterThan(0.95);
    expect(lid.max.z).toBeLessThan(0.05);
    for (const kind of KINDS.filter((k) => k !== 'chest')) {
      const { float } = buildProp(kind, 0xffffff).parts;
      expect(float.position.y, kind).toBeCloseTo(kind === 'exitPortal' ? 1.3 : kind === 'shrine' ? 1.05 : 1, 5);
    }
    expect(buildProp('exitPortal', 0x7cf3ff).parts.spin.position.y).toBeCloseTo(1.3, 5);
  });

  it('the lid opens on a dark hollow with something lit inside', () => {
    const chest = buildProp('chest', 0xffd27a);
    const coffer = chest.body.children[0] as THREE.Mesh;
    const [p, glow] = [coffer.geometry.getAttribute('position'), coffer.geometry.getAttribute('aGlow')];
    const inside = Array.from({ length: p.count }, (_, i) => i).filter((i) => Math.abs(p.getX(i)) < 0.35 && Math.abs(p.getZ(i)) < 0.2 && p.getY(i) < 0.5);
    expect(inside.some((i) => glow.getX(i) > 0.5)).toBe(true);
    // Lit by its own paint: the view dims `rig.glow` once a chest is used, which must not put the hoard out.
    expect(chest.glow).not.toContain(coffer.material);
  });

  it('the light takes the color it is given', () => {
    for (const kind of KINDS.filter((k) => k !== 'shrine')) {
      const r = buildProp(kind, 0x123456);
      expect(r.glow.some((m) => m.emissive.getHex() === 0x123456), kind).toBe(true);
    }
  });

  it('offers look different: sigil, relic, healing and legendary', () => {
    const count = (kind: string, color = 0xffffff) => geometryOf(buildProp(kind, color).parts.float).getAttribute('position').count;
    expect(new Set([count('sigilChoice'), count('relicChoice'), count('shopHeal')]).size).toBe(3);
    expect(count('shopSigil')).toBe(count('sigilChoice'));
    expect(count('shopRelic')).toBe(count('relicChoice'));
    expect(LEGENDARY_LIGHT).toBe(RARITY_HEX.legendary);
    expect(count('sigilChoice', RARITY_HEX.legendary)).toBeGreaterThan(count('sigilChoice'));
  });

  it('each rig owns its geometry, so disposing one leaves the others alone', () => {
    const [a, b] = [buildProp('sigilChoice', 0xffffff), buildProp('sigilChoice', 0xffffff)];
    expect(geometryOf(a.parts.float)).not.toBe(geometryOf(b.parts.float));
    let gone = 0;
    for (const m of meshes(b)) m.geometry.addEventListener('dispose', () => gone++);
    disposeRig(a);
    expect(gone).toBe(0);
  });

  it('is still reached through render/models.ts', () => expect(fromModels).toBe(buildProp));
});
