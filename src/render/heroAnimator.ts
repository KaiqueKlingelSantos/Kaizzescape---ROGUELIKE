import * as THREE from 'three';
import {
  EXPRESSIONS, HERO_ANIMATION, HERO_ASSETS, HERO_CLIPS, type HeroBaseClip, type HeroOneShot, type HeroOverlay,
} from '../data/heroAssets';
import type { GaitSpec, HoverSpec } from '../data/gait';
import { HeroHover } from './heroHover';
import { HeroLegs } from './heroLegs';
import type { HeroWeapon } from './heroWeapon';
import { setBlink, setFaceShape, type HeroRig } from './heroAssets';

/**
 * Plays an authored hero's clips from the game state (docs/characters/CHARACTER_ANIMATION_GUIDELINES.md §4 and §6).
 * The rules are pure functions over `HERO_ANIMATION` (tested on their own); `HeroAnimator` wraps one three.js
 * mixer per hero instance: a base layer that crossfades between clips, additive overlays (cast, strike, hit) on
 * top, the eye glow, the face and the blinks. Animation is cosmetic: the simulation never waits for it.
 */

const A = HERO_ANIMATION;

export interface BaseChoice {
  alive: boolean;
  dashing: boolean;
  /** The one-shot a screen asked for and that is still playing, or null. */
  oneShot: HeroOneShot | null;
  running: boolean;
}

/** The base clip for a game state: death > dash > a playing one-shot > run > idle. */
export function chooseBaseClip(s: BaseChoice): HeroBaseClip {
  if (!s.alive) return 'death';
  if (s.dashing) return 'dash';
  if (s.oneShot) return s.oneShot;
  return s.running ? 'run' : 'idle';
}

/** Run hysteresis: a run starts above `runStart` m/s and stops only below `runStop` m/s. */
export function nextRunning(wasRunning: boolean, speed: number): boolean {
  return wasRunning ? speed >= A.runStop : speed > A.runStart;
}

/** Run playback rate: ground speed over the clip's own ground speed, clamped. */
export function runRate(speed: number): number {
  return Math.min(A.runRateMax, Math.max(A.runRateMin, speed / A.runClipSpeed));
}

/** Crossfade seconds into a base clip. */
export function baseFade(to: HeroBaseClip): number {
  return to === 'dash' ? A.fade.dash : to === 'death' ? A.fade.death : A.fade.base;
}

/** Overlay weight `t` s into a clip of `length` s: full, then a linear fade over the last `overlayFadeOut` s. */
export function overlayWeight(t: number, length: number): number {
  if (t < 0 || t >= length) return 0;
  return Math.min(1, (length - t) / A.overlayFadeOut);
}

/** Eye envelope (0 rest … 1 cast): toward 1 for `hold` s after a cast, rising over `rise` s, falling over `fall` s. */
export function stepEyeLevel(level: number, sinceCast: number, dt: number): number {
  return sinceCast < A.eyes.hold ? Math.min(1, level + dt / A.eyes.rise) : Math.max(0, level - dt / A.eyes.fall);
}

/** Eye emissive intensity for an envelope level; constant and dim under Reduce flashing. */
export function eyeIntensity(level: number, reduceFlashing: boolean): number {
  if (reduceFlashing) return HERO_ASSETS.eyesRest;
  return HERO_ASSETS.eyesRest + (HERO_ASSETS.eyesCast - HERO_ASSETS.eyesRest) * level;
}

/** A veil's glow level (a multiple of `eyesRest`): the value now and the ramp it is on (`t` < 0: holding). */
export interface VeilState {
  value: number;
  from: number;
  to: number;
  t: number;
}

/** The veil's resting level for an expression (`EXPRESSIONS` index, -1 = neutral) at a weight. */
export function veilTarget(index: number, weight: number): number {
  if (index < 0) return 1;
  return 1 + (A.veil.levels[EXPRESSIONS[index]] - 1) * weight;
}

