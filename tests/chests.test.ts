import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FEEDBACK } from '../src/data/artDirection';
import { BIOMES } from '../src/data/biomes';
import { CHESTS, chestLook, type ChestForm } from '../src/data/chests';
import { RARITIES } from '../src/data/sigils';
import { chestPose } from '../src/render/chest';
import { buildChest, moveChest } from '../src/render/chestForms';
import { disposeRig } from '../src/render/dispose';

/** docs/loot-overhaul/EXPANSAO.md §3. */
const FORMS: ChestForm[] = ['log', 'ossuary', 'strongbox', 'dial', 'folded', 'coffer'];
const at = (form: ChestForm, secret: boolean, t: number, rig = buildChest(form, secret)) => { moveChest(form, rig, chestPose(t), 0, t); rig.root.updateMatrixWorld(true); return rig; };
const boxOf = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o, true);

describe('the chests of each world', () => {
  it('every world has its own, and says how it sounds and where its light comes from', () => {
    const worlds = BIOMES.filter((b) => !b.hub).map((b) => b.id);
    for (const id of worlds) expect(CHESTS[id], id).toBeDefined();
    const own = worlds.filter((id) => id !== 'biome.prison_heart').map((id) => CHESTS[id].form);
    expect(new Set(own).size).toBe(own.length);
    expect(new Set(own.map((_f, i) => CHESTS[worlds[i]].voice)).size).toBe(own.length);
    expect(chestLook('biome.unknown').form).toBe('coffer');
    for (const l of Object.values(CHESTS)) expect(l.mouth).toBeGreaterThan(0);
  });

  it.each(FORMS)('%s: its size, what it weighs, and nothing under the floor', (form) => {
    for (const secret of [false, true]) {
      const rig = at(form, secret, 0), shut = boxOf(rig.root).getSize(new THREE.Vector3());
      expect(Math.max(shut.x, shut.z)).toBeLessThan(2.6);
      expect(shut.y).toBeLessThan(1.4);
      expect(shut.y).toBeGreaterThan(0.6);
      let tris = 0, meshes = 0;
      rig.root.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; meshes++; tris += (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3; expect([...m.geometry.getAttribute('position').array].every(Number.isFinite)).toBe(true); });
      expect(meshes).toBeLessThanOrEqual(secret ? 12 : 9);
      expect(tris).toBeLessThan(secret ? 5300 : 4500);
      // Roots and feet may be set into the floor a little; opening must not push anything deeper.
      const foot = Math.min(-0.06, boxOf(rig.root).min.y - 0.02);
      for (const t of [0.3, 0.45, 0.5, 0.7, 5]) expect(boxOf(at(form, secret, t, rig).root).min.y, `${t}`).toBeGreaterThan(foot);
      disposeRig(rig);
    }
  });

  it('no two open the same way', () => {
    const seen = new Set<string>();
    for (const form of FORMS) {
      const rig = at(form, false, 0), before = new Map(Object.entries(rig.parts).map(([k, o]) => [k, [...o.position.toArray(), o.rotation.x, o.rotation.y, o.rotation.z]]));
      at(form, false, 5, rig);
      const moved = Object.entries(rig.parts).filter(([k, o]) => [...o.position.toArray(), o.rotation.x, o.rotation.y, o.rotation.z].some((v, i) => Math.abs(v - (before.get(k)![i] as number)) > 0.05)).map(([k]) => k).sort();
      expect(moved.length, form).toBeGreaterThan(0);
      seen.add(moved.join());
      disposeRig(rig);
    }
    expect(seen.size).toBe(FORMS.length);
  });

  it.each(FORMS)('%s: no part jumps', (form) => {
    const rig = at(form, true, 0), last = new Map<string, { p: THREE.Vector3; q: THREE.Quaternion }>();
    for (let t = 0; t < 1.6; t += 1 / 60) {
      at(form, true, t, rig);
      for (const [k, o] of Object.entries(rig.parts)) {
        const l = last.get(k);
        if (l) { expect(l.p.distanceTo(o.position), `${k} at ${t.toFixed(2)}`).toBeLessThan(0.3); expect(l.q.angleTo(o.quaternion), `${k} at ${t.toFixed(2)}`).toBeLessThan(0.45); }
        last.set(k, { p: o.position.clone(), q: o.quaternion.clone() });
      }
    }
    disposeRig(rig);
  });

  it('a hidden chest is tied shut, and the thread is cut before it opens', () => {
    for (const form of FORMS) {
      const plain = buildChest(form, false), tied = at(form, true, 0);
      expect(plain.parts.threadL).toBeUndefined();
      expect(tied.parts.knot.visible).toBe(true);
      at(form, true, 0.2, tied);
      expect(tied.parts.knot.visible).toBe(false);
      at(form, true, 5, tied);
      expect(boxOf(tied.parts.threadL).max.y, form).toBeLessThan(0.35);
      disposeRig(plain);
      disposeRig(tied);
    }
  });
});

describe('what is offered on a pedestal', () => {
  it('shows its rarity by the reach of its rays and the splinters around it', () => {
    const A = FEEDBACK.offer;
    for (let i = 1; i < RARITIES.length; i++) {
      const [a, b] = [RARITIES[i - 1], RARITIES[i]];
      expect(A.rays[b]).toBeGreaterThan(A.rays[a]);
      expect(A.shards[b]).toBeGreaterThanOrEqual(A.shards[a]);
      expect(A.burst[b]).toBeGreaterThan(A.burst[a]);
    }
    expect(A.shards.legendary).toBeGreaterThan(A.shards.rare);
    expect(A.shards.rare).toBeGreaterThan(A.shards.uncommon);
  });
});
