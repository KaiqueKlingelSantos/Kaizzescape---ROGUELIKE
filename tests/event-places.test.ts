import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { EVENTS } from '../src/data/events';
import { buildEventPlace, settleAnswer } from '../src/render/eventPlaces';
import { gateRoots } from '../src/render/kits/forestKit';
import type { ModelRig } from '../src/render/models';

const meshes = (r: ModelRig) => { const out: THREE.Mesh[] = []; r.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh); }); return out; };
const triangles = (g: THREE.BufferGeometry) => (g.index?.count ?? g.getAttribute('position').count) / 3;
const shown = (r: ModelRig) => Object.keys(r.parts).filter((k) => k !== 'float' && r.parts[k].visible).sort();

/** The places that ask something (render/eventPlaces.ts): one model per presentation, inside the props' budgets. */
describe('event places', () => {
  const kinds = [...new Set(EVENTS.map((e) => e.presentation))].filter((p) => p !== 'gate' && p !== 'shrine'); // the shrines: shrines.test.ts

  it.each(kinds)('%s: painted, inside the triangle and mesh budgets, about the size of the hero', (kind) => {
    const r = buildEventPlace(kind, 0xffb45a);
    r.root.updateMatrixWorld(true);
    let tris = 0;
    for (const m of meshes(r)) {
      tris += triangles(m.geometry);
      for (const k of ['position', 'normal', 'color', 'aGlow']) expect([...m.geometry.getAttribute(k).array].every(Number.isFinite), k).toBe(true);
    }
    expect(tris).toBeLessThanOrEqual(3000);
    expect(meshes(r).length).toBeLessThanOrEqual(6);
    const box = new THREE.Box3().setFromObject(r.root, true);
    expect(Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z)).toBeLessThan(1.15);
    expect(box.min.y).toBeGreaterThan(-0.2);
    expect(box.max.y).toBeGreaterThan(0.6);
    expect(box.max.y).toBeLessThan(2.4);
  });

  it('keep what the answer changed: the lamp hangs, the coins are gone, the sigil stays in the wall', () => {
    const lamp = () => buildEventPlace('lampPost', 0xffb45a);
    expect(shown(lamp())).toEqual(['before.coins']);
    const hung = lamp();
    settleAnswer(hung, 'hang');
    expect(shown(hung)).toEqual(['after.hang', 'before.coins']);
    const robbed = lamp();
    settleAnswer(robbed, 'coins');
    expect(shown(robbed)).toEqual([]);
    const wall = buildEventPlace('openWall', 0xffe0a0);
    expect(shown(wall)).toEqual([]);
    settleAnswer(wall, 'leave');
    expect(shown(wall)).toEqual(['after.leave']);
  });

  it('every answer a model waits for exists', () => {
    for (const e of EVENTS) {
      if (e.presentation === 'gate' || e.presentation === 'shrine') continue;
      const ids = e.options.map((o) => o.id);
      for (const key of Object.keys(buildEventPlace(e.presentation, 0xffffff).parts)) if (key !== 'float') expect(ids, key).toContain(key.split('.')[1]);
    }
  });
});

describe('the root gate', () => {
  it.each([true, false])('one tile, finite, joined to the next, cheap (fine %s)', (fine) => {
    const g = gateRoots(fine);
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    expect(min.x).toBeLessThanOrEqual(-0.48);
    expect(max.x).toBeGreaterThanOrEqual(0.48);
    expect(Math.max(-min.z, max.z)).toBeLessThan(0.5);
    expect(max.y).toBeGreaterThan(1.4);
    expect(max.y).toBeLessThan(2.1);
    expect([...g.getAttribute('position').array].every(Number.isFinite)).toBe(true);
    expect(triangles(g)).toBeLessThan(fine ? 1400 : 700);
    // The surface shader reads channels above 2 as light: the sap.
    expect(Math.max(...g.getAttribute('color').array)).toBeGreaterThan(2);
  });
});
