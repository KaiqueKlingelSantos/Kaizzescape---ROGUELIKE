import type { LegsSpec } from '../data/creatureGait';

/**
 * Feet for a creature with any number of legs (docs/character-movement/CREATURE_GAITS.md): plain numbers, no scene. A
 * foot that is down stays where it is in the world; in its turn it goes to where the body will be.
 */
export interface Foot { x: number; y: number; z: number; air: boolean; fromX: number; fromZ: number; /** How much of its turn was gone when it left the floor. */ late: number }

const TAU = Math.PI * 2;
const ease = (u: number): number => u * u * (3 - 2 * u);

export class Walker {
  readonly feet: Foot[];
  private readonly restX: Float64Array;
  private readonly restZ: Float64Array;
  private fresh = true;
  /** Where the body was last. */
  private bodyX = 0;
  private bodyZ = 0;
  /** Mean way from the body's middle to a foot: what a turn asks of them. */
  readonly span: number;

  constructor(private readonly spec: LegsSpec) {
    const n = spec.paths.length;
    this.feet = Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, air: false, fromX: 0, fromZ: 0, late: 0 }));
    this.restX = new Float64Array(n);
    this.restZ = new Float64Array(n);
    this.span = spec.paths.reduce((sum, p) => sum + Math.hypot(p.path[p.path.length - 1][0], p.path[p.path.length - 1][2]), 0) / n;
  }

  /** Where each foot would stand under a body at (`x`, `z`) turned by `yaw`; `going` 0 standing, 1 at speed. */
  place(x: number, z: number, yaw: number, scale: number, going = 0): void {
    const c = Math.cos(yaw) * scale, s = Math.sin(yaw) * scale;
    for (let i = 0; i < this.feet.length; i++) {
      const foot = this.spec.paths[i].path[this.spec.paths[i].path.length - 1], fz = foot[2] + (this.spec.paths[i].ahead ?? 0) * Math.min(1, going);
      this.restX[i] = x + foot[0] * c + fz * s;
      this.restZ[i] = z - foot[0] * s + fz * c;
      const f = this.feet[i];
      // Just born, or carried off (a teleport): all feet under the body.
      if (this.fresh || Math.hypot(f.x - this.restX[i], f.z - this.restZ[i]) > 3) { f.x = f.fromX = this.restX[i]; f.z = f.fromZ = this.restZ[i]; f.y = 0; f.air = false; }
    }
    this.fresh = false;
    this.bodyX = x;
    this.bodyZ = z;
  }

  /** The feet go with the body as they are (it is a block of ice, and something pushed it). */
  carry(x: number, z: number): void {
    if (this.fresh) return;
    const dx = x - this.bodyX, dz = z - this.bodyZ;
    for (const f of this.feet) { f.x += dx; f.z += dz; f.fromX += dx; f.fromZ += dz; }
    this.bodyX = x;
    this.bodyZ = z;
  }

  /** Whether a body that stands still has a foot to put right. */
  unsettled(scale: number): boolean {
    for (let i = 0; i < this.feet.length; i++) {
      const f = this.feet[i];
      if (f.air || Math.hypot(f.x - this.restX[i], f.z - this.restZ[i]) > this.spec.slack * scale) return true;
    }
    return false;
  }

  /** Every foot at `phase` (cycles), going at `rate` (cycles/s) with the velocity of a body at (`x`, `z`) turning by `turn` (rad/s). */
  step(dt: number, phase: number, rate: number, x: number, z: number, vx: number, vz: number, turn: number, scale: number): void {
    const S = this.spec, leash = S.leash * scale;
    for (let i = 0; i < this.feet.length; i++) {
      const f = this.feet[i], p = phase + S.paths[i].at, u = p - Math.floor(p), k = (u - S.duty) / (1 - S.duty);
      // Its turn is nearly over, or it stands and is where it should be: it stays down.
      const stay = !f.air && (k > 0.6 || (vx === 0 && vz === 0 && Math.hypot(f.x - this.restX[i], f.z - this.restZ[i]) <= S.slack * scale));
      if (u < S.duty || stay) {
        f.air = false;
        f.y -= f.y * Math.min(1, dt * 30);
      } else {
        if (!f.air) { f.air = true; f.fromX = f.x; f.fromZ = f.z; f.late = k; }
        const go = ease((k - f.late) / (1 - f.late));
        // It lands ahead of its place by half the way it will then carry the body.
        const time = rate > 0 ? ((1 - k) * (1 - S.duty) + S.duty * 0.5) / rate : 0;
        const swing = Math.max(-0.7, Math.min(0.7, turn * time)), c = Math.cos(swing) - 1, s = Math.sin(swing), ox = this.restX[i] - x, oz = this.restZ[i] - z;
        let ax = vx * time + ox * c + oz * s, az = vz * time - ox * s + oz * c;
        const far = Math.hypot(ax, az), most = leash * 0.9 + Math.hypot(vx, vz) * (rate > 0 ? ((1 - k) * (1 - S.duty)) / rate : 0);
        if (far > most) { ax *= most / far; az *= most / far; }
        const tx = this.restX[i] + ax, tz = this.restZ[i] + az, way = Math.hypot(tx - f.fromX, tz - f.fromZ);
        f.x = f.fromX + (tx - f.fromX) * go;
        f.z = f.fromZ + (tz - f.fromZ) * go;
        f.y = Math.sin(go * TAU * 0.5) * S.lift * scale * Math.min(1, way / (S.lift * scale));
      }
      this.hold(f, i, leash);
    }
  }

  /** A leap: no foot is on the floor, all trail behind. */
  trail(dt: number, vx: number, vz: number, scale: number): void {
    const S = this.spec, v = Math.hypot(vx, vz) || 1, k = 1 - Math.exp(-dt * 26), back = S.leash * 0.6 * scale;
    for (let i = 0; i < this.feet.length; i++) {
      const f = this.feet[i];
      f.air = true;
      f.x += (this.restX[i] - (vx / v) * back - f.x) * k;
      f.z += (this.restZ[i] - (vz / v) * back - f.z) * k;
      f.y += (S.lift * scale - f.y) * k;
      f.fromX = f.x;
      f.fromZ = f.z;
      f.late = 0;
      this.hold(f, i, S.leash * scale);
    }
  }

  private hold(f: Foot, i: number, leash: number): void {
    const dx = f.x - this.restX[i], dz = f.z - this.restZ[i], d = Math.hypot(dx, dz);
    if (d > leash) { f.x = this.restX[i] + (dx * leash) / d; f.z = this.restZ[i] + (dz * leash) / d; }
  }
}
