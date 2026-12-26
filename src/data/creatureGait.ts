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
  /** On the go the foot rests this much farther ahead than where the model stands (a body modeled in mid-stride). */
  ahead?: number;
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
  /** The legs are in this part of the model too (it must sit still in the body). */
  part?: string;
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
  /** One side carries less than the other (0 even, 1 not at all). */
  limp?: number;
  /** No legs, a hard base this wide: it walks from edge to edge, the low edge on the floor. `round`: the tilt circles. */
  edge?: number;
  round?: boolean;
  /** Hangs in the air: how far it rises and sinks, how often, and how it tips where it goes (negative: is pulled). */
  float?: { heave: number; hz: number; tilt: number };
  /** How fast it turns to where it faces (1/s). */
  turn: number;
  /** Standing: how much it shifts its weight and looks about. */
  rest: { shift: number; look: number; hz: number };
  legs?: LegsSpec;
  /** A part that hangs or sits loose: it lags behind the body and swings back. */
  loose?: { part: string; stiff: number; damping: number; give: number; max: number };
  /** Cloth below this height comes after the body (m per m/s), swings from side to side, and settles when it stands. */
  hem?: { top: number; give: number; sway: number; /** It lies on the floor: the body bends and twists over it. */ level?: boolean };
  /** A wheel at its back (rad/s), smooth or going by ticks this wide; faster while it winds up. */
  wheel?: { rate: number; tick?: number };
  /** Bones along the body, front to back: a wave runs down them, to the side or up, this much later at each (cycles). */
  spine?: { z: readonly number[]; side: number; up: number; lag: number };
  /** A jaw that claps on every beat. */
  clap?: number;
  /** Arms swing against the feet. */
  arms?: number;
  /** A staff set down once a cycle. */
  staff?: { lift: number; swing: number };
  /** Wings instead of feet: beats per second at rest and at full speed, how far, and how hard it leans into a turn. */
  wings?: { hz: readonly [rest: number, fast: number]; amp: number; bank: number; heave: number; /** Share of the time it holds its wings still and sinks. */ glide?: number };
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

/**
 * Rib legs (render/creatures/catacombs.ts `ribLeg`), a pair per link: [x, y, z, size, left swing, right swing]. Each pair
 * steps a fifth of a cycle after the one before it.
 */
