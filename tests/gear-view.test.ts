import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { GEAR, WEAPON_CLASSES, type WeaponClass } from '../src/data/gear';
import { CARRY, GEAR_MOMENTS, STRIKE_KIND, STRIKE_VFX } from '../src/data/gearVfx';
import { movesetOf, MOVESETS, type Blow } from '../src/data/movesets';
import { WEAPON_MOTION } from '../src/data/swingPoses';
import { GAITS, HOVERS } from '../src/data/gait';
import { HeroAnimator } from '../src/render/heroAnimator';
import { instantiateHero, type HeroTemplate } from '../src/render/heroAssets';
import { HeroWeapon } from '../src/render/heroWeapon';
import type { Swing, SwingPhase } from '../src/sim/swing';
import { realHeroTemplate } from './heroFile';
import { HERO_ASSETS_BY_ID } from './hero-files';
import { buildGearDrop, carried, gearGeometry } from '../src/render/gearModels';
import { StrikeView } from '../src/render/strikeView';
import type { SimEvents } from '../src/sim/types';

type Swung = SimEvents['playerSwing'];
const swung = (weapon: WeaponClass | null, b: Blow, more: Partial<Swung> = {}): Swung => ({
  x: 1, y: 2, angle: 0.5, weapon, shape: b.shape, reach: b.reach, arcDeg: b.arcDeg, width: b.width, ahead: b.ahead, side: b.side, active: b.active, step: 0,
  ender: b.ender, heavy: b.charge > 0, power: 1, strong: false, element: null, ...more,
});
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

