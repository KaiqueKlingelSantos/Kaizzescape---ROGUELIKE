import * as THREE from 'three';
import type { GaitSpec } from '../data/gait';
import { Stepper, type Foot, type RestFoot } from './gait';

/**
 * Puts the feet's rules (`gait.ts`) on a hero's skeleton after its clips have posed it: moves and turns the hips,
 * gives the chest back to the aim, and solves each leg from the hip to a foot that is held by the floor
 * (docs/character-movement/PROTOTYPE_SPEC.md). Cosmetic only, and no allocation per frame.
 */
export const LEG_BONES = ['hips', 'spine', 'chest', 'head', 'thigh_L', 'shin_L', 'foot_L', 'toe_L', 'thigh_R', 'shin_R', 'foot_R', 'toe_R'] as const;

/** The hips' turn that stays in the spine; the chest takes back the rest, so the arms point at the aim. */
const SPINE_SHARE = 0.4;
/** A leg never goes quite straight: a locked knee pops. */
const MAX_REACH = 0.995;

const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const hip = new THREE.Vector3();
const ankle = new THREE.Vector3();
const knee = new THREE.Vector3();
const pole = new THREE.Vector3();
const scale = new THREE.Vector3();
const m1 = new THREE.Matrix4();
const m3 = new THREE.Matrix3();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const q3 = new THREE.Quaternion();
const qHips = new THREE.Quaternion();
const qParent = new THREE.Quaternion();
const qYaw = new THREE.Quaternion();
const qRoot = new THREE.Quaternion();

/** The rotation whose z points along `forward` and whose y points away from `down` (both unit, made square here). */
function frame(down: THREE.Vector3, forward: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  const y = v1.copy(down).negate();
  const x = v2.crossVectors(y, forward).normalize();
  const z = v3.crossVectors(x, y);
  return out.setFromRotationMatrix(m1.makeBasis(x, y, z));
}

interface Leg {
  thigh: THREE.Object3D;
  shin: THREE.Object3D;
  foot: THREE.Object3D;
  toe: THREE.Object3D;
  upper: number;
  lower: number;
  /** From the bone's frame (`frame` of its direction) to its rest rotation. */
  thighRest: THREE.Quaternion;
  shinRest: THREE.Quaternion;
  footRest: THREE.Quaternion;
  toeRest: THREE.Quaternion;
  /** From the ball of the foot to the ankle, sole flat, facing +z. */
  ankleUp: THREE.Vector3;
  /** Height of the ball's joint over the floor. */
  ball: number;
}

export class HeroLegs {
  readonly stepper: Stepper;
  private readonly legs: readonly [Leg, Leg];
  private readonly hips: THREE.Object3D;
  private readonly spine: THREE.Object3D;
  private readonly chest: THREE.Object3D;
  private readonly head: THREE.Object3D;
  /** What the clips left in the bones these rules move. The mixer writes a bone only when its clip's value changes, so it gets them back first. */
  private readonly clipTurns: Array<readonly [THREE.Object3D, THREE.Quaternion]>;
  private readonly clipHips = new THREE.Vector3();
  /** Of the hips over the floor at rest, in the model's own meters. */
  private readonly height: number;
  private touched = false;
  /** Share of the legs that these rules have (the rest is the clip's). */
  private weight = 1;

  /** Null when the model lacks a bone (procedural models, tests): the clips keep the legs. */
  static of(root: THREE.Object3D, body: THREE.Object3D, spec: GaitSpec | undefined, poseIdle: () => void, seed: number): HeroLegs | null {
    if (!spec || LEG_BONES.some((n) => !body.getObjectByName(n))) return null;
    return new HeroLegs(root, body, spec, poseIdle, seed);
  }

