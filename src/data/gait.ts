/**
 * How each hero steps (docs/character-movement/PROTOTYPE_SPEC.md). Lengths are world meters, angles radians, times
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
  kick: { cast: Kick; strike: Kick; hit: Kick };
}
export interface Kick { forward: number; down: number; twist: number }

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
};