describe('the mark of a blow', () => {
  it('covers the very ground the blow does: reach and half angle, or the half width of a line, and its middle', () => {
    const v = new StrikeView(), sword = MOVESETS.sword.combo[0], spear = MOVESETS.spear.combo[0], slam = MOVESETS.axe.combo[2];
    v.swing(swung('sword', sword), 0xffffff);
    v.swing(swung('spear', spear, { strong: true }), 0xffffff);
    v.swing(swung('axe', slam), 0xffffff);
    expect(at(v, 'aAt')).toEqual([1, 2, 0.5, STRIKE_KIND.sword.arc]);
    expect(at(v, 'aForm').slice(0, 2)).toEqual([expect.closeTo(sword.reach, 5), expect.closeTo((sword.arcDeg * Math.PI) / 360, 5)]);
    expect(at(v, 'aForm', 1)[1]).toBeCloseTo(spear.width, 5);
    expect(at(v, 'aAt', 2)[0]).toBeCloseTo(1 + Math.cos(0.5) * slam.ahead, 5);
    expect([at(v, 'aTint')[3], at(v, 'aTint', 1)[3]]).toEqual([0, 1]);
    v.dispose();
  });

  it('every blow that sweeps the ground has a look; what is let go has none', () => {
    for (const g of GEAR) if (g.weapon) {
      const { combo, heavy } = movesetOf(g.weapon, g.moves);
      for (const b of [...combo, heavy]) expect(STRIKE_KIND[g.weapon][b.shape] !== undefined, `${g.id} ${b.shape}`).toBe(['arc', 'line', 'ring'].includes(b.shape));
    }
  });

  it('crosses in the time of the blow, then goes; never more marks than there is room for', () => {
    const v = new StrikeView(), b = MOVESETS.axe.combo[0];
    v.swing(swung('axe', b), 0xffffff);
    v.update(b.active / 2, 1, 2);
    expect(at(v, 'aForm')[2]).toBeCloseTo(0.5, 4);
    v.update(b.active / 2, 1, 2);
    expect(v.mesh.visible).toBe(true);
    v.update(STRIKE_VFX.life + 0.01, 1, 2);
    expect(v.mesh.visible).toBe(false);
    for (let i = 0; i < STRIKE_VFX.cap + 3; i++) v.swing(swung(null, { ...b, active: 0 }), 0xffffff);
    v.update(0.01, 0, 0);
    expect(v.mesh.geometry.instanceCount).toBe(STRIKE_VFX.cap);
    v.dispose();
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

const HEROES = ['kaizz', 'brann', 'vessa', 'orin', 'sefa', 'ilune'] as const;
const PIECE = Object.fromEntries(WEAPON_CLASSES.map((c) => [c, GEAR.find((g) => g.weapon === c)!.id])) as Record<WeaponClass, string>;

describe('the weapon in the hands of the six heroes', () => {
  const templates = new Map<string, HeroTemplate>();
  beforeAll(async () => { for (const h of HEROES) templates.set(h, await realHeroTemplate(h)); });
  const ready = (hero: (typeof HEROES)[number], kind: WeaponClass) => {
    const rig = instantiateHero(templates.get(hero)!, 1, 0x7cf3ff);
    rig.root.scale.setScalar(1.08);
    const anim = new HeroAnimator(rig, 1, { gait: GAITS[hero], hover: HOVERS[hero] });
    const weapon = (anim.weapon = HeroWeapon.of(rig.root, rig.body)!);
    weapon.wield(PIECE[kind], false);
    const bone = (n: string) => new THREE.Vector3().setFromMatrixPosition(rig.root.getObjectByName(n)!.matrixWorld);
    const tick = (s: Partial<Swing> | null, speed = 0) => {
      weapon.step(1 / 60, s as Swing | null);
      rig.root.rotation.y = weapon.spin;
      anim.update(1 / 60, { speed, alive: true, dashing: false, frozen: false, reduceFlashing: false, facing: 0 });
      rig.root.updateMatrixWorld(true);
    };
    return { rig, anim, weapon, bone, tick };
  };
  /** The whole blow, frame by frame. */
  function* blow(b: Blow, step: number, heavy: boolean, serial: number): Generator<Partial<Swing>> {
    for (const [phase, n] of [['wind', b.wind], ['active', b.active], ['recover', b.recover]] as [SwingPhase, number][]) {
      const frames = Math.max(2, Math.round(n * 60));
      for (let i = 1; i <= frames; i++) yield { phase, blow: b, step, heavy, serial, part: i / frames, t: (i / frames) * n, gathered: 0, angle: Math.PI / 2 };
    }
  }

  for (const kind of WEAPON_CLASSES) it(`${kind}: the hand is on it and both ends are off the floor, at rest, on the run and through every blow`, () => {
    const M = WEAPON_MOTION[kind];
    for (const hero of HEROES) {
      const h = ready(hero, kind), mesh = h.weapon.group.children[0] as THREE.Mesh, arm = h.rig.root.getObjectByName(`forearm_${M.main}`)!;
      const reach = arm.position.length() + h.rig.root.getObjectByName(`hand_${M.main}`)!.position.length();
      const check = (what: string) => {
        const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
        mesh.matrix.decompose(p, q, s);
        const along = new THREE.Vector3(0, 1, 0).applyQuaternion(q), palm = h.bone(`socket_hand_${M.main}`);
        // The closed hand lies on the line of the weapon, between its ends.
        const t = palm.clone().sub(p).dot(along), off = palm.distanceTo(p.clone().addScaledVector(along, t));
        expect(off, `${hero} ${what}: hand off the weapon`).toBeLessThan(M.hold === 'palm' ? 0.12 : 0.02);
        if (M.hold === 'grip') { expect(t, `${hero} ${what}`).toBeGreaterThan(M.butt * s.x - 0.02); expect(t, `${hero} ${what}`).toBeLessThan(M.tip * s.x); }
        for (const end of [M.tip, M.butt]) expect(p.y + along.y * end * s.x, `${hero} ${what}: into the floor`).toBeGreaterThan(-0.03);
        expect(h.bone(`upperarm_${M.main}`).distanceTo(h.bone(`hand_${M.main}`)), `${hero} ${what}: arm torn`).toBeLessThan(reach * 1.08 * 1.02);
        expect(mesh.matrix.elements.every(Number.isFinite), what).toBe(true);
      };
      for (let i = 0; i < 30; i++) h.tick(null);
      check('rest');
      for (let i = 0; i < 40; i++) { h.tick(null, 6.4); check('run'); }
      const { combo, heavy } = MOVESETS[kind];
      let serial = 1;
      combo.forEach((b, step) => { for (const s of blow(b, step, false, serial)) { h.tick(s); check(`blow ${step} ${s.phase} ${s.part!.toFixed(2)}`); } serial++; });
      for (let i = 1; i <= 40; i++) { h.tick({ phase: 'gather', serial, gathered: i / 40, t: i / 40, part: 0, blow: combo[2], step: 2, heavy: false }); check(`gather ${i}`); }
      for (const s of blow(heavy, 0, true, ++serial)) { h.tick(s); check(`heavy ${s.phase} ${s.part!.toFixed(2)}`); }
      for (let i = 0; i < 30; i++) h.tick(null);
      check('rest again');
      h.anim.dispose();
    }
  });

  it('the edge is over the ground a cut covers, when it covers it', () => {
    for (const kind of ['sword', 'dagger', 'axe'] as const) for (const step of [0, 1]) {
      const h = ready('kaizz', kind), b = MOVESETS[kind].combo[step], half = (b.arcDeg * Math.PI) / 360;
      for (let i = 0; i < 10; i++) h.tick(null);
      for (const s of blow(b, step, false, 1)) {
        h.tick(s);
        if (s.phase !== 'active') continue;
        const mesh = h.weapon.group.children[kind === 'dagger' && step === 1 ? 1 : 0] as THREE.Mesh, e = mesh.matrix.elements;
        const yaw = Math.atan2(e[4], e[6]), want = -b.side * half * (1 - 2 * s.part!);
        expect(Math.abs(Math.atan2(Math.sin(yaw - want), Math.cos(yaw - want))), `${kind} ${step} ${s.part}`).toBeLessThan(0.05);
      }
      h.anim.dispose();
    }
  });

  it('two hands hold a long weapon through its blows', () => {
    for (const kind of ['axe', 'spear'] as const) for (const hero of HEROES) {
      const h = ready(hero, kind), mesh = h.weapon.group.children[0] as THREE.Mesh, b = MOVESETS[kind].combo[0];
      for (const s of blow(b, 0, false, 1)) {
        h.tick(s);
        if (s.phase !== 'active') continue;
        const p = new THREE.Vector3(), q = new THREE.Quaternion(), z = new THREE.Vector3();
        mesh.matrix.decompose(p, q, z);
        const along = new THREE.Vector3(0, 1, 0).applyQuaternion(q), palm = h.bone('socket_hand_L'), t = palm.clone().sub(p).dot(along);
        expect(palm.distanceTo(p.clone().addScaledVector(along, t)), `${hero} ${kind} ${s.part}`).toBeLessThan(0.06);
      }
      h.anim.dispose();
    }
  });

  it('what a hero carries by nature is put away while a hand is needed, and comes back', () => {
    for (const [hero, prop, kind] of [['kaizz', 'shuttle', 'sword'], ['brann', 'key', 'sword'], ['vessa', 'needle', 'axe'], ['orin', 'book', 'grimoire']] as const) {
      const h = ready(hero, kind), o = h.rig.root.getObjectByName(prop)!;
      h.tick(null);
      expect(o.scale.x, hero).toBeLessThan(0.01);
      h.weapon.wield(null, false);
      h.tick(null);
      h.tick(null);
      expect(o.scale.x, hero).toBeCloseTo(1);
      h.anim.dispose();
    }
  });

  it('nothing of a weapon stays when another is taken up, and none is in hand in the Hearth', () => {
    const h = ready('kaizz', 'dagger');
    expect(h.weapon.group.children.map((m) => m.visible)).toEqual([true, true]);
    h.weapon.wield(PIECE.sword, false);
    expect(h.weapon.group.children.map((m) => m.visible)).toEqual([true, false]);
    h.weapon.wield(PIECE.sword, true);
    expect(h.weapon.group.children.map((m) => m.visible)).toEqual([false, false]);
    expect(h.weapon.armed).toBe(false);
    h.anim.dispose();
  });

  it('put away, it rests on the back or the hip at the size it has in the hand, clear of the floor', () => {
    for (const kind of WEAPON_CLASSES) for (const hero of HEROES) {
      const h = ready(hero, kind), M = WEAPON_MOTION[kind], { mesh, socket } = carried(PIECE[kind]);
      h.weapon.wield(PIECE[kind], true);
      h.rig.root.getObjectByName(socket)!.add(mesh);
      if (M.hold === 'grip' && kind !== 'dagger') expect(mesh.scale.x, kind).toBeCloseTo(M.size);
      for (let i = 0; i < 40; i++) {
        h.tick(null, i < 20 ? 0 : 6.4);
        const box = new THREE.Box3().setFromObject(mesh, true), at = h.bone(socket);
        expect(box.min.y, `${hero} ${kind}`).toBeGreaterThan(0.02);
        // Against the body, behind it or beside it: near its place, with its middle never in front of the chest.
        expect(box.distanceToPoint(at), `${hero} ${kind}`).toBeLessThan(0.12);
        expect(box.getCenter(new THREE.Vector3()).z, `${hero} ${kind}`).toBeLessThan(h.bone('chest').z + (socket === 'socket_hip' ? 0.2 : 0));
      }
      mesh.geometry.dispose();
      h.anim.dispose();
    }
  });
});
