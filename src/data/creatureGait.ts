import type { EnemyShape } from './enemies';

/**
 * How each creature moves (docs/character-movement/CREATURE_GAITS.md). The view reads these numbers; the simulation
 * knows nothing of them. Lengths in model meters, angles in radians, models face +z. A creature without an entry keeps
 * the plain bob.
 */
type P3 = readonly [x: number, y: number, z: number];

/** A leg inside the body's mesh: the way from the hip to the foot, and how far around it the leg reaches at each end. The way
 * ends at the ankle: whatever is past it moves with the foot in one piece. */
export interface LegPath {
  path: readonly P3[];
  reach: readonly [hip: number, foot: number];
  /** When it steps, as a share of the cycle. */
  at: number;
}

export interface LegsSpec {
  paths: readonly LegPath[];
  /** Share of the cycle a foot stays down. */
  duty: number;
  lift: number;
  /** A foot farther than this from where it rests is pulled along. */
  leash: number;
  /** Standing: how far a foot may be from its place before it steps back, and how fast (cycles per second). */
  slack: number;
  settle: number;
}

export interface CreatureGait {
  /** Way covered in one cycle: base, and what each m/s adds. */
  stride: readonly [base: number, perSpeed: number];
  /** The body at full speed. `beats`: how many times a cycle it goes down (feet landing together count once). */
  beats: number;
  bob: number;
  roll: number;
  yaw: number;
  pitch: number;
  /** How flat the body gets when a beat lands. */
  thud: number;
  /** Leaves the ground between beats, this high. */
  hop?: number;
  /** How fast it turns to where it faces (1/s). */
  turn: number;
  /** Standing: how much it shifts its weight and looks about. */
  rest: { shift: number; look: number; hz: number };
  legs?: LegsSpec;
  /** A part that hangs or sits loose: it lags behind the body and swings back. */
  loose?: { part: string; stiff: number; damping: number; give: number; max: number };
  /** Arms swing against the feet. */
  arms?: number;
  /** A staff set down once a cycle. */
  staff?: { lift: number; swing: number };
  /** Wings instead of feet: beats per second at rest and at full speed, how far, and how hard it leans into a turn. */
  wings?: { hz: readonly [rest: number, fast: number]; amp: number; bank: number; heave: number };
}

const both = (f: (side: 1 | -1) => LegPath[]): LegPath[] => [...f(-1), ...f(1)];

/** Barkhide's six roots (render/creatures/forest.ts), in two sets of three. */
const BARK_ROOTS = ([[0.55, 0.46], [1.25, 0.34], [2.0, 0.42], [2.75, 0.5], [3.9, 0.42], [5.2, 0.44]] as const).map(([a, len], i): LegPath => {
  const c = Math.cos(a), s = Math.sin(a);
  return { path: [[c * 0.38, 0.5, s * 0.34], [c * 0.62, 0.24, s * 0.55], [c * (0.66 + len * 0.6) - s * 0.05, 0.08, s * (0.58 + len * 0.6)], [c * (0.66 + len) + s * 0.1, 0, s * (0.58 + len)]], reach: [0.2, 0.17], at: (i % 2) * 0.5 };
});

/** The Sporecaster's six threads creeping from under the hem. */
const HYPHAE = ([[0.4, 0.24], [1.3, 0.2], [2.3, 0.28], [3.5, 0.2], [4.6, 0.26], [5.6, 0.18]] as const).map(([a, len], i): LegPath => {
  const c = Math.cos(a), s = Math.sin(a);
  return { path: [[c * 0.27, 0.09, s * 0.25], [c * 0.4, 0.05, s * 0.38], [c * (0.33 + len) + s * 0.07, 0, s * (0.31 + len)]], reach: [0.05, 0.07], at: (i * 2 % 6) / 6 + (i > 2 ? 1 / 6 : 0) };
});

