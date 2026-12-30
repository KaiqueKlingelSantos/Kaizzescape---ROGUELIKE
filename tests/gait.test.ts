import { describe, expect, it } from 'vitest';
import { GAITS, type GaitSpec } from '../src/data/gait';
import { Stepper, strideAt, type Stride } from '../src/render/gait';

/** The rules of the feet (docs/character-movement/PROTOTYPE_SPEC.md): no three.js, only numbers. */
const spec = GAITS.kaizz as GaitSpec;
const REST = [{ x: 0.11, z: 0.03, yaw: 0.1 }, { x: -0.11, z: -0.02, yaw: -0.1 }] as const;
/** Yaw (three.js, forward +z) of a direction in the plane. */
const yawOf = (x: number, z: number) => Math.atan2(x, z);

interface Leg { seconds: number; vx: number; vz: number; yaw: number }
/** Walks a route at a frame rate, with the game's acceleration, and calls `each` after every frame. */
function walk(route: Leg[], fps: number, each?: (s: Stepper, x: number, z: number, dt: number) => void): Stepper {
  const s = new Stepper(spec, REST, 1);
  const dt = 1 / fps;
  let x = 0, z = 0, vx = 0, vz = 0;
  s.place(x, z, route[0].yaw);
  for (const leg of route) {
    for (let i = 0; i < Math.round(leg.seconds * fps); i++) {
      const k = Math.min(1, (6.4 / 0.06) * dt / Math.max(1e-6, Math.hypot(leg.vx - vx, leg.vz - vz)));
      vx += (leg.vx - vx) * k;
      vz += (leg.vz - vz) * k;
      x += vx * dt;
      z += vz * dt;
      s.update(dt, x, z, leg.yaw);
      each?.(s, x, z, dt);
    }
  }
  return s;
}
/** Mean ground speed of the feet while they carry weight, m/s. */
function slide(route: Leg[], fps = 60): { mean: number; planted: number } {
  let last: Array<{ x: number; z: number; planted: boolean }> | null = null;
  let sum = 0, n = 0;
  walk(route, fps, (s, _x, _z, dt) => {
    s.feet.forEach((f, i) => { if (last && f.planted && last[i].planted) { sum += Math.hypot(f.x - last[i].x, f.z - last[i].z) / dt; n++; } });
    last = s.feet.map((f) => ({ x: f.x, z: f.z, planted: f.planted }));
  });
  return { mean: sum / Math.max(1, n), planted: n };
}

describe('stride', () => {
  it('lengthens with speed while the foot stays down for a smaller share of it', () => {
    const a: Stride = { length: 0, duty: 0, lift: 0 }, b: Stride = { length: 0, duty: 0, lift: 0 };
    let previous = strideAt(spec, 0.3, a);
    for (let v = 0.5; v <= 7; v += 0.25) {
      const now = strideAt(spec, v, v % 0.5 ? a : b);
      expect(now.length, `${v}`).toBeGreaterThanOrEqual(previous.length);
      expect(now.duty, `${v}`).toBeLessThanOrEqual(previous.duty);
      previous = now;
    }
    // A walk always has a foot down; a run leaves the ground.
    expect(strideAt(spec, 2, a).duty).toBeGreaterThan(0.5);
    expect(strideAt(spec, 6.4, a).duty).toBeLessThan(0.35);
  });
});

