import * as THREE from 'three';
import type { ClothSpec } from '../data/gait';

/**
 * What hangs from a hero's hips and was posed for the clips' legs: gown panels, coat tails, a thread between two
 * bones, stones that orbit (docs/character-movement/HERO_GAITS.md). `before` reads the clips' pose, `after` carries
 * the difference that the new hips and legs make. No allocation per frame.
 */
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
/** A pushed panel goes a little farther than the leg behind it: the leg has its own thickness. */
const PUSH = 1.12;

interface Panel { bone: THREE.Object3D; child: THREE.Object3D | null; like: 'front' | 'back' | 'side' | 'left' | 'right'; follow: number; /** 1 hangs at the hips' left, -1 at their right, 0 before or behind them. */ way: number }
interface Span { bone: THREE.Object3D; to: THREE.Object3D; end: THREE.Vector3; length: number; scale: number }
interface Kept { bone: THREE.Object3D; world: THREE.Quaternion }
export interface ClothLeg { readonly thigh: THREE.Object3D; readonly shin: THREE.Object3D; readonly foot: THREE.Object3D; readonly toe: THREE.Object3D }
/** Swing forward (radians from straight down, seen from the hip) of a leg: its knee, its ankle, and its farthest part each way. */
interface Swing { knee: number; ankle: number; ahead: number; behind: number; /** The same across, toward the hips' left. */ aside: number; left: number; right: number }
const newSwing = (): Swing => ({ knee: 0, ankle: 0, ahead: 0, behind: 0, aside: 0, left: 0, right: 0 });

export class HeroCloth {
  private readonly panels: Panel[] = [];
  private readonly spans: Span[] = [];
  private readonly kept: Kept[] = [];
  private readonly turns: Array<{ bone: THREE.Object3D; turn: THREE.Quaternion }> = [];
  private readonly was: [Swing, Swing] = [newSwing(), newSwing()];
  private readonly now: [Swing, Swing] = [newSwing(), newSwing()];

  /** Reads the rest pose: call it with the skeleton at rest and its matrices up to date. */
  constructor(body: THREE.Object3D, spec: ClothSpec, private readonly legs: readonly [ClothLeg, ClothLeg]) {
    const turn = (bone: THREE.Object3D): void => { this.turns.push({ bone, turn: new THREE.Quaternion() }); };
    for (const p of spec.panels ?? []) {
      const bone = body.getObjectByName(p.bone);
      if (!bone) continue;
      const child = p.counter ? body.getObjectByName(p.counter) ?? null : null;
      this.panels.push({ bone, child, like: p.like, follow: p.follow, way: p.like === 'side' ? Math.sign(body.worldToLocal(v1.setFromMatrixPosition(bone.matrixWorld)).x) : 0 });
      turn(bone);
      if (child) turn(child);
    }
    for (const s of spec.spans ?? []) {
      const bone = body.getObjectByName(s.bone), to = body.getObjectByName(s.to);
      if (!bone || !to) continue;
      const end = new THREE.Vector3(...s.at);
      const length = body.worldToLocal(v1.setFromMatrixPosition(bone.matrixWorld)).distanceTo(end);
      this.spans.push({ bone, to, end: to.worldToLocal(body.localToWorld(end)), length, scale: 1 });
      turn(bone);
    }
    for (const name of spec.keep ?? []) {
      const bone = body.getObjectByName(name);
      if (!bone) continue;
      this.kept.push({ bone, world: new THREE.Quaternion() });
      turn(bone);
    }
  }

  /** Gives the bones back to the clips. */
  restore(): void {
    for (const t of this.turns) t.bone.quaternion.copy(t.turn);
    for (const s of this.spans) s.bone.scale.y = s.scale;
  }

  /** Reads the pose the clips left; `facing` is where the hips look, as a yaw. */
  before(facing: number): void {
    for (const t of this.turns) t.turn.copy(t.bone.quaternion);
    for (const s of this.spans) s.scale = s.bone.scale.y;
    if (this.panels.length) this.read(facing, this.was);
    for (const k of this.kept) k.bone.getWorldQuaternion(k.world);
  }

  /** Poses the cloth for the hips and legs as they are now. */
  after(facing: number): void {
    if (this.panels.length) {
      this.read(facing, this.now);
      for (const p of this.panels) this.turnPanel(p, facing);
    }
    for (const k of this.kept) {
      k.bone.parent!.getWorldQuaternion(q1);
      k.bone.quaternion.copy(q1.invert()).multiply(k.world);
    }
    for (const s of this.spans) this.stretch(s);
  }

