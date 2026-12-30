import type { GaitSpec, Kick } from '../data/gait';
import type { Stance } from '../data/swingPoses';

/**
 * The rules of a biped's feet (docs/character-movement/PROTOTYPE_SPEC.md): a foot that carries weight stays where it
 * stepped, and the next step goes where the body is heading, so no direction makes it slide. Plain numbers, no
 * three.js and no allocation per frame; `render/heroLegs.ts` puts the result on a skeleton.
 *
 * Space: world x/z in meters, yaw like three.js `rotation.y` with the model facing +z.
 */
export interface Stride { length: number; duty: number; lift: number }

const TAU = Math.PI * 2;
/** Seconds of the longest slice the springs advance at once: they feel the same at any frame rate. */
export const SLICE = 1 / 120;
/** A body that moves farther than this in one frame was moved, it did not walk (m). */
export const TELEPORT = 1.6;
/** The measured speed follows the real one this fast (1/s): it hides frames without a simulation step. */
export const SPEED_RATE = 30;

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrapAngle = (a: number): number => { const t = (a + Math.PI) % TAU; return (t < 0 ? t + TAU : t) - Math.PI; };
/** Share of the way covered in `dt` by something that follows at `rate` per second, the same at any frame rate. */
export const approach = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);
/** The same for a rate tuned as a share per frame at 60 a second (`rate / 60`): that very share at 60, and in step with it at any other. */
export const follow60 = (rate: number, dt: number): number => 1 - Math.pow(Math.max(0, 1 - rate / 60), dt * 60);

/** Whether a body goes backwards, from the angle between its aim and its way; between the two limits it stays as it was. */
export const goesBack = (was: boolean, side: number): boolean => (was ? side > 1.45 : side > 1.9);
/** The hips' turn from the aim toward the way (or toward its opposite, going backwards), as far as they give. */
export const hipTurn = (way: number, back: boolean, most: number): number => clamp(back ? wrapAngle(way - Math.PI) : way, -most, most);
/** Length, ground share and lift of a cycle at a speed. */
export function strideAt(spec: GaitSpec, speed: number, out: Stride): Stride {
  const t = spec.strides;
  let i = 0;
  while (i < t.length - 2 && speed > t[i + 1][0]) i++;
  const a = t[i], b = t[i + 1], k = clamp((speed - a[0]) / (b[0] - a[0]), 0, 1);
  out.length = lerp(a[1], b[1], k);
  out.duty = lerp(a[2], b[2], k);
  out.lift = lerp(a[3], b[3], k);
  return out;
}

export interface Foot {
  /** The ball of the foot: where it is, and how high above its height on the floor. */
  x: number;
  z: number;
  y: number;
  yaw: number;
  /** Angle to the floor, toes up > 0. */
  pitch: number;
  planted: boolean;
}

interface Step extends Foot {
  /** Where and how it left the floor. */
  fromX: number;
  fromZ: number;
  fromY: number;
  fromYaw: number;
  fromPitch: number;
  /** Place in the cycle when it left the floor. */
  from: number;
  /** Progress through the air, 0 to 1. */
  p: number;
}

/** A set body gives this much of what it otherwise would to a change of speed, and steps this much faster. */
const BRACED = 0.35, READY = 0.6;

export interface RestFoot { readonly x: number; readonly z: number; readonly yaw: number }

export interface Pelvis {
  /** World offset from where the clip has it. */
  x: number;
  y: number;
  z: number;
  /** Turn from the way the hero faces. */
  yaw: number;
  /** Tilt toward the hero's left (> 0: the left side is lower). */
  roll: number;
}

const newStep = (): Step => ({ x: 0, z: 0, y: 0, yaw: 0, pitch: 0, planted: true, fromX: 0, fromZ: 0, fromY: 0, fromYaw: 0, fromPitch: 0, from: 0, p: 0 });

