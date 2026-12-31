import type { AttackKind, EnemyDef } from './enemies';
import { CREATURE_GAITS, type CreatureGait, type LegPath } from './creatureGait';

/**
 * How each boss carries itself (docs/character-movement/BOSS_PRESENCE.md): its walk, its posture in each phase and the
 * whole-body pose of every blow. Looks only: the simulation knows nothing of them. Angles in radians, lengths in model
 * meters; models face +z.
 */
type P3 = readonly [x: number, y: number, z: number];

/** Added to the standing body. `lean`: forward; `side`: to its −x side; `twist`: toward +x. */
export interface BossPose {
  lean?: number;
  side?: number;
  twist?: number;
  y?: number;
  /** The arms at −x and +x, turned about their shoulders (about x: negative lifts them forward). */
  L?: P3;
  R?: P3;
}

export interface BossPoses {
  /** Posture in phases 1, 2 and 3. */
  stance: readonly [BossPose, BossPose, BossPose];
  /** Drawn up: when it arrives and when a new phase begins. */
  rise: BossPose;
  /** Put out, fallen open or dead. */
  down: BossPose;
  /** Per kind of attack: drawn back when the warning ends, and struck. */
  acts: Partial<Record<AttackKind, readonly [wind: BossPose, hit: BossPose]>>;
}

export interface BossPresence extends CreatureGait, BossPoses {
  /** While it winds up it turns this many times faster. */
  aim: number;
  /** Its own ending: how long it takes (s) and the share of it the body stays whole. Without one, FEEDBACK.death.bossDissolve. */
  end?: { time: number; hold: number };
  /** `L` and `R` move a pair of loose hands (m) instead of turning arms. */
  hands?: boolean;
}

const TAU = Math.PI * 2;
/** The same pose for both arms: `out` spreads them. */
const arms = (x: number, out = 0, y = 0): Pick<BossPose, 'L' | 'R'> => ({ L: [x, y, -out], R: [x, -y, out] });

/** Thornveil's eight crawling roots (render/creatures/forest.ts `crawl`), stepping in a wave from side to side. */
const CRAWL: readonly LegPath[] = ([
  [[0.98, 0.3, 0.21], [1.55, 0.16, 0.14], [1.92, 0.2, 0.33], [2.2, 0.07, 0.67], [2.5, 0, 0.66]],
  [[0.35, 0.3, 0.94], [0.34, 0.16, 1.39], [0.56, 0.2, 1.65], [0.88, 0.07, 1.82], [0.9, 0, 2.05]],
  [[-0.42, 0.3, 0.91], [-0.31, 0.16, 1.43], [-0.65, 0.2, 1.68], [-1.16, 0.07, 1.74], [-1.17, 0, 2.02]],
  [[-0.92, 0.3, 0.38], [-1.5, 0.16, 0.25], [-1.79, 0.2, 0.6], [-1.89, 0.07, 1.16], [-2.2, 0, 1.15]],
  [[-0.9, 0.3, -0.43], [-1.42, 0.16, -0.41], [-1.68, 0.2, -0.7], [-1.8, 0.07, -1.12], [-2.07, 0, -1.15]],
  [[-0.43, 0.3, -0.9], [-0.34, 0.16, -1.4], [-0.65, 0.2, -1.62], [-1.12, 0.07, -1.69], [-1.12, 0, -1.95]],
  [[0.38, 0.3, -0.92], [0.24, 0.16, -1.44], [0.57, 0.2, -1.7], [1.09, 0.07, -1.77], [1.08, 0, -2.05]],
  [[0.87, 0.3, -0.49], [1.43, 0.16, -0.44], [1.67, 0.2, -0.8], [1.71, 0.07, -1.33], [2.01, 0, -1.36]],
] as const).map((path, i) => ({ path, reach: [0.2, 0.2], at: (i * 3 % 8) / 8 }));

