import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { CHARACTERS } from '../src/data/characters';
import { GAITS, HOVERS, type GaitSpec } from '../src/data/gait';
import { strideAt } from '../src/render/gait';
import { Floater } from '../src/render/hover';
import type { HeroHover } from '../src/render/heroHover';
import type { HeroLegs } from '../src/render/heroLegs';
import { HeroAnimator, type HeroAnimState } from '../src/render/heroAnimator';
import { instantiateHero, type HeroRig, type HeroTemplate } from '../src/render/heroAssets';
import { realHeroTemplate } from './heroFile';

/** Every hero's own way to move, on the shipped skeletons (docs/character-movement/HERO_GAITS.md). */
const WALKERS = Object.keys(GAITS);
const speedOf = (hero: string): number => CHARACTERS.find((c) => c.id === `char.${hero}`)!.stats.moveSpeed;
const templates = new Map<string, HeroTemplate>();
beforeAll(async () => { for (const h of [...WALKERS, ...Object.keys(HOVERS)]) templates.set(h, await realHeroTemplate(h)); });

interface Hero { rig: HeroRig; anim: HeroAnimator; id: string }
function make(id: string, own = true): Hero {
  const rig = instantiateHero(templates.get(id)!, 1, 0xffffff);
  rig.root.scale.setScalar(1.08);
  return { rig, id, anim: new HeroAnimator(rig, 1, own ? { gait: GAITS[id], hover: HOVERS[id] } : {}) };
}
function go(h: Hero, seconds: number, vx: number, vz: number, yaw = 0, each?: () => void, o: Partial<HeroAnimState> = {}): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    h.rig.root.position.x += vx / 60;
    h.rig.root.position.z += vz / 60;
    h.rig.root.rotation.y = yaw;
    h.anim.update(1 / 60, { speed: Math.hypot(vx, vz), alive: true, dashing: false, frozen: false, reduceFlashing: false, ...o });
    h.rig.root.updateMatrixWorld(true);
    each?.();
  }
}
const bone = (h: Hero, n: string): THREE.Object3D => h.rig.root.getObjectByName(n)!;
const at = (h: Hero, n: string): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(bone(h, n).matrixWorld);
const side = (h: Hero, n: string): number => { const v = new THREE.Vector3(1, 0, 0).applyQuaternion(bone(h, n).getWorldQuaternion(new THREE.Quaternion())); return Math.atan2(v.z, v.x); };
/** Directions of a route at a hero's own speed. */
const WAYS = (id: string): Array<[string, number, number]> => { const v = speedOf(id); return [['run', 0, v], ['strafe', v, 0], ['back', 0, -v], ['walk', 0, 2]]; };

describe('every hero', () => {
  it('has one way to move, on foot or in the air', () => {
    for (const c of CHARACTERS) {
      const id = c.id.replace('char.', '');
      expect(Number(!!GAITS[id]) + Number(!!HOVERS[id]), id).toBe(1);
    }
  });

  it('keeps the chest on the aim while the hips turn to the way', () => {
    for (const id of [...WALKERS, 'sefa']) {
      const still = make(id, false);
      go(still, 0.2, 0, 0);
      const h = make(id);
      go(h, 1, speedOf(id), 0);
      // The run's own swing of the chest is part of the clip: 0.4 rad is far below the hips' turn plus that swing.
      expect(Math.abs(side(h, 'chest') - side(still, 'chest')), id).toBeLessThan(0.4);
    }
  });

  it('leaves a dash and a death as the clips have them', () => {
    for (const id of [...WALKERS, 'sefa']) for (const o of [{ dashing: true }, { alive: false }]) {
      const [a, b] = [make(id, false), make(id)];
      for (const h of [a, b]) { go(h, 0.4, 0, 0); go(h, 0.3, 0, 0, 0, undefined, o); }
      for (const n of ['thigh_L', 'shin_R', 'hips', 'chest', 'skirt_F', 'train_01', 'thread_b', 'orbit', 'robe_L', 'coat_tail_L']) {
        if (!a.rig.root.getObjectByName(n)) continue;
        expect(bone(b, n).quaternion.angleTo(bone(a, n).quaternion), `${id} ${n}`).toBeLessThan(0.02);
        expect(bone(b, n).scale.y, `${id} ${n}`).toBeCloseTo(bone(a, n).scale.y, 2);
      }
    }
  });
});

