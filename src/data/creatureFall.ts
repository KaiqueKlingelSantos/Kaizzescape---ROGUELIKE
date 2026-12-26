import type { EnemyShape } from './enemies';

/**
 * How each creature goes down when it dies (docs/character-movement/POLISH.md §2): thrown, felled, folded or dropped, by
 * what it weighs and what it is made of. The view reads these numbers; the simulation has already let go of the body.
 */
export interface CreatureFall {
  /** Seconds until it is down. */
  time: number;
  /** 1 goes at once; higher hangs for a moment first, then comes down (weight). */
  hang: number;
  /** How far it goes over, away from the blow (rad). */
  tip: number;
  /** How far the blow carries it (m). */
  thrown: number;
  /** Turns about itself on the way, to a side by chance (rad). */
  spin?: number;
  /** How flat it ends (0–0.5): knees giving, cloth with nobody in it. */
  sag?: number;
  /** How far down the floor is, for what flies or floats (m). */
  drop?: number;
  /** Half the width of a hard base: it goes over that edge instead of its middle (m). */
  edge?: number;
  /** Its own way counts this much against the blow's: a runner goes down running. */
  ahead?: number;
}

export const CREATURE_FALLS: Partial<Record<EnemyShape, CreatureFall>> = {
  // ---------------------------------------------------------------- Forest
  /** Light: it is knocked off its feet and turns over. */
  thornling: { time: 0.24, hang: 1.2, tip: 1.5, thrown: 0.75, spin: 0.9, edge: 0.4 },
  /** The robe folds under the hat. */
  sporecaster: { time: 0.32, hang: 1.5, tip: 0.45, thrown: 0.2, sag: 0.42, edge: 0.05 },
  /** Cut down in its stride. */
  duskstalker: { time: 0.26, hang: 1.3, tip: 1.45, thrown: 0.6, spin: 0.35, ahead: 0.8, edge: 0.36 },
  /** Timber: it stands a moment longer, then all of it goes. */
  barkhide: { time: 0.34, hang: 2.2, tip: 1.05, thrown: 0.1, edge: 0.8 },
  /** Whatever held the robe up lets go. */
  shaman: { time: 0.29, hang: 1.7, tip: 0.3, thrown: 0.12, sag: 0.46, spin: 0.5 },
  /** Out of the air, turning. */
  gloomwing: { time: 0.34, hang: 1.9, tip: 0.8, thrown: 0.55, spin: 2.6, drop: 0.85 },
  /** Kicked: it rolls. */
  bramblebomb: { time: 0.3, hang: 1, tip: 2.3, thrown: 0.95, edge: 0.4 },
  /** The knees first, then the side. */
  lanternStag: { time: 0.3, hang: 1.6, tip: 0.95, thrown: 0.15, sag: 0.24, spin: 0.25, edge: 0.15 },
  // ---------------------------------------------------------------- Catacombs
  /** Water with a shroud on it. */
  lamplighter: { time: 0.34, hang: 1.4, tip: 0.6, thrown: 0.14, sag: 0.38, edge: 0.2 },
  /** A tower: one stilt goes, and it leans until it is lying down. */
  carillon: { time: 0.34, hang: 2.0, tip: 1.2, thrown: 0.12, spin: 0.3, edge: 0.52 },
  /** Rolls onto its back like anything with too many legs. */
  crawler: { time: 0.3, hang: 1.3, tip: 1.9, thrown: 0.45, edge: 0.5 },
  crawlerHalf: { time: 0.22, hang: 1, tip: 2.2, thrown: 0.8, spin: 0.7, edge: 0.2 },
  /** The sack goes on without it. */
  echoThief: { time: 0.25, hang: 1.2, tip: 1.4, thrown: 0.8, spin: 0.6, ahead: 1, edge: 0.42 },
  // ---------------------------------------------------------------- Citadel
  /** Down on its knees, and the flag over it. */
  standardBearer: { time: 0.32, hang: 1.8, tip: 0.85, thrown: 0.12, sag: 0.2, edge: 0.25 },
  /** Stiff, in one piece, behind its gate. */
  shieldbearer: { time: 0.29, hang: 2, tip: 1.3, thrown: 0.2, edge: 0.52 },
  executioner: { time: 0.35, hang: 2.4, tip: 1.15, thrown: 0.08, edge: 0.8, spin: 0.15 },
  /** Stone remembers what it weighs. */
  gargoyle: { time: 0.26, hang: 1.9, tip: 0.55, thrown: 0.3, spin: 0.5, drop: 0.7 },
  /** Its own gallop throws it. */
  bloodHound: { time: 0.3, hang: 1.2, tip: 1.3, thrown: 0.7, spin: 0.8, ahead: 1.2, edge: 0.55 },
  // ---------------------------------------------------------------- Ruins
  /** A page let go: it lies down on the air. */
  wanderingGlyph: { time: 0.35, hang: 1.1, tip: 1.35, thrown: 0.4, spin: 1.4, edge: 0.48 },
  /** The pedestal goes over its corner. */
  prismSentinel: { time: 0.32, hang: 2.0, tip: 1.35, thrown: 0.05, edge: 0.52 },
  /** Falls open, face down. */
  bibliophage: { time: 0.3, hang: 1.6, tip: 1.1, thrown: 0.25, sag: 0.16, ahead: 0.5, edge: 0.5 },
  /** Crumpled. */
  paperBird: { time: 0.32, hang: 0.9, tip: 1, thrown: 1.1, spin: 3.4, drop: 0.95 },
  /** Bows, and there is no one under the pages. */
  scribe: { time: 0.32, hang: 1.5, tip: 0.55, thrown: 0.08, sag: 0.34 },
  // ---------------------------------------------------------------- Void
  /** Whatever pulled it together stops pulling. */
  inverseShard: { time: 0.34, hang: 1.2, tip: 0.7, thrown: 0.5, spin: 1.8, sag: 0.12 },
  /** The mouth closes on the floor. */
  lightDevourer: { time: 0.34, hang: 2, tip: 0.5, thrown: 0.12, sag: 0.32 },
  /** Undone from the top. */
  unthreadedWeaver: { time: 0.34, hang: 1.3, tip: 0.35, thrown: 0.3, sag: 0.48, spin: 1.1 },
  /** The coin finally lies down. */
  brokenHourglass: { time: 0.35, hang: 1.8, tip: 1.3, thrown: 0.06, edge: 0.6, spin: 0.7 },
};
