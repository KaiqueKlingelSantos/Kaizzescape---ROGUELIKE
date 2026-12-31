import * as THREE from 'three';
import { getGear, type WeaponClass } from '../data/gear';
import { HAND_MOTION as H, WEAPON_MOTION, type BlowPath, type Pose, type Stance, type WeaponMotion } from '../data/swingPoses';
import type { Swing } from '../sim/swing';
import { applyActorShader, type ActorUniforms } from './actorShader';
import { gearMaterial, handGeometry } from './gearModels';

/**
 * The weapon in the hero's hands (docs/equipment/MAESTRIA_PROJETO.md). The weapon goes along the path of its blow, in step with the
 * very blow the simulation runs, and the arms follow it: each is solved from the shoulder to the grip, so a hand never leaves
 * the weapon and the weapon never hangs in the air. Between blows it goes with the hand that has it. Runs after the clips and the
 * legs have posed the skeleton. Cosmetic only, and no allocation per frame.
 */
const ARM_BONES = ['spine', 'chest', 'head', 'upperarm_R', 'forearm_R', 'hand_R', 'upperarm_L', 'forearm_L', 'hand_L'] as const;
const CURLED = ['fingers_01', 'fingers_02', 'index_01', 'index_02'] as const;
const UP = new THREE.Vector3(0, 1, 0);
const MAX_REACH = 0.985;

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const shoulder = new THREE.Vector3(), wrist = new THREE.Vector3(), elbow = new THREE.Vector3(), pole = new THREE.Vector3(), grip = new THREE.Vector3(), mid = new THREE.Vector3();
const dir = new THREE.Vector3(), edge = new THREE.Vector3(), side = new THREE.Vector3();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), qHand = new THREE.Quaternion(), qYaw = new THREE.Quaternion();
const m1 = new THREE.Matrix4();

interface Arm {
  upper: THREE.Object3D;
  fore: THREE.Object3D;
  hand: THREE.Object3D;
  a: number;
  b: number;
  /** From the wrist to the middle of the closed hand, in the hand's own space. */
  palm: THREE.Vector3;
  fingers: Array<readonly [THREE.Object3D, THREE.Quaternion, THREE.Quaternion]>;
  /** 1 for the right hand: its thumb is on +x. */
  sign: 1 | -1;
}

const blank = (): Pose => ({ at: [0, 0, 0], yaw: 0, pitch: 0, roll: 0, main: 0, off: null, hand: null, handYaw: 0, twist: 0, lean: 0, spin: 0 });
type Loose = { -readonly [K in keyof Pose]: Pose[K] } & { at: [number, number, number]; hand: [number, number, number] | null };
const NUMBERS = ['yaw', 'pitch', 'roll', 'main', 'handYaw', 'twist', 'lean', 'spin'] as const;
/** Room for a pose's second hand, so that mixing never allocates. */
const spare = new WeakMap<object, [number, number, number]>();
function mix(a: Pose, b: Pose, k: number, out: Loose): void {
  for (const n of NUMBERS) out[n] = a[n] + (b[n] - a[n]) * k;
  for (let i = 0; i < 3; i++) out.at[i] = a.at[i] + (b.at[i] - a.at[i]) * k;
  out.off = a.off === null || b.off === null ? (k < 0.5 ? a.off : b.off) : a.off + (b.off - a.off) * k;
  const x = a.hand, y = b.hand;
  if (!x && !y) { out.hand = null; return; }
  let room = spare.get(out);
  if (!room) spare.set(out, (room = [0, 0, 0]));
  for (let i = 0; i < 3; i++) room[i] = x && y ? x[i] + (y[i] - x[i]) * k : (x ?? y)![i];
  out.hand = room;
}
const ease = (k: number): number => k * k * (3 - 2 * k);
/** Turns the short way. */
const near = (from: number, to: number): number => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** What it reads of a blow. */
export type SwingView = Pick<Swing, 'phase' | 'serial' | 'gathered' | 't' | 'part' | 'heavy' | 'step' | 'blow' | 'angle'>;

