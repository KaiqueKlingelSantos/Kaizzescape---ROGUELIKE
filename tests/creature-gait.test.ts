import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CREATURE_GAITS, type CreatureGait } from '../src/data/creatureGait';
import { ENEMIES, type EnemyShape } from '../src/data/enemies';
import { CreatureMotion, type MotionInput } from '../src/render/creatureMotion';
import { disposeRig } from '../src/render/dispose';
import { buildEnemy, type ModelRig } from '../src/render/models';

/** The Forest's creatures move each in their own way (docs/character-movement/CREATURE_GAITS.md). */
const SHAPES = Object.keys(CREATURE_GAITS) as EnemyShape[];
const LEGGED = SHAPES.filter((s) => CREATURE_GAITS[s]!.legs);
const defOf = (s: EnemyShape) => ENEMIES.find((e) => e.shape === s)!;

interface Beast { rig: ModelRig; motion: CreatureMotion; in: MotionInput; y: number }
function make(shape: EnemyShape, seed = 1): Beast {
  const rig = buildEnemy(shape, 0x777777, 0xffffff);
  return { rig, motion: new CreatureMotion(CREATURE_GAITS[shape]!, rig, defOf(shape).speed, seed), in: { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, scale: 1, frozen: false, leap: false }, y: rig.body.position.y };
}
function go(b: Beast, seconds: number, vx: number, vz: number, each?: () => void, o: { fps?: number; spin?: number; frozen?: boolean } = {}): void {
  const fps = o.fps ?? 60;
  for (let i = 0; i < Math.round(seconds * fps); i++) {
    b.in.x += vx / fps; b.in.z += vz / fps; b.in.vx = vx; b.in.vz = vz; b.in.yaw += (o.spin ?? 0) / fps; b.in.frozen = !!o.frozen;
    b.motion.update(1 / fps, b.in);
    b.rig.root.position.set(b.in.x, 0, b.in.z);
    b.rig.root.rotation.y = b.in.yaw;
    b.rig.body.position.y = b.y + b.motion.y;
    b.rig.body.rotation.set(b.motion.pitch, b.motion.yaw, b.motion.roll);
    b.motion.pose();
    b.rig.root.updateMatrixWorld(true);
    each?.();
  }
}
/** Where a foot's lowest vertex is drawn. */
function feet(b: Beast): THREE.Vector3[] {
  return b.motion.bones.map((n) => new THREE.Vector3().setFromMatrixPosition(n.matrixWorld));
}

describe('creatures with legs', () => {
  it('hold a foot that carries weight', () => {
    for (const s of LEGGED) {
      const v = defOf(s).speed;
      for (const [name, vx, vz, spin] of [['ahead', 0, v, 0], ['sideways', v, 0, 0], ['turning', 0, v * 0.6, 1.5]] as const) {
        const b = make(s);
        go(b, 0.6, vx, vz, undefined, { spin });
        let last: THREE.Vector3[] | null = null, was: boolean[] = [], sum = 0, n = 0;
        go(b, 2, vx, vz, () => {
          const now = feet(b), down = b.motion.walker!.feet.map((f) => !f.air);
          now.forEach((p, i) => { if (last && down[i] && was[i]) { sum += Math.hypot(p.x - last[i].x, p.z - last[i].z) * 60; n++; } });
          last = now; was = down;
        }, { spin });
        expect(n, `${s} ${name}`).toBeGreaterThan(20);
        expect(sum / n, `${s} ${name}`).toBeLessThan(0.3);
      }
    }
  });

  it('put every foot down when they stand, and step to turn', () => {
    for (const s of LEGGED) {
      const b = make(s);
      go(b, 1.13, 0, defOf(s).speed);
      go(b, 0.8, 0, 0);
      for (const f of b.motion.walker!.feet) expect(f.air, s).toBe(false);
      const before = feet(b);
      go(b, 0.7, 0, 0, undefined, { spin: Math.PI });
      go(b, 0.8, 0, 0);
      const after = feet(b);
      expect(Math.max(...after.map((p, i) => p.distanceTo(before[i]))), s).toBeGreaterThan(0.1);
      for (const f of b.motion.walker!.feet) expect(f.air, s).toBe(false);
    }
  });

  it('leave the model as it was while the feet rest', () => {
    for (const s of LEGGED) {
      const b = make(s);
      b.rig.root.updateMatrixWorld(true);
      let moved = 0, seen = 0, pulled = 0;
      b.rig.body.traverse((o) => {
        const m = o as THREE.SkinnedMesh;
        if (!m.isSkinnedMesh) return;
        const p = new THREE.Vector3(), q = new THREE.Vector3(), at = m.geometry.attributes.position, w = m.geometry.attributes.skinWeight;
        for (let i = 0; i < at.count; i += 7) { p.fromBufferAttribute(at, i); q.copy(p); m.applyBoneTransform(i, q); moved = Math.max(moved, q.distanceTo(p)); seen++; if (w.getY(i) > 0.5) pulled++; }
      });
      expect(seen, s).toBeGreaterThan(50);
      expect(pulled, `${s}: some vertices follow a foot`).toBeGreaterThan(2);
      expect(moved, s).toBeLessThan(1e-4);
    }
  });

  it('free the bones when they die', () => {
    const b = make('thornling');
    let freed = 0;
    b.rig.body.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) { m.skeleton.computeBoneTexture(); m.skeleton.boneTexture!.addEventListener('dispose', () => { freed++; }); } });
    disposeRig(b.rig);
    expect(freed).toBeGreaterThan(0);
  });
});

