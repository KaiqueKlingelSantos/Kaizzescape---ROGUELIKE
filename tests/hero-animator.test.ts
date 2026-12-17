import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { BIOME_LOOK, FLASH_LIMITS, SELECT_STAGE_LOOK } from '../src/data/artDirection';
import { CHARACTER_BY_ID } from '../src/data/characters';
import { EXPRESSIONS, FACE_SHAPES, HERO_ANIMATION, HERO_ASSETS, HERO_CLIPS, type HeroBaseClip, type HeroOverlay } from '../src/data/heroAssets';
import {
  baseFade, chooseBaseClip, eyeIntensity, faceTarget, HeroAnimator, IntervalClock, nextRunning, overlayWeight, runRate, stepEyeLevel, stepFace,
  stepVeil, veilIntensity, veilTarget, type VeilState,
} from '../src/render/heroAnimator';
import type { HeroRig } from '../src/render/heroAssets';

/**
 * The hero animator (docs/characters/CHARACTER_ANIMATION_GUIDELINES.md §4 and §6; criteria N2, N3, N4): the
 * base-state choice and run hysteresis, the eye glow envelope and its flash bound, blinks, faces, and the mixer
 * wrapper starting overlays on the event's frame.
 */

const A = HERO_ANIMATION;
const idleState = { alive: true, dashing: false, oneShot: null, running: false } as const;

describe('base clip choice (N2)', () => {
  it('follows the priority death > dash > one-shot > run > idle', () => {
    expect(chooseBaseClip(idleState)).toBe('idle');
    expect(chooseBaseClip({ ...idleState, running: true })).toBe('run');
    expect(chooseBaseClip({ ...idleState, running: true, oneShot: 'select' })).toBe('select');
    expect(chooseBaseClip({ ...idleState, running: true, oneShot: 'select', dashing: true })).toBe('dash');
    expect(chooseBaseClip({ alive: false, running: true, oneShot: 'select', dashing: true })).toBe('death');
  });

  it('starts a run above 0.6 m/s and stops it only below 0.3 m/s', () => {
    expect(nextRunning(false, 0.5)).toBe(false);
    expect(nextRunning(false, 0.61)).toBe(true);
    expect(nextRunning(true, 0.4)).toBe(true);
    expect(nextRunning(true, 0.31)).toBe(true);
    expect(nextRunning(true, 0.29)).toBe(false);
    expect(nextRunning(false, 0.4)).toBe(false);
  });

  it('never flickers when the speed jitters around one threshold', () => {
    let running = false;
    let switches = 0;
    for (let i = 0; i < 200; i++) {
      const next = nextRunning(running, 0.45 + Math.sin(i) * 0.1);
      if (next !== running) switches++;
      running = next;
    }
    expect(switches).toBe(0);
  });

  it('scales the run by ground speed over the clip speed, clamped', () => {
    expect(runRate(6.0)).toBeCloseTo(1, 6);
    expect(runRate(6.4)).toBeCloseTo(6.4 / 6.0, 6);
    expect(runRate(0)).toBe(A.runRateMin);
    expect(runRate(100)).toBe(A.runRateMax);
  });

  it('fades fast into dash and death', () => {
    expect(baseFade('dash')).toBe(A.fade.dash);
    expect(baseFade('death')).toBe(A.fade.death);
    for (const c of ['idle', 'run', 'select', 'entrance', 'victory'] as HeroBaseClip[]) expect(baseFade(c)).toBe(A.fade.base);
  });
});

describe('overlays', () => {
  it('play at full weight and fade out over their last 0.08 s', () => {
    const len = 0.3;
    expect(overlayWeight(0, len)).toBe(1);
    expect(overlayWeight(len - A.overlayFadeOut, len)).toBe(1);
    expect(overlayWeight(len - A.overlayFadeOut / 2, len)).toBeCloseTo(0.5, 6);
    expect(overlayWeight(len, len)).toBe(0);
    expect(overlayWeight(len + 1, len)).toBe(0);
    expect(overlayWeight(-0.01, len)).toBe(0);
  });
});

/** Simulates the eye intensity for casts every `interval` s over `seconds`, at 120 Hz. */
function eyeTrace(interval: number, seconds: number, reduce: boolean): number[] {
  const dt = 1 / 120;
  const out: number[] = [];
  let level = 0;
  let since = 99;
  let nextCast = 0;
  for (let t = 0; t < seconds; t += dt) {
    if (t >= nextCast) {
      since = 0;
      nextCast += interval;
    }
    level = stepEyeLevel(level, since, dt);
    since += dt;
    out.push(eyeIntensity(level, reduce));
  }
  return out;
}

