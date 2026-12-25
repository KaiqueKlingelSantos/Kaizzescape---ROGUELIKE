import * as THREE from 'three';
import type { Pelvis } from './gait';

/** The hips' turn that stays in the spine; the chest takes back the rest, so the arms point at the aim. */
const SPINE_SHARE = 0.4;

const UP = new THREE.Vector3(0, 1, 0);
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const m1 = new THREE.Matrix4();
const m3 = new THREE.Matrix3();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const q3 = new THREE.Quaternion();
const qHips = new THREE.Quaternion();
const qParent = new THREE.Quaternion();
const qYaw = new THREE.Quaternion();
const qRoot = new THREE.Quaternion();

/** What a hero's way of moving says about the hips and what stands on them (`Stepper`, `Floater`). */
export interface HipState {
  readonly pelvis: Pelvis;
  readonly blowTwist: number;
  readonly ahead: number;
  readonly run: number;
  readonly moving: boolean;
  readonly look: number;
}

/** Hips that move and turn under a chest that keeps the aim. */
export class HipChain {
  private readonly hips: THREE.Object3D;
  private readonly spine: THREE.Object3D;
  private readonly chest: THREE.Object3D;
  private readonly head: THREE.Object3D;

  constructor(private readonly root: THREE.Object3D, body: THREE.Object3D) {
    this.hips = body.getObjectByName('hips')!;
    this.spine = body.getObjectByName('spine')!;
    this.chest = body.getObjectByName('chest')!;
    this.head = body.getObjectByName('head')!;
  }

  pose(state: HipState, w: number): void {
    const { pelvis: P, blowTwist, ahead, run, moving, look } = state, hips = this.hips, parent = hips.parent!;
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
}
