import * as THREE from 'three';
import type { BossPoses, BossPresence } from '../data/bossPresence';
import type { CreatureFall } from '../data/creatureFall';
import type { CreatureGait } from '../data/creatureGait';
import { BossPoser, type ActInput } from './bossPoser';
import { legSkin } from './legSkin';
import type { ModelRig } from './models';
import { Walker } from './walker';

/**
 * A creature's body in motion (docs/character-movement/CREATURE_GAITS.md): it rocks by the way it has gone, never by
 * the clock, and its feet hold the floor. Reads the actor, changes nothing in it. The view adds these offsets to the
 * pose it already makes (lean, blows, attacks).
 */
export interface MotionInput {
  x: number; z: number; vx: number; vz: number; yaw: number; scale: number;
  frozen: boolean;
  /** In the air of a lunge or a dive. */
  leap: boolean;
  /** What a boss is doing (others need none). */
  act?: ActInput;
}

const TAU = Math.PI * 2;
/** Below this the body counts as standing (m/s). */
const STILL = 0.25;
/** Longest step of the loose parts' spring (s): the same swing at any frame rate. */
const SPRING_STEP = 1 / 120;
const inv = new THREE.Matrix4();
const v = new THREE.Vector3();
const q = new THREE.Quaternion();
const over = new THREE.Quaternion();
const euler = new THREE.Euler();
const hip = new THREE.Vector3();
/** How far a dead creature's legs come in, of the way to the hip. */
const CURL = 0.28;
/** How much of the body's turn the cloth on the floor takes. */
const HEM_TURN = 0.35;

/** A random number (0–1) for a whole step count, always the same for the same creature and step. */
function dice(n: number, seed: number): number {
  const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
/** The same, gliding from one step to the next. */
function drift(t: number, seed: number): number {
  const i = Math.floor(t), f = t - i, k = f * f * (3 - 2 * f);
  return dice(i, seed) * (1 - k) + dice(i + 1, seed) * k;
}

const smooth = (k: number): number => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); };

/** Two sprung numbers that chase a target. */
class Spring {
  x = 0;
  z = 0;
  private vx = 0;
  private vz = 0;

  push(x: number, z: number): void { this.vx += x; this.vz += z; }

  step(dt: number, tx: number, tz: number, stiff: number, damping: number, max: number): void {
    for (let left = dt; left > 1e-6; left -= SPRING_STEP) {
      const h = Math.min(left, SPRING_STEP);
      this.vx += ((tx - this.x) * stiff - this.vx * damping) * h;
      this.vz += ((tz - this.z) * stiff - this.vz * damping) * h;
      this.x = Math.max(-max, Math.min(max, this.x + this.vx * h));
      this.z = Math.max(-max, Math.min(max, this.z + this.vz * h));
    }
  }
}

export class CreatureMotion {
  /** Offsets to the body: up, about x (forward), about z (to a side), about y; and how flat a landing makes it. */
  y = 0;
  pitch = 0;
  roll = 0;
  yaw = 0;
  squash = 0;
  /** Swing of the arms and of the staff, −1 to 1, and the staff's lift 0–1. */
  swing = 0;
  staff = 0;
  /** The wings' angle. */
  flap = 0;
  phase: number;
  readonly walker: Walker | null;
  /** One per foot; then those of a spine and of a hem, when it has them. */
  readonly bones: THREE.Bone[];
  readonly spine: THREE.Bone[];
  readonly hem: THREE.Bone | null;
  /** The whole body in its blows. */
  readonly poser: BossPoser | null;
  /** The angle of the wheel at its back. */
  wheel = 0;
  private spun = 0;
  /** How far a clapping jaw is open. */
  jaw = 0;
  private time: number;
  private going = 0;
  private beat = 0;
  private lastYaw = NaN;
  private turning = 0;
  private bank = 0;
  private lastVx = 0;
  private lastVz = 0;
  private readonly loose = new Spring();
  /** Holds its loose part still. */
  steady = false;
  private readonly trail = new Spring();
  private readonly tilt = new Spring();
  private folded = 0;
  private scale = 1;
  /** How the body was when it died, and where to and how far it goes over. */
  private end: { pitch: number; roll: number; yaw: number; y: number; squash: number; flap: number; swing: number; x: number; z: number; tip: number; spin: number } | null = null;
  /** The feet let go of the floor (0–1). */
  private limp = 0;

  constructor(readonly gait: CreatureGait, private readonly rig: ModelRig, private readonly full: number, private readonly seed: number, readonly down: CreatureFall | null = null, poses: BossPoses | null | undefined = null) {
    this.phase = dice(1, seed);
    this.time = dice(2, seed) * 60;
    this.beat = dice(3, seed);
    this.walker = gait.legs ? new Walker(gait.legs) : null;
    const acts = 'acts' in gait ? (gait as BossPresence) : poses;
    this.poser = acts ? new BossPoser(acts) : null;
    const b = gait.legs || gait.spine || gait.hem ? legSkin(rig, gait) : null;
    this.bones = b?.feet ?? [];
    this.spine = b?.spine ?? [];
    this.hem = b?.hem ?? null;
  }