export class Stepper {
  /** Left, right. */
  readonly feet: readonly [Step, Step] = [newStep(), newStep()];
  readonly pelvis: Pelvis = { x: 0, y: 0, z: 0, yaw: 0, roll: 0 };
  /** Place in the cycle: the left foot lands at 0, the right one at 0.5. */
  phase = 0;
  /** Set while the hero fights with a weapon; how much lower it takes the hips now. */
  guard: Stance | null = null;
  private sink = 0;
  /** Feet put down so far. */
  steps = 0;
  /** 0 walking or standing … 1 running (the share of the run's arms and torso). */
  run = 0;
  /** Cosine of the angle between the hips and the way the hero goes: 1 forward, -1 backwards; 0 at rest. */
  ahead = 0;
  /** Where the head looks, from straight ahead. */
  look = 0;
  moving = false;
  speed = 0;
  private vx = 0;
  private vz = 0;
  private x = 0;
  private z = 0;
  private yaw = 0;
  private backwards = false;
  /** The feet are on their way to their places after a stop or a turn. */
  private settling = false;
  private still = 0;
  private time: number;
  private readonly stride: Stride = { length: 1, duty: 0.6, lift: 0 };
  // The weight's spring (world), the hips' own dip and twist.
  private sx = 0;
  private sz = 0;
  private svx = 0;
  private svz = 0;
  private dip = 0;
  private dipV = 0;
  private twist = 0;
  private twistV = 0;

  constructor(private readonly spec: GaitSpec, private readonly rest: readonly [RestFoot, RestFoot], seed = 1) {
    this.time = (seed * 7.31) % 60;
  }