export class HeroWeapon {
  readonly group = new THREE.Group();
  /** The body's whole turn in a spinning blow (rad), for the root. */
  spin = 0;
  private readonly arms: Record<'R' | 'L', Arm>;
  private readonly chestBones: readonly [THREE.Object3D, THREE.Object3D, THREE.Object3D];
  private readonly kept: Array<readonly [THREE.Object3D, THREE.Quaternion]>;
  /** What the hero carries by nature, and the size its clip gives it. */
  private readonly props: Record<'R' | 'L', Array<readonly [THREE.Object3D, THREE.Vector3]>>;
  private readonly steel = gearMaterial();
  private readonly meshes: readonly [THREE.Mesh, THREE.Mesh];
  private def: string | null = null;
  private motion: WeaponMotion | null = null;
  private kind: WeaponClass | null = null;
  private away = true;
  private touched = false;

  /** Share of the arms the blow has (the rest is the clips'). */
  private w = 0;
  private readonly now = blank() as Loose;
  private readonly from = blank() as Loose;
  private fromW = 0;
  private serial = -1;
  private phase: Swing['phase'] = 'idle';
  private castT = 9;
  private sinceBlow = 9;
  /** The weapon in the hand's own space, for clips that have the whole body. */
  private readonly inHand = [new THREE.Matrix4(), new THREE.Matrix4()];
  private readonly at = [new THREE.Vector3(), new THREE.Vector3()];
  private readonly turn = [new THREE.Quaternion(), new THREE.Quaternion()];
  private scale = 1;

  static of(root: THREE.Object3D, body: THREE.Object3D): HeroWeapon | null {
    return ARM_BONES.some((n) => !body.getObjectByName(n)) ? null : new HeroWeapon(root, body);
  }