  update(dt: number, i: MotionInput): void {
    this.scale = i.scale;
    if (i.frozen) this.walker?.carry(i.x, i.z);
    if (i.frozen || dt <= 0) return;
    const g = this.gait, speed = Math.hypot(i.vx, i.vz), still = speed < STILL;
    this.time += dt;
    this.walker?.place(i.x, i.z, i.yaw, i.scale, this.going);
    const turned = Number.isNaN(this.lastYaw) ? 0 : Math.atan2(Math.sin(i.yaw - this.lastYaw), Math.cos(i.yaw - this.lastYaw)) / dt;
    this.lastYaw = i.yaw;
    this.turning += (Math.max(-7, Math.min(7, turned)) - this.turning) * (1 - Math.exp(-dt * 14));
    let rate = still ? 0 : (speed + (this.walker ? Math.abs(this.turning) * this.walker.span * i.scale : 0)) / ((g.stride[0] + g.stride[1] * speed) * i.scale);
    if (still && this.walker?.unsettled(i.scale)) rate = g.legs!.settle + Math.abs(this.turning) * 0.35;
    this.phase += rate * dt;
    if (this.walker) {
      if (i.leap) this.walker.trail(dt, i.vx, i.vz, i.scale);
      else this.walker.step(dt, this.phase, rate, i.x, i.z, still ? 0 : i.vx, still ? 0 : i.vz, this.turning, i.scale);
    }
    this.going += ((still || i.leap ? 0 : Math.min(1.15, speed / this.full)) - this.going) * (1 - Math.exp(-dt * 9));
    this.body(dt, i);
    if (this.poser && i.act) this.act(dt, i.act);
    // On its edge: the base goes down on one side, so the middle goes up by as much.
    if (g.edge) this.y = g.edge * Math.hypot(Math.sin(this.roll), Math.sin(this.pitch));
    if (g.wheel) this.turnWheel(dt, i.act);
    if (g.loose) this.swingLoose(dt, i);
    if (g.float) this.floatOn(dt, i);
    if (g.hem) this.dragHem(dt, i);
    if (g.spine) this.waveSpine();
    this.lastVx = i.vx;
    this.lastVz = i.vz;
  }

  private body(dt: number, i: MotionInput): void {
    const g = this.gait, k = this.going, p = this.phase, stand = Math.max(0, 1 - k * 1.6);
    // No two steps alike: each beat is a little more or a little less.
    const wave = Math.sin(p * TAU), more = (0.72 + 0.56 * drift(p * g.beats, this.seed)) * (1 - (g.limp ?? 0) * (0.5 - 0.5 * Math.cos(p * TAU))), beat = p * g.beats - Math.floor(p * g.beats);
    if (g.hop) {
      // Down for a fifth of the beat, then up and over.
      const air = Math.max(0, (beat - 0.2) / 0.8);
      this.y = 4 * air * (1 - air) * g.hop * more * k;
      this.squash = (beat < 0.2 ? Math.sin((beat / 0.2) * Math.PI) * g.thud : -g.thud * 0.55 * Math.sin(air * Math.PI)) * k;
      this.pitch = Math.cos(air * Math.PI) * -g.pitch * k;
    } else {
      this.y = -Math.cos(beat * TAU) * g.bob * more * k * 0.5;
      // A landing flattens fast and lets go slowly.
      this.squash = Math.exp(-beat * 7) * (1 - Math.exp(-beat * 40)) * g.thud * 1.5 * more * k;
      this.pitch = Math.sin(beat * TAU + 0.6) * g.pitch * 0.6 * k;
    }
    this.roll = wave * g.roll * more * k;
    this.yaw = Math.sin(p * TAU + 0.9) * g.yaw * k;
    this.swing = wave * k;
    if (g.round) this.pitch = Math.cos(p * TAU) * g.pitch * more * k;
    this.jaw = g.clap ? g.clap * Math.max(0, Math.sin(beat * TAU)) * more * k : 0;
    this.staff = g.staff ? Math.max(0, Math.sin(p * TAU)) * k : 0;
    // Standing: the weight wanders from side to side, the body looks about; never the same way twice.
    const t = this.time * g.rest.hz;
    this.roll += (drift(t * 1.7, this.seed + 5) - 0.5) * 2 * g.rest.shift * stand;
    this.pitch += (drift(t * 1.3, this.seed + 7) - 0.5) * g.rest.shift * stand;
    this.yaw += (drift(t, this.seed + 11) - 0.5) * 2 * g.rest.look * stand;
    if (g.wings) this.fly(dt, i, k);
  }