describe('every creature', () => {
  it('moves in its own way', () => {
    expect(new Set(SHAPES.map((s) => JSON.stringify(CREATURE_GAITS[s]))).size).toBe(SHAPES.length);
    // Meters per second over meters per cycle: how often a body rocks.
    const pace = (s: EnemyShape): number => { const g = CREATURE_GAITS[s] as CreatureGait, v = defOf(s).speed; return v / (g.stride[0] + g.stride[1] * v); };
    for (const s of SHAPES) if (s !== 'barkhide') {
      expect(pace('barkhide'), s).toBeLessThan(pace(s));
      expect(CREATURE_GAITS.barkhide!.thud, s).toBeGreaterThan(CREATURE_GAITS[s]!.thud);
      expect(CREATURE_GAITS.barkhide!.turn, s).toBeLessThan(CREATURE_GAITS[s]!.turn);
    }
  });

  it('is at the same step after the same way at any frame rate', () => {
    for (const s of SHAPES) {
      const at = [30, 60, 144].map((fps) => { const b = make(s); go(b, 2, 0, defOf(s).speed, undefined, { fps }); return b.motion.phase; });
      for (const p of at) expect(Math.abs(p - at[1]) / at[1], s).toBeLessThan(0.02);
    }
  });

  it('stops mid-step in ice', () => {
    for (const s of SHAPES) {
      const b = make(s);
      go(b, 0.7, 0, defOf(s).speed);
      const was = [b.motion.y, b.motion.roll, b.motion.pitch, b.motion.phase];
      go(b, 0.5, 0, 0, undefined, { frozen: true });
      expect([b.motion.y, b.motion.roll, b.motion.pitch, b.motion.phase], s).toEqual(was);
    }
  });

  it('does not walk in step with its kin, nor repeat itself', () => {
    for (const s of SHAPES) {
      const path = (seed: number): number[] => { const b = make(s, seed), out: number[] = []; go(b, 1.5, 0, defOf(s).speed, () => { out.push(b.motion.y + b.motion.roll); }); return out; };
      const [a, b] = [path(1), path(2)];
      expect(Math.max(...a.map((v, i) => Math.abs(v - b[i]))), s).toBeGreaterThan(0.005);
    }
  });

  it('keeps its pose small: no sinking, no toppling', () => {
    for (const s of SHAPES) {
      const b = make(s);
      go(b, 3, 0, defOf(s).speed, () => {
        // A flyer has 1.4 m of air under it.
        expect(b.motion.y, s).toBeGreaterThan(CREATURE_GAITS[s]!.wings ? -0.25 : -0.12);
        expect(b.motion.y, s).toBeLessThan(0.45);
        for (const r of [b.motion.roll, b.motion.pitch, b.motion.yaw]) expect(Math.abs(r), s).toBeLessThan(0.4);
      });
    }
  });
});