export const BOSS_PRESENCE: Readonly<Record<string, BossPresence>> = {
  // A tree that refuses to be one: eight roots haul the trunk along. Torn free in phase 3, it stands on them.
  'enemy.warden': {
    stride: [1.05, 0.28], beats: 2, bob: 0.05, roll: 0.055, yaw: 0.07, pitch: 0.03, thud: 0.06, turn: 3.6, aim: 1.6, rest: { shift: 0.022, look: 0.05, hz: 0.12 },
    legs: { duty: 0.64, lift: 0.28, leash: 0.75, slack: 0.22, settle: 1.1, paths: CRAWL, part: 'tendrils' },
    hem: { top: 1.5, give: 0.03, sway: 0.03, level: true },
    arms: 0.12,
    stance: [{ lean: 0.04 }, { lean: 0.09, y: 0.04, ...arms(-0.08, 0.1) }, { lean: 0.13, y: 0.42, ...arms(-0.16, 0.18) }],
    rise: { lean: -0.2, y: 0.16, ...arms(-0.9, 0.75) },
    down: { lean: 0.3, side: 0.08, y: -0.18, ...arms(0.35, 0.1) },
    // Goes to its knees with all three lamps lit, and only then lets go.
    end: { time: 1.6, hold: 0.5 },
    acts: {
      // Both hands go up, and the ground answers when they come down.
      rootSlam: [{ lean: -0.17, y: 0.12, ...arms(-1.35, 0.25) }, { lean: 0.27, y: -0.12, ...arms(-0.25, 0.05) }],
      // On his knees, one arm in the ground to the shoulder: what he sends comes up somewhere else.
      rootHunt: [{ lean: 0.1, side: -0.14, twist: 0.3, y: -0.1, R: [-1.1, 0, 0.5], L: [0.3, 0, -0.25] }, { lean: 0.32, side: 0.14, twist: -0.32, y: -0.28, R: [0.12, 0, 0.12], L: [0.55, 0, -0.55] }],
      // The right arm hauls a bough up behind him and throws it down.
      bough: [{ lean: -0.2, y: 0.14, twist: 0.3, R: [-2.3, 0, 0.35], L: [0.25, 0, -0.4] }, { lean: 0.3, y: -0.16, twist: -0.25, R: [-0.55, 0, 0.1], L: [0.4, 0, -0.5] }],
      // Stands like the tree he was, arms wide over everything he keeps.
      lanterns: [{ lean: -0.13, y: 0.24, ...arms(-0.55, 1.25) }, { lean: -0.05, y: 0.12, ...arms(-0.25, 1.4) }],
      // Folds over its heart, and bursts.
      radial: [{ lean: 0.2, y: -0.14, ...arms(-0.35, -0.35) }, { lean: -0.16, y: 0.12, ...arms(-0.35, 0.95) }],
      swipe: [{ lean: -0.05, side: -0.08, twist: 0.5, R: [0.35, 0, 1.0], L: [-0.3, 0, 0] }, { lean: 0.17, side: 0.08, twist: -0.5, R: [-0.95, 0, -0.25], L: [0.35, 0, -0.35] }],
      // Pulls a wall up out of the floor by its roots.
      rootwall: [{ lean: 0.28, y: -0.16, ...arms(0.2, 0.15) }, { lean: -0.2, y: 0.14, ...arms(-1.5, 0.35) }],
      summon: [{ lean: -0.12, ...arms(-0.5, 0.6) }, { lean: -0.2, y: 0.1, ...arms(-0.95, 0.95) }],
      vineSweep: [{ lean: -0.04, twist: -0.42, L: [0.3, 0, -0.8], R: [-0.7, 0, 0.1] }, { lean: 0.16, twist: 0.3, L: [-1.2, 0, 0.1], R: [0.2, 0, 0.3] }],
      spiral: [{ lean: 0.12, twist: -0.5, y: -0.1, ...arms(-0.5, -0.2) }, { lean: -0.09, twist: 0.35, y: 0.08, ...arms(-0.65, 0.8) }],
    },
  },
  // A drowned giant under its own bell: one leg drags, a hand on the floor takes the weight, the bell comes late.
  'enemy.morvane': {
    stride: [1.15, 0.3], beats: 2, bob: 0.06, roll: 0.08, yaw: 0.08, pitch: 0.055, thud: 0.055, limp: 0.55, turn: 3.5, aim: 1.6, rest: { shift: 0.028, look: 0.05, hz: 0.13 },
    hem: { top: 1.6, give: 0.09, sway: 0.05, level: true },
    loose: { part: 'swing', stiff: 16, damping: 1.5, give: 0.7, max: 0.36 },
    arms: 0.16,
    stance: [{ lean: 0.02 }, { lean: 0.07, side: 0.03, ...arms(-0.05, 0.08) }, { lean: 0.12, side: -0.04, y: -0.05, ...arms(-0.12, 0.16) }],
    rise: { lean: -0.24, y: 0.14, ...arms(-0.7, 0.5) },
    down: { lean: 0.32, side: -0.1, y: -0.2, ...arms(0.4, 0.1) },
    // Down on its hands while the bell rings once more by itself.
    end: { time: 1.6, hold: 0.55 },
    acts: {
      // One hand takes the bell by its lip and slings it over the shoulder; the chain drags the giant after it.
      bellThrow: [{ lean: -0.2, side: -0.14, twist: -0.55, y: 0.06, R: [-2.4, 0, 0.5], L: [0.35, 0, -0.35] }, { lean: 0.31, side: 0.1, twist: 0.5, y: -0.14, R: [-1.2, 0, -0.15], L: [0.45, 0, -0.6] }],
      // Both palms to the floor: the room answers through them.
      resonance: [{ lean: -0.12, y: 0.06, ...arms(-0.95, 0.55) }, { lean: 0.33, y: -0.3, ...arms(0.1, 0.45) }],
      // Holds the bell shut with both arms, folded over its own silence; then lets go of everything.
      hush: [{ lean: 0.3, y: -0.24, ...arms(-2.2, -0.35, 0.3) }, { lean: -0.3, y: 0.16, ...arms(-0.4, 1.1) }],
      // The whole back throws the bell.
      ringWave: [{ lean: -0.24, y: 0.1, ...arms(-0.35, 0.25) }, { lean: 0.26, y: -0.12, ...arms(0.15, 0.1) }],
      swipe: [{ lean: -0.04, side: -0.08, twist: 0.5, R: [0.4, 0, 0.75], L: [0.1, 0, 0] }, { lean: 0.17, side: 0.07, twist: -0.52, R: [-0.6, 0, -0.35], L: [0.3, 0, -0.3] }],
      rootSlam: [{ lean: -0.16, y: 0.1, ...arms(-1.05, 0.15) }, { lean: 0.3, y: -0.14, ...arms(0.05, 0.05) }],
      // Calls the drowned up with open palms.
      summon: [{ lean: 0.22, y: -0.12, ...arms(0.25, 0.3) }, { lean: -0.12, y: 0.06, ...arms(-0.7, 0.7) }],
      radial: [{ lean: 0.14, twist: -0.3, y: -0.08, ...arms(-0.2, -0.25) }, { lean: -0.12, twist: 0.15, y: 0.06, ...arms(-0.3, 0.8) }],
      // Listens; then the bell gives back what it heard.
      echoReplay: [{ lean: 0.08, side: 0.16, L: [-0.9, 0, 0.2], R: [0.1, 0, 0.2] }, { lean: -0.18, side: -0.05, ...arms(-0.45, 0.45) }],
    },
  },
  // Red wax burned thin: it never holds still, like the flame it feeds.
  'enemy.wax_ember': {
    stride: [0.8, 0.13], beats: 2, bob: 0.035, roll: 0.075, yaw: 0.08, pitch: 0.05, thud: 0.02, turn: 9, aim: 1.4, rest: { shift: 0.085, look: 0.13, hz: 0.8 },
    hem: { top: 0.9, give: 0.08, sway: 0.05, level: true },
    arms: 0.2,
    stance: [{}, { lean: 0.07, y: 0.03 }, { lean: -0.05, y: 0.07, ...arms(-0.1, 0.2) }],
    rise: { lean: -0.22, y: 0.14, ...arms(-1.1, 0.6) },
    down: { lean: 0.33, side: 0.14, y: -0.22, ...arms(0.35, 0) },
    acts: {
      // Draws the flame in and breathes it out.
      beamSweep: [{ lean: -0.26, y: 0.08, ...arms(0.5, 0.5) }, { lean: 0.24, y: -0.03, ...arms(-1.0, 0.15) }],
      volley: [{ lean: -0.16, twist: 0.3, R: [0.75, 0, 0.35], L: [-0.4, 0, 0] }, { lean: 0.2, twist: -0.25, R: [-1.35, 0, 0], L: [0.4, 0, -0.2] }],
      // Turns her back, gathers herself up tall, and lets it out of her with both arms flung wide.
      vigil: [{ lean: 0.2, y: -0.12, ...arms(-0.3, -0.1) }, { lean: -0.14, y: 0.16, ...arms(-0.7, 1.15) }],
    },
  },
  // Pale wax that melted wide: it goes in surges, flattens, and gathers itself.
  'enemy.wax_tallow': {
    stride: [0.72, 0.1], beats: 1, bob: 0.05, roll: 0.05, yaw: 0.03, pitch: 0.08, thud: 0.12, turn: 4.4, aim: 1.5, rest: { shift: 0.025, look: 0.04, hz: 0.14 },
    hem: { top: 1.2, give: 0.1, sway: 0.03, level: true },
    arms: 0.12,
    stance: [{ lean: 0.03 }, { lean: 0.09, y: -0.05, ...arms(0, 0.12) }, { lean: -0.03, y: -0.08, ...arms(-0.1, 0.25) }],
    rise: { lean: -0.17, y: 0.12, ...arms(-0.8, 0.6) },
    down: { lean: 0.22, side: -0.08, y: -0.3, ...arms(0.25, 0.25) },
    acts: {
      // Falls on it with everything it has.
      slam: [{ lean: -0.22, y: 0.16, ...arms(-1.3, 0.3) }, { lean: 0.32, y: -0.16, ...arms(-0.5, 0.2) }],
      wall: [{ lean: 0.18, y: -0.14, ...arms(0.35, 0.1) }, { lean: -0.12, y: 0.1, ...arms(-1.0, 0.55) }],
      // Sinks into himself until only the pool is left, and comes up out of it.
      surge: [{ lean: 0.12, y: -0.5, ...arms(0.3, 0.3) }, { lean: 0.1, y: -2.3, ...arms(-0.6, 0.7) }],
      // Both hands pushed down, then drawn up and apart: a wall follows each of them.
      channel: [{ lean: 0.24, y: -0.18, ...arms(-0.5, -0.05) }, { lean: -0.16, y: 0.14, ...arms(-0.9, 1.1) }],
    },
  },
  // A duelist: a measured step, a straight back, the cape a moment behind. The lunge is her whole body behind the point.
  'enemy.hemora': {
    stride: [1.05, 0.22], beats: 2, bob: 0.025, roll: 0.025, yaw: 0.08, pitch: 0.015, thud: 0.015, turn: 10, aim: 1.4, rest: { shift: 0.018, look: 0.07, hz: 0.2 },
    hem: { top: 1.45, give: 0.06, sway: 0.05, level: true },
    loose: { part: 'cape', stiff: 34, damping: 5, give: 0.5, max: 0.4 },
    arms: 0.07,
    stance: [{ lean: -0.03, twist: -0.12 }, { lean: 0.04, twist: -0.2, L: [0, 0, -0.2] }, { lean: 0.11, twist: -0.08, y: -0.04, L: [-0.15, 0, -0.35], R: [0.1, 0, 0.12] }],
    rise: { lean: -0.17, y: 0.1, L: [-0.6, 0, -0.9], R: [-1.0, 0, 0.35] },
    down: { lean: 0.2, y: -0.42, L: [-0.55, 0, 0.45], R: [-0.95, 0, -0.35] },
    acts: {
      // The blade goes back past the hip; then she is behind it.
      lunge: [{ lean: -0.15, twist: 0.6, y: -0.12, R: [0.75, 0, 0.2], L: [-0.8, 0, -0.1] }, { lean: 0.32, twist: -0.4, y: -0.1, R: [-0.45, 0, -0.05], L: [0.85, 0, -0.45] }],
      swipe: [{ lean: -0.06, twist: -0.55, R: [-0.5, -0.9, 0], L: [0.3, 0, -0.35] }, { lean: 0.13, twist: 0.5, R: [-0.35, 0.9, 0.3], L: [0.45, 0, -0.5] }],
      // Opens her hand and lets it fly.
      crescents: [{ lean: -0.1, twist: -0.35, L: [-0.6, 0.9, 0.35], R: [0.25, 0, 0.15] }, { lean: 0.12, twist: 0.3, L: [-0.9, -0.7, -0.5], R: [0.4, 0, 0.3] }],
      summon: [{ lean: 0.18, y: -0.08, L: [-0.2, 0, 0.2], R: [0.3, 0, 0.1] }, { lean: -0.16, y: 0.08, L: [-0.4, 0, -1.2], R: [-0.3, 0, 0.9] }],
      // The blade to the sky, and it rains.
      bloodRain: [{ lean: -0.2, y: 0.08, R: [-1.9, 0, 0.1], L: [0.2, 0, -0.5] }, { lean: 0.18, y: -0.06, R: [0.1, 0, 0.35], L: [0.3, 0, -0.3] }],
      // Salutes, then stands side on behind the upright blade, the free hand at her back.
      guard: [{ lean: -0.1, y: 0.1, twist: -0.15, R: [-1.75, 0, -0.2], L: [0.35, 0, -0.1] }, { lean: 0.05, twist: -0.5, y: -0.05, R: [-1.05, 0.35, -0.25], L: [0.7, 0, 0.1] }],
      // Nine blades stand up behind her as she opens her arms.
      watches: [{ lean: -0.24, y: 0.16, R: [-0.5, 0, 1.0], L: [-0.5, 0, -1.0] }, { lean: 0.12, twist: -0.3, y: -0.05, R: [-0.7, 0, 0.1], L: [0.5, 0, -0.3] }],
    },
    // Relieved of her watch: she goes down on one knee behind the blade she presents, and only then comes apart.
    end: { time: 1.6, hold: 0.55 },
  },
  // A hunchback of books: he goes bent, and the wheel of hands behind him goes by ticks.
  'enemy.archivist': {
    stride: [1.2, 0.14], beats: 1, bob: 0.03, roll: 0.05, yaw: 0.07, pitch: 0.045, thud: 0.02, turn: 5, aim: 1.5, rest: { shift: 0.025, look: 0.09, hz: 0.16 },
    hem: { top: 1.4, give: 0.08, sway: 0.035, level: true },
    arms: 0.05,
    wheel: { rate: 0.5, tick: TAU / 24 },
    stance: [{ lean: 0.03 }, { lean: 0.09, side: 0.03, ...arms(-0.05, 0.08) }, { lean: -0.05, y: 0.05, ...arms(-0.15, 0.2) }],
    rise: { lean: -0.2, y: 0.12, ...arms(-0.75, 0.55) },
    down: { lean: 0.3, side: 0.1, y: -0.18, ...arms(0.45, 0.05) },
    acts: {
      // The page is read bent over it, and thrown off it.
      volley: [{ lean: 0.24, y: -0.08, ...arms(-0.1, -0.15) }, { lean: -0.14, y: 0.06, ...arms(-0.85, 0.2) }],
      radial: [{ lean: 0.2, side: 0.08, y: -0.1, ...arms(-0.3, 0.1) }, { lean: -0.17, y: 0.1, ...arms(-0.5, 0.95) }],
      rootSlam: [{ lean: -0.19, y: 0.08, ...arms(-1.25, 0.2) }, { lean: 0.25, y: -0.08, ...arms(0.1, 0.1) }],
      // Both arms spread along a line, then drawn down it.
      ruled: [{ lean: 0.2, side: -0.08, y: -0.08, ...arms(-0.45, 0.8) }, { lean: -0.12, y: 0.08, ...arms(-1.15, -0.2) }],
      // One arm lifts the quill far back; the other keeps the page still.
      correction: [{ lean: -0.06, twist: -0.4, L: [0.05, 0, 0], R: [-1.35, 0, 0.5] }, { lean: 0.2, twist: 0.35, L: [0.05, 0, 0], R: [-0.2, 0, -0.4] }],
      // The whole body goes with the leaf: gathered to one side, then opened as it turns.
      pageTurn: [{ lean: 0.12, side: 0.2, twist: 0.5, y: -0.12, ...arms(0.3, -0.25) }, { lean: -0.18, side: -0.12, twist: -0.3, y: 0.16, ...arms(-0.7, 1.05) }],
      swipe: [{ lean: -0.08, twist: 0.4, ...arms(0.35, 0.85) }, { lean: 0.22, twist: -0.3, ...arms(-0.75, -0.3) }],
      beamSweep: [{ lean: -0.13, twist: -0.3, L: [0.3, 0, -0.4], R: [-0.6, 0, 0.1] }, { lean: 0.15, twist: 0.15, L: [-0.95, 0, 0.1], R: [-0.95, 0, -0.1] }],
      summon: [{ lean: 0.12, side: -0.1, ...arms(0.3, 0.2) }, { lean: -0.15, y: 0.06, ...arms(-0.8, 0.7) }],
      glyph: [{ lean: 0.05, twist: 0.35, R: [-1.0, 0, 0.3], L: [0.15, 0, 0] }, { lean: 0.17, twist: -0.25, R: [-0.35, 0, -0.3], L: [0.1, 0, -0.2] }],
      spiral: [{ lean: 0.1, twist: -0.45, y: -0.06, ...arms(-0.25, -0.25) }, { lean: -0.1, twist: 0.3, y: 0.06, ...arms(-0.6, 0.75) }],
    },
  },
  // Shears hung from a thread: pulled about in tugs. The blades open for the warning and close for the cut.
  'enemy.unraveler': {
    stride: [1.15, 0.14], beats: 1, bob: 0.06, roll: 0.045, yaw: 0.1, pitch: 0.09, thud: 0.02, turn: 9, aim: 1.4, rest: { shift: 0.05, look: 0.1, hz: 0.34 },
    float: { heave: 0.11, hz: 0.3, tilt: 0.15 },
    hem: { top: 1.6, give: 0.12, sway: 0.07 },
    arms: 0.05,
    wheel: { rate: 0.7 },
    stance: [{}, { lean: 0.09, L: [0, 0, 0.08], R: [0, 0, -0.08] }, { lean: 0.16, y: 0.12, L: [0, 0, 0.16], R: [0, 0, -0.16] }],
    rise: { lean: -0.24, y: 0.35, L: [-0.3, 0, 0.7], R: [-0.3, 0, -0.7] },
    down: { lean: 0.32, side: 0.16, y: -0.45, L: [0.3, 0, -0.35], R: [0.3, 0, 0.35] },
    acts: {
      cut: [{ lean: -0.22, y: 0.16, L: [-0.15, 0, 0.55], R: [-0.15, 0, -0.55] }, { lean: 0.3, y: -0.1, L: [-0.5, 0, -0.42], R: [-0.5, 0, 0.42] }],
      swipe: [{ lean: -0.08, twist: 0.5, L: [0, 0, 0.35], R: [0.2, 0, -0.65] }, { lean: 0.2, twist: -0.5, L: [-0.35, 0, -0.3], R: [-0.55, 0, 0.35] }],
      radial: [{ lean: 0.16, y: -0.2, twist: -0.45, L: [0, 0, -0.35], R: [0, 0, 0.35] }, { lean: -0.14, y: 0.24, twist: 0.4, L: [-0.2, 0, 0.6], R: [-0.2, 0, -0.6] }],
      // Head first into the floor; out of it with the blades wide.
      seam: [{ lean: 0.33, y: -0.45, L: [-0.2, 0, -0.35], R: [-0.2, 0, 0.35] }, { lean: 0.2, y: 0.1, twist: -0.4, L: [-0.4, 0, -0.35], R: [-0.5, 0, 0.35] }],
      // Turns above the cloth like a tailor's wheel, then lets go of it.
      patch: [{ lean: 0.24, twist: 0.6, y: 0.14, L: [-0.55, 0, 0.3], R: [-0.55, 0, -0.3] }, { lean: -0.1, twist: -0.3, y: 0.24, L: [0.1, 0, 0.75], R: [0.1, 0, -0.75] }],
      // Gathers the threads and pulls up.
      stitch: [{ lean: 0.22, y: -0.24, L: [-0.35, 0, -0.38], R: [-0.35, 0, 0.38] }, { lean: -0.26, y: 0.34, L: [-0.75, 0, -0.2], R: [-0.75, 0, 0.2] }],
      // Slowly, over the thread the player marked.
      sever: [{ lean: 0.1, side: 0.14, y: 0.22, L: [-0.7, 0, 0.7], R: [-0.7, 0, -0.7] }, { lean: 0.33, y: -0.14, L: [-0.75, 0, -0.45], R: [-0.75, 0, 0.45] }],
    },
  },
  // A crown nobody wears: high, level, almost still. The hands do the ruling.
  'enemy.sovereign': {
    stride: [2.0, 0.1], beats: 1, bob: 0.012, roll: 0.015, yaw: 0.03, pitch: 0.015, thud: 0, turn: 8, aim: 1.4, rest: { shift: 0.018, look: 0.08, hz: 0.18 },
    float: { heave: 0.09, hz: 0.2, tilt: 0.08 },
    hem: { top: 1.5, give: 0.1, sway: 0.04 },
    wheel: { rate: 1.1 },
    hands: true,
    stance: [{ y: 0.05 }, { lean: 0.05, y: 0.12, L: [-0.1, 0.05, 0.1], R: [0.1, 0.05, 0.1] }, { lean: 0.1, y: 0.2, L: [-0.25, 0.15, 0.15], R: [0.25, 0.15, 0.15] }],
    rise: { lean: -0.2, y: 0.4, L: [-0.4, 0.7, 0], R: [0.4, 0.7, 0] },
    down: { lean: 0.32, side: 0.1, y: -0.45, L: [-0.1, -0.5, 0.1], R: [0.1, -0.5, 0.1] },
    acts: {
      // It sits, hands in its lap, and nods: that is the sentence.
      order: [{ lean: -0.08, y: -0.5, L: [0.35, -0.7, 0.35], R: [-0.35, -0.7, 0.35] }, { lean: 0.3, y: -0.62, L: [0.35, -0.8, 0.45], R: [-0.35, -0.8, 0.45] }],
      grasp: [{ lean: -0.16, y: 0.28, L: [0, 0.3, 0.1], R: [0.1, 0.95, 0.3] }, { lean: 0.3, y: -0.22, L: [0, 0, 0.1], R: [-0.2, -0.7, 0.6] }],
      volley: [{ lean: -0.19, y: 0.16, R: [0.1, 0.55, -0.2] }, { lean: 0.24, y: -0.05, R: [-0.2, 0.15, 0.75] }],
      radial: [{ lean: 0.12, y: -0.16, L: [0.45, 0.1, 0.1], R: [-0.45, 0.1, 0.1] }, { lean: -0.1, y: 0.26, L: [-0.55, 0.35, 0], R: [0.55, 0.35, 0] }],
      reel: [{ lean: 0.18, y: 0.05, L: [-0.1, 0.2, 0.7], R: [0.1, 0.2, 0.7] }, { lean: -0.24, y: 0.1, L: [0, 0.25, -0.35], R: [0, 0.25, -0.35] }],
    },
  },
  // A robe with a loom in it: it goes from edge to edge, like furniture somebody is pushing.
  'enemy.sovereign_mantle': {
    stride: [1.25, 0.24], beats: 2, bob: 0, roll: 0.045, yaw: 0.14, pitch: 0, thud: 0.05, edge: 1.1, turn: 4, aim: 1.5, rest: { shift: 0, look: 0.04, hz: 0.14 },
    arms: 0.1,
    stance: [{}, { lean: 0.05, ...arms(-0.1, 0.1) }, { lean: 0.09, ...arms(-0.2, 0.22) }],
    rise: { lean: -0.14, ...arms(-0.8, 0.7) },
    down: { lean: 0.1, side: 0.06, ...arms(0.15, 0.35) },
    acts: {
      swipe: [{ lean: -0.05, twist: 0.55, ...arms(0.3, 0.75) }, { lean: 0.13, twist: -0.5, ...arms(-1.0, 0.1) }],
      slam: [{ lean: -0.18, ...arms(-1.4, 0.35) }, { lean: 0.24, ...arms(-0.45, 0.1) }],
      // Sleeves wide, as a robe is held for somebody; then it folds them shut.
      fitting: [{ lean: -0.14, y: 0.1, ...arms(-0.35, 1.25) }, { lean: 0.3, ...arms(-1.15, 0.15) }],
    },
  },
};