  private read(facing: number, out: [Swing, Swing]): void {
    const fx = Math.sin(facing), fz = Math.cos(facing);
    for (let i = 0; i < 2; i++) {
      const l = this.legs[i];
      l.toe.updateWorldMatrix(true, false);
      v1.setFromMatrixPosition(l.thigh.matrixWorld);
      v2.setFromMatrixPosition(l.shin.matrixWorld).sub(v1);
      v3.setFromMatrixPosition(l.foot.matrixWorld).sub(v1);
      out[i].knee = Math.atan2(v2.x * fx + v2.z * fz, -v2.y);
      out[i].ankle = Math.atan2(v3.x * fx + v3.z * fz, -v3.y);
      v2.setFromMatrixPosition(l.toe.matrixWorld).sub(v1);
      const toe = Math.atan2(v2.x * fx + v2.z * fz, -v2.y);
      out[i].ahead = Math.max(out[i].knee, out[i].ankle, toe);
      out[i].behind = Math.min(out[i].knee, out[i].ankle, toe);
      // Across: the hips' left is (fz, -fx).
      v3.setFromMatrixPosition(l.foot.matrixWorld).sub(v1);
      const foot = Math.atan2(v3.x * fz - v3.z * fx, -v3.y), tip = Math.atan2(v2.x * fz - v2.z * fx, -v2.y);
      v2.setFromMatrixPosition(l.shin.matrixWorld).sub(v1);
      const knee = Math.atan2(v2.x * fz - v2.z * fx, -v2.y);
      out[i].aside = knee;
      out[i].left = Math.max(knee, foot, tip);
      out[i].right = Math.min(knee, foot, tip);
    }
  }

  private swing(like: Panel['like'], s: readonly [Swing, Swing]): number {
    if (like === 'left') return s[0].ankle;
    if (like === 'right') return s[1].ankle;
    if (like === 'front') return Math.max(s[0].ahead, s[1].ahead);
    if (like === 'back') return Math.min(s[0].behind, s[1].behind);
    return (s[0].knee + s[1].knee) / 2;
  }

  /** How far a panel goes to the hips' left: a side one is pushed by the leg, the others go along with the knees. */
  private aside(p: Panel): number {
    const [a, b] = this.now, [c, d] = this.was;
    if (p.like === 'left' || p.like === 'right') return 0;
    if (!p.way) return ((a.aside + b.aside - c.aside - d.aside) / 2) * p.follow;
    const more = p.way > 0 ? Math.max(a.left, b.left) - Math.max(c.left, d.left) : Math.min(a.right, b.right) - Math.min(c.right, d.right);
    return more * (more * p.way > 0 ? PUSH : p.follow);
  }

  private turnPanel(p: Panel, facing: number): void {
    const more = this.swing(p.like, this.now) - this.swing(p.like, this.was);
    // A leg that pushes a panel out takes it all the way; one that draws back lets it hang.
    const pushed = (p.like === 'front' && more > 0) || (p.like === 'back' && more < 0);
    const by = more * (pushed ? PUSH : p.follow), aside = this.aside(p);
    // About the hips' left, a positive turn takes what hangs down to the back.
    v1.set(Math.cos(facing), 0, -Math.sin(facing));
    q2.setFromAxisAngle(v1, -by);
    q2.premultiply(q1.setFromAxisAngle(v1.set(Math.sin(facing), 0, Math.cos(facing)), aside));
    p.bone.parent!.getWorldQuaternion(q1);
    // In the bone's own frame: the same turn seen from its parent.
    const local = q2.premultiply(q1.invert()).multiply(q1.invert());
    if (p.child) {
      // The child keeps the way it had: undo the turn on its side of the bone.
      q1.copy(p.bone.quaternion).invert().multiply(local).multiply(p.bone.quaternion);
      p.child.quaternion.premultiply(q1.invert());
    }
    p.bone.quaternion.premultiply(local);
  }

  private stretch(s: Span): void {
    s.bone.updateWorldMatrix(true, false);
    s.to.updateWorldMatrix(true, false);
    v1.setFromMatrixPosition(s.bone.matrixWorld);
    v2.copy(s.end).applyMatrix4(s.to.matrixWorld).sub(v1);
    const parent = s.bone.parent!, far = v2.length();
    if (far < 1e-4) return;
    s.bone.getWorldQuaternion(q1);
    v3.copy(UP).applyQuaternion(q1);
    q1.premultiply(q2.setFromUnitVectors(v3, v2.multiplyScalar(1 / far)));
    parent.getWorldQuaternion(q2);
    s.bone.quaternion.copy(q2.invert()).multiply(q1);
    v3.setFromMatrixScale(parent.matrixWorld);
    s.bone.scale.y = far / (s.length * v3.x);
  }
}
