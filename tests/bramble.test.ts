import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BIOME_LOOK } from '../src/data/artDirection';
import { brambleMaterial } from '../src/render/bramble';
import { bramble, bramblePatch } from '../src/render/kits/forestKit';

const verts = (g: THREE.BufferGeometry) => {
  const p = g.getAttribute('position'), c = g.getAttribute('color');
  return Array.from({ length: p.count }, (_, i) => ({ x: p.getX(i), y: p.getY(i), z: p.getZ(i), r: c.getX(i) }));
};
const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;

// What hurts must look like it hurts, and where: the thorns stay over the tile (or patch) that deals the damage.
describe('thornbramble (Forest hazard)', () => {
  it('stands over its own tile, crosses it from border to border, and is too low to hide a fighter', () => {
    const v = verts(bramble(true));
    const reach = Math.max(...v.map((p) => Math.max(Math.abs(p.x), Math.abs(p.z))));
    expect(reach).toBeGreaterThan(0.5);
    expect(reach).toBeLessThanOrEqual(0.66);
    const top = Math.max(...v.map((p) => p.y));
    expect(top).toBeGreaterThan(0.4);
    expect(top).toBeLessThan(0.7);
  });

  it('lights the tips and keeps the canes dark', () => {
    const v = verts(bramble(true));
    const lit = v.filter((p) => p.r > 0.6);
    expect(lit.length).toBeGreaterThan(10);
    expect(lit.length / v.length).toBeLessThan(0.35);
    expect(brambleMaterial(BIOME_LOOK['biome.forgotten_forest']).emissiveIntensity).toBeLessThanOrEqual(1.1);
  });

  it('is lighter on Low with the same canes', () => {
    expect(tris(bramble(true))).toBeLessThanOrEqual(700);
    expect(tris(bramble(false))).toBeLessThan(tris(bramble(true)) * 0.5);
  });

  it("Thornveil's patch fills its 0.7 m disc and no more", () => {
    const r = Math.max(...verts(bramblePatch()).map((p) => Math.hypot(p.x, p.z)));
    expect(r).toBeGreaterThan(0.55);
    expect(r).toBeLessThanOrEqual(0.78);
  });
});
