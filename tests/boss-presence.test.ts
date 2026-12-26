import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BOSS_PRESENCE, gaitOf, type BossPose } from '../src/data/bossPresence';
import { ENEMIES, type AttackDef, type EnemyDef } from '../src/data/enemies';
import { CreatureMotion, type MotionInput } from '../src/render/creatureMotion';
import { FEEDBACK } from '../src/data/artDirection';
import { ROOMS } from '../src/data/balance';
import { deathFade } from '../src/render/bossPoser';
import { disposeRig } from '../src/render/dispose';
import { buildEnemy, type ModelRig } from '../src/render/models';

/** A boss has a body behind its blows (docs/character-movement/BOSS_PRESENCE.md). Your Echo wears the hero instead. */
const BOSSES = ENEMIES.filter((e) => e.archetype === 'boss' && e.shape !== 'echo');

interface Beast { def: EnemyDef; rig: ModelRig; motion: CreatureMotion; in: MotionInput; y: number }
function make(def: EnemyDef, seed = 1): Beast {
  const rig = buildEnemy(def.shape, def.color, def.accent);
  return {
    def, rig, motion: new CreatureMotion(gaitOf(def)!, rig, def.speed, seed), y: rig.body.position.y,
    in: { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, scale: 1, frozen: false, leap: false, act: { state: 'chase', kind: null, wind: 0, back: 0, phase: 1 } },
  };
}
function go(b: Beast, seconds: number, v = 0, each?: () => void, fps = 60): void {
  for (let i = 0; i < Math.round(seconds * fps); i++) {
    b.in.z += v / fps; b.in.vz = v;
    b.motion.update(1 / fps, b.in);
    b.rig.root.position.set(b.in.x, 0, b.in.z);
    b.rig.body.position.y = b.y + b.motion.y;
    b.rig.body.rotation.set(b.motion.pitch, b.motion.yaw, b.motion.roll);
    b.motion.pose();
    b.rig.root.updateMatrixWorld(true);
    each?.();
  }
}
function wind(b: Beast, a: AttackDef, fps = 60): void {
  const act = b.in.act!;
  act.state = 'windup'; act.kind = a.kind;
  let t = 0;
  go(b, a.telegraph, 0, () => { t += 1 / fps; act.wind = Math.min(1, t / a.telegraph); }, fps);
}
const flat = (p: BossPose): number[] => [p.lean ?? 0, p.side ?? 0, p.twist ?? 0, p.y ?? 0, ...(p.L ?? [0, 0, 0]), ...(p.R ?? [0, 0, 0])];
const far = (a: ArrayLike<number>, b: ArrayLike<number>): number => { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s); };

