import { describe, expect, it } from 'vitest';
import { ANIMATION } from '../src/data/artDirection';
import { attackSquash, breath, castPose, impactSquash, leanAngle, leanAxes, volumeScale, type LeanAxes, type SquashScale } from '../src/render/procAnim';

describe('procedural animation curves (Phase 4)', () => {
  it('squash and stretch preserve volume', () => {
    const out: SquashScale = { y: 1, xz: 1 };
    for (const s of [-0.15, -0.05, 0, 0.06, 0.12, 0.3]) {
      volumeScale(s, out);
      expect(out.y * out.xz * out.xz, `s=${s}`).toBeCloseTo(1, 6);
    }
  });

  it('impact squash peaks at the token amount after the attack time and is gone after the recovery', () => {
    const s = ANIMATION.squash;
    expect(impactSquash(-0.01)).toBe(0);
    expect(impactSquash(0)).toBe(0);
    expect(impactSquash(s.attack)).toBeCloseTo(s.amount, 6);
    expect(impactSquash(s.attack + s.recover * 0.5)).toBeLessThan(s.amount);
    expect(impactSquash(s.attack + s.recover)).toBe(0);
    expect(impactSquash(5)).toBe(0);
    // Bosses squash at half amplitude.
    expect(impactSquash(s.attack, s.bossScale)).toBeCloseTo(s.amount * s.bossScale, 6);
    expect(s.bossScale).toBeLessThanOrEqual(0.5);
  });

  it('impact squash is a function of elapsed time: 30, 60 and 144 Hz sample the same curve', () => {
    for (const hz of [30, 60, 144]) {
      let t = 0;
      let peak = 0;
      while (t < 0.5) { peak = Math.max(peak, impactSquash(t)); t += 1 / hz; }
      expect(peak, `${hz} Hz`).toBeGreaterThan(ANIMATION.squash.amount * 0.6);
      expect(peak, `${hz} Hz`).toBeLessThanOrEqual(ANIMATION.squash.amount + 1e-9);
    }
  });

  it('breathing stays within its amplitude and is slow (no strobing body)', () => {
    let max = 0;
    for (let t = 0; t < 10; t += 0.01) max = Math.max(max, Math.abs(breath(t, 0.3)));
    expect(max).toBeLessThanOrEqual(ANIMATION.breath.amplitude + 1e-9);
    expect(max).toBeGreaterThan(ANIMATION.breath.amplitude * 0.9);
    expect(ANIMATION.breath.hz).toBeLessThanOrEqual(0.5);
  });

  it('lean grows with speed and acceleration, and is clamped', () => {
    expect(leanAngle(0, 0)).toBe(0);
    expect(leanAngle(4, 0)).toBeGreaterThan(leanAngle(2, 0));
    expect(leanAngle(4, 40)).toBeGreaterThan(leanAngle(4, 0));
    expect(leanAngle(100, 1000)).toBe(ANIMATION.lean.max);
    expect(leanAngle(0, -1000)).toBe(-ANIMATION.lean.max);
  });

  it('lean tilts toward the movement direction, not the facing (strafing while aiming)', () => {
    const out: LeanAxes = { x: 0, z: 0 };
    const L = 0.2;
    // Facing +z (yaw 0), moving +z (sim +y): pure forward tilt.
    leanAxes(L, 0, 1, 0, out);
    expect(out.x).toBeCloseTo(L, 6);
    expect(out.z).toBeCloseTo(0, 6);
    // Facing +z, strafing +x: pure sideways tilt, top toward +x (negative local z rotation).
    leanAxes(L, 3, 0, 0, out);
    expect(out.x).toBeCloseTo(0, 6);
    expect(out.z).toBeCloseTo(-L, 6);
    // Facing +x (yaw +90°), moving +x: forward again. Moving backward: tilts back.
    leanAxes(L, 1, 0, Math.PI / 2, out);
    expect(out.x).toBeCloseTo(L, 6);
    expect(out.z).toBeCloseTo(0, 6);
    leanAxes(L, -1, 0, Math.PI / 2, out);
    expect(out.x).toBeCloseTo(-L, 6);
    // Any direction keeps the full lean magnitude; no movement gives no lean.
    for (const yaw of [0, 0.7, 2.1, -1.3]) {
      leanAxes(L, 0.6, -0.8, yaw, out);
      expect(Math.hypot(out.x, out.z)).toBeCloseTo(L, 6);
    }
    leanAxes(L, 0, 0, 1, out);
    expect(out.x).toBe(0);
    expect(out.z).toBe(0);
  });

  it('attacks crouch during the windup, stretch on the strike and settle by the end of recovery', () => {
    expect(attackSquash('windup', 0)).toBe(0);
    expect(attackSquash('windup', 0.5)).toBeLessThan(attackSquash('windup', 1));
    expect(attackSquash('windup', 1)).toBeCloseTo(ANIMATION.attack.crouch, 6);
    expect(attackSquash('active', 0)).toBeLessThan(0);
    expect(Math.abs(attackSquash('recover', 1))).toBeLessThan(1e-9);
    expect(attackSquash('other', 0.5)).toBe(0);
  });

  it('cast pose rises fast, holds, and releases to rest', () => {
    const c = ANIMATION.cast;
    expect(castPose(0)).toBe(0);
    expect(castPose(c.raise)).toBe(1);
    expect(castPose(c.raise + c.hold * 0.5)).toBe(1);
    expect(castPose(c.raise + c.hold + c.release * 0.5)).toBeGreaterThan(0);
    expect(castPose(c.raise + c.hold + c.release)).toBe(0);
    // The pose must not delay the cast: the projectile spawns on the press frame, the pose is cosmetic
    // and reaches its peak within 3 frames at 60 Hz.
    expect(c.raise).toBeLessThanOrEqual(0.05);
  });
});
