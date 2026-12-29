import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CREATURE_GAITS, type CreatureGait } from '../src/data/creatureGait';
import { ENEMIES, type EnemyShape } from '../src/data/enemies';
import { CreatureMotion, type MotionInput } from '../src/render/creatureMotion';
import { disposeRig } from '../src/render/dispose';
import { buildEnemy, type ModelRig } from '../src/render/models';

/** The Forest's creatures move each in their own way (docs/character-movement/CREATURE_GAITS.md). */
const SHAPES = Object.keys(CREATURE_GAITS) as EnemyShape[];
const WORLDS: Record<string, EnemyShape[]> = {
  forest: ['thornling', 'sporecaster', 'duskstalker', 'barkhide', 'shaman', 'gloomwing', 'bramblebomb', 'lanternStag'],
  catacombs: ['lamplighter', 'carillon', 'crawler', 'crawlerHalf', 'echoThief'],
  citadel: ['standardBearer', 'shieldbearer', 'executioner', 'gargoyle', 'bloodHound'],
  ruins: ['wanderingGlyph', 'prismSentinel', 'bibliophage', 'paperBird', 'scribe'],
  void: ['inverseShard', 'lightDevourer', 'unthreadedWeaver', 'brokenHourglass'],
};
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
  it('a frozen one is one block: pushed across the floor, its feet go with it', () => {
    for (const s of LEGGED) {
      const b = make(s);
      go(b, 1, 0, defOf(s).speed);
      const apart = feet(b).map((f) => [f.x - b.in.x, f.z - b.in.z]);
      go(b, 0.5, 6, -3, undefined, { frozen: true });
      feet(b).forEach((f, i) => { expect(Math.hypot(f.x - b.in.x - apart[i][0], f.z - b.in.z - apart[i][1]), `${s} ${i}`).toBeLessThan(0.02); });
    }
  });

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

  it('are where the data says', () => {
    for (const s of LEGGED) {
      const b = make(s), p = new THREE.Vector3(), paths = CREATURE_GAITS[s]!.legs!.paths, near = paths.map(() => [9, 9]);
      b.rig.body.children.forEach((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.updateMatrix();
        for (let i = 0; i < m.geometry.attributes.position.count; i++) {
          p.fromBufferAttribute(m.geometry.attributes.position, i).applyMatrix4(m.matrix);
          paths.forEach((l, k) => { [l.path[0], l.path[l.path.length - 1]].forEach((q, e) => { near[k][e] = Math.min(near[k][e], Math.hypot(p.x - q[0], p.y - q[1], p.z - q[2])); }); });
        }
      });
      near.forEach((n, k) => { expect(n[0], `${s} hip ${k}`).toBeLessThan(0.17); expect(n[1], `${s} foot ${k}`).toBeLessThan(0.17); });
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
    // In each world the one with the most health is the heaviest: it rocks slowest, turns slowest and lands hardest.
    const pace = (s: EnemyShape): number => { const g = CREATURE_GAITS[s] as CreatureGait, v = defOf(s).speed; return v / (g.stride[0] + g.stride[1] * v); };
    for (const [world, kin] of Object.entries(WORLDS)) {
      const [big, ...rest] = [...kin].sort((p, q) => defOf(q).hp - defOf(p).hp);
      for (const s of rest) {
        expect(pace(big), `${world}: ${big} and ${s}`).toBeLessThan(pace(s));
        expect(CREATURE_GAITS[big]!.thud, `${world}: ${big} and ${s}`).toBeGreaterThan(CREATURE_GAITS[s]!.thud);
        expect(CREATURE_GAITS[big]!.turn, `${world}: ${big} and ${s}`).toBeLessThan(CREATURE_GAITS[s]!.turn);
      }
    }
  });

  it('has a gait unless it is a boss', () => {
    for (const e of ENEMIES) expect(!!CREATURE_GAITS[e.shape], e.id).toBe(e.archetype !== 'boss');
    expect(Object.values(WORLDS).flat().sort()).toEqual([...SHAPES].sort());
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

  it('of stone, walking on its edge, keeps that edge on the floor', () => {
    const p = new THREE.Vector3();
    for (const s of SHAPES.filter((k) => CREATURE_GAITS[k]!.edge)) {
      const b = make(s), base: THREE.Vector3[] = [];
      let low = 9, high = -9;
      for (const o of b.rig.body.children) { const m = o as THREE.Mesh; if (m.isMesh && !b.rig.outlines.includes(m)) for (let i = 0; i < m.geometry.attributes.position.count; i++) { p.fromBufferAttribute(m.geometry.attributes.position, i); if (p.y < 0.02) base.push(p.clone()); } }
      expect(base.length, s).toBeGreaterThan(3);
      go(b, 3, 0, defOf(s).speed, () => { let y = 9; for (const q of base) y = Math.min(y, p.copy(q).applyMatrix4(b.rig.body.matrixWorld).y); low = Math.min(low, y); high = Math.max(high, y); });
      expect(low, s).toBeGreaterThan(-0.03);
      expect(high, s).toBeLessThan(0.05);
    }
  });

  it('drags its hem behind and gets it back when it stands', () => {
    for (const s of SHAPES.filter((k) => CREATURE_GAITS[k]!.hem)) {
      const b = make(s);
      go(b, 1.2, 0, defOf(s).speed);
      expect(b.motion.hem!.position.z, s).toBeLessThan(-0.05);
      go(b, 1.5, 0, 0);
      expect(Math.hypot(b.motion.hem!.position.x, b.motion.hem!.position.z), s).toBeLessThan(0.03);
    }
  });

  it('passes a wave down its spine only while it goes', () => {
    for (const s of SHAPES.filter((k) => CREATURE_GAITS[k]!.spine)) {
      const b = make(s), off = (): number => Math.max(...b.motion.spine.map((n) => Math.hypot(n.position.x, n.position.y)));
      let most = 0;
      go(b, 1.5, 0, defOf(s).speed, () => { most = Math.max(most, off()); });
      expect(most, s).toBeGreaterThan(0.03);
      expect(most, s).toBeLessThan(0.16);
      go(b, 1, 0, 0);
      expect(off(), s).toBeLessThan(0.01);
    }
  });
});