describe('a boss', () => {
  it('falls for as long as its own ending says, and is gone before the way out opens', () => {
    for (const def of BOSSES) {
      const end = BOSS_PRESENCE[def.id].end;
      if (!end) continue;
      expect(end.time, def.id).toBeGreaterThan(FEEDBACK.death.bossDissolve);
      expect(end.time, def.id).toBeLessThanOrEqual(ROOMS.bossPortalDelay);
      expect(deathFade(0, end.hold), def.id).toBe(0);
      expect(deathFade(end.hold, end.hold), def.id).toBe(0);
      expect(deathFade(1, end.hold), def.id).toBe(1);
      // It kneels while it is still whole.
      const b = make(def), p = BOSS_PRESENCE[def.id];
      go(b, 1);
      b.in.act!.state = 'dead';
      go(b, end.time * end.hold);
      expect(far(b.motion.poser!.at, flat(p.down).map((v, i) => v + flat(p.stance[0])[i])), def.id).toBeLessThan(0.25);
    }
    expect(BOSS_PRESENCE['enemy.warden'].end).toBeDefined();
  });

  it('has a pose of its own for each blow', () => {
    for (const def of BOSSES) {
      const p = BOSS_PRESENCE[def.id];
      expect(p, def.id).toBeDefined();
      const winds = new Set<string>();
      const kinds = new Set(def.attacks.map((a) => a.kind));
      for (const k of kinds) {
        const act = p.acts[k];
        expect(act, `${def.id} ${k}`).toBeDefined();
        winds.add(JSON.stringify(flat(act![0])));
        // The blow is a movement, not a hold.
        expect(far(flat(act![0]), flat(act![1])), `${def.id} ${k}`).toBeGreaterThan(0.35);
      }
      expect(winds.size, def.id).toBe(kinds.size);
      expect(Object.keys(p.acts).sort(), def.id).toEqual([...kinds].sort());
    }
    expect(new Set(BOSSES.map((d) => JSON.stringify(BOSS_PRESENCE[d.id]))).size).toBe(BOSSES.length);
  });

  it('is drawn back when the warning ends, and has struck a tenth of a second later', () => {
    for (const def of BOSSES) for (const a of def.attacks) for (const fps of [30, 60]) {
      const b = make(def), p = BOSS_PRESENCE[def.id], [w, h] = p.acts[a.kind]!, s = flat(p.stance[0]);
      const back = flat(w).map((v, i) => v + s[i]), blow = flat(h).map((v, i) => v + s[i]), name = `${def.id} ${a.id} at ${fps}`;
      go(b, 1);
      wind(b, a, fps);
      expect(far(b.motion.poser!.at, back) / far(back, s), name).toBeLessThan(0.15);
      const from = far(back, blow);
      b.in.act!.state = 'active';
      go(b, 0.1, 0, undefined, fps);
      expect(far(b.motion.poser!.at, blow) / from, name).toBeLessThan(0.3);
      b.in.act!.state = 'recover';
      let t = 0;
      go(b, a.recovery, 0, () => { t += 1 / fps; b.in.act!.back = Math.min(1, t / a.recovery); }, fps);
      b.in.act!.state = 'chase';
      go(b, 0.7, 0, undefined, fps);
      expect(far(b.motion.poser!.at, s), name).toBeLessThan(0.06);
    }
  });

  it('faces where the blow goes when the shortest warning ends', () => {
    for (const def of BOSSES) {
      const least = Math.min(...def.attacks.map((a) => a.telegraph)), rate = gaitOf(def)!.turn * BOSS_PRESENCE[def.id].aim;
      expect(90 * Math.exp(-rate * least), def.id).toBeLessThan(12);
    }
  });

  it('keeps its hem on the floor while it bends over it', () => {
    const p = new THREE.Vector3();
    for (const def of BOSSES.filter((d) => gaitOf(d)!.hem?.level)) {
      const b = make(def), low: Array<[THREE.SkinnedMesh, number, number]> = [];
      b.rig.root.updateMatrixWorld(true);
      b.rig.body.traverse((o) => {
        const m = o as THREE.SkinnedMesh;
        if (!m.isSkinnedMesh || b.rig.outlines.includes(m)) return;
        for (let i = 0; i < m.geometry.attributes.position.count; i++) { p.fromBufferAttribute(m.geometry.attributes.position, i).applyMatrix4(m.matrixWorld); if (p.y < 0.12 && Math.hypot(p.x, p.z) < 1.7) low.push([m, i, p.y]); }
      });
      expect(low.length, def.id).toBeGreaterThan(8);
      let most = 0, bent = 0;
      for (const a of def.attacks) {
        wind(b, a);
        for (const state of ['active', 'recover']) { b.in.act!.state = state; go(b, 0.12, 0, () => {
          bent = Math.max(bent, Math.abs(b.motion.pitch));
          // Cloth goes up and down with the body; a root that holds the floor does not.
          const up = b.motion.y;
          for (const [m, i, y] of low) { m.getVertexPosition(i, p); p.applyMatrix4(m.matrixWorld); most = Math.max(most, p.y - y - Math.max(0, up), Math.min(0, up) - (p.y - y)); }
        }); }
      }
      expect(bent, def.id).toBeGreaterThan(0.1);
      expect(most, def.id).toBeLessThan(0.06);
    }
  });

  it('gives way when it changes phase, then rises; and falls when it dies', () => {
    for (const def of BOSSES) {
      const b = make(def), p = BOSS_PRESENCE[def.id];
      go(b, 1);
      b.in.act!.state = 'transition'; b.in.act!.phase = 2;
      go(b, 0.3);
      expect(b.motion.poser!.at[0], `${def.id} bends`).toBeGreaterThan(flat(p.stance[1])[0] + 0.08);
      let shook = 0;
      go(b, 1.1, 0, () => { shook = Math.max(shook, Math.abs(b.motion.poser!.shake)); });
      expect(shook, `${def.id} roars`).toBeGreaterThan(0.015);
      expect(far(b.motion.poser!.at, flat(p.rise).map((v, i) => v + flat(p.stance[1])[i])), `${def.id} rises`).toBeLessThan(0.1);
      b.in.act!.state = 'dead';
      go(b, 0.9);
      expect(far(b.motion.poser!.at, flat(p.down).map((v, i) => v + flat(p.stance[1])[i])), `${def.id} falls`).toBeLessThan(0.15);
    }
  });

  it('carries itself another way in each phase', () => {
    for (const def of BOSSES) expect(new Set(BOSS_PRESENCE[def.id].stance.map((s) => JSON.stringify(flat(s)))).size, def.id).toBe(3);
  });

  it('stops in ice, and never leans past what its body bears', () => {
    for (const def of BOSSES) {
      const b = make(def), a = def.attacks[0];
      wind(b, a);
      const was = Array.from(b.motion.poser!.at);
      b.in.frozen = true;
      go(b, 0.4);
      expect(Array.from(b.motion.poser!.at), def.id).toEqual(was);
      for (const pose of Object.values(BOSS_PRESENCE[def.id].acts).flat()) expect(Math.abs(pose.lean ?? 0), def.id).toBeLessThanOrEqual(0.34);
    }
  });

  it('with roots holds the floor with the foot that carries it, and leaves the model as it was at rest', () => {
    for (const def of BOSSES.filter((d) => gaitOf(d)!.legs)) {
      const b = make(def), p = new THREE.Vector3(), q = new THREE.Vector3();
      b.rig.root.updateMatrixWorld(true);
      let moved = 0, pulled = 0;
      b.rig.body.traverse((o) => {
        const m = o as THREE.SkinnedMesh;
        if (!m.isSkinnedMesh) return;
        const at = m.geometry.attributes.position, w = m.geometry.attributes.skinWeight;
        for (let i = 0; i < at.count; i += 5) { p.fromBufferAttribute(at, i); q.copy(p); m.applyBoneTransform(i, q); moved = Math.max(moved, q.distanceTo(p)); if (w.getY(i) > 0.5) pulled++; }
      });
      expect(moved, def.id).toBeLessThan(1e-4);
      expect(pulled, def.id).toBeGreaterThan(20);
      const feet = (): THREE.Vector3[] => b.motion.bones.map((n) => new THREE.Vector3().setFromMatrixPosition(n.matrixWorld));
      go(b, 0.8, def.speed);
      let last: THREE.Vector3[] | null = null, was: boolean[] = [], sum = 0, n = 0;
      go(b, 2.5, def.speed, () => {
        const now = feet(), down = b.motion.walker!.feet.map((f) => !f.air);
        now.forEach((f, i) => { if (last && down[i] && was[i]) { sum += Math.hypot(f.x - last[i].x, f.z - last[i].z) * 60; n++; } });
        last = now; was = down;
      });
      expect(n, def.id).toBeGreaterThan(50);
      expect(sum / n, def.id).toBeLessThan(0.3);
    }
  });

  it('frees what it made', () => {
    const b = make(BOSSES[0]);
    let freed = 0;
    b.rig.body.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) { m.skeleton.computeBoneTexture(); m.skeleton.boneTexture!.addEventListener('dispose', () => { freed++; }); } });
    disposeRig(b.rig);
    expect(freed).toBeGreaterThan(0);
  });
});
