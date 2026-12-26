import * as THREE from 'three';
import type { CreatureGait } from '../data/creatureGait';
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
}

const TAU = Math.PI * 2;
/** Below this the body counts as standing (m/s). */
const STILL = 0.25;
/** Longest step of the loose parts' spring (s): the same swing at any frame rate. */
const SPRING_STEP = 1 / 120;
const inv = new THREE.Matrix4();
const v = new THREE.Vector3();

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
  readonly bones: THREE.Bone[];
  private time: number;
  private going = 0;
  private beat = 0;
  private lastYaw = NaN;
  private turning = 0;
  private bank = 0;
  private lastVx = 0;
  private lastVz = 0;
  private looseX = 0;
  private looseZ = 0;
  private looseVx = 0;
  private looseVz = 0;
  private folded = 0;
  private scale = 1;

  constructor(readonly gait: CreatureGait, private readonly rig: ModelRig, private readonly full: number, private readonly seed: number) {
    this.phase = dice(1, seed);
    this.time = dice(2, seed) * 60;
    this.beat = dice(3, seed);
    this.walker = gait.legs ? new Walker(gait.legs) : null;
    this.bones = gait.legs ? legSkin(rig, gait.legs.paths, `${rig.top} ${gait.legs.paths.length}`) : [];
  }

  update(dt: number, i: MotionInput): void {
    this.scale = i.scale;
    if (i.frozen || dt <= 0) return;
    const g = this.gait, speed = Math.hypot(i.vx, i.vz), still = speed < STILL;
    this.time += dt;
    this.walker?.place(i.x, i.z, i.yaw, i.scale);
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
    if (g.loose) this.swingLoose(dt, i);
    this.lastVx = i.vx;
    this.lastVz = i.vz;
  }

  private body(dt: number, i: MotionInput): void {
    const g = this.gait, k = this.going, p = this.phase, stand = Math.max(0, 1 - k * 1.6);
    // No two steps alike: each beat is a little more or a little less.
    const more = 0.72 + 0.56 * drift(p * g.beats, this.seed), wave = Math.sin(p * TAU), beat = p * g.beats - Math.floor(p * g.beats);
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
    this.staff = g.staff ? Math.max(0, Math.sin(p * TAU)) * k : 0;
    // Standing: the weight wanders from side to side, the body looks about; never the same way twice.
    const t = this.time * g.rest.hz;
    this.roll += (drift(t * 1.7, this.seed + 5) - 0.5) * 2 * g.rest.shift * stand;
    this.pitch += (drift(t * 1.3, this.seed + 7) - 0.5) * g.rest.shift * stand;
    this.yaw += (drift(t, this.seed + 11) - 0.5) * 2 * g.rest.look * stand;
    if (g.wings) this.fly(dt, i, k);
  }

  private fly(dt: number, i: MotionInput, k: number): void {
    const w = this.gait.wings!, tempo = 0.85 + 0.3 * drift(this.time * 0.9, this.seed + 3);
    this.beat += (w.hz[0] + (w.hz[1] - w.hz[0]) * Math.min(1, k)) * tempo * dt;
    this.folded += ((i.leap ? 1 : 0) - this.folded) * (1 - Math.exp(-dt * 14));
    // The way down is quicker than the way up, and it is what lifts the body.
    const a = this.beat * TAU, up = Math.sin(a + 0.45 * Math.sin(a));
    this.flap = up * w.amp * (1 - this.folded) + 0.95 * this.folded;
    this.y += -Math.sin(a - 0.7) * w.heave * (1 - this.folded) + (drift(this.time * 0.7, this.seed + 13) - 0.5) * 0.16;
    this.bank += (Math.max(-0.3, Math.min(0.3, -this.turning * w.bank)) - this.bank) * (1 - Math.exp(-dt * 7));
    this.roll += this.bank;
  }

  private swingLoose(dt: number, i: MotionInput): void {
    const l = this.gait.loose!, c = Math.cos(i.yaw), s = Math.sin(i.yaw), dx = (i.vx - this.lastVx) / dt, dz = (i.vz - this.lastVz) / dt;
    // What the body's push looks like from inside it; the part is thrown the other way.
    const ahead = Math.max(-40, Math.min(40, dx * s + dz * c)), side = Math.max(-40, Math.min(40, dx * c - dz * s));
    for (let left = dt; left > 1e-6; left -= SPRING_STEP) {
      const h = Math.min(left, SPRING_STEP);
      this.looseVx += (-ahead * l.give - (this.looseX - this.pitch * -0.8) * l.stiff - this.looseVx * l.damping) * h;
      this.looseVz += (side * l.give - (this.looseZ - this.roll * -0.8) * l.stiff - this.looseVz * l.damping) * h;
      this.looseX = Math.max(-l.max, Math.min(l.max, this.looseX + this.looseVx * h));
      this.looseZ = Math.max(-l.max, Math.min(l.max, this.looseZ + this.looseVz * h));
    }
  }

  /** After the view has posed the body: feet back on the floor, loose parts on top of what the view gave them. */
  pose(): void {
    const { gait, rig, walker } = this;
    if (gait.loose) {
      const part = rig.parts[gait.loose.part];
      part.rotation.x += this.looseX;
      part.rotation.z += this.looseZ;
    }
    if (!walker) return;
    rig.body.updateWorldMatrix(true, false);
    inv.copy(rig.body.matrixWorld).invert();
    for (let n = 0; n < this.bones.length; n++) {
      const f = walker.feet[n], path = gait.legs!.paths[n].path;
      this.bones[n].position.copy(v.set(f.x, f.y + path[path.length - 1][1] * this.scale, f.z).applyMatrix4(inv));
    }
  }
}