/** Times (s) of the turning points that swing by at least `h` (a peak/trough detector with hysteresis). */
function swings(trace: number[], dt: number, h: number): number[] {
  const turns: number[] = [];
  let dir = 0;
  let ext = trace[0];
  let extT = 0;
  for (let i = 1; i < trace.length; i++) {
    const v = trace[i];
    if (dir >= 0) {
      if (v > ext) { ext = v; extT = i; } else if (ext - v >= h) { if (dir > 0) turns.push(extT * dt); dir = -1; ext = v; extT = i; }
    }
    if (dir < 0) {
      if (v < ext) { ext = v; extT = i; } else if (v - ext >= h) { turns.push(extT * dt); dir = 1; ext = v; extT = i; }
    }
    if (dir === 0 && Math.abs(v - trace[0]) >= h) dir = v > trace[0] ? 1 : -1;
  }
  return turns;
}

describe('eye glow (N4)', () => {
  const range = HERO_ASSETS.eyesCast - HERO_ASSETS.eyesRest;

  it('rises to the cast level within 0.05 s and falls back over 0.6 s after the hold', () => {
    const dt = 1 / 120;
    let level = 0;
    for (let t = 0; t < A.eyes.rise + 1e-9; t += dt) level = stepEyeLevel(level, t, dt);
    expect(level).toBeCloseTo(1, 6);
    expect(eyeIntensity(1, false)).toBeCloseTo(HERO_ASSETS.eyesCast, 6);
    let since = A.eyes.hold;
    for (let t = 0; t < A.eyes.fall / 2; t += dt) { level = stepEyeLevel(level, since, dt); since += dt; }
    expect(level).toBeGreaterThan(0.4);
    expect(level).toBeLessThan(0.6);
    for (let t = 0; t < A.eyes.fall; t += dt) { level = stepEyeLevel(level, since, dt); since += dt; }
    expect(level).toBe(0);
    expect(eyeIntensity(0, false)).toBeCloseTo(HERO_ASSETS.eyesRest, 6);
  });

  it('never swings by 10% of its range more than 3 times a second, at any cast rate', () => {
    const dt = 1 / 120;
    for (let interval = 0.05; interval <= 1.5; interval += 0.01) {
      const turns = swings(eyeTrace(interval, 8, false), dt, 0.1 * range);
      // A flash is a pair of opposing changes: at most 2 × maxHz turning points in any one-second window.
      for (let i = 0; i < turns.length; i++) {
        let n = 0;
        while (i + n < turns.length && turns[i + n] - turns[i] < 1) n++;
        expect(n, `casts every ${interval.toFixed(2)} s`).toBeLessThanOrEqual(2 * FLASH_LIMITS.maxHz);
      }
    }
  });

  it('holds a steady glow under rapid casting', () => {
    const trace = eyeTrace(0.12, 4, false).slice(120);
    expect(Math.min(...trace)).toBeCloseTo(HERO_ASSETS.eyesCast, 6);
  });

  it('stays at the dim rest level under Reduce flashing', () => {
    for (const interval of [0.1, 0.4, 0.9]) {
      for (const v of eyeTrace(interval, 3, true)) expect(v).toBe(HERO_ASSETS.eyesRest);
    }
  });

  it('peaks under the bloom threshold for every hero with a file, with room for the scene light', () => {
    const thresholds = [...Object.values(BIOME_LOOK), SELECT_STAGE_LOOK].map((l) => l.bloom.threshold);
    const threshold = Math.min(...thresholds);
    for (const e of HERO_ASSETS.entries) {
      const c = new THREE.Color(CHARACTER_BY_ID.get(e.characterId)!.accent);
      const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
      expect(HERO_ASSETS.eyesCast * lum, e.hero).toBeLessThan(0.85 * threshold);
    }
  });
});