  private constructor(private readonly root: THREE.Object3D, private readonly body: THREE.Object3D, private readonly spec: GaitSpec, poseIdle: () => void, seed: number) {
    const bone = (n: string): THREE.Object3D => body.getObjectByName(n)!;
    this.hips = bone('hips');
    this.spine = bone('spine');
    this.chest = bone('chest');
    this.head = bone('head');
    // The rest pose, in the model's own space.
    root.updateMatrixWorld(true);
    const inverse = body.matrixWorld.clone().invert();
    const bodyTurn = new THREE.Quaternion().setFromRotationMatrix(m1.extractRotation(body.matrixWorld)).invert();
    const at = (o: THREE.Object3D): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld).applyMatrix4(inverse);
    const turn = (o: THREE.Object3D): THREE.Quaternion => o.getWorldQuaternion(new THREE.Quaternion()).premultiply(bodyTurn);
    const forward = new THREE.Vector3(0, 0, 1);
    this.height = at(this.hips).y;
    this.legs = (['L', 'R'] as const).map((s): Leg => {
      const thigh = bone(`thigh_${s}`), shin = bone(`shin_${s}`), foot = bone(`foot_${s}`), toe = bone(`toe_${s}`);
      const h = at(thigh), k = at(shin), a = at(foot), b = at(toe);
      const along = (from: THREE.Vector3, to: THREE.Vector3): THREE.Quaternion => frame(to.clone().sub(from).normalize(), forward, new THREE.Quaternion()).invert();
      // The rest foot points a little outward: square it to +z, so that a yaw is a yaw.
      const splay = new THREE.Quaternion().setFromAxisAngle(UP, -Math.atan2(b.x - a.x, b.z - a.z));
      return {
        thigh, shin, foot, toe, upper: h.distanceTo(k), lower: k.distanceTo(a),
        thighRest: along(h, k).multiply(turn(thigh)), shinRest: along(k, a).multiply(turn(shin)),
        footRest: splay.clone().multiply(turn(foot)), toeRest: splay.clone().multiply(turn(toe)),
        ankleUp: a.clone().sub(b).applyQuaternion(splay), ball: b.y,
      };
    }) as unknown as [Leg, Leg];
    this.clipTurns = LEG_BONES.map((n) => [bone(n), new THREE.Quaternion()] as const);
    // Where the feet stand: read from the idle clip's first frame.
    poseIdle();
    root.updateMatrixWorld(true);
    const s = root.getWorldScale(new THREE.Vector3()).x;
    const rest = this.legs.map((l): RestFoot => {
      const a = at(l.foot), b = at(l.toe);
      return { x: b.x * s, z: b.z * s, yaw: Math.atan2(b.x - a.x, b.z - a.z) };
    }) as unknown as [RestFoot, RestFoot];
    this.stepper = new Stepper(spec, rest, seed);
    this.stepper.place(root.position.x, root.position.z, root.rotation.y);
  }

  /** A cast, a strike or a hit goes through the hips, and the planted legs take it. */
  kick(what: 'cast' | 'strike' | 'hit'): void {
    this.stepper.kick(this.spec.kick[what]);
  }

  /** The upper body's share of the run clip. */
  get run(): number {
    return this.stepper.run;
  }

  /**
   * Advances the feet; call before the clips are mixed, so that the arms can follow `stepper.phase`. `own` is false
   * while a clip has the whole body (a dash, a death, a scene).
   */
  step(dt: number, own: boolean): void {
    const p = this.root.position;
    this.root.updateWorldMatrix(false, false);
    this.body.updateWorldMatrix(false, false);
    v1.set(0, this.height, 0).applyMatrix4(this.body.matrixWorld);
    this.stepper.leadX = v1.x - p.x;
    this.stepper.leadZ = v1.z - p.z;
    if (own) this.stepper.update(dt, p.x, p.z, this.root.rotation.y);
    this.weight = Math.min(1, Math.max(0, this.weight + (own ? dt / 0.1 : -dt / 0.05)));
  }

  /** Gives the bones back to the clips; call before they are mixed. */
  restore(): void {
    if (!this.touched) return;
    for (const [bone, turn] of this.clipTurns) bone.quaternion.copy(turn);
    this.hips.position.copy(this.clipHips);
    this.touched = false;
  }

  /** Poses the skeleton; call after the clips are mixed. */
  apply(own: boolean): void {
    const S = this.stepper, w = this.weight;
    if (w <= 0) {
      if (!own) this.readFeet();
      return;
    }
    for (const [bone, turn] of this.clipTurns) turn.copy(bone.quaternion);
    this.clipHips.copy(this.hips.position);
    this.touched = true;
    this.root.updateWorldMatrix(false, false);
    this.body.updateWorldMatrix(false, false);
    this.poseHips(w);
    for (let i = 0; i < 2; i++) this.poseLeg(this.legs[i], S.feet[i], w);
    if (!own) this.readFeet();
  }

  /** While a clip moves the body, the rules only remember where its feet are. */
  private readFeet(): void {
    const p = this.root.position;
    this.root.updateMatrixWorld(true);
    this.stepper.place(p.x, p.z, this.root.rotation.y);
    for (let i = 0; i < 2; i++) {
      const l = this.legs[i];
      v1.setFromMatrixPosition(l.toe.matrixWorld);
      v2.setFromMatrixPosition(l.foot.matrixWorld);
      this.stepper.release(i as 0 | 1, v1.x, v1.z, Math.atan2(v1.x - v2.x, v1.z - v2.z));
    }
  }

  private poseHips(w: number): void {
    const { pelvis: P, blowTwist, ahead, run, moving, look } = this.stepper, hips = this.hips, parent = hips.parent!;
    parent.updateWorldMatrix(true, false);
    m1.copy(parent.matrixWorld).invert();
    // The offset is a direction in the world: through the parent's inverse without its place.
    v1.set(P.x * w, P.y * w, P.z * w).applyMatrix3(m3.setFromMatrix4(m1));
    hips.position.add(v1);
    parent.getWorldQuaternion(qParent);
    this.root.getWorldQuaternion(qRoot);
    const yaw = (P.yaw + blowTwist) * w;
    // Turned about the world's up, tilted about the way the hips face.
    qYaw.setFromAxisAngle(UP, yaw);
    v2.set(0, 0, 1).applyQuaternion(qRoot).applyQuaternion(qYaw);
    q2.setFromAxisAngle(v2, P.roll * w);
    q1.copy(qParent).multiply(hips.quaternion);
    const spineWorld = q3.copy(q1).multiply(this.spine.quaternion);
    qHips.copy(q2).multiply(qYaw).multiply(q1);
    // Backwards and sideways the clip's lean into the run is let go: nobody leans into where they look then.
    const lean = moving ? (1 - Math.max(0, ahead)) * 0.1 * run * w : 0;
    v3.set(1, 0, 0).applyQuaternion(qRoot);
    const spineNew = q1.setFromAxisAngle(UP, yaw * SPINE_SHARE).multiply(spineWorld);
    spineNew.premultiply(q2.setFromAxisAngle(v3, -lean));
    hips.quaternion.copy(qParent).invert().multiply(qHips);
    const chestWorld = spineWorld.multiply(this.chest.quaternion);
    this.spine.quaternion.copy(qHips).invert().multiply(spineNew);
    chestWorld.premultiply(q2);
    this.chest.quaternion.copy(spineNew).invert().multiply(chestWorld);
    if (look) this.head.quaternion.premultiply(q2.setFromAxisAngle(UP, look * w));
    hips.updateWorldMatrix(false, false);
  }

  private poseLeg(l: Leg, f: Foot, w: number): void {
    scale.setFromMatrixScale(this.root.matrixWorld);
    const s = scale.y;
    hip.copy(l.thigh.position).applyMatrix4(this.hips.matrixWorld);
    // The ankle, from a ball of the foot that the floor holds.
    qYaw.setFromAxisAngle(UP, f.yaw);
    q1.copy(qYaw).multiply(q2.setFromAxisAngle(RIGHT, -f.pitch));
    ankle.copy(l.ankleUp).multiplyScalar(s).applyQuaternion(q1);
    ankle.x += f.x;
    ankle.y += f.y + l.ball * s;
    ankle.z += f.z;
    const upper = l.upper * s, lower = l.lower * s;
    knee.copy(ankle).sub(hip);
    const d = Math.min(knee.length(), (upper + lower) * MAX_REACH);
    const down = knee.normalize();
    ankle.copy(hip).addScaledVector(down, d);
    // The knee bends between the way the foot points and the way the hips do.
    const facing = this.root.rotation.y + this.stepper.pelvis.yaw * w;
    pole.set(Math.sin(facing) + Math.sin(f.yaw), 0, Math.cos(facing) + Math.cos(f.yaw));
    pole.addScaledVector(down, -pole.dot(down)).normalize();
    const along = (upper * upper - lower * lower + d * d) / (2 * d);
    const out = Math.sqrt(Math.max(0, upper * upper - along * along));
    knee.multiplyScalar(along).addScaledVector(pole, out).add(hip);
    // World rotations, blended with the clip's in each bone's own space.
    v1.copy(knee).sub(hip).normalize();
    frame(v1, pole, q2).multiply(l.thighRest);
    this.hips.getWorldQuaternion(qParent);
    this.turnBone(l.thigh, q2, w);
    v1.copy(ankle).sub(knee).normalize();
    frame(v1, pole, q2).multiply(l.shinRest);
    this.turnBone(l.shin, q2, w);
    this.turnBone(l.foot, q2.copy(q1).multiply(l.footRest), w);
    // On the ball of the foot the toes stay flat.
    this.turnBone(l.toe, q2.copy(f.pitch < 0 && f.planted ? qYaw : q1).multiply(l.toeRest), w);
  }

  /** Sets a bone from a world rotation; `qParent` holds its parent's and becomes its own. */
  private turnBone(o: THREE.Object3D, world: THREE.Quaternion, w: number): void {
    q3.copy(qParent).invert().multiply(world);
    if (w >= 1) o.quaternion.copy(q3);
    else o.quaternion.slerp(q3, w);
    qParent.multiply(o.quaternion);
  }
}
