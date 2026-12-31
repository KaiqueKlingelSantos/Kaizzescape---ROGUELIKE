import { ANIMATION } from '../data/artDirection';
import { FLINCH } from '../data/blastVfx';

/**
 * Procedural animation curves (art bible §9). Pure functions of elapsed time and state, so they are
 * frame-rate independent, allocation-free and unit-tested. `render/entities.ts` applies them to rigs.
 */

/** Out parameter for volume-preserving scale: `y` along the up axis, `xz` on the ground plane. */
export interface SquashScale { y: number; xz: number }

/** Writes a volume-preserving scale for a vertical squash `s` (> 0 squashes, < 0 stretches). */
export function volumeScale(s: number, out: SquashScale): SquashScale {
  const y = Math.max(0.5, 1 - s);
  out.y = y;
  out.xz = 1 / Math.sqrt(y);
  return out;
}

/** Idle breathing: a slow vertical scale offset (signed), phase-shifted per actor. */
export function breath(time: number, phase: number, amplitudeScale = 1): number {
  const b = ANIMATION.breath;
  return Math.sin((time * b.hz + phase) * Math.PI * 2) * b.amplitude * amplitudeScale;
}

/**
 * Impact squash: rises linearly to `amount` over `attack` seconds, then eases back to 0 over
 * `recover` seconds. `t` is the time since the hit; negative or large values give 0.
 */
export function impactSquash(t: number, scale = 1): number {
  const s = ANIMATION.squash;
  if (t < 0) return 0;
  if (t < s.attack) return (t / s.attack) * s.amount * scale;
  const k = (t - s.attack) / s.recover;
  if (k >= 1) return 0;
  const ease = 1 - k;
  return ease * ease * s.amount * scale;
}

/** Seconds of hit flash left. The simulation stops counting for a body that fell, so the view goes on from there. */
export const flashLeft = (flash: number, sinceDeath: number): number => Math.max(0, flash - sinceDeath);

/** How hard a body answers a blow (radians): by the share of its health it cost, a critical more, a heavy one less. */
export function flinchStrength(share: number, crit: boolean, resist: number, boss: boolean): number {
  const F = FLINCH;
  const blow = Math.min(1, Math.max(F.least, share / F.full)) * (crit ? F.crit : 1);
  return F.tilt * blow * (boss ? F.boss : 1 - (1 - F.heavy) * Math.min(1, Math.max(0, resist)));
}

/** The flinch over time, 1 at its worst: thrown back in two frames, held, then swinging back past rest. */
export function flinchCurve(t: number): number {
  const F = FLINCH;
  if (t < 0) return 0;
  if (t < F.rise) return t / F.rise;
  if (t < F.rise + F.hold) return 1;
  const k = (t - F.rise - F.hold) / F.settle;
  if (k >= 1) return 0;
  return Math.cos(k * Math.PI * F.swings) * (1 - k) * (1 - k);
}

/** Forward lean (radians) from ground speed and forward acceleration, clamped. */
export function leanAngle(speed: number, accel: number): number {
  const l = ANIMATION.lean;
  const v = speed * l.perSpeed + accel * l.perAccel;
  return Math.max(-l.max, Math.min(l.max, v));
}

/** Out parameter for a lean split onto the body's local axes (radians about local x and z). */
export interface LeanAxes { x: number; z: number }

/**
 * Splits a lean angle into the rig's local axes so the body tilts toward its world movement direction,
 * not toward where it faces (the player strafes while aiming). `dirX/dirY` is the world movement
 * direction (sim x/y = three x/z, need not be normalized), `yaw` the root's three.js rotation.y (models
 * face local +z). Positive local x tilts the top toward +z (forward); negative local z tilts it toward +x.
 */
export function leanAxes(lean: number, dirX: number, dirY: number, yaw: number, out: LeanAxes): LeanAxes {
  const len = Math.hypot(dirX, dirY);
  if (len < 1e-6) { out.x = 0; out.z = 0; return out; }
  const mx = dirX / len;
  const mz = dirY / len;
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  out.x = lean * (mx * s + mz * c);
  out.z = -lean * (mx * c - mz * s);
  return out;
}

/**
 * Attack body pose, as a vertical squash (> 0 crouch, < 0 stretch):
 * - windup (`k` = telegraph progress 0..1): crouch builds with an ease-in, so the strike reads;
 * - active: a stretch toward the strike;
 * - recover (`k` = recover progress 0..1): follow-through, a damped overshoot back to rest.
 */
export function attackSquash(state: 'windup' | 'active' | 'recover' | 'other', k: number): number {
  const a = ANIMATION.attack;
  const c = Math.max(0, Math.min(1, k));
  if (state === 'windup') return a.crouch * c * c;
  if (state === 'active') return -a.stretch;
  if (state === 'recover') return -a.stretch * Math.cos(c * Math.PI * 1.5) * (1 - c) * (1 - c);
  return 0;
}

/** Cast pose envelope 0..1: a fast raise, a short hold, then release (time since the cast). */
export function castPose(t: number): number {
  const c = ANIMATION.cast;
  if (t < 0 || t >= c.raise + c.hold + c.release) return 0;
  if (t < c.raise) return t / c.raise;
  if (t < c.raise + c.hold) return 1;
  const k = (t - c.raise - c.hold) / c.release;
  return 1 - k * k * (3 - 2 * k);
}

/**
 * Garrow Vane's hammer (spec H3b): 0 with the hammer resting on the anvil, 1 raised overhead. A smooth lift, a hold
 * at the top, a strike that accelerates down onto the anvil, then a rest; repeats every lift + hold + strike + rest.
 */
export function hammerCycle(time: number): number {
  const h = ANIMATION.hearth;
  const period = h.lift + h.hold + h.strike + h.rest;
  const t = ((time % period) + period) % period;
  if (t < h.lift) {
    const u = t / h.lift;
    return u * u * (3 - 2 * u);
  }
  if (t < h.lift + h.hold) return 1;
  if (t < h.lift + h.hold + h.strike) {
    const u = (t - h.lift - h.hold) / h.strike;
    return 1 - u * u;
  }
  return 0;
}

/**
 * A body's own light as it draws a blow: up to two and a half times its rest, but a part that already shines (a lantern, a
 * halo) only a little more, or it whitens the whole body just as its pose has to be read (CV-11).
 */
export const CHARGED_GLOW = { gain: 1.5, ceiling: 2.4 } as const;
export function chargedGlow(rest: number, anticipation: number): number {
  const full = rest * (1 + CHARGED_GLOW.gain);
  return rest + (Math.max(rest * 1.15, Math.min(full, CHARGED_GLOW.ceiling)) - rest) * anticipation;
}