/**
 * Moves the veil toward `target`: a change ramps linearly over `veil.blend` s, and a target that changes during a
 * ramp is taken up only when the ramp ends, so the level turns at most once per `blend` s (flash limit).
 */
export function stepVeil(s: VeilState, target: number, dt: number): void {
  if (s.t < 0) {
    if (target === s.value) return;
    s.from = s.value;
    s.to = target;
    s.t = 0;
  }
  s.t += dt;
  if (s.t >= A.veil.blend) {
    s.value = s.to;
    s.t = -1;
  } else s.value = s.from + (s.to - s.from) * (s.t / A.veil.blend);
}

/** The veil's emissive intensity: its level × `eyesRest`, the cast envelope on top; constant under Reduce flashing. */
export function veilIntensity(level: number, value: number, reduceFlashing: boolean): number {
  if (reduceFlashing) return HERO_ASSETS.eyesRest;
  const base = HERO_ASSETS.eyesRest * value;
  return base + (HERO_ASSETS.eyesCast - base) * level;
}

/** Output of `faceTarget`: an index into `EXPRESSIONS` (-1 = neutral) and its weight. */
export interface FaceTarget {
  index: number;
  weight: number;
}

/**
 * The face for the base clip at `fraction` of its length: the clip's own face if it has one, else the face of the
 * highest-priority active overlay (a hit before a cast), else neutral. Writes `out` (no allocation).
 */
export function faceTarget(base: HeroBaseClip, fraction: number, active: (o: HeroOverlay) => boolean, out: FaceTarget): void {
  const f = A.baseFaces[base];
  if (f && fraction < f.until) {
    out.index = EXPRESSIONS.indexOf(f.expression);
    out.weight = f.weight;
    return;
  }
  for (const o of A.overlayFaces) {
    if (active(o.overlay)) {
      out.index = EXPRESSIONS.indexOf(o.expression);
      out.weight = o.weight;
      return;
    }
  }
  out.index = -1;
  out.weight = 0;
}

/** Moves every expression weight linearly toward its target (the chosen one to `weight`, the others to 0). */
export function stepFace(weights: Float32Array, index: number, weight: number, dt: number): void {
  const step = dt / A.expressionBlend;
  for (let i = 0; i < weights.length; i++) {
    const target = i === index ? weight : 0;
    const w = weights[i];
    weights[i] = w < target ? Math.min(target, w + step) : Math.max(target, w - step);
  }
}

/**
 * Fires once every `min`–`max` s, from its own small sequence (mulberry32 on `seed`): cosmetic timing never draws
 * from the run's seed streams, which belong to the simulation, nor from `Math.random`.
 */
export class IntervalClock {
  private state: number;
  private left: number;

  constructor(private readonly min: number, private readonly max: number, seed: number) {
    this.state = seed >>> 0;
    this.left = this.next();
  }

