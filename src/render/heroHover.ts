import * as THREE from 'three';
import type { HoverSpec } from '../data/gait';
import { HeroCloth, type ClothLeg } from './heroCloth';
import { HipChain } from './heroHips';
import { LEG_BONES } from './heroLegs';
import { Floater } from './hover';

/**
 * Puts the float (`hover.ts`) on a hero's skeleton after its clips have posed it: the clips keep the shape of the legs,
 * the pendulum tilts them. Same calls as `HeroLegs`; cosmetic only, and no allocation per frame.
 */
/** The right leg answers a little less than the left one: two legs never swing as one. */
const SHARE = [1, 0.8] as const;

const v1 = new THREE.Vector3();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();

export class HeroHover {
  readonly floater: Floater;
  private readonly legs: readonly [ClothLeg, ClothLeg];
  private readonly hips: THREE.Object3D;
  private readonly chain: HipChain;
  private readonly cloth: HeroCloth | null;
  private readonly clipTurns: Array<readonly [THREE.Object3D, THREE.Quaternion]>;
  private readonly clipHips = new THREE.Vector3();
  private touched = false;
  private weight = 1;

  static of(root: THREE.Object3D, body: THREE.Object3D, spec: HoverSpec | undefined, seed: number): HeroHover | null {
    if (!spec || LEG_BONES.some((n) => !body.getObjectByName(n))) return null;
    return new HeroHover(root, body, spec, seed);
  }

  private constructor(private readonly root: THREE.Object3D, body: THREE.Object3D, private readonly spec: HoverSpec, seed: number) {
    const bone = (n: string): THREE.Object3D => body.getObjectByName(n)!;
    root.updateMatrixWorld(true);
    this.hips = bone('hips');
    this.chain = new HipChain(root, body);
    this.legs = (['L', 'R'] as const).map((s) => ({ thigh: bone(`thigh_${s}`), shin: bone(`shin_${s}`), foot: bone(`foot_${s}`), toe: bone(`toe_${s}`) })) as unknown as [ClothLeg, ClothLeg];
    this.cloth = spec.cloth ? new HeroCloth(body, spec.cloth, this.legs) : null;
    this.clipTurns = LEG_BONES.map((n) => [bone(n), new THREE.Quaternion()] as const);
    this.floater = new Floater(spec, seed);
    this.floater.place(root.position.x, root.position.z, root.rotation.y);
  }

  get run(): number {
    return this.floater.run;
  }

  get phase(): number {
    return this.floater.phase;
  }

  kick(what: 'cast' | 'strike' | 'hit'): void {
    this.floater.kick(this.spec.kick[what]);
  }

  /** One who floats has no feet to set. */
  guard(): void {}

  /** The pendulum also swings under a clip that has the body: it is what she comes back to. */
  step(dt: number, own: boolean): void {
    this.floater.update(dt, this.root.position.x, this.root.position.z, this.root.rotation.y);
    this.weight = clampShare(this.weight + (own ? dt / 0.15 : -dt / 0.05));
  }

  restore(): void {
    if (!this.touched) return;
    for (const [bone, turn] of this.clipTurns) bone.quaternion.copy(turn);
    this.hips.position.copy(this.clipHips);
    this.cloth?.restore();
    this.touched = false;
  }

  apply(_own: boolean): void {
    const F = this.floater, w = this.weight;
    if (w <= 0) return;
    for (const [bone, turn] of this.clipTurns) turn.copy(bone.quaternion);
    this.clipHips.copy(this.hips.position);
    this.touched = true;
    this.root.updateWorldMatrix(false, false);
    this.cloth?.before(this.root.rotation.y);
    this.chain.pose(F, w);
    for (let i = 0; i < 2; i++) {
      const l = this.legs[i], k = w * SHARE[i];
      tilt(l.thigh, F.thigh.x * k, F.thigh.z * k);
      tilt(l.shin, (F.shin.x - F.thigh.x) * k, (F.shin.z - F.thigh.z) * k);
    }
    this.cloth?.after(this.root.rotation.y + (F.pelvis.yaw + F.blowTwist) * w);
  }
}

const clampShare = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Turns a bone about the world so that what hangs from it swings toward (`x`, `z`) by the vector's length. */
function tilt(bone: THREE.Object3D, x: number, z: number): void {
  const angle = Math.hypot(x, z);
  if (angle < 1e-5) return;
  q1.setFromAxisAngle(v1.set(-z / angle, 0, x / angle), angle);
  bone.parent!.getWorldQuaternion(q2);
  bone.quaternion.premultiply(q2).premultiply(q1).premultiply(q2.invert());
}
