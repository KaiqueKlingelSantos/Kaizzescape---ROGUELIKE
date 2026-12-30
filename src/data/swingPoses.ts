import type { WeaponClass } from './gear';

/** The foot in front (0 left, 1 right), how far (m), how much wider than at rest, and how much lower the hips (m). */
export interface Stance { readonly lead: 0 | 1; readonly long: number; readonly wide: number; readonly sink: number }

/**
 * How each kind of weapon is carried and travels through its blows (docs/equipment/MAESTRIA_PROJETO.md). Looks only: `sim/swing.ts`
 * says when, whom and how far. Every pose is written for no hero in particular: places are in arm lengths from the middle of the
 * shoulders (x to the hero's left, y up, z forward), so the same blow suits all six.
 */
export interface Pose {
  /** The main hand. */
  at: readonly [number, number, number];
  /** Where the weapon points: 0 forward, positive to the left; and how much up. Past a quarter turn it points back. */
  yaw: number;
  pitch: number;
  /** Turn about its own length: 0 has the edge leading a cut to the left, half a turn one to the right, a quarter less one down. */
  roll: number;
  /** Where the main hand and the second one hold, along the weapon (m from its grip). */
  main: number;
  off: number | null;
  /** A second hand that holds nothing (daggers: the other knife's) goes here; null leaves it to the clips. */
  hand: readonly [number, number, number] | null;
  handYaw: number;
  /** The chest's turn (to the left) and lean (forward), and the whole body's turn. */
  twist: number;
  lean: number;
  spin: number;
}
type Some = Partial<Pose>;
const pose = (...parts: Some[]): Pose => Object.assign({ at: [0, -0.4, 0.7], yaw: 0, pitch: 0, roll: 0, main: 0, off: null, hand: null, handYaw: 0, twist: 0, lean: 0, spin: 0 } as Pose, ...parts);

/** Getting ready, then through these while it deals damage (evenly spread; an `arc` takes its yaw from the blow itself). */
export interface BlowPath {
  wind: Pose;
  through: readonly Pose[];
}
export interface WeaponMotion {
  hold: 'grip' | 'palm';
  /** Which hand has it, and its size in the hand. */
  main: 'R' | 'L';
  size: number;
  /** Ends of the weapon from its grip, at size 1: what must stay out of the floor. */
  tip: number;
  butt: number;
  /** How the feet are set while it is used. */
  stance: Stance;
  /** How it is carried between blows: which way it points. */
  rest: { yaw: number; pitch: number; roll: number };
  /** Held up to grow, and held out while a spell goes. */
  gather: Pose;
  cast: Pose;
  /** One to each blow of the sequence; the last serves any that come after. */
  blows: readonly BlowPath[];
  heavy: BlowPath;
}
const path = (wind: Pose, ...through: Pose[]): BlowPath => ({ wind, through });

const DOWN = -Math.PI / 2, BACK = Math.PI;