  private next(): number {
    let t = (this.state = (this.state + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    const u = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return this.min + (this.max - this.min) * u;
  }

  /** Advances `dt` s; true on the step an interval ends. */
  step(dt: number): boolean {
    this.left -= dt;
    if (this.left > 0) return false;
    this.left += this.next();
    return true;
  }
}

/** The game state the animator reads each frame. */
export interface HeroAnimState {
  /** Ground speed, m/s. */
  speed: number;
  alive: boolean;
  dashing: boolean;
  /** Frozen heroes stop in place, like the procedural layer. */
  frozen: boolean;
  reduceFlashing: boolean;
  /** Which way the weapon's blow goes (rotation about up); the body's own when left out. */
  facing?: number;
}

const LENGTH = new Map(HERO_CLIPS.map((c) => [c.name, c.length]));
const RUN_LENGTH = LENGTH.get('run')!;
const BASE_CLIPS = HERO_CLIPS.filter((c) => c.layer === 'base');
const OVERLAY_CLIPS = HERO_CLIPS.filter((c) => c.layer === 'overlay');

/** Additive copies of the overlay clips, made once per loaded clip and shared by every instance. */
const additiveClips = new WeakMap<THREE.AnimationClip, THREE.AnimationClip>();
export function additiveClip(clip: THREE.AnimationClip): THREE.AnimationClip {
  let a = additiveClips.get(clip);
  if (!a) {
    // The delta from the clip's first frame is added on top of the base layer (guidelines §3).
    a = THREE.AnimationUtils.makeClipAdditive(clip.clone(), 0);
    additiveClips.set(clip, a);
  }
  return a;
}

interface OverlayState {
  action: THREE.AnimationAction;
  length: number;
  /** Seconds into the overlay, or -1 when it is not playing. */
  t: number;
  pending: boolean;
  /** Stopped with the hand out (see `raise`). */
  held: boolean;
}

export interface HeroAnimatorOptions {
  /** Plays `idle_flourish` every `HERO_ANIMATION.flourish` s of idle (select and Hearth only). */
  flourish?: boolean;
  /** How the hero steps: with it, the legs follow the floor instead of the clips (`render/heroLegs.ts`). */
  gait?: GaitSpec;
  /** How the hero floats, for one who never steps (`render/heroHover.ts`). */
  hover?: HoverSpec;
}

export class HeroAnimator {
  private readonly mixer: THREE.AnimationMixer;
  private readonly bases = new Map<string, THREE.AnimationAction>();
  private readonly overlays = new Map<string, OverlayState>();
  private readonly cast: OverlayState | undefined;
  private current: HeroBaseClip = 'idle';
  private baseTime = 0;
  private oneShot: HeroOneShot | null = null;
  private restart = false;
  private running = false;
  private eyeLevel = 0;
  private sinceCast = 99;
  /** How far the casting hand is raised by a warning (0–1), before the cast itself. */
  private raised = 0;
  private readonly faceWeights = new Float32Array(EXPRESSIONS.length);
  private readonly face: FaceTarget = { index: -1, weight: 0 };
  private readonly veil: VeilState = { value: 1, from: 1, to: 1, t: -1 };
  private readonly blink: IntervalClock;
  private blinkT = -1;
  private readonly flourish: IntervalClock | null;
  /** The legs that follow the floor or hang in the air, or null while the clips have them. */
  readonly legs: HeroLegs | HeroHover | null;
  /** The weapon in the hands (render/heroWeapon.ts), for the hero who fights. */
  weapon: HeroWeapon | null = null;
  /** Share of the base layer per clip while the legs follow the floor (then idle and run are one mix by speed). */
  private readonly shares: Array<{ readonly clip: HeroBaseClip; readonly action: THREE.AnimationAction; share: number }> = [];
  /** Bound once: the face reads which overlays play without allocating a closure per frame. */
  private readonly overlayActive = (o: HeroOverlay): boolean => (this.overlays.get(o)?.t ?? -1) >= 0;

  constructor(private readonly rig: HeroRig, seed: number, options: HeroAnimatorOptions = {}) {
    this.mixer = new THREE.AnimationMixer(rig.body);
    const byName = new Map(rig.clips.map((c) => [c.name, c]));
    for (const spec of BASE_CLIPS) {
      const clip = byName.get(spec.name);
      if (!clip) continue;
      const action = this.mixer.clipAction(clip);
      action.setLoop(spec.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
      action.clampWhenFinished = true;
      this.bases.set(spec.name, action);
    }
    for (const spec of OVERLAY_CLIPS) {
      const clip = byName.get(spec.name);
      if (!clip) continue;
      const action = this.mixer.clipAction(additiveClip(clip));
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
      this.overlays.set(spec.name, { action, length: spec.length, t: -1, pending: false, held: false });
    }
    this.cast = this.overlays.get('cast');
    this.blink = new IntervalClock(A.blink.min, A.blink.max, seed * 2 + 1);
    this.flourish = options.flourish ? new IntervalClock(A.flourish.min, A.flourish.max, seed * 2 + 2) : null;
    // The legs learn the skeleton's rest pose before any clip moves it.
    this.legs = HeroLegs.of(rig.root, rig.body, options.gait, () => { this.bases.get('idle')?.play(); this.mixer.update(0); }, seed) ?? HeroHover.of(rig.root, rig.body, options.hover, seed);
    this.bases.get('idle')?.play();
    if (this.legs) for (const [name, action] of this.bases) this.shares.push({ clip: name as HeroBaseClip, action, share: name === 'idle' ? 1 : 0 });
  }

  /** The base clip playing now. */
  get base(): HeroBaseClip {
    return this.current;
  }

  /** Asks for a one-shot (entrance, select, flourish, victory, defeat); it restarts if it is already playing. */
  play(clip: HeroOneShot): void {
    this.oneShot = clip;
    this.restart = true;
  }

  /** Starts an overlay on the next update (the event's frame): cast, strike or hit. */
  trigger(overlay: HeroOverlay): void {
    if (overlay === 'strike' && this.weapon?.armed) {
      this.legs?.kick(overlay); // the arms are on the weapon
      return;
    }
    const o = this.overlays.get(overlay);
    if (o) o.pending = true;
    if (this.legs && o) this.legs.kick(overlay);
    if (overlay === 'cast') this.sinceCast = 0;
  }

  /** Holds the start of the cast (0 none, 1 the hand fully out) until the cast comes; at 0 without one the hand goes back. */
  raise(k: number): void {
    this.raised = k;
  }

  /** Effective weight of a clip's action (0 when it is not playing). */
  weightOf(name: string): number {
    const o = this.overlays.get(name);
    if (o) return o.t >= 0 ? o.action.getEffectiveWeight() : 0;
    const b = this.bases.get(name);
    return b && b.isRunning() ? b.getEffectiveWeight() : 0;
  }

  /** Playback rate of a base clip's action. */
  rateOf(name: string): number {
    return this.bases.get(name)?.getEffectiveTimeScale() ?? 0;
  }

  /** Local time of a clip's action, seconds. */
  timeOf(name: string): number {
    return (this.bases.get(name) ?? this.overlays.get(name)?.action)?.time ?? 0;
  }

  update(dt: number, s: HeroAnimState): void {
    const step = s.frozen ? 0 : dt;
    this.running = nextRunning(this.running, s.speed);
    const want = chooseBaseClip({ alive: s.alive, dashing: s.dashing, oneShot: this.oneShot, running: this.running });
    // A one-shot that loses the base layer (to a dash or death) is dropped, not resumed mid-clip.
    if (this.oneShot && want !== this.oneShot) this.oneShot = null;
    if (want !== this.current || (this.restart && want === this.oneShot)) this.switchTo(want);
    this.restart = false;
    // The floor has the legs while the hero stands or goes; a dash, a death or a scene has the whole body.
    const own = this.current === 'idle' || this.current === 'run';
    const rate = this.current === 'run' && !this.legs ? runRate(s.speed) : 1;
    if (this.legs) {
      this.legs.guard(this.weapon?.stance ?? null);
      this.legs.step(step, own);
      this.shareBase(step, own);
    } else this.bases.get(this.current)?.setEffectiveTimeScale(rate);
    this.baseTime += step * rate;

    for (const o of this.overlays.values()) {
      if (o.pending) {
        o.pending = false;
        // A raised hand throws from where it is.
        if (!o.held) {
          o.t = 0;
          o.action.reset().play();
        }
      } else if (o === this.cast && this.raised > 0) {
        if (o.t < 0) o.action.reset().play();
        o.t = o.action.time = this.raised * A.castOut;
        o.action.paused = o.held = true;
        o.action.setEffectiveWeight(1);
        this.sinceCast = 0;
        continue;
      }
      if (o.held) o.action.paused = o.held = false;
      if (o.t < 0) continue;
      o.t += step;
      const w = overlayWeight(o.t, o.length);
      o.action.setEffectiveWeight(w);
      if (o.t >= o.length) {
        o.action.stop();
        o.t = -1;
      }
    }
    this.weapon?.restore();
    this.legs?.restore();
    this.mixer.update(step);
    this.legs?.apply(own);
    this.weapon?.apply(s.facing ?? this.rig.root.rotation.y, own);

    const length = LENGTH.get(this.current) ?? 1;
    if (this.oneShot && this.baseTime >= length && !A.holds.includes(this.oneShot)) this.oneShot = null;
    if (this.flourish && this.current === 'idle' && !this.oneShot && this.flourish.step(step)) this.play('idle_flourish');

    this.updateEyes(step, s.reduceFlashing, length);
    this.updateFace(step, length);
  }

  private switchTo(to: HeroBaseClip): void {
    const next = this.bases.get(to);
    const prev = this.bases.get(this.current);
    this.current = to;
    this.baseTime = 0;
    if (!next || (this.legs && (to === 'idle' || to === 'run'))) return;
    next.reset();
    next.setEffectiveTimeScale(1);
    next.setEffectiveWeight(1);
    next.play();
    if (this.legs) next.setEffectiveWeight(0);
    else if (prev && prev !== next) prev.crossFadeTo(next, baseFade(to), false);
  }

  /** Idle and run as one mix by speed, the run in step with the feet, and linear fades to and from the other clips. */
  private shareBase(step: number, own: boolean): void {
    const run = this.legs!.run, move = step / baseFade(this.current);
    let ground = 0;
    for (const b of this.shares) if (b.clip === 'idle' || b.clip === 'run') ground += b.share;
    ground = own ? Math.min(1, ground + move) : Math.max(0, ground - move);
    for (const b of this.shares) {
      const was = b.share;
      if (b.clip === 'idle') b.share = ground * (1 - run);
      else if (b.clip === 'run') b.share = ground * run;
      else {
        b.share = !own && b.clip === this.current ? Math.min(1, was + move) : Math.max(0, was - move);
        if (b.share <= 0 && was > 0) b.action.stop();
      }
      b.action.setEffectiveWeight(b.share);
      if (b.clip === 'run') {
        if (!b.action.isRunning()) b.action.play();
        b.action.setEffectiveTimeScale(0);
        b.action.time = this.legs!.phase * RUN_LENGTH;
      }
    }
  }

  private updateEyes(step: number, reduceFlashing: boolean, length: number): void {
    this.eyeLevel = stepEyeLevel(this.eyeLevel, this.sinceCast, step);
    this.sinceCast += step;
    const eyes = this.rig.eyes;
    if (!eyes) return;
    let i: number;
    if (this.rig.veil) {
      // A faceless hero: the clip's expression sets the veil's resting glow (pipeline doc §13.2).
      faceTarget(this.current, this.baseTime / length, this.overlayActive, this.face);
      stepVeil(this.veil, veilTarget(this.face.index, this.face.weight), step);
      i = veilIntensity(this.eyeLevel, this.veil.value, reduceFlashing);
    } else i = eyeIntensity(this.eyeLevel, reduceFlashing);
    // The hit flash and i-frame glow write emissiveIntensity from baseIntensity (render/entities.ts).
    eyes.userData.baseIntensity = i;
    eyes.emissiveIntensity = i;
  }

  private updateFace(step: number, length: number): void {
    if (!this.rig.face) return;
    faceTarget(this.current, this.baseTime / length, this.overlayActive, this.face);
    stepFace(this.faceWeights, this.face.index, this.face.weight, step);
    for (let i = 0; i < EXPRESSIONS.length; i++) setFaceShape(this.rig, EXPRESSIONS[i], this.faceWeights[i]);
    if (this.blink.step(step) && this.current !== 'death') this.blinkT = 0;
    if (this.blinkT < 0) return;
    this.blinkT += step;
    const half = A.blink.length / 2;
    const lid = this.blinkT >= A.blink.length ? 0 : 1 - Math.abs(this.blinkT - half) / half;
    setBlink(this.rig, lid);
    if (this.blinkT >= A.blink.length) this.blinkT = -1;
  }

  /** Stops every action and releases the mixer's bindings for this instance (the clips stay shared). */
  dispose(): void {
    this.weapon?.dispose();
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.rig.body);
  }
}