  /** Puts the body somewhere at rest, both feet in their places. */
  place(x: number, z: number, yaw: number): void {
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.vx = this.vz = this.speed = 0;
    this.moving = this.settling = this.backwards = false;
    this.sx = this.sz = this.svx = this.svz = 0;
    this.pelvis.yaw = 0;
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i];
      this.restSpot(i, 1, yaw);
      f.x = this.spotX;
      f.z = this.spotZ;
      f.y = f.pitch = 0;
      f.yaw = yaw + this.rest[i].yaw;
      f.planted = true;
    }
  }

  /** A clip had the body (a dash, a death): the feet take over from where it left them. */
  release(i: 0 | 1, x: number, z: number, yaw: number): void {
    const f = this.feet[i];
    f.x = x;
    f.z = z;
    f.yaw = yaw;
    f.y = f.pitch = 0;
    f.planted = true;
    this.moving = false;
    this.settling = true;
  }

  /** The hero's own blow, or one taken, goes through the hips. */
  kick(k: Kick): void {
    this.svx += Math.sin(this.yaw) * k.forward;
    this.svz += Math.cos(this.yaw) * k.forward;
    this.dipV -= k.down;
    this.twistV += k.twist;
  }

  /** How far the body's lean carries the hips from over the hero's place (world, m): the feet step under the hips. */
  leadX = 0;
  leadZ = 0;
  private spotX = 0;
  private spotZ = 0;
  /** A foot's place under a body that faces `yaw`, its width scaled. */
  private restSpot(i: number, width: number, yaw: number, set: Stance | null = null): void {
    const r = this.rest[i], c = Math.cos(yaw), s = Math.sin(yaw), rx = r.x * width * (set ? set.wide : 1), rz = r.z * width + (set ? (i === set.lead ? set.long : -0.75 * set.long) : 0);
    this.spotX = this.x + rx * c + rz * s;
    this.spotZ = this.z - rx * s + rz * c;
  }

  update(dt: number, x: number, z: number, yaw: number): void {
    if (dt <= 0) return;
    const dx = x - this.x, dz = z - this.z, far = Math.hypot(dx, dz);
    if (far > TELEPORT) {
      this.place(x, z, yaw);
      return;
    }
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.time += dt;
    const k = approach(SPEED_RATE, dt), pvx = this.vx, pvz = this.vz;
    this.vx += (dx / dt - this.vx) * k;
    this.vz += (dz / dt - this.vz) * k;
    this.speed = Math.hypot(this.vx, this.vz);
    const give = this.guard ? BRACED : 1;
    this.swing(dt, (this.vx - pvx) * give, (this.vz - pvz) * give);
    this.sink += ((this.guard && !this.moving ? this.guard.sink : 0) - this.sink) * approach(16, dt);
    const was = this.moving;
    this.moving = was ? this.speed > this.spec.stop : this.speed > this.spec.start;
    this.still = this.moving ? 0 : this.still + dt;
    this.run = smooth(this.spec.run[0], this.spec.run[1], this.speed);
    this.turnHips(dt);
    strideAt(this.spec, this.speed, this.stride);
    if (this.backwards) this.stride.length *= this.spec.backStride;
    if (this.moving) {
      if (!was) this.begin();
      this.phase = (this.phase + far / this.stride.length) % 1;
      for (let i = 0; i < 2; i++) this.travel(i);
    } else {
      if (was) this.settling = true;
      for (let i = 0; i < 2; i++) this.settle(i, dt);
      if (this.settling && this.feet[0].planted && this.feet[1].planted && !this.wants(0) && !this.wants(1)) this.settling = false;
    }
    this.carry();
  }

  /** The first step belongs to the foot left farthest behind. */
  private begin(): void {
    const ux = this.vx / this.speed, uz = this.vz / this.speed;
    const lead = (f: Foot): number => (f.x - this.x) * ux + (f.z - this.z) * uz;
    const first = !this.feet[0].planted ? 0 : !this.feet[1].planted ? 1 : lead(this.feet[0]) <= lead(this.feet[1]) ? 0 : 1;
    this.phase = (this.stride.duty + (first ? 0.5 : 0)) % 1;
    for (const f of this.feet) if (!f.planted) { f.from = this.stride.duty; this.lift(f, f.from); }
  }

  private lift(f: Step, from: number): void {
    f.planted = false;
    f.from = from;
    f.p = 0;
    f.fromX = f.x;
    f.fromZ = f.z;
    f.fromY = f.y;
    f.fromYaw = f.yaw;
    f.fromPitch = f.pitch;
  }

  /** One foot of a body on the move. */
  private travel(i: number): void {
    const f = this.feet[i], S = this.spec, { length, duty, lift } = this.stride;
    const u = (this.phase + (i ? 0.5 : 0)) % 1;
    const ux = this.vx / this.speed, uz = this.vz / this.speed;
    const facing = this.yaw + this.pelvis.yaw;
    this.restSpot(i, lerp(1, S.narrow, smooth(0.5, 5, this.speed)), facing);
    const ahead = Math.cos(f.yaw - Math.atan2(ux, uz));
    // A forward run falls a little ahead of its feet; no other way does.
    const under = 1 - 0.5 * Math.max(0, ahead);
    this.spotX += this.leadX * under;
    this.spotZ += this.leadZ * under;
    // The heel meets the floor first going forward, the ball going backwards.
    const land = ahead > 0 ? S.foot.land * ahead : S.foot.push * 0.5 * -ahead;
    const push = ahead > 0 ? S.foot.push * ahead : S.foot.push * 0.15 * -ahead;
    if (f.planted) {
      const off = Math.hypot(f.x - this.spotX, f.z - this.spotZ);
      const behind = (f.x - this.spotX) * ux + (f.z - this.spotZ) * uz < 0;
      if ((u >= duty && u < 0.98) || (off > S.reach && behind)) this.lift(f, Math.min(u, 0.9));
      else {
        const s = u / duty;
        f.pitch = land * (1 - smooth(0, 0.22, s)) + push * smooth(0.45, 1, s);
        f.y = this.ballRise(f.pitch);
        return;
      }
    }
    const p = u < f.from ? 1 : Math.max(f.p, (u - f.from) / (1 - f.from));
    f.p = p;
    // Where the body will be when the foot lands, and half of the ground share ahead of it.
    const reach = Math.min((duty * length) / 2, S.reach * 0.8) + (1 - p) * (1 - f.from) * length;
    const tx = this.spotX + ux * reach, tz = this.spotZ + uz * reach;
    const e = p * p * (3 - 2 * p);
    f.x = lerp(f.fromX, tx, e);
    f.z = lerp(f.fromZ, tz, e);
    f.yaw = f.fromYaw + wrapAngle(facing + this.rest[i].yaw * (1 - this.run) - f.fromYaw) * smooth(0, 0.7, p);
    const fold = lerp(S.foot.push * 0.6, S.foot.fold, this.run) * Math.max(0.25, ahead);
    const air = Math.sin(Math.PI * Math.pow(p, 0.8));
    f.pitch = lerp(f.fromPitch, land, smooth(0.35, 0.95, p)) + (fold - f.fromPitch) * air * (1 - p);
    f.y = lerp(f.fromY, this.ballRise(land), p) + lift * air;
    if (p >= 1) this.land(f);
  }

  private land(f: Step): void {
    f.planted = true;
    this.steps++;
  }

  /** On its heel, the ball of the foot is off the floor by the foot's length times the sine of its angle. */
  private ballRise(pitch: number): number {
    return pitch > 0 ? 0.19 * Math.sin(pitch) : 0;
  }

  /** Whether a standing foot is out of its place: near enough is stricter once the feet are on their way. */
  private wants(i: number): boolean {
    const f = this.feet[i], S = this.spec.settle;
    this.restSpot(i, 1, this.yaw, this.guard);
    const twist = Math.abs(wrapAngle(this.yaw + this.rest[i].yaw - f.yaw));
    const off = Math.hypot(f.x - this.spotX, f.z - this.spotZ);
    return this.settling ? off > S.near || twist > 0.12 : twist > S.twist || off > 0.16;
  }

  /** One foot of a body that stands: it finishes its step, then goes to its place if it is out of it. */
  private settle(i: number, dt: number): void {
    const f = this.feet[i], other = this.feet[1 - i], S = this.spec.settle;
    if (f.planted) {
      f.pitch *= 1 - approach(24, dt);
      f.y = this.ballRise(f.pitch);
      if (!other.planted || !this.wants(i)) return;
      this.settling = true;
      // The foot that is farther out goes first.
      const mine = Math.hypot(f.x - this.spotX, f.z - this.spotZ);
      if (this.wants(1 - i) && Math.hypot(other.x - this.spotX, other.z - this.spotZ) > mine + 0.02) return;
      this.lift(f, 0);
    }
    f.p = Math.min(1, f.p + dt / (S.time * (this.guard ? READY : 1)));
    this.restSpot(i, 1, this.yaw, this.guard);
    // The rest of the way is covered by the same moment of landing, wherever the foot was.
    const e = f.p * f.p * (3 - 2 * f.p);
    f.x = lerp(f.fromX, this.spotX, e);
    f.z = lerp(f.fromZ, this.spotZ, e);
    f.yaw = f.fromYaw + wrapAngle(this.yaw + this.rest[i].yaw - f.fromYaw) * e;
    const air = Math.sin(Math.PI * f.p);
    f.y = f.fromY * (1 - e) + S.lift * air;
    f.pitch = f.fromPitch * (1 - e) - 0.25 * air * (1 - f.p);
    if (f.p >= 1) {
      f.y = f.pitch = 0;
      this.land(f);
    }
  }

  /** The hips look for a middle between the aim and the way the hero goes; standing, between the aim and the feet. */
  private turnHips(dt: number): void {
    const H = this.spec.hips;
    let want: number;
    if (this.moving) {
      const way = wrapAngle(Math.atan2(this.vx, this.vz) - this.yaw);
      this.backwards = goesBack(this.backwards, Math.abs(way));
      // Past the point where the hips give out they turn less, so that crossing to a backwards walk is no jump.
      want = hipTurn(way, this.backwards, H.turn) * smooth(0, 1.6, this.speed);
    } else {
      this.backwards = false;
      const a = wrapAngle(this.feet[0].yaw - this.rest[0].yaw - this.yaw), b = wrapAngle(this.feet[1].yaw - this.rest[1].yaw - this.yaw);
      want = clamp((a + b) * 0.35, -H.turn, H.turn);
    }
    this.pelvis.yaw += (want - this.pelvis.yaw) * approach(H.rate, dt);
    const facing = this.yaw + this.pelvis.yaw;
    const ahead = this.moving ? (Math.sin(facing) * this.vx + Math.cos(facing) * this.vz) / this.speed : 0;
    this.ahead += (ahead - this.ahead) * approach(H.rate, dt);
  }

  /** Springs: what a change of speed (`ax`, `az`, m/s) and the hero's blows leave in the body. */
  private swing(dt: number, ax: number, az: number): void {
    const W = this.spec.weight, n = Math.ceil(dt / SLICE), h = dt / n, stiff = W.rate * W.rate, drag = 2 * W.damping * W.rate;
    for (let i = 0; i < n; i++) {
      this.svx += (-(ax / n) * W.share) + (-stiff * this.sx - drag * this.svx) * h;
      this.svz += (-(az / n) * W.share) + (-stiff * this.sz - drag * this.svz) * h;
      this.dipV += (-stiff * 1.6 * this.dip - drag * 1.6 * this.dipV) * h;
      this.twistV += (-stiff * 1.6 * this.twist - drag * 1.6 * this.twistV) * h;
      this.sx += this.svx * h;
      this.sz += this.svz * h;
      this.dip += this.dipV * h;
      this.twist += this.twistV * h;
    }
    const m = Math.hypot(this.sx, this.sz);
    if (m > W.max) {
      this.sx *= W.max / m;
      this.sz *= W.max / m;
    }
  }

  /** Where all of it leaves the hips and the head this frame. */
  private carry(): void {
    const S = this.spec, H = S.hips, P = this.pelvis, t = this.time;
    const walking = this.moving ? smooth(0.3, 1.2, this.speed) * (1 - this.run * 0.75) : 0;
    // Over the standing leg: highest and most to its side in the middle of its time on the floor.
    const mid = this.phase - this.stride.duty / 2;
    const over = Math.cos(TAU * mid) * walking;
    const bob = Math.cos(2 * TAU * mid) * H.bob * walking;
    // At rest the weight sits on one leg and moves to the other when it likes: three periods that never meet again.
    const calm = smooth(0.15, 0.9, this.still);
    const mood = Math.tanh(1.8 * (Math.sin(t * 0.61) + 0.7 * Math.sin(t * 0.937 + 1.3) + 0.5 * Math.sin(t * 1.618 + 4)));
    const lateral = over * H.side + mood * S.idle.shift * calm;
    const facing = this.yaw + P.yaw;
    P.x = this.sx + Math.cos(facing) * lateral;
    P.z = this.sz - Math.sin(facing) * lateral;
    P.y = bob + this.dip - this.sink + H.rise * this.run - Math.abs(mood) * 0.006 * calm;
    P.roll = -(over * H.roll + mood * H.roll * 0.9 * calm);
    // Now and then a look to one side.
    const n = Math.sin(t * 0.53) + Math.sin(t * 0.871 + 1.3) + Math.sin(t * 1.31 + 4);
    this.look = Math.sign(n) * smooth(1.25, 2, Math.abs(n)) * S.idle.look * smooth(1.2, 2, this.still);
  }

  /** The twist a blow gives the hips, on top of their turn. */
  get blowTwist(): number {
    return this.twist;
  }
}
