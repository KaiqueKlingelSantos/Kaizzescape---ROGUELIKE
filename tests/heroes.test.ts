import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../src/data/characters';
import { buildHero } from '../src/render/heroes';

function meshes(root: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh); });
  return out;
}

describe('Hero models (render/heroes.ts)', () => {
  it.each(CHARACTERS.map((c) => c.id))('%s: has the animated parts, glow, an accent rim and a ~2 m height', (id) => {
    const r = buildHero(id);
    expect(r.parts.handL).toBeDefined();
    expect(r.parts.handR).toBeDefined();
    expect(r.glow.length).toBeGreaterThan(0);
    for (const g of r.glow) expect(r.materials).toContain(g);
    // Rim: at least one back-face shell in the hero's accent family.
    expect(meshes(r.root).some((m) => (m.material as THREE.Material).side === THREE.BackSide)).toBe(true);
    const box = new THREE.Box3().setFromObject(r.root);
    expect(box.max.y).toBeGreaterThan(1.8);
    expect(box.max.y).toBeLessThan(2.6);
    expect(r.top).toBeGreaterThanOrEqual(2);
  });

  it.each(CHARACTERS.map((c) => c.id))('%s: static pieces are merged per material (draw-call budget)', (id) => {
    const r = buildHero(id);
    const all = meshes(r.root);
    expect(all.length).toBeLessThanOrEqual(26);
    // Every material used by a merged static mesh appears on at most one direct static child.
    const animated = new Set(Object.values(r.parts));
    const seen = new Set<string>();
    for (const c of r.body.children) {
      const m = c as THREE.Mesh;
      if (!m.isMesh || animated.has(m) || m.children.length > 0) continue;
      const key = `${(m.material as THREE.Material).uuid}|${m.castShadow}`;
      expect(seen.has(key), `${id}: two static meshes share ${key}`).toBe(false);
      seen.add(key);
    }
  });

  it('every hero has a different silhouette size or shape (bounding boxes differ)', () => {
    const sizes = CHARACTERS.map((c) => {
      const s = new THREE.Box3().setFromObject(buildHero(c.id).root).getSize(new THREE.Vector3());
      return `${s.x.toFixed(2)}x${s.y.toFixed(2)}x${s.z.toFixed(2)}`;
    });
    expect(new Set(sizes).size).toBe(CHARACTERS.length);
  });
});
