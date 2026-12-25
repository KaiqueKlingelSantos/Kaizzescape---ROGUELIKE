import type { HoverSpec, Kick } from '../data/gait';
import { approach, clamp, goesBack, hipTurn, SLICE, smooth, SPEED_RATE, TELEPORT, wrapAngle, type Pelvis } from './gait';

/**
 * The rules of a body that hangs in the air and never steps (docs/character-movement/HERO_GAITS.md): the legs are a
 * pendulum that trails the way it goes, swings past when it stops, and is never still. Plain numbers, no three.js and
 * no allocation per frame. Space as in `gait.ts`.
 */
/** Length of the run clip's ripple, seconds: a hovering body has no steps to give it its time. */
const RIPPLE = 0.6;
/** Farthest a shin swings from its thigh (radians): a knee has one way to bend. */
const KNEE = 0.3;

/** A leg part's swing from straight down, as a world vector: the way the foot goes, long as the angle. */
interface Swing { x: number; z: number; vx: number; vz: number }
const newSwing = (): Swing => ({ x: 0, z: 0, vx: 0, vz: 0 });

export class Floater {
  readonly pelvis: Pelvis = { x: 0, y: 0, z: 0, yaw: 0, roll: 0 };
  readonly thigh: Swing = newSwing();
  readonly shin: Swing = newSwing();
  /** Share of the run's pose: whole only when the hips face the way she goes. */
  run = 0;
  phase = 0;
  ahead = 0;
  look = 0;
  moving = false;
  speed = 0;
  private vx = 0;
  private vz = 0;
  private x = 0;
  private z = 0;
  private yaw = 0;
  private backwards = false;
  private still = 0;
  private time: number;
  private sx = 0;
  private sz = 0;
  private svx = 0;
  private svz = 0;
  private dip = 0;
  private dipV = 0;
  private twist = 0;
  private twistV = 0;

  constructor(private readonly spec: HoverSpec, seed = 1) {
    this.time = (seed * 7.31) % 60;
  }

  /** The twist a blow gives the hips, on top of their turn. */
  get blowTwist(): number {
    return this.twist;
  }

  place(x: number, z: number, yaw: number): void {
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.vx = this.vz = this.speed = 0;
    this.moving = this.backwards = false;
  }

  kick(k: Kick): void {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    this.svx += s * k.forward;
    this.svz += c * k.forward;
    this.dipV -= k.down;
    this.twistV += k.twist;
    // The legs hang from the hips: what throws these leaves those behind.
    this.thigh.vx -= s * k.forward * 1.5;
    this.thigh.vz -= c * k.forward * 1.5;
  }

  update(dt: number, x: number, z: number, yaw: number): void {
    if (dt <= 0) return;
    const dx = x - this.x, dz = z - this.z;
    if (Math.hypot(dx, dz) > TELEPORT) {
      this.place(x, z, yaw);
      return;
    }
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.time += dt;
    this.phase = (this.phase + dt / RIPPLE) % 1;
    const k = approach(SPEED_RATE, dt), pvx = this.vx, pvz = this.vz, H = this.spec.hips;
    this.vx += (dx / dt - this.vx) * k;
    this.vz += (dz / dt - this.vz) * k;
    this.speed = Math.hypot(this.vx, this.vz);
    this.moving = this.speed > 0.4;
    this.still = this.moving ? 0 : this.still + dt;
    const way = this.moving ? wrapAngle(Math.atan2(this.vx, this.vz) - yaw) : 0;
    this.backwards = this.moving && goesBack(this.backwards, Math.abs(way));
    const turn = this.moving ? hipTurn(way, this.backwards, H.turn) * smooth(0, 1.6, this.speed) : 0;
    this.pelvis.yaw += (turn - this.pelvis.yaw) * approach(H.rate, dt);
    const ahead = this.moving ? Math.cos(way - this.pelvis.yaw) : 0;
    this.ahead += (ahead - this.ahead) * approach(H.rate, dt);
    const run = smooth(this.spec.run[0], this.spec.run[1], this.speed) * Math.max(0, this.ahead);
    // Nothing holds her: she takes the pose fast and lets go of it slowly.
    this.run += (run - this.run) * approach(run > this.run ? this.spec.ease.in : this.spec.ease.out, dt);
    this.swing(dt, this.vx - pvx, this.vz - pvz);
    this.carry();
  }

  private swing(dt: number, ax: number, az: number): void {
    const { weight: W, swing: L, trail, max } = this.spec, n = Math.ceil(dt / SLICE), h = dt / n;
    const stiff = W.rate * W.rate, drag = 2 * W.damping * W.rate;
    // What the run's pose does not show yet of the way she goes.
    const bare = trail * (1 - this.run), wx = clamp(-this.vx * bare, -max, max), wz = clamp(-this.vz * bare, -max, max);
    for (let i = 0; i < n; i++) {
      this.svx += -(ax / n) * W.share + (-stiff * this.sx - drag * this.svx) * h;
      this.svz += -(az / n) * W.share + (-stiff * this.sz - drag * this.svz) * h;
      this.dipV += (-stiff * 1.6 * this.dip - drag * 1.6 * this.dipV) * h;
      this.twistV += (-stiff * 1.6 * this.twist - drag * 1.6 * this.twistV) * h;
      this.sx += this.svx * h;
      this.sz += this.svz * h;
      this.dip += this.dipV * h;
      this.twist += this.twistV * h;
      hang(this.thigh, L.thigh, L.damping, wx, wz, -(ax / n) * L.share, -(az / n) * L.share, h);
      hang(this.shin, L.shin, L.damping, this.thigh.x, this.thigh.z, 0, 0, h);
    }
    limit(this.thigh, 0, 0, max);
    limit(this.shin, this.thigh.x, this.thigh.z, KNEE);
    const m = Math.hypot(this.sx, this.sz);
    if (m > W.max) {
      this.sx *= W.max / m;
      this.sz *= W.max / m;
    }
  }

  private carry(): void {
    const { float: F, look } = this.spec, P = this.pelvis, t = this.time, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    // Periods that never meet again: she drifts, she does not bounce.
    const side = (Math.sin(t * 0.73) + 0.6 * Math.sin(t * 1.171 + 2)) * 0.62 * F.side;
    P.x = this.sx + c * side;
    P.z = this.sz - s * side;
    P.y = this.dip + (Math.sin(t * 1.27) + 0.5 * Math.sin(t * 1.93 + 1)) * 0.66 * F.rise;
    P.roll = -side * 1.4;
    const n = Math.sin(t * 0.53) + Math.sin(t * 0.871 + 1.3) + Math.sin(t * 1.31 + 4);
    this.look = Math.sign(n) * smooth(1.25, 2, Math.abs(n)) * look * smooth(1.2, 2, this.still);
  }
}

function hang(s: Swing, rate: number, damping: number, wx: number, wz: number, ix: number, iz: number, h: number): void {
  const stiff = rate * rate, drag = 2 * damping * rate;
  s.vx += ix + (stiff * (wx - s.x) - drag * s.vx) * h;
  s.vz += iz + (stiff * (wz - s.z) - drag * s.vz) * h;
  s.x += s.vx * h;
  s.z += s.vz * h;
}

/** Keeps a swing within `max` of a point. */
function limit(s: Swing, x: number, z: number, max: number): void {
  const m = Math.hypot(s.x - x, s.z - z);
  if (m <= max) return;
  s.x = x + ((s.x - x) * max) / m;
  s.z = z + ((s.z - z) * max) / m;
}