  private constructor(private readonly root: THREE.Object3D, body: THREE.Object3D) {
    const bone = (n: string): THREE.Object3D => body.getObjectByName(n)!;
    const arm = (s: 'R' | 'L'): Arm => {
      const upper = bone(`upperarm_${s}`), fore = bone(`forearm_${s}`), hand = bone(`hand_${s}`);
      const socket = body.getObjectByName(`socket_hand_${s}`);
      const curl = (name: string, by: number) => {
        const o = body.getObjectByName(name);
        return o ? [[o, o.quaternion.clone(), o.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(v1.set(1, 0, 0), by))] as const] : [];
      };
      return {
        upper, fore, hand, a: fore.position.length(), b: hand.position.length(), palm: socket ? socket.position.clone() : new THREE.Vector3(0, 0.055, 0.035), sign: s === 'R' ? 1 : -1,
        fingers: [...CURLED.flatMap((n) => curl(`${n}_${s}`, H.curl)), ...curl(`thumb_01_${s}`, H.thumb), ...curl(`thumb_02_${s}`, H.thumb)],
      };
    };
    this.arms = { R: arm('R'), L: arm('L') };
    this.chestBones = [bone('spine'), bone('chest'), bone('head')];
    this.kept = ARM_BONES.map((n) => [bone(n), new THREE.Quaternion()] as const);
    const props = (names: readonly string[]) => names.flatMap((n) => { const o = body.getObjectByName(n); return o ? [[o, o.scale.clone()] as const] : []; });
    this.props = { R: props(H.props.R), L: props(H.props.L) };
    const m = () => {
      const x = new THREE.Mesh(new THREE.BufferGeometry(), this.steel);
      x.castShadow = true;
      x.frustumCulled = false;
      x.visible = false;
      x.matrixAutoUpdate = false;
      return x;
    };
    this.meshes = [m(), m()];
    this.group.add(...this.meshes);
  }

  get armed(): boolean {
    return this.motion !== null && !this.away;
  }

  /** How the feet are set: while a blow goes and a little after. */
  get stance(): Stance | null {
    return this.armed && this.sinceBlow < H.guard ? this.motion!.stance : null;
  }

  /** The weapon in hand from now on (null: none); `away`: it rests on the hero instead (the Hearth). */
  wield(def: string | null, away: boolean): void {
    if (def !== this.def) {
      this.def = def;
      this.kind = def ? getGear(def).weapon ?? null : null;
      this.motion = this.kind && WEAPON_MOTION[this.kind];
      for (const m of this.meshes) m.geometry.dispose();
      this.meshes[0].geometry = def ? handGeometry(def) : new THREE.BufferGeometry();
      if (this.kind === 'dagger') this.meshes[1].geometry = handGeometry(def!);
      // Nothing of the last weapon's blow stays in the arms.
      this.w = this.fromW = this.spin = 0;
      this.serial = -1;
      this.phase = 'idle';
      this.sinceBlow = 9;
    }
    this.away = away;
    const out = this.armed;
    this.meshes[0].visible = out;
    this.meshes[1].visible = out && this.kind === 'dagger';
  }

  /** The weapon as a shadow of itself (Your Echo): its colors sunk in `dusk`, a little light of `glow`, and it goes and comes with the body. */
  sink(dusk: number, glow: number, uniforms: ActorUniforms): void {
    applyActorShader(this.steel, uniforms);
    this.steel.color.setHex(dusk);
    this.steel.emissive.setHex(glow);
    this.steel.emissiveIntensity = 0.22;
  }

  onCast(): void {
    this.castT = 0;
  }

  /** Reads the blow and works out where the weapon should be; before the body is placed, since a blow may turn it. */
  step(dt: number, swing: SwingView | null): void {
    this.castT += dt;
    const M = this.motion;
    if (!M || this.away) { this.w = 0; this.spin = 0; return; }
    const s = swing?.phase !== undefined && swing.phase !== 'idle' ? swing : null;
    if (s && (s.serial !== this.serial || (s.phase === 'gather') !== (this.phase === 'gather'))) {
      mix(this.now, this.now, 0, this.from);
      this.fromW = this.w;
      this.serial = s.serial;
    }
    this.phase = s?.phase ?? 'idle';
    this.sinceBlow = s ? 0 : this.sinceBlow + dt;
    if (!s) {
      this.w = Math.max(0, this.w - dt / H.settle);
      this.settleSpin(dt);
      // A spell goes: the weapon is held out for it.
      const c = this.castT / H.cast;
      if (c < 1) {
        const k = Math.sin(Math.min(1, c * 1.1) * Math.PI) ** 0.6;
        if (k > this.w) { mix(M.cast, M.cast, 0, this.now); this.w = k; }
      }
      return;
    }
    if (s.phase === 'gather') {
      // Seen gathering from the first moment, all of it there well before full charge; then it trembles.
      const k = ease(Math.min(1, s.gathered * 2.6)), full = s.gathered >= 1 ? 0.012 : 0;
      this.blendFrom(M.gather, k);
      this.now.at[1] += Math.sin(s.t * 70) * full;
      return;
    }
    const p: BlowPath = s.heavy ? M.heavy : M.blows[Math.min(s.step, M.blows.length - 1)];
    if (s.phase === 'wind') {
      this.blendFrom(p.wind, ease(s.part));
      return;
    }
    const n = p.through.length - 1, k = s.phase === 'active' ? s.part : 1;
    const i = Math.min(n - 1, Math.floor(k * n));
    if (n < 1) mix(p.wind, p.through[0], k, this.now);
    else mix(p.through[i], p.through[i + 1], k * n - i, this.now);
    if (s.blow!.shape === 'arc') {
      // Exactly over the ground the blow covers as it covers it (sim/swing.ts `reached`).
      const half = (s.blow!.arcDeg * Math.PI) / 360, yaw = -s.blow!.side * half * (1 - 2 * k);
      this.now.yaw = yaw;
      this.now.handYaw = yaw;
    }
    this.w = 1;
    if (s.phase === 'recover') {
      const r = Math.max(0, (s.part - H.linger) / (1 - H.linger));
      this.w = 1 - ease(r) * H.back;
      const end = Math.round(this.now.spin / (Math.PI * 2)) * Math.PI * 2;
      this.now.spin += (end - this.now.spin) * ease(Math.min(1, s.part * 1.6));
      if (s.part >= 0.62) this.now.spin = 0;
    }
    this.spin = this.now.spin;
  }

  private settleSpin(dt: number): void {
    this.now.spin = Math.abs(this.now.spin) > Math.PI ? 0 : this.now.spin * Math.exp(-dt * 14);
    this.spin = this.now.spin;
  }

  private blendFrom(to: Pose, k: number): void {
    // From rest there is no pose to come from: only the share of the arms grows.
    if (this.fromW <= 0.02) mix(to, to, 0, this.now);
    else {
      this.from.yaw = near(to.yaw, this.from.yaw);
      this.from.roll = near(to.roll, this.from.roll);
      mix(this.from, to, k, this.now);
    }
    this.w = this.fromW + (1 - this.fromW) * k;
    this.spin = this.now.spin;
  }

  /** Gives the bones back to the clips; call before they are mixed. */
  restore(): void {
    if (!this.touched) return;
    for (const [bone, turn] of this.kept) bone.quaternion.copy(turn);
    for (const s of ['R', 'L'] as const) {
      for (const [o, open] of this.arms[s].fingers) o.quaternion.copy(open);
      for (const [o, size] of this.props[s]) o.scale.copy(size);
    }
    this.touched = false;
  }

  /** Poses the arms and the weapon; after the clips and the legs. `facing` is the blow's own way (rotation about up); `own` false while a clip has the whole body. */
  apply(facing: number, own: boolean): void {
    const M = this.motion;
    const held = this.armed && M !== null, left = held && (M.main === 'L' || this.kind === 'dagger'), both = held && this.now.off !== null && this.w > 0.3;
    if (!held) return;
    for (const s of ['R', 'L'] as const) for (const [o, size] of this.props[s]) size.copy(o.scale);
    if (M.main === 'R' || this.w > 0.1) for (const [o] of this.props.R) o.scale.setScalar(1e-3);
    if (left || both) for (const [o] of this.props.L) o.scale.setScalar(1e-3);
    for (const [bone, turn] of this.kept) turn.copy(bone.quaternion);
    this.touched = true;
    this.scale = v1.setFromMatrixScale(this.root.matrixWorld).x;
    if (own) this.turnChest(this.now.twist * this.w, this.now.lean * this.w, facing);
    this.root.updateMatrixWorld(true);
    const main = this.arms[M.main], other = this.arms[M.main === 'R' ? 'L' : 'R'];
    if (!own) {
      this.follow(0, main);
      if (this.kind === 'dagger') this.follow(1, other);
      return;
    }
    this.place(0, main, M, facing);
    this.hold(0, main, M);
    if (this.kind === 'dagger') {
      this.place(1, other, M, facing);
      this.hold(1, other, M);
    } else if (this.now.off !== null && this.w > 0) this.second(other, M);
    else if (this.now.hand && this.w > 0) this.reach(other, facing);
    this.close(main);
    if (this.kind === 'dagger' || both) this.close(other);
  }

  /** The middle of the shoulders and the arm's length: what poses are measured by. */
  private measure(arm: Arm): number {
    const { R, L } = this.arms;
    mid.setFromMatrixPosition(R.upper.matrixWorld).add(v1.setFromMatrixPosition(L.upper.matrixWorld)).multiplyScalar(0.5);
    return (arm.a + arm.b) * this.scale;
  }

  private turnChest(twist: number, lean: number, facing: number): void {
    if (Math.abs(twist) < 1e-3 && Math.abs(lean) < 1e-3) return;
    const [spine, chest, head] = this.chestBones;
    v2.set(Math.cos(facing), 0, -Math.sin(facing)); // the hero's own left-right axis
    for (const [bone, k] of [[spine, 0.5], [chest, 0.5], [head, -0.8]] as const) {
      bone.parent!.updateWorldMatrix(true, false);
      bone.parent!.getWorldQuaternion(q1);
      q2.setFromAxisAngle(UP, twist * k).multiply(q3.setFromAxisAngle(v2, lean * k));
      // The turn, said in the parent's space.
      q3.copy(q1).invert().multiply(q2).multiply(q1);
      bone.quaternion.premultiply(q3);
      bone.updateWorldMatrix(false, false);
    }
  }

  /** Works out where weapon `i` is: between the hand that carries it and its blow's path. */
  private place(i: 0 | 1, arm: Arm, M: WeaponMotion, facing: number): void {
    const P = this.now, w = this.w, mirror = i === 1 ? -1 : 1, size = M.size * this.scale;
    const unit = this.measure(arm);
    qYaw.setFromAxisAngle(UP, facing);
    // At rest: in the hand the clip moves, pointing its own way.
    const rest = M.hold === 'palm' ? grip.set(0.42, -0.62, 0.42).multiplyScalar(unit).applyQuaternion(qYaw).add(mid) : grip.copy(arm.palm).applyMatrix4(arm.hand.matrixWorld);
    this.basis(M.rest.yaw * mirror, M.rest.pitch, M.rest.roll, q1).premultiply(qYaw);
    this.at[i].copy(rest);
    this.turn[i].copy(q1);
    if (w > 0) {
      const at = i === 1 ? P.hand ?? P.at : P.at;
      v3.set(at[0], at[1], at[2]).multiplyScalar(unit).applyQuaternion(qYaw).add(mid);
      this.basis(i === 1 ? P.handYaw : P.yaw, P.pitch, P.roll, q2).premultiply(qYaw);
      if (i === 0 && P.main !== 0) v3.addScaledVector(v4.set(0, 1, 0).applyQuaternion(q2), -P.main * size);
      this.at[i].lerp(v3, w);
      this.turn[i].slerp(q2, w);
    }
    this.offFloor(i, M, size);
  }

  /** Weapon space in hero space: y along it, x its edge. */
  private basis(yaw: number, pitch: number, roll: number, out: THREE.Quaternion): THREE.Quaternion {
    const c = Math.cos(pitch);
    dir.set(Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c);
    edge.set(Math.cos(yaw), 0, -Math.sin(yaw));
    side.crossVectors(edge, dir);
    out.setFromRotationMatrix(m1.makeBasis(edge, dir, side));
    return out.multiply(q3.setFromAxisAngle(UP, roll));
  }

  private offFloor(i: 0 | 1, M: WeaponMotion, size: number): void {
    v1.set(0, 1, 0).applyQuaternion(this.turn[i]);
    const y = this.at[i].y;
    for (const end of [M.tip * size, M.butt * size]) {
      const short = H.floor - (y + v1.y * end);
      if (short <= 0 || Math.abs(end) < 1e-3) continue;
      const ny = Math.max(-1, Math.min(1, (H.floor - y) / end)), flat = Math.hypot(v1.x, v1.z) || 1, k = Math.sqrt(1 - ny * ny) / flat;
      v2.set(v1.x * k, ny, v1.z * k);
      this.turn[i].premultiply(q1.setFromUnitVectors(v1, v2));
      v1.copy(v2);
    }
  }

  /** Brings an arm to its weapon; a weapon out of reach comes back with the hand, never the hand without it. */
  private hold(i: 0 | 1, arm: Arm, M: WeaponMotion): void {
    const size = M.size * this.scale;
    dir.set(0, 1, 0).applyQuaternion(this.turn[i]);
    grip.copy(this.at[i]).addScaledVector(dir, i === 0 ? this.now.main * this.w * size : 0);
    if (M.hold === 'palm') this.solve(arm, grip, null);
    else this.solve(arm, grip, dir);
    // Where the closed hand really is.
    v1.copy(arm.palm).applyMatrix4(arm.hand.matrixWorld).sub(grip);
    this.at[i].add(v1);
    m1.compose(this.at[i], this.turn[i], v2.setScalar(size));
    this.meshes[i].matrix.copy(m1);
    this.meshes[i].matrixWorldNeedsUpdate = true;
    this.inHand[i].copy(arm.hand.matrixWorld).invert().multiply(m1);
  }

  /** The other hand takes the shaft where it should, or as near to it as the arm goes. */
  private second(arm: Arm, M: WeaponMotion): void {
    const size = M.size * this.scale, want = this.now.off! * size;
    dir.set(0, 1, 0).applyQuaternion(this.turn[0]);
    shoulder.setFromMatrixPosition(arm.upper.matrixWorld);
    // Along the shaft: the nearest place to `want` within reach.
    v1.copy(shoulder).sub(this.at[0]);
    const along = v1.dot(dir), out2 = Math.max(0, v1.lengthSq() - along * along), r = (arm.a + arm.b) * this.scale * 0.97, room = Math.sqrt(Math.max(0, r * r - out2));
    grip.copy(this.at[0]).addScaledVector(dir, Math.min(along + room, Math.max(along - room, want)));
    this.solve(arm, grip, dir, this.w);
  }

  /** An empty hand that goes with the blow. */
  private reach(arm: Arm, facing: number): void {
    const p = this.now.hand!, unit = this.measure(arm);
    grip.set(p[0], p[1], p[2]).multiplyScalar(unit).applyQuaternion(qYaw.setFromAxisAngle(UP, facing)).add(mid);
    v1.copy(arm.palm).applyMatrix4(arm.hand.matrixWorld);
    grip.lerpVectors(v1, grip, this.w);
    this.solve(arm, grip, null, this.w, false);
  }

  /** Two-bone solve to a grip; `along`: what the fist closes on; without it the palm is up under it, or free. */
  private solve(arm: Arm, to: THREE.Vector3, along: THREE.Vector3 | null, share = 1, palmUp = true): void {
    const { a, b, sign } = arm, s = this.scale, A = a * s, B = b * s;
    shoulder.setFromMatrixPosition(arm.upper.matrixWorld);
    this.root.getWorldQuaternion(q1);
    elbow.copy(shoulder); // first guess: the forearm comes from the shoulder
    for (let pass = 0; pass < 3; pass++) {
      // The hand: thumb along the shaft, fingers onward from the forearm.
      v1.copy(to).sub(elbow).normalize();
      if (along) {
        v2.copy(along).multiplyScalar(sign);
        v1.addScaledVector(v2, -v1.dot(v2));
        if (v1.lengthSq() < 0.02) v1.copy(UP).addScaledVector(v2, -v2.y).multiplyScalar(-1);
        v1.normalize();
      } else {
        v3.copy(palmUp ? UP : v4.set(0, -1, 0));
        v3.addScaledVector(v1, -v3.dot(v1)).normalize();
        v2.crossVectors(v1, v3).normalize();
      }
      v3.crossVectors(v2, v1);
      qHand.setFromRotationMatrix(m1.makeBasis(v2, v1, v3));
      wrist.copy(arm.palm).multiplyScalar(-s).applyQuaternion(qHand).add(to);
      v4.copy(wrist).sub(shoulder);
      const d = Math.min(v4.length(), (A + B) * MAX_REACH);
      v4.normalize();
      wrist.copy(shoulder).addScaledVector(v4, d);
      pole.set(-0.75 * sign, -0.8, -0.45).applyQuaternion(q1);
      pole.addScaledVector(v4, -pole.dot(v4)).normalize();
      const x = (A * A - B * B + d * d) / (2 * d);
      elbow.copy(shoulder).addScaledVector(v4, x).addScaledVector(pole, Math.sqrt(Math.max(0, A * A - x * x)));
    }
    this.aim(arm.upper, elbow, share);
    this.aim(arm.fore, wrist, share);
    // The forearm takes half of the wrist's turn, as bones do.
    arm.hand.updateWorldMatrix(true, false);
    arm.hand.getWorldQuaternion(q2);
    q3.copy(q2).invert().multiply(qHand);
    const roll = 2 * Math.atan2(q3.y, q3.w);
    arm.fore.quaternion.multiply(q3.setFromAxisAngle(UP, near(0, roll) * 0.5 * share));
    arm.fore.updateWorldMatrix(false, false);
    arm.fore.getWorldQuaternion(q2);
    q3.copy(q2).invert().multiply(qHand);
    if (share >= 1) arm.hand.quaternion.copy(q3);
    else arm.hand.quaternion.slerp(q3, share);
    arm.hand.updateWorldMatrix(false, false);
  }

  /** Turns a bone, the shortest way, so that it points at a place. */
  private aim(bone: THREE.Object3D, to: THREE.Vector3, share: number): void {
    v1.setFromMatrixPosition(bone.matrixWorld);
    v2.copy(to).sub(v1).normalize();
    bone.getWorldQuaternion(q2);
    v1.set(0, 1, 0).applyQuaternion(q2);
    q3.setFromUnitVectors(v1, v2).multiply(q2);
    bone.parent!.getWorldQuaternion(q2);
    q3.premultiply(q2.invert());
    if (share >= 1) bone.quaternion.copy(q3);
    else bone.quaternion.slerp(q3, share);
    bone.updateWorldMatrix(false, true);
  }

  private follow(i: 0 | 1, arm: Arm): void {
    this.meshes[i].matrix.multiplyMatrices(arm.hand.matrixWorld, this.inHand[i]);
    this.meshes[i].matrixWorldNeedsUpdate = true;
    this.close(arm);
  }

  private close(arm: Arm): void {
    if (this.motion!.hold === 'palm') return;
    for (const [o, , shut] of arm.fingers) o.quaternion.copy(shut);
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const m of this.meshes) m.geometry.dispose();
    this.steel.dispose();
  }
}
