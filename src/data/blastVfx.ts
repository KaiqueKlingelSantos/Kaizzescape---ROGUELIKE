import type { ElementId } from './elements';

/**
 * Explosions of the player's magic (docs/combat-overhaul/COMBAT_ART_DIRECTION.md): what the thread is made of, how it
 * bursts and what it leaves. Every number here is looks only; radius and damage come from the simulation.
 *
 * Pilot: raw Weave and fire. An element without an entry keeps the older ring until the pilot is approved.
 */
export type BlastWeave = 'thread' | 'flame';

/** A handful of thrown pieces. Speeds and lives are drawn between the two values, so no two fly alike. */
export interface Debris {
  shape: 'needle' | 'shard' | 'smoke';
  color: number;
  count: number;
  speed: readonly [number, number];
  up: readonly [number, number];
  life: readonly [number, number];
  size: readonly [number, number];
  /** Size at the end, as a share of the start. */
  grow: number;
  gravity: number;
  drag: number;
  hdr: number;
  /** Where it starts, as a share of the radius. */
  from: readonly [number, number];
}

export interface BlastVfx {
  weave: BlastWeave;
  /** Hottest, middle and coldest color: the shape is drawn in these three, never in one. */
  hot: number;
  body: number;
  edge: number;
  /** Seconds the front takes to reach the edge, the standing crown lives, and the mark on the floor stays. */
  front: number;
  crown: number;
  mark: number;
  /** Height of the crown at a radius of one meter (grows with the root of the radius). */
  height: number;
  /** How far the top of the crown leans out, as a share of the radius (it never passes the radius). */
  lean: number;
  /** Brightness of the hottest color in the first instant and after. */
  hdr: readonly [number, number];
  debris: readonly Debris[];
}

/** Floor dust the front pushes: the world answers every blast, whatever it is made of. */
const DUST: Debris = { shape: 'smoke', color: 0x5f5344, count: 9, speed: [2.2, 4.2], up: [0.2, 0.7], life: [0.45, 0.85], size: [0.35, 0.7], grow: 1.9, gravity: -0.2, drag: 4.5, hdr: 0.5, from: [0.55, 0.85] };

export const BLAST_VFX: Partial<Record<ElementId | 'raw', BlastVfx>> = {
  raw: {
    weave: 'thread', hot: 0xeaf8ff, body: 0x6fc0f2, edge: 0x1c4f86, front: 0.24, crown: 0.42, mark: 0.95, height: 1.0, lean: 0.34, hdr: [1.35, 1],
    debris: [
      DUST,
      { shape: 'needle', color: 0x9fdcff, count: 12, speed: [3, 9], up: [1.5, 4.5], life: [0.25, 0.6], size: [0.3, 0.75], grow: 0.4, gravity: 11, drag: 1.6, hdr: 1.5, from: [0.1, 0.35] },
      { shape: 'needle', color: 0x7cc4f5, count: 6, speed: [0.3, 1], up: [0.8, 1.6], life: [0.7, 1.15], size: [0.25, 0.5], grow: 0.7, gravity: 1.6, drag: 1.8, hdr: 0.9, from: [0.3, 0.9] },
    ],
  },
  fire: {
    weave: 'flame', hot: 0xffe08a, body: 0xff7a1f, edge: 0x7a1c08, front: 0.22, crown: 0.5, mark: 1.5, height: 1.15, lean: 0.16, hdr: [1.45, 1.15],
    debris: [
      DUST,
      { shape: 'smoke', color: 0x3b2d27, count: 9, speed: [0.3, 1.5], up: [1.4, 2.8], life: [0.9, 1.5], size: [0.75, 1.2], grow: 1.9, gravity: -0.6, drag: 1.7, hdr: 1, from: [0.1, 0.6] },
      { shape: 'needle', color: 0xffa040, count: 10, speed: [3, 8.5], up: [2, 5.5], life: [0.25, 0.6], size: [0.2, 0.5], grow: 0.3, gravity: 9, drag: 1.4, hdr: 2.2, from: [0.1, 0.4] },
      { shape: 'shard', color: 0xff6a1f, count: 7, speed: [0.4, 2], up: [1.2, 3.2], life: [0.8, 1.4], size: [0.05, 0.1], grow: 0.3, gravity: -0.8, drag: 1.3, hdr: 2.2, from: [0.2, 0.9] },
    ],
  },
};

export const BLAST = {
  /** Smaller bursts (a bolt's splash, a bounce) keep their particles only. */
  minRadius: 1.2,
  /** Blasts alive at once; a build that makes more gets the older ring for the rest. */
  cap: 10,
  /** Preparation on the floor: its size as a share of the blast (well inside: a full ring means danger). */
  sketch: 0.5,
  /** Under "Reduce flashing" the first instant is no brighter than the rest, and this much of the light is left. */
  reducedHdr: 0.75,
} as const;

/**
 * How a body answers a blow (looks only: knockback, poise and stagger are the simulation's). `tilt` is in radians, for a
 * weightless foe struck by a blow worth `full` of its health; a heavier one gives less.
 */
export const FLINCH = {
  tilt: 0.5, rise: 0.034, hold: 0.045, settle: 0.34, swings: 1.25,
  /** The least a blow shows, the share of health of a full one, and what a critical adds. */
  least: 0.4, full: 0.2, crit: 1.3,
  /** What is left at full knockback resistance, and for a boss. */
  heavy: 0.3, boss: 0.08,
  /** A held spell strikes many times a second: a new blow of the same strength waits this long. */
  again: 0.13,
  /** While staggered: bent over by this much, swaying this much and this often. */
  dazed: { bend: 0.34, sway: 0.13, hz: 1.4, bossScale: 0.45 },
  /** The struck body glows in the color of the blow, this much of the way from white. */
  tint: 0.45,
} as const;