describe('heroes on foot', () => {
  /** Mean ground speed (m/s) of the toes that carry weight while `drive` runs the hero. */
  const slide = (h: Hero, drive: (each: () => void) => void): number => {
    const stepper = (h.anim.legs as HeroLegs).stepper;
    let last: Array<[THREE.Vector3, boolean]> | null = null, sum = 0, n = 0;
    drive(() => {
      const now = (['toe_L', 'toe_R'] as const).map((b, i): [THREE.Vector3, boolean] => [at(h, b), stepper.feet[i].planted]);
      now.forEach(([p, down], i) => { if (last && down && last[i][1]) { sum += Math.hypot(p.x - last[i][0].x, p.z - last[i][0].z) * 60; n++; } });
      last = now;
    });
    expect(n, h.id).toBeGreaterThan(10);
    return sum / n;
  };
  it('do not slide the foot that carries weight', () => {
    for (const id of WALKERS) for (const [name, vx, vz] of WAYS(id)) {
      const h = make(id);
      go(h, 0.5, vx, vz);
      expect(slide(h, (each) => go(h, 1.5, vx, vz, 0, each)), `${id} ${name}`).toBeLessThan(0.3);
    }
  });
  it('do not slide it when they stop, turn back or turn in place either', () => {
    for (const id of WALKERS) {
      const v = speedOf(id), a = make(id), b = make(id), c = make(id);
      go(a, 0.8, 0, v);
      expect(slide(a, (each) => go(a, 0.6, 0, 0, 0, each)), `${id} stop`).toBeLessThan(0.3);
      go(b, 0.8, 0, v);
      expect(slide(b, (each) => go(b, 0.6, 0, -v, Math.PI, each)), `${id} turn back`).toBeLessThan(0.3);
      go(c, 0.5, 0, 0);
      expect(slide(c, (each) => go(c, 0.8, 0, 0, Math.PI * 0.75, each)), `${id} turn in place`).toBeLessThan(0.3);
    }
  });

  it('bend no knee forward and sink no foot', () => {
    for (const id of WALKERS) for (const [name, vx, vz] of WAYS(id)) {
      const h = make(id);
      go(h, 1.5, vx, vz, 0, () => {
        for (const s of ['L', 'R']) {
          const a = at(h, `thigh_${s}`), k = at(h, `shin_${s}`), f = at(h, `foot_${s}`), t = at(h, `toe_${s}`);
          const line = f.clone().sub(a), mid = k.clone().sub(a).addScaledVector(line, -k.clone().sub(a).dot(line) / line.lengthSq());
          expect(mid.dot(t.clone().sub(f).setY(0).normalize()), `${id} ${name}`).toBeGreaterThan(-0.1);
          expect(t.y, `${id} ${name}`).toBeGreaterThan(0.012);
        }
      });
    }
  });

  it('walk each in their own way', () => {
    const at64 = (id: string, v = speedOf(id)) => strideAt(GAITS[id] as GaitSpec, v, { length: 0, duty: 0, lift: 0 });
    expect(new Set(WALKERS.map((id) => JSON.stringify(GAITS[id]!.strides))).size).toBe(WALKERS.length);
    // Brann is the longest on the floor, Orin takes the most steps per meter, Ilunë lifts her feet the least.
    for (const id of WALKERS) {
      if (id !== 'brann') expect(at64('brann').duty, id).toBeGreaterThan(at64(id).duty);
      if (id !== 'orin') expect(at64('orin').length, id).toBeLessThan(at64(id).length);
      if (id !== 'ilune') expect(at64('ilune').lift, id).toBeLessThan(at64(id).lift);
    }
    const bob = (id: string): number => { const h = make(id); go(h, 1, 0, 2); let lo = 9, hi = 0; go(h, 1.2, 0, 2, 0, () => { const y = at(h, 'head').y; lo = Math.min(lo, y); hi = Math.max(hi, y); }); return hi - lo; };
    const heads = Object.fromEntries(WALKERS.map((id) => [id, bob(id)]));
    for (const id of WALKERS) if (id !== 'ilune') expect(heads.ilune, `${id} ${JSON.stringify(heads)}`).toBeLessThan(heads[id]);
  });
});