describe('faces', () => {
  const none = () => false;
  const only = (o: HeroOverlay) => (x: HeroOverlay) => x === o;
  const target = (base: HeroBaseClip, fraction: number, active: (o: HeroOverlay) => boolean) => {
    const out = { index: -2, weight: -1 };
    faceTarget(base, fraction, active, out);
    return out.index < 0 ? null : { expression: EXPRESSIONS[out.index], weight: out.weight };
  };

  it('follow the base clip', () => {
    expect(target('idle', 0.5, none)).toBeNull();
    expect(target('run', 0.5, none)).toBeNull();
    expect(target('select', 0.5, none)).toEqual({ expression: 'expr_determined', weight: 1 });
    expect(target('death', 0.9, none)).toEqual({ expression: 'expr_defeat', weight: 1 });
    expect(target('defeat', 0.2, none)).toEqual({ expression: 'expr_defeat', weight: 1 });
    expect(target('victory', 0.2, none)).toEqual({ expression: 'expr_joy', weight: 1 });
    expect(target('idle_flourish', 0.5, none)).toEqual({ expression: 'expr_joy', weight: 0.4 });
  });

  it('show surprise only in the first half of the entrance', () => {
    expect(target('entrance', 0.3, none)).toEqual({ expression: 'expr_surprise', weight: 1 });
    expect(target('entrance', 0.6, none)).toBeNull();
  });

  it('take the overlay face over a neutral base, a hit before a cast', () => {
    expect(target('idle', 0.5, only('hit'))).toEqual({ expression: 'expr_hurt', weight: 1 });
    expect(target('run', 0.5, only('cast'))).toEqual({ expression: 'expr_determined', weight: 1 });
    expect(target('run', 0.5, only('strike'))).toEqual({ expression: 'expr_determined', weight: 1 });
    expect(target('run', 0.5, () => true)).toEqual({ expression: 'expr_hurt', weight: 1 });
    expect(target('death', 0.5, only('hit'))).toEqual({ expression: 'expr_defeat', weight: 1 });
  });

  it('blend toward the target over 0.12 s and release the others', () => {
    const w = new Float32Array(EXPRESSIONS.length);
    w[EXPRESSIONS.indexOf('expr_joy')] = 1;
    const det = EXPRESSIONS.indexOf('expr_determined');
    stepFace(w, det, 1, A.expressionBlend / 2);
    expect(w[det]).toBeCloseTo(0.5, 5);
    expect(w[EXPRESSIONS.indexOf('expr_joy')]).toBeCloseTo(0.5, 5);
    stepFace(w, det, 1, A.expressionBlend);
    expect(w[det]).toBe(1);
    expect(w[EXPRESSIONS.indexOf('expr_joy')]).toBe(0);
    stepFace(w, -1, 0, 1);
    expect([...w].every((v) => v === 0)).toBe(true);
  });
});

describe('veil (faceless hero, pipeline §13.2)', () => {
  const rest = HERO_ASSETS.eyesRest;

  it('maps the clip expression to a resting level, blended by its weight', () => {
    expect(veilTarget(-1, 0)).toBe(1);
    expect(veilTarget(EXPRESSIONS.indexOf('expr_determined'), 1)).toBeCloseTo(1.0, 6);
    expect(veilTarget(EXPRESSIONS.indexOf('expr_joy'), 1)).toBeCloseTo(1.25, 6);
    expect(veilTarget(EXPRESSIONS.indexOf('expr_surprise'), 1)).toBeCloseTo(1.1, 6);
    expect(veilTarget(EXPRESSIONS.indexOf('expr_hurt'), 1)).toBeCloseTo(0.6, 6);
    expect(veilTarget(EXPRESSIONS.indexOf('expr_defeat'), 1)).toBeCloseTo(0.25, 6);
    expect(veilTarget(EXPRESSIONS.indexOf('expr_joy'), 0.4)).toBeCloseTo(1.1, 6);
  });

  it('ramps to a new level over the blend time, then holds it', () => {
    const s: VeilState = { value: 1, from: 1, to: 1, t: -1 };
    const dt = 1 / 120;
    stepVeil(s, 0.25, dt);
    expect(s.value).toBeLessThan(1);
    expect(s.value).toBeGreaterThan(0.25);
    for (let t = 0; t < A.veil.blend; t += dt) stepVeil(s, 0.25, dt);
    expect(s.value).toBeCloseTo(0.25, 6);
    for (let t = 0; t < 1; t += dt) stepVeil(s, 0.25, dt);
    expect(s.value).toBeCloseTo(0.25, 6);
  });

  it('never swings faster than 3 Hz, even when the target flips every frame', () => {
    const dt = 1 / 120;
    for (const period of [dt, 0.05, 0.1, 0.17, 0.3]) {
      const s: VeilState = { value: 1, from: 1, to: 1, t: -1 };
      const trace: number[] = [];
      for (let i = 0; i < 4 * 120; i++) {
        const hi = Math.floor((i * dt) / period) % 2 === 0;
        stepVeil(s, hi ? 1.25 : 0.25, dt);
        trace.push(veilIntensity(0, s.value, false));
      }
      const turns = swings(trace, dt, 0.1 * rest);
      for (let i = 0; i < turns.length; i++) {
        let n = 0;
        while (i + n < turns.length && turns[i + n] - turns[i] < 1) n++;
        expect(n, `target flips every ${period.toFixed(3)} s`).toBeLessThanOrEqual(2 * FLASH_LIMITS.maxHz);
      }
    }
  });

  it('lights the veil from its level, adds the cast envelope up to the eye cast peak, and is constant under Reduce flashing', () => {
    expect(veilIntensity(0, 1.25, false)).toBeCloseTo(rest * 1.25, 6);
    expect(veilIntensity(0, 0.25, false)).toBeCloseTo(rest * 0.25, 6);
    expect(veilIntensity(1, 0.25, false)).toBeCloseTo(HERO_ASSETS.eyesCast, 6);
    expect(veilIntensity(1, 1.25, false)).toBeCloseTo(HERO_ASSETS.eyesCast, 6);
    for (const v of [0.25, 1, 1.25]) for (const l of [0, 0.5, 1]) expect(veilIntensity(l, v, true)).toBe(rest);
  });
});