export const CREATURE_GAITS: Partial<Record<EnemyShape, CreatureGait>> = {
  // A thorn imp in a hurry: a nervous trot, the pod bouncing on bent legs.
  thornling: {
    stride: [0.5, 0.16], beats: 2, bob: 0.075, roll: 0.07, yaw: 0.09, pitch: 0.06, thud: 0.07, turn: 18, rest: { shift: 0.05, look: 0.16, hz: 0.55 },
    legs: {
      duty: 0.56, lift: 0.16, leash: 0.42, slack: 0.13, settle: 2.6,
      paths: both((s) => [
        { path: [[0.24 * s, 0.42, 0.1], [0.46 * s, 0.56, 0.2], [0.52 * s, 0.3, s < 0 ? 0.42 : 0.36], [0.45 * s, 0.05, s < 0 ? 0.48 : 0.42]], reach: [0.09, 0.2], at: s < 0 ? 0 : 0.5 },
        { path: [[0.18 * s, 0.38, -0.2], [0.42 * s, 0.44, -0.3], [0.42 * s, 0.18, -0.42], [0.4 * s, 0.03, -0.3]], reach: [0.09, 0.18], at: s < 0 ? 0.55 : 0.05 },
      ]),
    },
  },
  // An old hermit dragging a robe: it sways from side to side and the hat comes after.
  sporecaster: {
    stride: [0.4, 0.09], beats: 2, bob: 0.03, roll: 0.1, yaw: 0.05, pitch: 0.03, thud: 0.03, turn: 10, rest: { shift: 0.045, look: 0.1, hz: 0.28 },
    legs: { duty: 0.62, lift: 0.05, leash: 0.24, slack: 0.09, settle: 2.1, paths: HYPHAE },
    loose: { part: 'cap', stiff: 70, damping: 6, give: 0.9, max: 0.3 },
  },
  // A hunter close to the ground: long flat strides, the body hardly rising.
  duskstalker: {
    stride: [0.7, 0.24], beats: 2, bob: 0.03, roll: 0.045, yaw: 0.12, pitch: 0.04, thud: 0.02, turn: 18.6, rest: { shift: 0.035, look: 0.2, hz: 0.4 },
    legs: {
      duty: 0.4, lift: 0.17, leash: 0.5, slack: 0.12, settle: 2.2,
      paths: both((s) => [{ path: [[0.14 * s, 0.57, -0.14], [0.14 * s, 0.29, 0.05], [0.14 * s, 0.04, -0.1]], reach: [0.075, 0.27], at: s < 0 ? 0 : 0.5 }]),
    },
  },
  // A walking stump: the weight goes from one side to the other and lands.
  barkhide: {
    stride: [1.0, 0.27], beats: 2, bob: 0.05, roll: 0.105, yaw: 0.08, pitch: 0.035, thud: 0.1, turn: 6.5, rest: { shift: 0.03, look: 0.05, hz: 0.18 },
    legs: { duty: 0.58, lift: 0.15, leash: 0.5, slack: 0.16, settle: 1.7, paths: BARK_ROOTS },
    arms: 0.34,
  },
  // It does not walk so much as arrive: a slow wave under the robe, the staff set down on every beat.
  shaman: {
    stride: [1.0, 0.18], beats: 1, bob: 0.045, roll: 0.045, yaw: 0.05, pitch: 0.05, thud: 0.02, turn: 9, rest: { shift: 0.03, look: 0.1, hz: 0.24 },
    staff: { lift: 0.13, swing: 0.2 },
  },
  gloomwing: {
    stride: [2.2, 0.1], beats: 1, bob: 0.05, roll: 0.05, yaw: 0.04, pitch: 0.05, thud: 0, turn: 12, rest: { shift: 0.05, look: 0.14, hz: 0.5 },
    wings: { hz: [2.1, 3.4], amp: 0.72, bank: 0.13, heave: 0.09 },
  },
  // A seed pod with a lit fuse: it can only hop.
  bramblebomb: {
    stride: [0.55, 0.12], beats: 1, bob: 0, roll: 0.09, yaw: 0.14, pitch: 0.12, thud: 0.09, hop: 0.24, turn: 16, rest: { shift: 0.06, look: 0.12, hz: 0.7 },
  },
  // Light on thin legs: four separate footfalls, the lantern following late.
  lanternStag: {
    stride: [0.85, 0.15], beats: 2, bob: 0.035, roll: 0.03, yaw: 0.04, pitch: 0.035, thud: 0.015, turn: 9.5, rest: { shift: 0.02, look: 0.12, hz: 0.22 },
    legs: {
      duty: 0.6, lift: 0.2, leash: 0.52, slack: 0.12, settle: 1.6,
      paths: both((s) => ([[0.36, 0.25], [-0.4, 0]] as const).map(([z, at]): LegPath => ({ path: [[0.15 * s, 0.82, z], [0.15 * s, 0.08, z]], reach: [0.075, 0.16], at: (at + (s < 0 ? 0 : 0.5)) % 1 }))),
    },
    loose: { part: 'lantern', stiff: 38, damping: 2.6, give: 0.55, max: 0.45 },
  },
};