/** What the body of Your Echo adds to the hero's own clips: it throws with everything the player's quick cast leaves out. */
export const ECHO_POSES: BossPoses = {
  stance: [{ lean: 0.03 }, { lean: 0.07 }, { lean: 0.12, y: -0.03 }],
  rise: { lean: -0.16, y: 0.05 },
  // Its hesitation and its death have their own.
  down: {},
  acts: {
    volley: [{ lean: -0.16, twist: 0.42, y: -0.05 }, { lean: 0.2, twist: -0.26, y: -0.03 }],
    beamSweep: [{ lean: -0.2, twist: 0.3, y: -0.03 }, { lean: 0.16, twist: -0.1 }],
    rootSlam: [{ lean: -0.2, y: 0.05 }, { lean: 0.28, y: -0.1 }],
    glyph: [{ lean: 0.2, twist: 0.25, y: -0.12 }, { lean: -0.05, twist: -0.3 }],
    spiral: [{ lean: 0.12, twist: 0.6, y: -0.08 }, { lean: -0.1, twist: -0.35, y: 0.03 }],
    // With the weapon the arms say it all; on the player's steps it runs bent low; it raises its hands and stands back from them.
    weapon: [{ lean: -0.05, y: -0.05 }, { lean: 0.12, y: -0.06 }],
    steps: [{ lean: 0.1, y: -0.08 }, { lean: 0.34, y: -0.12 }],
    hands: [{ lean: -0.14, y: 0.07 }, { lean: -0.08, y: 0.04 }],
  },
};

/** How an enemy moves; none: the plain bob (Your Echo moves like the hero it copies). */
export function gaitOf(def: EnemyDef): CreatureGait | undefined {
  return BOSS_PRESENCE[def.id] ?? CREATURE_GAITS[def.shape];
}