describe('interval clock (blink and flourish)', () => {
  it('fires within the range, from a per-instance sequence that never touches Math.random', () => {
    const spy = vi.spyOn(Math, 'random');
    const clock = new IntervalClock(A.blink.min, A.blink.max, 7);
    const starts: number[] = [];
    const dt = 1 / 60;
    for (let i = 0; i < 60 * 120; i++) if (clock.step(dt)) starts.push(i * dt);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
    expect(starts.length).toBeGreaterThan(20);
    expect(starts[0]).toBeGreaterThanOrEqual(A.blink.min - dt);
    for (let i = 1; i < starts.length; i++) {
      const gap = starts[i] - starts[i - 1];
      expect(gap).toBeGreaterThanOrEqual(A.blink.min - dt);
      expect(gap).toBeLessThanOrEqual(A.blink.max + dt);
    }
  });

  it('gives two instances different sequences and one seed the same sequence', () => {
    const seq = (seed: number) => {
      const c = new IntervalClock(A.blink.min, A.blink.max, seed);
      const out: number[] = [];
      for (let i = 0; i < 60 * 60; i++) if (c.step(1 / 60)) out.push(i);
      return out;
    };
    expect(seq(3)).toEqual(seq(3));
    expect(seq(3)).not.toEqual(seq(4));
  });
});

// ------------------------------------------------------------------------------------------------ mixer wrapper
/** A rig with one bone, the 12 clips (a hips rotation track each) and a face with every shape. */
function fakeRig(): HeroRig {
  const bone = new THREE.Bone();
  bone.name = 'hips';
  const body = new THREE.Group();
  body.add(bone);
  const root = new THREE.Group();
  root.add(body);
  const q0 = new THREE.Quaternion();
  const q1 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.5);
  const clips = HERO_CLIPS.map((c) => new THREE.AnimationClip(c.name, c.length, [
    new THREE.QuaternionKeyframeTrack('hips.quaternion', [0, c.length], [...q0.toArray(), ...q1.toArray()]),
  ]));
  const dict: Record<string, number> = {};
  FACE_SHAPES.forEach((n, i) => { dict[n] = i; });
  const face = { morphTargetDictionary: dict, morphTargetInfluences: new Array(FACE_SHAPES.length).fill(0) } as unknown as THREE.SkinnedMesh;
  const eyes = new THREE.MeshStandardMaterial({ emissiveIntensity: HERO_ASSETS.eyesRest });
  eyes.userData.baseIntensity = HERO_ASSETS.eyesRest;
  return { root, body, materials: [eyes], glow: [], parts: {}, outlines: [], top: 2, skinned: [], face, eyes, clips };
}

const running = { speed: 0, alive: true, dashing: false, frozen: false, reduceFlashing: false };
const dt = 1 / 60;