describe('Stepper', () => {
  it('never slides a foot that carries weight, whatever the direction', () => {
    for (const [name, vx, vz] of [['run', 0, 6.4], ['strafe', 6.4, 0], ['back', 0, -6.4], ['walk', 0, 2], ['diagonal', 4.5, -4.5]] as const) {
      const r = slide([{ seconds: 2, vx, vz, yaw: 0 }, { seconds: 0.5, vx: 0, vz: 0, yaw: 0 }]);
      expect(r.planted, name).toBeGreaterThan(20);
      expect(r.mean, name).toBeLessThan(0.02);
    }
  });

  it('keeps a planted foot within reach of the hip', () => {
    for (const [vx, vz] of [[0, 6.4], [6.4, 0], [0, -6.4], [0, 2], [3, 3]]) {
      walk([{ seconds: 2, vx, vz, yaw: 0 }, { seconds: 1, vx: -vx, vz: -vz, yaw: Math.PI }], 60, (s, x, z) => {
        for (const f of s.feet) if (f.planted) expect(Math.hypot(f.x - x - s.pelvis.x, f.z - z - s.pelvis.z), `${vx} ${vz}`).toBeLessThan(spec.reach + 0.12);
      });
    }
  });

  it('alternates the feet: at a walk one is always down, at a run both leave the floor', () => {
    let both = 0, none = 0, frames = 0;
    walk([{ seconds: 0.5, vx: 0, vz: 1.8, yaw: 0 }, { seconds: 2, vx: 0, vz: 1.8, yaw: 0 }], 60, (s) => { frames++; if (!s.feet[0].planted && !s.feet[1].planted) none++; });
    expect(none / frames).toBeLessThan(0.02);
    none = 0; frames = 0;
    walk([{ seconds: 2, vx: 0, vz: 6.4, yaw: 0 }], 60, (s) => { frames++; const n = s.feet.filter((f) => f.planted).length; if (n === 0) none++; if (n === 2 && frames > 20) both++; });
    expect(none / frames).toBeGreaterThan(0.3);
    expect(both).toBe(0);
  });

  it('lifts a foot on the first moments of a start', () => {
    let first = -1, i = 0;
    walk([{ seconds: 0.3, vx: 0, vz: 0, yaw: 0 }, { seconds: 0.3, vx: 0, vz: 6.4, yaw: 0 }], 60, (s) => { if (first < 0 && i >= 18 && s.feet.some((f) => !f.planted)) first = i - 18; i++; });
    expect(first).toBeGreaterThanOrEqual(0);
    expect(first).toBeLessThanOrEqual(4);
  });

  it('brings both feet to rest within half a second of a stop, and leaves them there', () => {
    for (const v of [2, 4, 6.4]) for (const run of [0.7, 0.83, 0.97, 1.1]) {
      let z = 0;
      const s = walk([{ seconds: run, vx: 0, vz: v, yaw: 0 }, { seconds: 0.56, vx: 0, vz: 0, yaw: 0 }], 60, (_s, _x, zz) => { z = zz; });
      s.feet.forEach((f, i) => {
        expect(f.planted, `${v} ${run}`).toBe(true);
        expect(Math.hypot(f.x - REST[i].x, f.z - z - REST[i].z), `${v} ${run}`).toBeLessThan(spec.settle.near + 0.01);
      });
    }
  });

  it('turning on the spot: the feet hold until the body has twisted enough, then step round', () => {
    const small = walk([{ seconds: 1, vx: 0, vz: 0, yaw: 0 }, { seconds: 1, vx: 0, vz: 0, yaw: 0.35 }], 60);
    expect(small.feet[0].yaw).toBeCloseTo(REST[0].yaw, 3);
    let lifted = 0;
    const big = walk([{ seconds: 1, vx: 0, vz: 0, yaw: 0 }, { seconds: 1, vx: 0, vz: 0, yaw: 2 }], 60, (s) => { const n = s.feet.filter((f) => !f.planted).length; expect(n).toBeLessThan(2); lifted += n; });
    expect(lifted).toBeGreaterThan(8);
    big.feet.forEach((f, i) => expect(f.yaw - 2).toBeCloseTo(REST[i].yaw, 1));
  });

  it('turns the hips toward the way it goes, at most 60 degrees, and walks backwards instead of spinning round', () => {
    const at = (vx: number, vz: number) => walk([{ seconds: 1, vx, vz, yaw: 0 }], 60).pelvis.yaw;
    expect(Math.abs(at(0, 6.4))).toBeLessThan(0.05);
    expect(at(6.4, 0)).toBeGreaterThan(0.6);
    expect(at(-6.4, 0)).toBeLessThan(-0.6);
    expect(Math.abs(at(0, -6.4))).toBeLessThan(0.05);
    for (let a = 0; a < 6.3; a += 0.2) expect(Math.abs(at(Math.sin(a) * 6.4, Math.cos(a) * 6.4))).toBeLessThanOrEqual(Math.PI / 3 + 0.05);
  });

  it('takes the same steps at 30, 60 and 144 frames a second', () => {
    const route = [{ seconds: 1, vx: 0, vz: 6.4, yaw: 0 }, { seconds: 0.6, vx: 6.4, vz: 0, yaw: yawOf(1, 0) }, { seconds: 1, vx: 0, vz: 0, yaw: yawOf(1, 0) }];
    const ends = [30, 60, 144].map((fps) => { let x = 0, z = 0; const s = walk(route, fps, (_s, xx, zz) => { x = xx; z = zz; }); return s.feet.map((f) => [f.x - x, f.z - z]).flat(); });
    for (const e of ends) e.forEach((v, i) => expect(Math.abs(v - ends[1][i])).toBeLessThan(0.03));
    const phases = [30, 60, 144].map((fps) => walk([{ seconds: 1.2, vx: 0, vz: 6.4, yaw: 0 }], fps).steps);
    expect(Math.max(...phases) - Math.min(...phases)).toBeLessThanOrEqual(1);
  });

  it('the weight lags on a start, passes the mark on a stop and comes back', () => {
    let back = 0, front = 0, last = 0;
    walk([{ seconds: 0.2, vx: 0, vz: 6.4, yaw: 0 }], 60, (s) => { back = Math.min(back, s.pelvis.z); });
    walk([{ seconds: 1, vx: 0, vz: 6.4, yaw: 0 }, { seconds: 1.2, vx: 0, vz: 0, yaw: 0 }], 60, (s) => { front = Math.max(front, s.pelvis.z); last = s.pelvis.z; });
    expect(back).toBeLessThan(-0.015);
    expect(front).toBeGreaterThan(0.015);
    expect(front).toBeLessThanOrEqual(spec.weight.max);
    expect(Math.abs(last)).toBeLessThan(0.006);
  });

  it('standing still is never quite still, and never repeats within a minute', () => {
    const side: number[] = [];
    walk([{ seconds: 60, vx: 0, vz: 0, yaw: 0 }], 30, (s) => { side.push(s.pelvis.x); });
    expect(Math.max(...side) - Math.min(...side)).toBeGreaterThan(0.03);
    // No period between 2 s and 30 s maps the curve onto itself.
    for (let lag = 60; lag <= 900; lag += 15) {
      let d = 0;
      for (let i = 0; i + lag < side.length; i++) d = Math.max(d, Math.abs(side[i] - side[i + lag]));
      expect(d, `${lag / 30} s`).toBeGreaterThan(0.015);
    }
  });

  it('takes a stance to fight: one foot forward, the hips lower, one step at a time, and gives it up after', () => {
    const s = new Stepper(spec, REST, 1);
    const run = (seconds: number) => { for (let i = 0; i < seconds * 60; i++) { s.update(1 / 60, 0, 0, 0); expect(s.feet[0].planted || s.feet[1].planted).toBe(true); } };
    s.place(0, 0, 0);
    run(0.5);
    const high = s.pelvis.y;
    s.guard = { lead: 0, long: 0.2, wide: 1.4, sink: 0.05 };
    run(0.3);
    expect(s.feet[0].z).toBeCloseTo(REST[0].z + 0.2, 2);
    expect(s.feet[1].z).toBeLessThan(REST[1].z - 0.1);
    expect(s.feet[0].x).toBeCloseTo(REST[0].x * 1.4, 2);
    expect(s.pelvis.y).toBeLessThan(high - 0.04);
    s.guard = null;
    run(0.6);
    s.feet.forEach((f, i) => expect(Math.hypot(f.x - REST[i].x, f.z - REST[i].z)).toBeLessThan(spec.settle.near + 0.01));
    expect(s.pelvis.y).toBeGreaterThan(high - 0.015);
  });

  it('a hero set to fight stops from a lunge over their feet', () => {
    const past = (guard: boolean) => {
      const s = new Stepper(spec, REST, 1);
      s.place(0, 0, 0);
      if (guard) s.guard = { lead: 0, long: 0.2, wide: 1.4, sink: 0.05 };
      let z = 0, most = 0;
      for (let i = 0; i < 40; i++) { if (i < 7) z += 11 / 60; s.update(1 / 60, 0, z, 0); most = Math.max(most, Math.abs(s.pelvis.z)); }
      return most;
    };
    expect(past(true)).toBeLessThan(past(false) * 0.6);
  });

  it('starts over under the body after a teleport, and stops with the clock', () => {
    const s = walk([{ seconds: 1, vx: 0, vz: 6.4, yaw: 0 }], 60);
    s.update(1 / 60, 50, 50, 1);
    for (const f of s.feet) { expect(f.planted).toBe(true); expect(Math.hypot(f.x - 50, f.z - 50)).toBeLessThan(0.3); }
    const before = JSON.stringify(s.feet);
    s.update(0, 50, 50, 1);
    expect(JSON.stringify(s.feet)).toBe(before);
  });
});