export const WEAPON_MOTION: Readonly<Record<WeaponClass, WeaponMotion>> = {
  sword: {
    hold: 'grip', main: 'R', size: 0.95, tip: 1.26, butt: -0.25, stance: { lead: 1, long: 0.17, wide: 1.35, sink: 0.05 },
    rest: { yaw: -0.5, pitch: -0.42, roll: DOWN },
    gather: pose({ at: [-0.75, -0.3, -0.25], yaw: -2.1, pitch: 0.05, twist: -0.75, lean: 0.12, spin: -0.25 }),
    cast: pose({ at: [-0.3, -0.1, 0.85], pitch: 0.3, roll: DOWN, twist: 0.25 }),
    blows: [
      path(pose({ at: [-0.7, 0.05, 0.1], yaw: -1.4, pitch: 0.55, twist: -0.6 }), pose({ at: [-0.65, -0.2, 0.55], pitch: 0.2, twist: -0.35 }), pose({ at: [0, -0.4, 0.9], pitch: -0.02, twist: 0.15, lean: 0.12 }), pose({ at: [0.45, -0.45, 0.6], pitch: -0.12, twist: 0.55, lean: 0.1 })),
      path(pose({ at: [0.4, -0.15, 0.45], yaw: 1.3, pitch: 0.35, roll: BACK, twist: 0.6 }), pose({ at: [0.4, -0.25, 0.65], pitch: 0.12, roll: BACK, twist: 0.4 }), pose({ at: [-0.1, -0.3, 0.95], pitch: 0.02, roll: BACK, twist: -0.1, lean: 0.1 }), pose({ at: [-0.75, -0.25, 0.55], pitch: 0.12, roll: BACK, twist: -0.5, lean: 0.05 })),
      path(pose({ at: [-0.35, 0.75, -0.15], yaw: -0.5, pitch: 2.1, roll: DOWN, twist: -0.45, lean: -0.14 }), pose({ at: [-0.25, 0.65, 0.45], pitch: 1.35, roll: DOWN, twist: -0.2 }), pose({ at: [-0.1, -0.05, 0.95], pitch: 0.2, roll: DOWN, twist: 0.1, lean: 0.25 }), pose({ at: [0.05, -0.65, 0.75], pitch: -0.5, roll: DOWN, twist: 0.25, lean: 0.38 })),
    ],
    // The arm stays out to the side and the whole body turns.
    heavy: path(pose({ at: [-0.95, -0.25, 0.05], yaw: -1.75, twist: -0.3, spin: -1.4 }), pose({ at: [-0.95, -0.28, 0.15], yaw: -Math.PI / 2, lean: 0.1, spin: -Math.PI / 2 }), pose({ at: [-0.95, -0.28, 0.15], yaw: -Math.PI / 2, lean: 0.14, spin: Math.PI * 1.5 })),
  },
  dagger: {
    hold: 'grip', main: 'R', size: 1, tip: 0.7, butt: -0.17, stance: { lead: 0, long: 0.13, wide: 1.5, sink: 0.08 },
    rest: { yaw: -0.25, pitch: -0.2, roll: 0 },
    gather: pose({ at: [-0.6, -0.6, -0.2], yaw: 0.15, pitch: 0.05, hand: [0.6, -0.6, -0.2], handYaw: -0.15, lean: 0.42 }),
    cast: pose({ at: [-0.3, -0.2, 0.8], pitch: 0.2, twist: 0.25 }),
    blows: [
      path(pose({ at: [-0.6, -0.15, 0.2], yaw: -0.9, pitch: 0.1, hand: [0.45, -0.5, 0.35], handYaw: -0.4, twist: -0.4 }), pose({ at: [-0.55, -0.2, 0.55], hand: [0.45, -0.5, 0.3], handYaw: -0.4, twist: -0.25 }), pose({ at: [0.15, -0.3, 0.95], hand: [0.5, -0.5, 0.1], handYaw: -0.3, twist: 0.3, lean: 0.15 }), pose({ at: [0.4, -0.35, 0.6], hand: [0.55, -0.5, 0], handYaw: -0.2, twist: 0.5, lean: 0.12 })),
      // The other hand has this one: the main hand draws back.
      path(pose({ at: [-0.45, -0.5, 0.3], yaw: 0.4, hand: [0.6, -0.15, 0.2], handYaw: 0.9, twist: 0.4 }), pose({ at: [-0.45, -0.5, 0.3], hand: [0.55, -0.2, 0.55], twist: 0.25 }), pose({ at: [-0.5, -0.5, 0.1], hand: [-0.15, -0.3, 0.95], twist: -0.3, lean: 0.15 }), pose({ at: [-0.55, -0.5, 0], hand: [-0.4, -0.35, 0.6], twist: -0.5, lean: 0.12 })),
      path(pose({ at: [-0.65, 0.2, 0.2], yaw: -0.9, pitch: 0.35, hand: [0.65, 0.2, 0.2], handYaw: 0.9, lean: -0.1 }), pose({ at: [-0.5, 0.05, 0.7], pitch: 0.1, hand: [0.5, 0.05, 0.7], lean: 0.1 }), pose({ at: [0.12, -0.35, 0.9], pitch: -0.1, hand: [-0.12, -0.25, 0.9], lean: 0.3 }), pose({ at: [0.35, -0.55, 0.55], pitch: -0.2, hand: [-0.35, -0.5, 0.55], lean: 0.32 })),
    ],
    heavy: path(pose({ at: [-0.4, -0.4, 0.3], yaw: 0.1, hand: [0.4, -0.4, 0.3], handYaw: -0.1, lean: 0.5 }), pose({ at: [-0.2, -0.3, 0.95], yaw: 0.05, hand: [0.2, -0.3, 0.95], handYaw: -0.05, lean: 0.55 }), pose({ at: [-0.7, -0.35, 0.6], yaw: -0.8, hand: [0.7, -0.35, 0.6], handYaw: 0.8, lean: 0.4 })),
  },
  axe: {
    hold: 'grip', main: 'R', size: 1.02, tip: 0.8, butt: -0.66, stance: { lead: 0, long: 0.2, wide: 1.8, sink: 0.09 },
    rest: { yaw: -0.35, pitch: -0.62, roll: DOWN },
    gather: pose({ at: [-0.35, 0.5, -0.1], yaw: -0.3, pitch: 2.35, roll: DOWN, main: 0.1, off: -0.4, twist: -0.4, lean: -0.2 }),
    cast: pose({ at: [-0.35, -0.2, 0.75], pitch: 0.45, roll: DOWN, twist: 0.2 }),
    blows: [
      path(pose({ at: [-0.55, 0.1, 0], yaw: -2, pitch: 0.35, main: 0.1, off: -0.42, twist: -0.85, lean: -0.05 }), pose({ at: [-0.45, -0.2, 0.55], pitch: 0.12, off: -0.42, twist: -0.6 }), pose({ at: [0, -0.4, 0.85], pitch: -0.05, off: -0.42, twist: 0.1, lean: 0.2 }), pose({ at: [0.4, -0.35, 0.5], pitch: 0.05, off: -0.42, twist: 0.8, lean: 0.12 })),
      path(pose({ at: [0.35, 0, 0.3], yaw: 1.9, pitch: 0.3, roll: BACK, off: -0.42, twist: 0.85 }), pose({ at: [0.35, -0.25, 0.55], pitch: 0.1, roll: BACK, off: -0.42, twist: 0.65 }), pose({ at: [0, -0.4, 0.85], pitch: -0.05, roll: BACK, off: -0.42, twist: -0.05, lean: 0.2 }), pose({ at: [-0.5, -0.3, 0.45], pitch: 0.08, roll: BACK, off: -0.42, twist: -0.75, lean: 0.1 })),
      path(pose({ at: [-0.1, 0.85, -0.1], pitch: 2.3, roll: DOWN, main: 0.05, off: -0.4, lean: -0.25 }), pose({ at: [-0.05, 0.8, 0.4], pitch: 1.3, roll: DOWN, off: -0.4, lean: 0.05 }), pose({ at: [0, -0.62, 0.95], pitch: -0.42, roll: DOWN, main: -0.3, off: -0.58, lean: 0.62 })),
    ],
    heavy: path(pose({ at: [-0.1, 0.95, -0.1], pitch: 2.5, roll: DOWN, off: -0.4, lean: -0.3 }), pose({ at: [0, 0.8, 0.45], pitch: 1.2, roll: DOWN, off: -0.4, lean: 0.1 }), pose({ at: [0, -0.7, 0.9], pitch: -0.45, roll: DOWN, main: -0.3, off: -0.58, lean: 0.75 })),
  },
  spear: {
    hold: 'grip', main: 'R', size: 1.05, tip: 1.28, butt: -0.8, stance: { lead: 0, long: 0.27, wide: 1.2, sink: 0.08 },
    rest: { yaw: -0.15, pitch: 1.12, roll: 0 },
    gather: pose({ at: [-0.45, -0.4, -0.55], yaw: 0.1, pitch: 0.03, main: -0.25, off: 0.45, twist: -0.85, lean: 0.2 }),
    cast: pose({ at: [-0.4, -0.2, 0.7], pitch: 0.5, twist: 0.2 }),
    blows: [
      path(pose({ at: [-0.45, -0.4, -0.3], yaw: 0.08, pitch: 0.03, main: -0.2, off: 0.45, twist: -0.65 }), pose({ at: [-0.35, -0.38, 0.1], yaw: 0.05, main: -0.3, off: 0.4, twist: -0.3 }), pose({ at: [-0.1, -0.35, 0.95], main: -0.62, off: -0.05, twist: 0.5, lean: 0.3 })),
      path(pose({ at: [-0.4, 0, -0.25], yaw: 0.08, pitch: -0.1, main: -0.2, off: 0.45, twist: -0.6 }), pose({ at: [-0.3, -0.05, 0.15], yaw: 0.05, pitch: -0.1, main: -0.3, off: 0.4, twist: -0.3 }), pose({ at: [-0.1, -0.1, 0.95], pitch: -0.14, main: -0.62, off: -0.05, twist: 0.5, lean: 0.25 })),
      path(pose({ at: [-0.5, -0.45, -0.5], yaw: 0.1, pitch: 0.06, main: -0.2, off: 0.45, twist: -0.85, lean: 0.1 }), pose({ at: [-0.35, -0.4, 0.2], yaw: 0.04, main: -0.35, off: 0.35, twist: -0.2, lean: 0.25 }), pose({ at: [-0.05, -0.35, 1], main: -0.68, off: -0.1, twist: 0.65, lean: 0.42 })),
    ],
    heavy: path(pose({ at: [-0.5, -0.4, -0.65], yaw: 0.12, pitch: 0.03, main: -0.25, off: 0.45, twist: -0.95, lean: 0.2 }), pose({ at: [-0.05, -0.35, 1], main: -0.72, off: -0.15, twist: 0.75, lean: 0.5 }), pose({ at: [-0.05, -0.35, 1], main: -0.72, off: -0.15, twist: 0.75, lean: 0.5 })),
  },
  staff: {
    hold: 'grip', main: 'R', size: 0.92, tip: 1.12, butt: -0.75, stance: { lead: 0, long: 0.13, wide: 1.25, sink: 0.03 },
    rest: { yaw: -0.1, pitch: 1.3, roll: 0 },
    gather: pose({ at: [-0.25, 0.15, 0.45], yaw: 0, pitch: 1.15, main: -0.05, off: -0.4, twist: -0.2, lean: -0.1 }),
    cast: pose({ at: [-0.3, -0.15, 0.8], pitch: 0.75, twist: 0.25 }),
    blows: [
      path(pose({ at: [-0.5, 0, 0.25], yaw: -0.5, pitch: 1.35, twist: -0.4 }), pose({ at: [-0.2, -0.15, 0.9], yaw: 0.1, pitch: 0.55, twist: 0.3, lean: 0.12 })),
      path(pose({ at: [0.15, 0, 0.5], yaw: 0.7, pitch: 1.3, twist: 0.35 }), pose({ at: [-0.35, -0.12, 0.9], yaw: -0.1, pitch: 0.55, twist: -0.25, lean: 0.12 })),
      path(pose({ at: [-0.1, 0.45, 0.45], pitch: 1.5, main: -0.05, off: -0.4, lean: -0.12 }), pose({ at: [-0.08, -0.1, 0.55], pitch: 1.55, main: 0.1, off: -0.25, lean: 0.2 })),
    ],
    heavy: path(pose({ at: [-0.3, 0.2, 0.2], pitch: 1.6, off: -0.4, twist: -0.4, lean: -0.15 }), pose({ at: [-0.1, -0.2, 0.95], pitch: 0.35, off: -0.4, twist: 0.35, lean: 0.3 })),
  },
  grimoire: {
    hold: 'palm', main: 'L', size: 0.78, tip: 0.5, butt: 0, stance: { lead: 0, long: 0.1, wide: 1.2, sink: 0.02 },
    rest: { yaw: 0, pitch: 0.62, roll: 0 },
    gather: pose({ at: [0.38, -0.3, 0.6], pitch: 0.7, hand: [-0.45, 0.35, 0.55], lean: -0.05 }),
    cast: pose({ at: [0.4, -0.45, 0.5], pitch: 0.65, hand: null }),
    blows: [
      path(pose({ at: [0.4, -0.45, 0.5], pitch: 0.65, hand: [0.2, -0.05, 0.6], twist: 0.25 }), pose({ at: [0.4, -0.42, 0.5], pitch: 0.65, hand: [-0.5, -0.05, 0.85], twist: -0.2 })),
      path(pose({ at: [0.4, -0.45, 0.5], pitch: 0.65, hand: [-0.55, 0.15, 0.45], twist: -0.25 }), pose({ at: [0.4, -0.42, 0.5], pitch: 0.65, hand: [0.05, -0.2, 0.9], twist: 0.2 })),
      path(pose({ at: [0.32, -0.15, 0.55], pitch: 0.95, hand: [-0.4, 0.45, 0.4], lean: -0.15 }), pose({ at: [0.32, -0.35, 0.7], pitch: 0.6, hand: [-0.35, -0.45, 0.75], lean: 0.2 })),
    ],
    heavy: path(pose({ at: [0.35, -0.2, 0.6], pitch: 0.9, hand: [-0.35, 0.75, 0.3], lean: -0.15 }), pose({ at: [0.35, -0.4, 0.65], pitch: 0.6, hand: [-0.15, -0.55, 0.8], lean: 0.3 })),
  },
};

export const HAND_MOTION = {
  /** Share of a recovery the weapon stays where the blow left it, and how far it has gone back by the end. */
  linger: 0.3, back: 0.55,
  /** Seconds the feet stay set after the last blow. */
  guard: 0.5,
  /** Seconds for it to go back to rest, to be held out for a spell, and to come out or go away. */
  settle: 0.24, cast: 0.3,
  /** Closed fingers, thumb (rad, each joint). */
  curl: 1.25, thumb: 0.55,
  /** Least height (m) of either end over the floor. */
  floor: 0.05,
  /** Bones that hold what the hero carries by nature: put away while a hand is needed. */
  props: { R: ['key', 'needle', 'thread_a', 'thread_b', 'shuttle'], L: ['book'] },
} as const;
