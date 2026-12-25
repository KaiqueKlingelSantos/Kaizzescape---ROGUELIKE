/**
 * How each hero steps (docs/character-movement/PROTOTYPE_SPEC.md, HERO_GAITS.md). Lengths are world meters, angles radians, times
 * seconds. These numbers only shape the drawing: speed, aim and hits belong to the simulation (`FEEL`, `characters.ts`).
 * A hero without an entry keeps the clip-driven legs.
 */
export interface GaitSpec {
  /**
   * By ground speed (m/s), linear in between: the length of a full cycle (two steps), the share of it a foot stays
   * down, and how high the ball of the foot rises.
   */
  strides: ReadonlyArray<readonly [speed: number, length: number, duty: number, lift: number]>;
  /** The run's arms and torso: none below the first speed, all above the second (m/s). */
  run: readonly [from: number, full: number];
  /** Steps start above and stop below these ground speeds (m/s). */
  start: number;
  stop: number;
  /** Farthest a planted foot may be from under the hip before it must lift. */
  reach: number;
  /** The feet close in to this share of the standing width as the speed rises to a run. */
  narrow: number;
  /** Walking backwards takes shorter steps. */
  backStride: number;
  /** Foot angle to the floor: landing toes up, leaving on the ball, and folded back in the air at a run (toes down < 0). */
  foot: { land: number; push: number; fold: number };
  /** Hips: most they turn from the aim toward the way the hero goes, and how fast (1/s). */
  hips: { turn: number; rate: number; bob: number; side: number; roll: number; /** Meters a run stands taller than its clip. */ rise: number };
  /** The step that puts a foot back in its place: its time, height, how near is near enough, and the twist that asks for it. */
  settle: { time: number; lift: number; near: number; twist: number };
  /** The body's weight, a damped spring moved by changes of speed: natural frequency (rad/s), damping, share, most offset. */
  weight: { rate: number; damping: number; share: number; max: number };
  /** Standing: how far the weight shifts from leg to leg, and how far the head turns to look around. */
  idle: { shift: number; look: number };
  /** What a blow of the hero's own does to the hips: speed forward and down (m/s), twist (rad/s). */
  kick: Kicks;
  cloth?: ClothSpec;
}
export interface Kick { forward: number; down: number; twist: number }
export interface Kicks { cast: Kick; strike: Kick; hit: Kick }

/** What hangs from the hips and was posed for the clips' legs (`render/heroCloth.ts`). */
export interface ClothSpec {
  /**
   * Panels that turn with the legs: a front one with whatever is farthest ahead, a back one with whatever is farthest
   * behind, a side one with whatever is farthest to its side (all the way when pushed out, by `follow` when let go), `left`/`right` with that leg's foot. `counter` is the panel's
   * child that keeps its own way (a train that lies on the floor).
   */
  panels?: ReadonlyArray<{ bone: string; like: 'front' | 'back' | 'side' | 'left' | 'right'; follow: number; counter?: string }>;
  /** Threads between two bones: `at` is the far end in the rest pose (model space, m), held by the bone `to`. */
  spans?: ReadonlyArray<{ bone: string; to: string; at: readonly [number, number, number] }>;
  /** Children of the hips that do not turn with them. */
  keep?: readonly string[];
}

/** How a hero who never touches the floor moves (`render/heroHover.ts`): the legs are a pendulum under the hips. */
export interface HoverSpec {
  /** The run's pose: none below the first speed, all above the second (m/s). */
  run: readonly [from: number, full: number];
  hips: { turn: number; rate: number };
  /** How fast the run's pose comes and goes (1/s). */
  ease: { in: number; out: number };
  /** Radians the legs trail per m/s where the run's pose does not trail them already, and the most they swing. */
  trail: number;
  max: number;
  /** The legs' springs: natural frequency (rad/s) of thighs and shins, damping, radians per m/s of change in speed. */
  swing: { thigh: number; shin: number; damping: number; share: number };
  /** The body's weight in the air, as `GaitSpec.weight`. */
  weight: { rate: number; damping: number; share: number; max: number };
  /** The float: meters up and down, and to the sides. */
  float: { rise: number; side: number };
  look: number;
  kick: Kicks;
  cloth?: ClothSpec;
}

