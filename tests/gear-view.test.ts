import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GEAR, WEAPON_FORMS } from '../src/data/gear';
import { CARRY, GEAR_MOMENTS, STRIKE_KIND, STRIKE_VFX } from '../src/data/gearVfx';
import { HERO_ASSETS_BY_ID } from './hero-files';
import { buildGearDrop, carried, gearGeometry } from '../src/render/gearModels';
import { StrikeView } from '../src/render/strikeView';
import type { SimEvents } from '../src/sim/types';

type Strike = SimEvents['playerStrike'];
const swing = (weapon: Strike['weapon'], more: Partial<Strike> = {}): Strike => {
  const f = weapon ? WEAPON_FORMS[weapon] : { reach: 2.4, arcDeg: 120, width: 0 };
  return { x: 1, y: 2, angle: 0.5, hits: 0, weapon, reach: f.reach, arcDeg: f.arcDeg, width: f.width, strong: false, ...more };
};
const at = (v: StrikeView, name: string, i = 0): number[] => { const a = v.mesh.geometry.getAttribute(name) as THREE.InstancedBufferAttribute; return [0, 1, 2, 3].map((k) => a.getComponent(i, k)); };

describe('weapons and equipment in the world', () => {
  it('every piece has a solid form of at most 1000 triangles, held at its origin or standing on it', () => {
    for (const g of GEAR) {
      const form = gearGeometry(g.id), p = form.getAttribute('position');
      expect(p.count / 3, g.id).toBeLessThan(1000);
      for (let i = 0; i < p.array.length; i++) if (!Number.isFinite(p.array[i])) throw new Error(`${g.id}: broken corner ${i}`);
      form.computeBoundingBox();
      const { min, max } = form.boundingBox!;
      expect(g.weapon ? min.y <= 0.02 && max.y > 0.3 : min.y > -0.05, g.id).toBe(true);
    }
  });

  it('what a boss leaves stands side by side, and a piece costs two draws on the floor', () => {
    const count = (ids: string[]) => { let n = 0; buildGearDrop(ids.map((def) => ({ def })), null).root.traverse((o) => { if ((o as THREE.Mesh).isMesh) n++; }); return n; };
    expect(count(['gear.toll_pike'])).toBe(2);
    expect(count(['gear.toll_pike', 'gear.iron_brow'])).toBe(3);
  });

  it('every hero has the bone each class of weapon rests on', () => {
    const wanted = new Set(Object.values(CARRY).map((c) => `socket_${c.at}`));
    for (const [hero, names] of HERO_ASSETS_BY_ID) for (const s of wanted) expect(names.has(s), `${hero} ${s}`).toBe(true);
    for (const g of GEAR) if (g.weapon) expect(carried(g.id).socket).toBe(`socket_${CARRY[g.weapon].at}`);
  });
});

describe('the mark of a strike', () => {
  it('covers the very ground the strike did: reach and half angle, or the half width of a line', () => {
    const v = new StrikeView();
    v.strike(swing('sword'));
    v.strike(swing('spear', { strong: true }));
    expect(at(v, 'aAt')).toEqual([1, 2, 0.5, STRIKE_KIND.sword]);
    expect(at(v, 'aForm')[0]).toBeCloseTo(WEAPON_FORMS.sword.reach, 5);
    expect(at(v, 'aForm')[1]).toBeCloseTo((WEAPON_FORMS.sword.arcDeg * Math.PI) / 360, 5);
    expect(at(v, 'aForm', 1)[1]).toBeCloseTo(WEAPON_FORMS.spear.width, 5);
    expect([at(v, 'aTint')[3], at(v, 'aTint', 1)[3]]).toEqual([0, 1]);
  });

  it('the weapon is out while it swings, within the reach, and back before the mark is gone', () => {
    for (const g of GEAR) {
      if (!g.weapon) continue;
      const v = new StrikeView();
      v.wield(g.id, 0xffffff);
      expect(v.swinging).toBe(false);
      v.strike(swing(g.weapon));
      const reach = WEAPON_FORMS[g.weapon].reach, held = v.group.children[1] as THREE.Mesh, box = new THREE.Box3(), c = new THREE.Vector3();
      for (let t = 0; t < STRIKE_VFX.life * STRIKE_VFX.sweep - 0.02; t += 0.02) {
        v.update(0.02, 0, 0);
        if (!v.swinging) break;
        held.updateMatrixWorld(true);
        const p = held.geometry.getAttribute('position');
        for (let i = 0; i < p.count; i += 5) { c.fromBufferAttribute(p, i).applyMatrix4(held.matrixWorld); expect(Math.hypot(c.x, c.z), g.id).toBeLessThan(reach + 0.15); }
        box.expandByObject(held);
      }
      expect(Math.max(box.max.x, box.max.z, -box.min.x, -box.min.z), g.id).toBeGreaterThan(1);
      v.update(STRIKE_VFX.life * STRIKE_VFX.sweep, 0, 0);
      expect(v.swinging, g.id).toBe(false);
      v.dispose();
    }
  });

  it('bare hands swing no weapon, marks go away by themselves and never pass the cap', () => {
    const v = new StrikeView();
    v.wield(null, 0x7cf3ff);
    for (let i = 0; i < STRIKE_VFX.cap + 3; i++) v.strike(swing(null));
    v.update(0.01, 0, 0);
    expect(v.mesh.geometry.instanceCount).toBe(STRIKE_VFX.cap);
    expect(v.swinging).toBe(false);
    v.update(STRIKE_VFX.life, 0, 0);
    expect(v.mesh.visible).toBe(false);
  });

  it('Reduce flashing holds the edge down, readied or not', () => {
    const v = new StrikeView(), u = v.mesh.material.uniforms;
    v.reduceFlashing = true;
    expect([u.uHdr.value, u.uStrong.value]).toEqual([STRIKE_VFX.hdr.reduced, STRIKE_VFX.hdr.reduced]);
    v.reduceFlashing = false;
    expect(u.uStrong.value).toBe(STRIKE_VFX.hdr.strong);
  });

  it('every moment the rules announce has a look', () => {
    const kinds = [...readFileSync('src/sim/gear.ts', 'utf8').matchAll(/this\.emit\('(\w+)'/g)].map((m) => m[1]);
    expect([...new Set(kinds)].sort()).toEqual(Object.keys(GEAR_MOMENTS).sort());
  });
});
