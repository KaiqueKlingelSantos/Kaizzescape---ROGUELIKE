import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { GAITS } from '../src/data/gait';
import { HeroAnimator, type HeroAnimState } from '../src/render/heroAnimator';
import { instantiateHero, type HeroRig, type HeroTemplate } from '../src/render/heroAssets';
import type { HeroLegs } from '../src/render/heroLegs';
import { realHeroTemplate } from './heroFile';

/** The feet's rules on the shipped skeleton of Kaizz (docs/character-movement/PROTOTYPE_SPEC.md). */
let template: HeroTemplate;
beforeAll(async () => { template = await realHeroTemplate('kaizz'); });
const SCALE = 1.08;
const state = (o: Partial<HeroAnimState> = {}): HeroAnimState => ({ speed: 0, alive: true, dashing: false, frozen: false, reduceFlashing: false, ...o });
function hero(gait = true): { rig: HeroRig; anim: HeroAnimator } {
  const rig = instantiateHero(template, 1, 0x7cf3ff);
  rig.root.scale.setScalar(SCALE);
  return { rig, anim: new HeroAnimator(rig, 1, gait ? { gait: GAITS.kaizz } : {}) };
}
const at = (rig: HeroRig, n: string): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(rig.root.getObjectByName(n)!.matrixWorld);
/** Moves the hero at a velocity while the body faces `yaw`. */
function go(h: { rig: HeroRig; anim: HeroAnimator }, seconds: number, vx: number, vz: number, yaw: number, each?: () => void, o: Partial<HeroAnimState> = {}): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    h.rig.root.position.x += vx / 60;
    h.rig.root.position.z += vz / 60;
    h.rig.root.rotation.y = yaw;
    h.anim.update(1 / 60, state({ speed: Math.hypot(vx, vz), ...o }));
    h.rig.root.updateMatrixWorld(true);
    each?.();
  }
}

describe('HeroLegs on the real skeleton', () => {
  it('the ball of a planted foot stays on its spot, in every direction', () => {
    for (const [name, vx, vz, limit] of [['run', 0, 6.4, 0.3], ['strafe', 6.4, 0, 0.3], ['back', 0, -6.4, 0.3], ['walk', 0, 2, 0.15], ['stand', 0, 0, 0.02]] as const) {
      const h = hero();
      go(h, 0.5, vx, vz, 0);
      let last: Array<[THREE.Vector3, boolean]> | null = null, sum = 0, n = 0;
      go(h, 1.5, vx, vz, 0, () => {
        const now = (['toe_L', 'toe_R'] as const).map((b, i): [THREE.Vector3, boolean] => [at(h.rig, b), (h.anim.legs as HeroLegs).stepper.feet[i].planted]);
        now.forEach(([p, down], i) => { if (last && down && last[i][1]) { sum += Math.hypot(p.x - last[i][0].x, p.z - last[i][0].z) * 60; n++; } });
        last = now;
      });
      expect(n, name).toBeGreaterThan(10);
      expect(sum / n, name).toBeLessThan(limit);
    }
  });

  it('no knee bends forward past straight, no foot sinks, the hips keep their height', () => {
    for (const [vx, vz] of [[0, 6.4], [6.4, 0], [0, -6.4], [0, 2], [-4, 4]]) {
      const h = hero();
      go(h, 1.5, vx, vz, 0, () => {
        for (const s of ['L', 'R']) {
          const a = at(h.rig, `thigh_${s}`), k = at(h.rig, `shin_${s}`), f = at(h.rig, `foot_${s}`), t = at(h.rig, `toe_${s}`);
          // The knee lies on the side the foot points to, seen from the straight line between hip and ankle.
          const line = f.clone().sub(a), mid = k.clone().sub(a).addScaledVector(line, -k.clone().sub(a).dot(line) / line.lengthSq());
          const toes = t.clone().sub(f).setY(0).normalize();
          expect(mid.dot(toes), `${vx},${vz}`).toBeGreaterThan(-0.09);
          expect(t.y, `${vx},${vz}`).toBeGreaterThan(0.02);
          expect(f.y, `${vx},${vz}`).toBeGreaterThan(0.06);
        }
        const hips = at(h.rig, 'hips').y;
        expect(hips).toBeGreaterThan(0.85);
        expect(hips).toBeLessThan(1.12);
      });
    }
  });

  it('the chest keeps the aim while the hips turn to the way the hero goes', () => {
    const chest = (gait: boolean): THREE.Vector3 => { const h = hero(gait); go(h, 1, 0, 0, 0); return new THREE.Vector3(1, 0, 0).applyQuaternion(h.rig.root.getObjectByName('chest')!.getWorldQuaternion(new THREE.Quaternion())); };
    const still = chest(false);
    const h = hero();
    go(h, 1, 6.4, 0, 0);
    const side = new THREE.Vector3(1, 0, 0).applyQuaternion(h.rig.root.getObjectByName('chest')!.getWorldQuaternion(new THREE.Quaternion()));
    expect((h.anim.legs as HeroLegs).stepper.pelvis.yaw).toBeGreaterThan(0.6);
    // The run swings the chest a little; the hips' turn (about 57 degrees) must not reach it.
    expect(Math.atan2(side.z, side.x) - Math.atan2(still.z, still.x)).toBeGreaterThan(-0.35);
    expect(Math.atan2(side.z, side.x) - Math.atan2(still.z, still.x)).toBeLessThan(0.35);
  });

  it('a dash and a death keep their clips, and the feet start again from where they left them', () => {
    const pose = (gait: boolean, o: Partial<HeroAnimState>): number[] => { const h = hero(gait); go(h, 0.4, 0, 0, 0); go(h, 0.3, 0, 0, 0, undefined, o); return h.rig.root.getObjectByName('thigh_L')!.quaternion.toArray(); };
    for (const o of [{ dashing: true }, { alive: false }]) {
      const a = pose(false, o), b = pose(true, o);
      a.forEach((v, i) => expect(b[i]).toBeCloseTo(v, 2));
    }
    const h = hero();
    go(h, 0.5, 0, 6.4, 0);
    go(h, 0.2, 0, 26, 0, undefined, { dashing: true });
    let worst = 0, last = at(h.rig, 'hips');
    go(h, 0.5, 0, 6.4, 0, () => { const p = at(h.rig, 'hips'); worst = Math.max(worst, Math.abs(p.y - last.y)); last = p; });
    expect(worst).toBeLessThan(0.05);
  });

  it('stops with the clock (hit stop, frozen) and leaves a hero without a gait as it was', () => {
    const h = hero();
    go(h, 0.7, 0, 6.4, 0);
    const before = h.rig.root.getObjectByName('shin_L')!.quaternion.toArray();
    h.anim.update(1 / 60, state({ speed: 0, frozen: true }));
    h.rig.root.getObjectByName('shin_L')!.quaternion.toArray().forEach((v, i) => expect(v).toBeCloseTo(before[i], 4));
    expect(hero(false).anim.legs).toBeNull();
  });
});