export const GAITS: Readonly<Partial<Record<string, GaitSpec>>> = {
  /** Slight, quick on the feet, wary: short fast steps, a light body that settles fast, eyes that keep looking around. */
  kaizz: {
    strides: [[0.4, 0.62, 0.68, 0.05], [2.2, 1.35, 0.58, 0.1], [4, 2.15, 0.34, 0.2], [6.4, 3.0, 0.21, 0.3], [9, 3.6, 0.18, 0.32]],
    run: [1.6, 5],
    start: 0.45, stop: 0.3,
    reach: 0.56,
    narrow: 0.6,
    backStride: 0.8,
    foot: { land: 0.22, push: -0.62, fold: -1.0 },
    hips: { turn: 1.0, rate: 14, bob: 0.014, side: 0.022, roll: 0.05, rise: 0.03 },
    settle: { time: 0.17, lift: 0.07, near: 0.05, twist: 0.6 },
    weight: { rate: 13, damping: 0.5, share: 0.16, max: 0.075 },
    idle: { shift: 0.032, look: 0.4 },
    kick: { cast: { forward: -0.7, down: 0.7, twist: 2 }, strike: { forward: 1.1, down: 1.3, twist: -8 }, hit: { forward: -1.1, down: 0.8, twist: 1.5 } },
  },
  /** Heavy, old, in chains: feet apart and long on the floor, hips that sink at every step, slow to turn, hard to move. */
  brann: {
    strides: [[0.4, 0.66, 0.72, 0.04], [2, 1.35, 0.63, 0.08], [4, 2.15, 0.43, 0.14], [5.7, 2.8, 0.32, 0.2], [9, 3.7, 0.24, 0.24]],
    run: [1.8, 5.2],
    start: 0.45, stop: 0.3,
    reach: 0.6,
    narrow: 0.85,
    backStride: 0.72,
    foot: { land: 0.28, push: -0.48, fold: -0.7 },
    hips: { turn: 0.85, rate: 9, bob: 0.028, side: 0.036, roll: 0.055, rise: 0.02 },
    settle: { time: 0.2, lift: 0.06, near: 0.06, twist: 0.75 },
    weight: { rate: 9.5, damping: 0.6, share: 0.17, max: 0.095 },
    idle: { shift: 0.04, look: 0.24 },
    kick: { cast: { forward: -0.4, down: 0.8, twist: 1.2 }, strike: { forward: 1.4, down: 1.7, twist: -5.5 }, hit: { forward: -0.5, down: 0.5, twist: 0.6 } },
    cloth: { panels: [{ bone: 'coat_tail_L', like: 'left', follow: 0.45 }, { bone: 'coat_tail_R', like: 'right', follow: 0.45 }] },
  },
  /** Proud and exact, in a long gown: a long step on one line, a quiet chest over hips that speak. */
  vessa: {
    strides: [[0.4, 0.68, 0.67, 0.04], [2.2, 1.5, 0.59, 0.07], [4, 2.35, 0.36, 0.14], [6.4, 3.3, 0.22, 0.22], [9, 3.9, 0.18, 0.24]],
    run: [1.6, 5],
    start: 0.45, stop: 0.3,
    reach: 0.6,
    narrow: 0.25,
    backStride: 0.75,
    foot: { land: 0.16, push: -0.7, fold: -0.8 },
    hips: { turn: 1.15, rate: 12, bob: 0.008, side: 0.03, roll: 0.065, rise: 0.02 },
    settle: { time: 0.18, lift: 0.05, near: 0.05, twist: 0.65 },
    weight: { rate: 11, damping: 0.75, share: 0.12, max: 0.055 },
    idle: { shift: 0.044, look: 0.18 },
    kick: { cast: { forward: -0.4, down: 0.5, twist: 2.5 }, strike: { forward: 1.2, down: 0.8, twist: -6 }, hit: { forward: -0.9, down: 0.5, twist: 1.5 } },
    cloth: {
      panels: [
        { bone: 'skirt_F', like: 'front', follow: 0.7 }, { bone: 'skirt_L', like: 'side', follow: 0.6 }, { bone: 'skirt_R', like: 'side', follow: 0.6 },
        { bone: 'skirt_B', like: 'back', follow: 0.6 }, { bone: 'train_01', like: 'back', follow: 0.6, counter: 'train_02' },
      ],
      spans: [{ bone: 'thread_a', to: 'hips', at: [-0.0837, 1.035, 0.0867] }, { bone: 'thread_b', to: 'hand_L', at: [0.6986, 1.0057, 0.026] }],
    },
  },
  /** Slight, stooped over a book: many small hurried steps, knees up, fidgets back into place at the least turn. */
  orin: {
    strides: [[0.4, 0.48, 0.7, 0.05], [2.2, 1.08, 0.6, 0.1], [4, 1.75, 0.39, 0.18], [6.4, 2.5, 0.25, 0.27], [9, 3.1, 0.2, 0.29]],
    run: [1.2, 4],
    start: 0.45, stop: 0.3,
    reach: 0.5,
    narrow: 0.75,
    backStride: 0.8,
    foot: { land: 0.2, push: -0.6, fold: -0.95 },
    hips: { turn: 0.95, rate: 16, bob: 0.018, side: 0.014, roll: 0.035, rise: 0.02 },
    settle: { time: 0.13, lift: 0.06, near: 0.04, twist: 0.42 },
    weight: { rate: 16, damping: 0.42, share: 0.13, max: 0.05 },
    idle: { shift: 0.02, look: 0.12 },
    kick: { cast: { forward: -1, down: 0.8, twist: 1.5 }, strike: { forward: 0.9, down: 1, twist: -7 }, hit: { forward: -1.5, down: 1.2, twist: 2.5 } },
    cloth: { panels: [{ bone: 'robe_L', like: 'left', follow: 0.6 }, { bone: 'robe_R', like: 'right', follow: 0.6 }] },
  },
  /** The First Weaver glides on purpose: low even steps under a gown to the floor, a head that hardly rises, slow turns. */
  ilune: {
    strides: [[0.4, 0.7, 0.7, 0.02], [2.2, 1.42, 0.64, 0.035], [4, 2.1, 0.4, 0.055], [6.4, 2.8, 0.265, 0.09], [9, 3.6, 0.215, 0.1]],
    run: [2, 6],
    start: 0.45, stop: 0.3,
    reach: 0.62,
    narrow: 0.45,
    backStride: 0.7,
    foot: { land: 0.08, push: -0.42, fold: -0.45 },
    hips: { turn: 1.1, rate: 9, bob: 0.003, side: 0.01, roll: 0.02, rise: 0.02 },
    settle: { time: 0.2, lift: 0.025, near: 0.05, twist: 0.7 },
    weight: { rate: 8, damping: 0.9, share: 0.1, max: 0.05 },
    idle: { shift: 0.018, look: 0.14 },
    kick: { cast: { forward: -0.3, down: 0.3, twist: 1 }, strike: { forward: 0.7, down: 0.5, twist: -4 }, hit: { forward: -0.8, down: 0.4, twist: 1 } },
    cloth: {
      panels: [
        { bone: 'skirt_F', like: 'front', follow: 0.7 }, { bone: 'skirt_L', like: 'side', follow: 0.6 }, { bone: 'skirt_R', like: 'side', follow: 0.6 },
        { bone: 'skirt_B', like: 'back', follow: 0.6 }, { bone: 'train_01', like: 'back', follow: 0.6, counter: 'train_02' },
      ],
    },
  },
};

export const HOVERS: Readonly<Partial<Record<string, HoverSpec>>> = {
  /** She fell upward and never landed: legs that follow late, swing past when she stops, and point where she came from. */
  sefa: {
    run: [0.8, 5.5],
    hips: { turn: 1.0, rate: 8 },
    ease: { in: 14, out: 7 },
    trail: 0.05,
    max: 0.75,
    swing: { thigh: 7.5, shin: 6, damping: 0.42, share: 0.55 },
    weight: { rate: 6.5, damping: 0.5, share: 0.1, max: 0.09 },
    float: { rise: 0.024, side: 0.018 },
    look: 0.25,
    kick: { cast: { forward: -0.6, down: 0.3, twist: 1.4 }, strike: { forward: 0.8, down: 0.4, twist: -4 }, hit: { forward: -1.2, down: -0.3, twist: 1.8 } },
    cloth: { keep: ['orbit', 'pebble_1', 'pebble_2'] },
  },
};