function ribs(links: ReadonlyArray<readonly [number, number, number, number, number, number]>): LegPath[] {
  return links.flatMap(([x, y, z, size, l, r], i) => both((s) => {
    const k = size / 0.17, w = s < 0 ? l : r;
    return [{ path: [[x + s * size * 0.5, y, z], [x + s * 0.27 * k, y + 0.1 * k, z + w * 0.35], [x + s * 0.42 * k, y * 0.62, z + w * 0.8], [x + s * 0.43 * k, 0, z + w * 1.25]], reach: [0.06, 0.09], at: (i * 0.2 + (s < 0 ? 0 : 0.5)) % 1 }];
  }));
}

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

  // ---------------------------------------------------------------- Catacombs
  // Drowned and lame: a strong step, a weak one, the crook set down to haul the wet shroud after it.
  lamplighter: {
    stride: [0.85, 0.12], beats: 2, bob: 0.05, roll: 0.085, yaw: 0.07, pitch: 0.06, thud: 0.03, limp: 0.65, turn: 8, rest: { shift: 0.045, look: 0.08, hz: 0.2 },
    staff: { lift: 0.1, swing: 0.16 },
    hem: { top: 0.75, give: 0.075, sway: 0.05 },
  },
  // A bell tower on three stilts: one leg at a time, the body passing high over them, the bells late.
  carillon: {
    stride: [1.1, 0.3], beats: 3, bob: 0.06, roll: 0.06, yaw: 0.06, pitch: 0.05, thud: 0.05, turn: 5.5, rest: { shift: 0.03, look: 0.04, hz: 0.16 },
    legs: {
      duty: 0.68, lift: 0.26, leash: 0.62, slack: 0.18, settle: 1.1,
      paths: [
        { path: [[-0.42, 1.93, -0.02], [-0.86, 1.05, 0.3], [-0.78, 0.07, 0.5]], reach: [0.16, 0.28], at: 0 },
        { path: [[0.02, 1.85, -0.38], [0.14, 0.95, -0.82], [0.04, 0.07, -0.92]], reach: [0.16, 0.28], at: 1 / 3 },
        { path: [[0.44, 1.8, -0.02], [0.78, 0.95, 0.24], [0.86, 0.07, 0.36]], reach: [0.16, 0.28], at: 2 / 3 },
      ],
    },
    loose: { part: 'swing', stiff: 20, damping: 1.4, give: 0.6, max: 0.28 },
  },
  // Ribs that learned to walk: each pair steps a little after the one before it, and the spine follows.
  crawler: {
    stride: [0.5, 0.12], beats: 2, bob: 0.02, roll: 0.05, yaw: 0.1, pitch: 0.03, thud: 0.02, turn: 11, rest: { shift: 0.03, look: 0.14, hz: 0.34 },
    legs: { duty: 0.62, lift: 0.12, leash: 0.32, slack: 0.1, settle: 2.2, paths: ribs([[0.03, 0.4, 0.56, 0.15, 0.12, 0.2], [0.06, 0.45, 0.32, 0.175, -0.02, 0.1], [0.05, 0.47, 0.06, 0.18, 0.1, -0.08], [0, 0.43, -0.18, 0.16, -0.12, 0.04], [-0.05, 0.35, -0.38, 0.13, -0.02, -0.12]]) },
    spine: { z: [0.75, 0.4, 0.05, -0.3, -0.6], side: 0.075, up: 0.015, lag: 0.2 },
  },
  // Half of it, in twice the hurry.
  crawlerHalf: {
    stride: [0.32, 0.09], beats: 2, bob: 0.035, roll: 0.09, yaw: 0.15, pitch: 0.07, thud: 0.03, limp: 0.4, turn: 15, rest: { shift: 0.06, look: 0.2, hz: 0.7 },
    legs: { duty: 0.56, lift: 0.1, leash: 0.27, slack: 0.09, settle: 3, paths: ribs([[0.02, 0.34, 0.2, 0.165, 0.14, 0.04], [0, 0.34, -0.05, 0.155, -0.05, 0.08], [-0.04, 0.27, -0.27, 0.125, 0.02, -0.12]]) },
    spine: { z: [0.35, 0, -0.35], side: 0.055, up: 0.02, lag: 0.28 },
  },
  // Running bent on its toes with too much on its back: the sack throws the body to each side.
  echoThief: {
    stride: [0.75, 0.2], beats: 2, bob: 0.075, roll: 0.13, yaw: 0.12, pitch: 0.05, thud: 0.035, turn: 18, rest: { shift: 0.05, look: 0.24, hz: 0.6 },
    legs: {
      duty: 0.38, lift: 0.2, leash: 0.52, slack: 0.12, settle: 2.8,
      paths: [
        { path: [[0.11, 0.48, -0.08], [0.2, 0.4, 0.2], [0.17, 0.12, 0.1]], reach: [0.08, 0.25], at: 0, ahead: -0.2 },
        { path: [[-0.02, 0.48, -0.14], [-0.16, 0.28, 0], [-0.17, 0.17, -0.34]], reach: [0.08, 0.22], at: 0.5, ahead: 0.24 },
      ],
    },
  },

  // ---------------------------------------------------------------- Citadel
  // A slow march under a flag too heavy for it: the pole goes up, comes down, the skirt is dragged up to it.
  standardBearer: {
    stride: [1.0, 0.16], beats: 1, bob: 0.05, roll: 0.07, yaw: 0.05, pitch: 0.045, thud: 0.035, turn: 8, rest: { shift: 0.03, look: 0.06, hz: 0.2 },
    staff: { lift: 0.15, swing: 0.1 },
    hem: { top: 0.8, give: 0.06, sway: 0.045 },
  },
  // Short straight steps behind the gate. The gate hardly moves: that is the point of it.
  shieldbearer: {
    stride: [0.62, 0.16], beats: 2, bob: 0.03, roll: 0.035, yaw: 0.03, pitch: 0.015, thud: 0.05, turn: 7, rest: { shift: 0.015, look: 0.03, hz: 0.2 },
    legs: { duty: 0.62, lift: 0.11, leash: 0.36, slack: 0.1, settle: 1.8, paths: both((s) => [{ path: [[0.21 * s, 0.56, -0.05], [0.24 * s, 0.38, -0.04], [0.24 * s, 0.1, 0.02]], reach: [0.12, 0.2], at: s < 0 ? 0 : 0.5 }]) },
  },
  // A siege tower on two feet: the weight goes over, and lands.
  executioner: {
    stride: [1.15, 0.36], beats: 2, bob: 0.06, roll: 0.1, yaw: 0.09, pitch: 0.035, thud: 0.09, turn: 6, rest: { shift: 0.025, look: 0.05, hz: 0.17 },
    legs: { duty: 0.58, lift: 0.18, leash: 0.56, slack: 0.16, settle: 1.3, paths: both((s) => [{ path: [[0.27 * s, 0.68, -0.02], [0.33 * s, 0.44, -0.02], [0.33 * s, 0.12, 0.02]], reach: [0.16, 0.28], at: s < 0 ? 0 : 0.5 }]) },
    arms: 0.22,
  },
  // Stone that flies: deep slow strokes, then wings held out while it sinks.
  gargoyle: {
    stride: [2.0, 0.12], beats: 1, bob: 0.02, roll: 0.03, yaw: 0.04, pitch: 0.06, thud: 0, turn: 9, rest: { shift: 0.03, look: 0.08, hz: 0.3 },
    wings: { hz: [1.2, 1.9], amp: 0.62, bank: 0.11, heave: 0.13, glide: 0.45 },
  },
  // A gallop: fore paws, hind paws, and a back that folds and opens between them.
  bloodHound: {
    stride: [0.9, 0.26], beats: 1, bob: 0.1, roll: 0.04, yaw: 0.05, pitch: 0.13, thud: 0.04, turn: 17, rest: { shift: 0.05, look: 0.2, hz: 0.5 },
    legs: {
      duty: 0.34, lift: 0.2, leash: 0.58, slack: 0.13, settle: 2.6,
      paths: [
        { path: [[0.13, 0.6, 0.24], [0.2, 0.36, 0.3], [0.17, 0.2, 0.46], [0.18, 0, 0.62]], reach: [0.1, 0.15], at: 0, ahead: -0.12 },
        { path: [[-0.13, 0.6, 0.24], [-0.2, 0.38, 0.14], [-0.18, 0.18, 0.24], [-0.2, 0, 0.34]], reach: [0.1, 0.15], at: 0.12, ahead: 0.12 },
        { path: [[0.12, 0.56, -0.46], [0.22, 0.38, -0.3], [0.19, 0.2, -0.5], [0.2, 0, -0.4]], reach: [0.12, 0.15], at: 0.5, ahead: -0.1 },
        { path: [[-0.12, 0.56, -0.46], [-0.22, 0.4, -0.42], [-0.19, 0.24, -0.68], [-0.21, 0, -0.66]], reach: [0.12, 0.15], at: 0.6, ahead: 0.1 },
      ],
    },
    spine: { z: [0.6, 0.15, -0.3, -0.75, -1.1], side: 0.02, up: 0.07, lag: 0.17 },
  },

  // ---------------------------------------------------------------- Ruins
  // A word in the wind: it turns about itself and never lies flat.
  wanderingGlyph: {
    stride: [1.5, 0.14], beats: 1, bob: 0.02, roll: 0.1, yaw: 0.22, pitch: 0.05, thud: 0, turn: 10, rest: { shift: 0.06, look: 0.14, hz: 0.4 },
    float: { heave: 0.08, hz: 0.5, tilt: 0.14 },
  },
  // A marble drum walked across a room, corner by corner, by nobody.
  prismSentinel: {
    stride: [1.05, 0.2], beats: 2, bob: 0, roll: 0.075, yaw: 0.2, pitch: 0, thud: 0.035, edge: 0.52, turn: 5, rest: { shift: 0, look: 0.05, hz: 0.15 },
  },
  // Too heavy for its feet: it bounds, front clasps, back clasps, and the cover claps shut on each.
  bibliophage: {
    stride: [0.6, 0.12], beats: 1, bob: 0.07, roll: 0.04, yaw: 0.07, pitch: 0.12, thud: 0.03, turn: 9, rest: { shift: 0.03, look: 0.1, hz: 0.3 },
    legs: {
      duty: 0.5, lift: 0.13, leash: 0.34, slack: 0.1, settle: 2,
      paths: both((s) => ([[0.36, 0], [-0.36, 0.5]] as const).map(([z, at]): LegPath => ({ path: [[0.4 * s, 0.27, z * 0.8], [0.54 * s, 0.2, z * 1.02], [0.5 * s, 0.05, z * 1.06]], reach: [0.08, 0.16], at: at + (s < 0 ? 0 : 0.08) }))),
    },
    clap: 0.22,
  },
  // Paper: a flurry of wings, a glide, a drop. It has never flown straight.
  paperBird: {
    stride: [1.6, 0.08], beats: 1, bob: 0.03, roll: 0.17, yaw: 0.15, pitch: 0.09, thud: 0, turn: 14, rest: { shift: 0.09, look: 0.16, hz: 0.9 },
    wings: { hz: [3, 5], amp: 0.85, bank: 0.12, heave: 0.05, glide: 0.35 },
  },
  // It does not walk, it proceeds. The pages at its hem are the only thing in a hurry.
  scribe: {
    stride: [1.3, 0.1], beats: 1, bob: 0.015, roll: 0.02, yaw: 0.05, pitch: 0.02, thud: 0, turn: 9.5, rest: { shift: 0.015, look: 0.08, hz: 0.25 },
    float: { heave: 0.02, hz: 0.3, tilt: 0.05 },
    hem: { top: 0.9, give: 0.07, sway: 0.03 },
    arms: 0.1,
  },

  // ---------------------------------------------------------------- Void
  // An explosion running backwards is not going anywhere: it is pulled there, in tugs.
  inverseShard: {
    stride: [0.95, 0.14], beats: 1, bob: 0.05, roll: 0.03, yaw: 0.12, pitch: 0.09, thud: 0.03, turn: 13, rest: { shift: 0.04, look: 0.12, hz: 0.45 },
    float: { heave: 0.06, hz: 0.6, tilt: -0.16 },
  },
  // A mouth hauled along on four claws.
  lightDevourer: {
    stride: [0.72, 0.22], beats: 2, bob: 0.03, roll: 0.075, yaw: 0.06, pitch: 0.05, thud: 0.06, turn: 7, rest: { shift: 0.03, look: 0.07, hz: 0.22 },
    legs: {
      duty: 0.62, lift: 0.1, leash: 0.38, slack: 0.12, settle: 1.6,
      paths: both((s) => ([[0.36, 0], [-0.36, 0.5]] as const).map(([z, at]): LegPath => ({ path: [[0.36 * s, 0.24, z * 0.8], [0.5 * s, 0.16, z], [0.55 * s, 0.03, z * 1.18]], reach: [0.09, 0.18], at: (at + (s < 0 ? 0 : 0.5)) % 1 }))),
    },
  },
  // Nobody in the robe and nothing holding it: it drifts, and what has come undone drifts after it.
  unthreadedWeaver: {
    stride: [1.35, 0.12], beats: 1, bob: 0.03, roll: 0.05, yaw: 0.08, pitch: 0.04, thud: 0, turn: 10, rest: { shift: 0.04, look: 0.12, hz: 0.28 },
    float: { heave: 0.045, hz: 0.38, tilt: 0.1 },
    hem: { top: 0.62, give: 0.12, sway: 0.07 },
    arms: 0.14,
  },
  // Like a coin about to lie down: the tilt goes round the base and never finishes.
  brokenHourglass: {
    stride: [1.4, 0.3], beats: 1, bob: 0, roll: 0.085, yaw: 0.1, pitch: 0.085, thud: 0.065, edge: 0.6, round: true, turn: 5, rest: { shift: 0, look: 0.04, hz: 0.14 },
  },
};