describe('what hangs from the hips', () => {
  const PANELS = ['skirt_F', 'skirt_B', 'skirt_L', 'skirt_R'] as const;
  /** How far (radians, seen along the panel) the farthest part of a leg stands out of a side of the gown. */
  const through = (h: Hero, panel: (typeof PANELS)[number]): number => {
    const across = panel === 'skirt_L' || panel === 'skirt_R', f = side(h, 'hips'), way = panel === 'skirt_F' || panel === 'skirt_L' ? 1 : -1;
    const fx = across ? Math.cos(f) : -Math.sin(f), fz = across ? Math.sin(f) : Math.cos(f);
    const out = (d: THREE.Vector3) => way * Math.atan2(d.x * fx + d.z * fz, -d.y);
    const down = new THREE.Vector3(0, 1, 0).applyQuaternion(bone(h, panel).getWorldQuaternion(new THREE.Quaternion()));
    return Math.max(...['L', 'R'].flatMap((s) => ['shin', 'foot', 'toe'].map((n) => out(at(h, `${n}_${s}`).sub(at(h, `thigh_${s}`)))))) - out(down);
  };
  it('a gown opens for the legs as much as it did for the clip', () => {
    for (const id of ['vessa', 'ilune']) for (const panel of PANELS) for (const [name, vx, vz] of WAYS(id)) {
      let clip = -9, now = -9;
      const a = make(id, false), b = make(id);
      go(a, 1, 0, speedOf(id), 0, () => { clip = Math.max(clip, through(a, panel)); });
      go(b, 0.5, vx, vz);
      go(b, 1, vx, vz, 0, () => { now = Math.max(now, through(b, panel)); });
      expect(now, `${id} ${panel} ${name}`).toBeLessThan(clip + 0.03);
    }
  });

  it("Vessa's thread stays tied at both ends whatever the hips do", () => {
    const h = make('vessa');
    const tied = (THREAD: string, to: string): (() => number) => {
      const s = GAITS.vessa!.cloth!.spans!.find((x) => x.bone === THREAD)!;
      const rest = instantiateHero(templates.get('vessa')!, 1, 0xffffff);
      rest.root.updateMatrixWorld(true);
      const end = new THREE.Vector3(...s.at), length = new THREE.Vector3().setFromMatrixPosition(rest.root.getObjectByName(THREAD)!.matrixWorld).distanceTo(end);
      rest.root.getObjectByName(to)!.worldToLocal(end);
      return () => bone(h, THREAD).localToWorld(new THREE.Vector3(0, length, 0)).distanceTo(bone(h, to).localToWorld(end.clone()));
    };
    const a = tied('thread_a', 'hips'), b = tied('thread_b', 'hand_L');
    for (const [name, vx, vz] of WAYS('vessa')) go(h, 0.7, vx, vz, 0, () => {
      expect(a(), name).toBeLessThan(0.01);
      expect(b(), name).toBeLessThan(0.01);
    });
  });

  it("Sefa's anchor does not swing round with her hips", () => {
    const [a, b] = [make('sefa', false), make('sefa')];
    for (const h of [a, b]) go(h, 1, 6.6, 0);
    const off = (h: Hero): THREE.Vector3 => at(h, 'anchor').sub(at(h, 'hips')).setY(0);
    expect(Math.abs((b.anim.legs as HeroHover).floater.pelvis.yaw)).toBeGreaterThan(0.6);
    expect(off(b).angleTo(off(a))).toBeLessThan(0.45);
  });
});

describe('Sefa in the air', () => {
  const spec = HOVERS.sefa!;
  function fly(route: Array<[number, number, number]>, fps: number, each?: (f: Floater, t: number) => void): Floater {
    const f = new Floater(spec, 1);
    let x = 0, z = 0, vx = 0, vz = 0, t = 0;
    for (const [s, tx, tz] of route) for (let i = 0; i < Math.round(s * fps); i++) {
      const k = Math.min(1, (6.6 / 0.06) / fps / Math.max(1e-6, Math.hypot(tx - vx, tz - vz)));
      vx += (tx - vx) * k;
      vz += (tz - vz) * k;
      f.update(1 / fps, x += vx / fps, z += vz / fps, 0);
      each?.(f, t += 1 / fps);
    }
    return f;
  }

  it('her legs trail the way she goes, backwards too, and swing past it on a stop', () => {
    expect(fly([[1.5, 0, -6.6]], 60).thigh.z).toBeGreaterThan(0.3);
    let past = 0, late = 0;
    fly([[1.5, 0, 6.6], [2, 0, 0]], 60, (f, t) => { if (t > 1.5) past = Math.max(past, f.thigh.z); if (t > 2.7) late = Math.max(late, Math.abs(f.thigh.z)); });
    expect(past).toBeGreaterThan(0.12);
    expect(late).toBeLessThan(0.05);
  });

  it('is the same at any frame rate and never leaves its height', () => {
    const at30: number[][] = [30, 60, 144].map((fps) => { const f = fly([[0.8, 0, 6.6], [0.3, 6.6, 0], [0.2, 0, 0]], fps); return [f.thigh.x, f.thigh.z, f.shin.x, f.shin.z]; });
    for (const other of at30.slice(1)) other.forEach((v, i) => expect(Math.abs(v - at30[0][i])).toBeLessThan(0.052));
    fly([[1, 0, 6.6], [1, 0, 0], [20, 0, 0]], 60, (f) => expect(Math.abs(f.pelvis.y)).toBeLessThan(0.05));
  });

  it('no knee folds the wrong way in the air', () => {
    for (const [name, vx, vz] of WAYS('sefa')) {
      const h = make('sefa');
      go(h, 1.2, vx, vz);
      go(h, 0.8, 0, 0, 0, () => {
        for (const s of ['L', 'R']) {
          const a = at(h, `thigh_${s}`), k = at(h, `shin_${s}`), f = at(h, `foot_${s}`), hips = side(h, 'hips');
          const u = k.clone().sub(a).normalize(), d = f.clone().sub(k).normalize();
          // How far the shin points ahead of its thigh, seen from the side.
          expect(d.clone().sub(u.multiplyScalar(d.dot(u))).dot(new THREE.Vector3(-Math.sin(hips), 0, Math.cos(hips))), name).toBeLessThan(0.12);
        }
      });
    }
  });
});