  private act(dt: number, a: ActInput): void {
    const p = this.poser!;
    p.step(dt, a);
    this.pitch += p.at[0];
    this.roll += p.at[1] + p.shake * 0.5;
    this.yaw += p.at[2] + p.shake;
    this.y += p.at[3];
  }

  /** `since` (s) after the blow along (`dx`, `dz`) that killed it, or (0, 0): the same whatever the frame rate. */
  die(since: number, dx: number, dz: number, yaw: number): void {
    const f = this.down;
    if (!f) return;
    const e = (this.end ??= this.letGo(f, dx, dz, yaw)), t = Math.min(1, since / f.time), u = Math.pow(t, f.hang), left = 1 - smooth(t * 1.6);
    const angle = e.tip * u;
    // Over to that side, turning on the way; what the last step had left of its own dies out.
    over.set(e.z * Math.sin(angle / 2), 0, -e.x * Math.sin(angle / 2), Math.cos(angle / 2));
    over.multiply(q.setFromEuler(euler.set(e.pitch * left, e.yaw + e.spin * u, e.roll * left)));
    euler.setFromQuaternion(over);
    this.pitch = euler.x;
    this.yaw = euler.y;
    this.roll = euler.z;
    // A wide base or a back on the floor: the middle is that much higher.
    this.y = e.y * left - (f.drop ?? 0) * u + (f.edge ?? 0) * Math.abs(Math.sin(angle)) + Math.max(0, -Math.cos(angle)) * this.rig.top * 0.9;
    this.squash = e.squash * left + (f.sag ?? 0) * smooth(t);
    this.flap = e.flap * left + 1.1 * Math.sin(t * Math.PI * 0.5) * (this.gait.wings ? 1 : 0);
    this.swing = e.swing * left;
    this.staff = this.jaw = 0;
    this.limp = smooth(t * 1.5);
  }

  private letGo(f: CreatureFall, dx: number, dz: number, yaw: number): NonNullable<typeof this.end> {
    const speed = Math.hypot(this.lastVx, this.lastVz), own = speed > STILL ? ((f.ahead ?? 0) * Math.min(1, speed / this.full)) / speed : 0;
    let wx = dx + this.lastVx * own, wz = dz + this.lastVz * own;
    // Struck from nowhere (poison, a pit): on its face.
    if (Math.hypot(wx, wz) < 0.05) { wx = Math.sin(yaw); wz = Math.cos(yaw); }
    // In the body's own space, and never quite the way it was pushed.
    const way = Math.atan2(wx, wz) - yaw + (dice(21, this.seed) - 0.5) * 0.7;
    return {
      pitch: this.pitch, roll: this.roll, yaw: this.yaw, y: this.y, squash: this.squash, flap: this.flap, swing: this.swing,
      x: Math.sin(way), z: Math.cos(way), tip: f.tip * (0.88 + 0.24 * dice(22, this.seed)), spin: (f.spin ?? 0) * (dice(23, this.seed) < 0.5 ? -1 : 1) * (0.7 + 0.6 * dice(24, this.seed)),
    };
  }

  /** A boss's body gives way (a death): nothing walks any more. */
  fall(dt: number, a: ActInput): void {
    if (!this.poser) return;
    const { at } = this.poser, lean = at[0], side = at[1], twist = at[2], y = at[3];
    this.poser.step(dt, a);
    this.pitch += at[0] - lean;
    this.roll += at[1] - side;
    this.yaw += at[2] - twist;
    this.y += at[3] - y;
  }

  private turnWheel(dt: number, a: ActInput | undefined): void {
    const w = this.gait.wheel!;
    this.spun += w.rate * (1 + (a?.state === 'windup' ? 3 * a.wind : 0)) * dt;
    const n = w.tick ? this.spun / w.tick : 0;
    // By ticks: it jumps to the next mark, and waits there.
    this.wheel = w.tick ? (Math.floor(n) + smooth((n - Math.floor(n)) * 3.5)) * w.tick : this.spun;
  }

