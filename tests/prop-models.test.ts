import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { getProp, PROPS } from '../src/data/props';
import { propModel } from '../src/render/propView';

// An object must look as big as what the player bumps into, stay cheap, and show where its light comes from.
describe('object models', () => {
  for (const { id } of PROPS) it(`${id} matches its collider and budget`, () => {
    const g = propModel(id).geometry;
    g.computeBoundingBox();
    const b = g.boundingBox!, r = getProp(id).radius;
    expect(g.getAttribute('position').count / 3).toBeLessThanOrEqual(1500);
    const pos = g.getAttribute('position'), glow = g.getAttribute('aGlow'), col = g.getAttribute('color');
    let near = 0, lit = 0;
    const p = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      if (Math.hypot(p.x, p.z) <= r * 1.25) near++;
      if (glow.getX(i) > 0.5) lit++;
      expect(Number.isFinite(p.x + p.y + p.z + col.getX(i))).toBe(true);
    }
    expect(near / pos.count).toBeGreaterThan(0.8);
    expect(lit).toBeGreaterThan(0);
    expect(lit / pos.count).toBeLessThan(0.65);
    expect(b.min.y).toBeGreaterThan(-0.15);
    expect(b.max.y).toBeGreaterThan(0.8);
    expect(b.max.y).toBeLessThan(1.6);
  });
});
