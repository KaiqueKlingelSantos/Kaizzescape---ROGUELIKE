import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ACTOR_LOOK } from '../src/data/artDirection';
import { CREATURE_FALLS } from '../src/data/creatureFall';
import { CREATURE_GAITS } from '../src/data/creatureGait';
import { ENEMIES, type EnemyShape } from '../src/data/enemies';
import { CreatureMotion, type MotionInput } from '../src/render/creatureMotion';
import { EntityView } from '../src/render/entities';
import { buildEnemy } from '../src/render/models';
import { ParticleSystem } from '../src/render/particles';
import { StepBlend } from '../src/render/stepBlend';
import { makeWorld } from './helpers';

/** How common enemies go down (docs/character-movement/POLISH.md §2). */
const SHAPES = Object.keys(CREATURE_GAITS) as EnemyShape[];
const defOf = (s: EnemyShape) => ENEMIES.find((e) => e.shape === s)!;

function dead(shape: EnemyShape, bx: number, bz: number, o: { fps?: number; yaw?: number; seed?: number } = {}) {
  const rig = buildEnemy(shape, 0x777777, 0xffffff), hover = rig.body.position.y;
  const motion = new CreatureMotion(CREATURE_GAITS[shape]!, rig, defOf(shape).speed, o.seed ?? 3, CREATURE_FALLS[shape]!);
  const i: MotionInput = { x: 0, z: 0, vx: 0, vz: 0, yaw: o.yaw ?? 0, scale: 1, frozen: false, leap: false };
  for (let f = 0; f < 60; f++) motion.update(1 / 60, i);
  const fps = o.fps ?? 60, frames = Math.ceil(ACTOR_LOOK.dissolve.deathTime * fps);
  for (let f = 1; f <= frames; f++) motion.die(f / fps, bx, bz, i.yaw);
  rig.root.rotation.y = i.yaw;
  rig.body.position.y = hover + motion.y;
  rig.body.rotation.set(motion.pitch, motion.yaw, motion.roll);
  rig.root.updateMatrixWorld(true);
  motion.pose();
  rig.root.updateMatrixWorld(true);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(rig.body.getWorldQuaternion(new THREE.Quaternion()));
  return { rig, motion, up };
}
const lowest = (root: THREE.Object3D): number => {
  let low = Infinity;
  const p = new THREE.Vector3();
  root.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh) return;
    for (let k = 0; k < m.geometry.attributes.position.count; k += 3) low = Math.min(low, m.getVertexPosition(k, p).applyMatrix4(m.matrixWorld).y);
  });
  return low;
};

describe('a common enemy that dies', () => {
  it('has a fall of its own', () => {
    expect(Object.keys(CREATURE_FALLS).sort()).toEqual([...SHAPES].sort());
    expect(new Set(Object.values(CREATURE_FALLS).map((f) => JSON.stringify(f))).size).toBe(SHAPES.length);
    for (const [s, f] of Object.entries(CREATURE_FALLS)) expect(f.time, s).toBeLessThanOrEqual(ACTOR_LOOK.dissolve.deathTime);
  });

  it('goes over to the side it was struck towards, whichever way it faces', () => {
    for (const s of SHAPES) for (const yaw of [0, 2]) for (const [x, z] of [[1, 0], [0, -1], [-0.7, 0.7]] as const) {
      const { up } = dead(s, x, z, { yaw });
      expect(up.x * x + up.z * z, `${s} ${yaw} ${x},${z}`).toBeGreaterThan(0.1);
    }
  });

  it('falls forward when nothing says from where it was struck', () => {
    const { up } = dead('thornling', 0, 0, { yaw: 1 });
    expect(up.x * Math.sin(1) + up.z * Math.cos(1)).toBeGreaterThan(0.3);
  });

  it('ends on the floor: not under it, and not in the air', () => {
    for (const s of SHAPES) {
      const low = lowest(dead(s, 1, 0).rig.root);
      expect(low, s).toBeGreaterThan(-0.45);
      expect(low, s).toBeLessThan(0.3);
    }
  });

  it('falls the same at any frame rate, and never twice the same way', () => {
    for (const s of SHAPES) {
      const at = (fps: number, seed = 3) => { const { motion: m } = dead(s, 1, 0, { fps, seed }); return [m.pitch, m.yaw, m.roll, m.y, m.squash]; };
      const base = at(60);
      for (const fps of [30, 144]) at(fps).forEach((v, k) => expect(v, `${s} ${fps}`).toBeCloseTo(base[k], 3));
      expect(at(60, 8), s).not.toEqual(base);
    }
  });
});

describe('what is drawn between two steps', () => {
  it('changes nothing in the simulation, at any frame rate', () => {
    const run = (hz: number) => {
      const w = makeWorld(77, { shapes: false }), blend = new StepBlend();
      const particles = new ParticleSystem(256), view = new EntityView(particles, new THREE.PerspectiveCamera(), 'char.kaizz', 0x7cf3ff, null);
      const DT = 1 / 60;
      let acc = 0, steps = 0;
      const drawn: number[] = [];
      while (steps < 90) {
        for (acc += 1 / hz; acc >= DT - 1e-9 && steps < 90; acc -= DT, steps++) {
          blend.remember(w);
          w.update(DT, { moveX: 1, moveY: 0, aimX: w.player.x + 5, aimY: w.player.y, castHeld: true, castPressed: steps % 20 === 0, dashPressed: steps === 60, interactPressed: false, slotPressed: -1 } as never);
        }
        blend.apply(acc / DT);
        view.update(1 / hz, w);
        drawn.push(view.rigOf(w.player.id)!.root.position.x);
        blend.restore();
      }
      const end = JSON.stringify([w.player.x, w.player.y, w.player.hp, w.projectiles.filter((p) => p.active).map((p) => [p.id, p.x, p.y])]);
      view.dispose();
      particles.dispose();
      return { end, drawn };
    };
    const base = run(60);
    for (const hz of [90, 144, 240]) {
      const r = run(hz);
      expect(r.end, `${hz} Hz`).toBe(base.end);
      // At full speed, before the dash: every frame carries the hero equally far.
      const from = Math.round(hz * 0.4), d = r.drawn.slice(from, Math.round(hz * 0.8)).map((x, i) => x - r.drawn[from + i - 1]), mean = d.reduce((a, b) => a + b) / d.length;
      expect(mean * hz, `${hz} Hz`).toBeGreaterThan(3);
      for (const x of d) expect(Math.abs(x - mean) / mean, `${hz} Hz`).toBeLessThan(0.1);
    }
  });
});