  private fly(dt: number, i: MotionInput, k: number): void {
    const w = this.gait.wings!, tempo = 0.85 + 0.3 * drift(this.time * 0.9, this.seed + 3);
    this.beat += (w.hz[0] + (w.hz[1] - w.hz[0]) * Math.min(1, k)) * tempo * dt;
    this.folded += ((i.leap ? 1 : 0) - this.folded) * (1 - Math.exp(-dt * 14));
    // The way down is quicker than the way up, and it is what lifts the body.
    const a = this.beat * TAU, up = Math.sin(a + 0.45 * Math.sin(a));
    // Now and then the wings are held out, a little raised, and it sinks.
    const hold = w.glide ? smooth((w.glide + 0.12 - drift(this.time * 0.8, this.seed + 17)) / 0.24) : 0, beating = (1 - this.folded) * (1 - hold);
    this.flap = up * w.amp * beating + 0.95 * this.folded - 0.18 * hold * (1 - this.folded);
    this.y += -Math.sin(a - 0.7) * w.heave * beating - 0.06 * hold + (drift(this.time * 0.7, this.seed + 13) - 0.5) * 0.16;
    this.bank += (Math.max(-0.3, Math.min(0.3, -this.turning * w.bank)) - this.bank) * (1 - Math.exp(-dt * 7));
    this.roll += this.bank;
  }

  /** The loose part is struck: thrown forward (rad/s) and to a side. */
  knock(ahead: number, side: number): void { this.loose.push(ahead, side); }

  private swingLoose(dt: number, i: MotionInput): void {
    const l = this.gait.loose!, c = Math.cos(i.yaw), s = Math.sin(i.yaw), dx = (i.vx - this.lastVx) / dt, dz = (i.vz - this.lastVz) / dt;
    // What the body's push looks like from inside it; the part is thrown the other way.
    const ahead = Math.max(-40, Math.min(40, dx * s + dz * c)), side = Math.max(-40, Math.min(40, dx * c - dz * s));
    this.loose.step(dt, this.pitch * -0.8 - (ahead * l.give) / l.stiff, this.roll * -0.8 + (side * l.give) / l.stiff, l.stiff, l.damping * (this.steady ? 7 : 1), l.max);
  }

  /** Rises and sinks by the clock (nothing holds it), and tips the way it goes. */
  private floatOn(dt: number, i: MotionInput): void {
    const f = this.gait.float!, c = Math.cos(i.yaw), s = Math.sin(i.yaw), t = this.time * f.hz;
    this.tilt.step(dt, ((i.vx * s + i.vz * c) / this.full) * f.tilt, (-(i.vx * c - i.vz * s) / this.full) * f.tilt, 60, 9, 0.24);
    this.y += (Math.sin(t * TAU) * 0.6 + (drift(t * 1.6, this.seed + 19) - 0.5) * 0.8) * f.heave;
    this.pitch += this.tilt.x;
    this.roll += this.tilt.z;
  }

  /** The hem in the body's own space: behind while it goes, past its place and back when it stops. */
  private dragHem(dt: number, i: MotionInput): void {
    const h = this.gait.hem!, c = Math.cos(i.yaw), s = Math.sin(i.yaw), sway = Math.sin(this.phase * TAU - 1.2) * h.sway * this.going;
    this.trail.step(dt, -(i.vx * c - i.vz * s) * h.give + sway - this.turning * h.sway * 0.25, -(i.vx * s + i.vz * c) * h.give, 90, 11, 0.3);
    this.hem!.position.set(this.trail.x, 0, this.trail.z);
  }

  private waveSpine(): void {
    const w = this.gait.spine!;
    for (let n = 0; n < this.spine.length; n++) {
      const a = (this.phase - n * w.lag) * TAU, b = this.spine[n].position;
      b.x = Math.sin(a) * w.side * this.going;
      b.y = Math.sin(a + 0.8) * w.up * this.going;
    }
  }

  /** After the view has posed the body: feet back on the floor, loose parts on top of what the view gave them. */
  pose(): void {
    const { gait, rig, walker } = this;
    if (gait.loose) {
      const part = rig.parts[gait.loose.part];
      part.rotation.x += this.loose.x;
      part.rotation.z += this.loose.z;
    }
    if (gait.hem?.level) {
      // What the body does above it is undone for the cloth on the floor, but for a share of the twist.
      const turn = rig.body.rotation.y * HEM_TURN;
      this.hem!.quaternion.copy(rig.body.quaternion).invert();
      this.hem!.position.applyQuaternion(this.hem!.quaternion);
      this.hem!.quaternion.multiply(q.set(0, Math.sin(turn / 2), 0, Math.cos(turn / 2)));
    }
    if (!walker) return;
    rig.body.updateWorldMatrix(true, false);
    inv.copy(rig.body.matrixWorld).invert();
    for (let n = 0; n < this.bones.length; n++) {
      const f = walker.feet[n], path = gait.legs!.paths[n].path;
      if (gait.hem?.level) this.bones[n].quaternion.copy(this.hem!.quaternion);
      this.bones[n].position.copy(v.set(f.x, f.y + path[path.length - 1][1] * this.scale, f.z).applyMatrix4(inv));
      // Dead: the leg goes with the body, half drawn in.
      if (this.limp > 0) this.bones[n].position.lerp(v.fromArray(path[path.length - 1]).lerp(hip.fromArray(path[0]), CURL), this.limp);
    }
  }
}