describe('HeroAnimator (N3)', () => {
  it('starts a cast and a strike overlay at full weight on the event frame', () => {
    const anim = new HeroAnimator(fakeRig(), 1);
    anim.update(dt, running);
    expect(anim.weightOf('cast')).toBe(0);
    anim.trigger('cast');
    anim.trigger('strike');
    anim.update(dt, running);
    expect(anim.weightOf('cast')).toBe(1);
    expect(anim.weightOf('strike')).toBe(1);
    for (let t = 0; t < 0.4; t += dt) anim.update(dt, running);
    expect(anim.weightOf('cast')).toBe(0);
    expect(anim.weightOf('strike')).toBe(0);
  });

  it('switches to dash on the press frame and to run with the speed-scaled rate', () => {
    const anim = new HeroAnimator(fakeRig(), 1);
    anim.update(dt, running);
    expect(anim.base).toBe('idle');
    anim.update(dt, { ...running, dashing: true });
    expect(anim.base).toBe('dash');
    anim.update(dt, { ...running, speed: 6.4 });
    expect(anim.base).toBe('run');
    expect(anim.rateOf('run')).toBeCloseTo(6.4 / 6.0, 6);
  });

  it('returns from a one-shot to idle, holds death, and holds victory', () => {
    const anim = new HeroAnimator(fakeRig(), 1);
    anim.play('select');
    anim.update(dt, running);
    expect(anim.base).toBe('select');
    for (let t = 0; t < 1.3; t += dt) anim.update(dt, running);
    expect(anim.base).toBe('idle');
    anim.play('victory');
    for (let t = 0; t < 3; t += dt) anim.update(dt, running);
    expect(anim.base).toBe('victory');
    for (let t = 0; t < 3; t += dt) anim.update(dt, { ...running, alive: false });
    expect(anim.base).toBe('death');
  });

  it('stops time while frozen', () => {
    const anim = new HeroAnimator(fakeRig(), 1);
    anim.update(0.5, running);
    const t0 = anim.timeOf('idle');
    anim.update(0.5, { ...running, frozen: true });
    expect(anim.timeOf('idle')).toBe(t0);
  });

  it('drives the eye glow through baseIntensity, steady under Reduce flashing', () => {
    const rig = fakeRig();
    const anim = new HeroAnimator(rig, 1);
    anim.trigger('cast');
    for (let t = 0; t < 0.1; t += dt) anim.update(dt, running);
    expect(rig.eyes!.userData.baseIntensity).toBeCloseTo(HERO_ASSETS.eyesCast, 6);
    anim.trigger('cast');
    anim.update(dt, { ...running, reduceFlashing: true });
    expect(rig.eyes!.userData.baseIntensity).toBe(HERO_ASSETS.eyesRest);
  });

  it('lights a veiled hero from the clip: bright in victory, dim in defeat, steady under Reduce flashing', () => {
    const rig = { ...fakeRig(), face: null, veil: true };
    const anim = new HeroAnimator(rig, 1);
    anim.play('victory');
    for (let t = 0; t < 1; t += dt) anim.update(dt, running);
    expect(rig.eyes!.userData.baseIntensity).toBeCloseTo(HERO_ASSETS.eyesRest * 1.25, 6);
    anim.play('defeat');
    for (let t = 0; t < 1; t += dt) anim.update(dt, running);
    expect(rig.eyes!.userData.baseIntensity).toBeCloseTo(HERO_ASSETS.eyesRest * 0.25, 6);
    anim.update(dt, { ...running, reduceFlashing: true });
    expect(rig.eyes!.userData.baseIntensity).toBe(HERO_ASSETS.eyesRest);
  });

  it('writes the face: the hit face on a hit, and blinks', () => {
    const rig = fakeRig();
    const anim = new HeroAnimator(rig, 1);
    const w = rig.face!.morphTargetInfluences!;
    const dict = rig.face!.morphTargetDictionary!;
    anim.trigger('hit');
    for (let t = 0; t < 0.15; t += dt) anim.update(dt, running);
    expect(w[dict.expr_hurt]).toBe(1);
    let lid = 0;
    for (let t = 0; t < 6; t += dt) {
      anim.update(dt, running);
      lid = Math.max(lid, w[dict.blink_half] + w[dict.blink]);
    }
    expect(lid).toBeGreaterThan(0.9);
  });
});
