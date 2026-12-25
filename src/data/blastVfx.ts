import type { ElementId } from './elements';

/**
 * Explosions of the player's magic (docs/combat-overhaul/COMBAT_ART_DIRECTION.md): what the thread is made of, how it
 * bursts and what it leaves. Every number here is looks only; radius and damage come from the simulation.
 *
 * The first two (raw Weave and fire) were the pilot; the others follow the same four beats, each in its own material.
 */
export type BlastWeave = 'thread' | 'flame' | 'crystal' | 'branch' | 'bubble' | 'rune' | 'hollow' | 'ray' | 'coil' | 'splash' | 'sprout';

/** A handful of thrown pieces. Speeds and lives are drawn between the two values, so no two fly alike. */
export interface Debris {
  shape: 'dot' | 'needle' | 'shard' | 'smoke';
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

export interface BlastVfx<W extends string = BlastWeave> {
  weave: W;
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
export const DUST: Debris = { shape: 'smoke', color: 0x5f5344, count: 9, speed: [2.2, 4.2], up: [0.2, 0.7], life: [0.45, 0.85], size: [0.35, 0.7], grow: 1.9, gravity: -0.2, drag: 4.5, hdr: 0.5, from: [0.55, 0.85] };

export const BLAST_VFX: Readonly<Record<ElementId | 'raw', BlastVfx>> = {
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
  ice: {
    weave: 'crystal', hot: 0xecfbff, body: 0x74cdf2, edge: 0x1b5480, front: 0.16, crown: 0.62, mark: 1.3, height: 1.05, lean: 0.24, hdr: [1.3, 1],
    debris: [
      DUST,
      { shape: 'shard', color: 0x9fe4ff, count: 14, speed: [2.5, 7], up: [2, 4.5], life: [0.35, 0.75], size: [0.1, 0.22], grow: 0.8, gravity: 13, drag: 1, hdr: 1.3, from: [0.2, 0.8] },
      { shape: 'smoke', color: 0x9cc4d4, count: 6, speed: [0.6, 1.6], up: [0.1, 0.5], life: [0.8, 1.4], size: [0.6, 1], grow: 1.7, gravity: 0.1, drag: 2.2, hdr: 0.7, from: [0.4, 0.9] },
    ],
  },
  lightning: {
    weave: 'branch', hot: 0xfffde0, body: 0xffd93a, edge: 0x5a3a10, front: 0.09, crown: 0.26, mark: 0.75, height: 1.35, lean: 0.4, hdr: [1.25, 1.1],
    debris: [
      { shape: 'needle', color: 0xfff08a, count: 14, speed: [7, 15], up: [0.5, 5], life: [0.1, 0.28], size: [0.25, 0.6], grow: 0.3, gravity: 4, drag: 4.5, hdr: 2, from: [0.1, 0.6] },
      { shape: 'smoke', color: 0x4a443c, count: 5, speed: [0.3, 1], up: [0.8, 1.6], life: [0.6, 1], size: [0.4, 0.7], grow: 1.7, gravity: -0.3, drag: 1.8, hdr: 1, from: [0.2, 0.8] },
    ],
  },
  poison: {
    weave: 'bubble', hot: 0xf0ffb0, body: 0x7ec034, edge: 0x1e4416, front: 0.3, crown: 0.58, mark: 1.7, height: 0.9, lean: 0.3, hdr: [1.15, 1],
    debris: [
      { shape: 'shard', color: 0x9be04a, count: 10, speed: [1.5, 4], up: [2.5, 4.5], life: [0.4, 0.8], size: [0.09, 0.18], grow: 0.7, gravity: 14, drag: 0.8, hdr: 1.1, from: [0.1, 0.5] },
      { shape: 'smoke', color: 0x4f6a2a, count: 9, speed: [0.3, 1.3], up: [0.4, 1.1], life: [1, 1.7], size: [0.6, 1.05], grow: 1.8, gravity: -0.15, drag: 1.6, hdr: 0.9, from: [0.2, 0.9] },
    ],
  },
  arcane: {
    weave: 'rune', hot: 0xf8ecff, body: 0xc07af5, edge: 0x3a1766, front: 0.26, crown: 0.6, mark: 1.25, height: 1.0, lean: 0, hdr: [1.15, 1],
    debris: [
      DUST,
      { shape: 'shard', color: 0xd69bff, count: 12, speed: [1, 3.5], up: [0.8, 2.6], life: [0.5, 1], size: [0.07, 0.15], grow: 0.5, gravity: 0.4, drag: 2.4, hdr: 1.6, from: [0.3, 0.9] },
    ],
  },
  shadow: {
    weave: 'hollow', hot: 0xc7b0ff, body: 0x7444e8, edge: 0x140a2a, front: 0.26, crown: 0.66, mark: 1.2, height: 1.05, lean: -0.42, hdr: [1.15, 1],
    debris: [
      { shape: 'smoke', color: 0x1a1230, count: 12, speed: [-2.6, -0.9], up: [0.4, 1.5], life: [0.6, 1.1], size: [0.6, 1], grow: 0.5, gravity: 0.2, drag: 0.9, hdr: 1, from: [0.7, 1] },
      { shape: 'needle', color: 0x9a74ff, count: 9, speed: [-5, -2], up: [0.6, 1.8], life: [0.3, 0.55], size: [0.25, 0.5], grow: 0.4, gravity: 0, drag: 0.6, hdr: 1.4, from: [0.8, 1] },
    ],
  },
  light: {
    weave: 'ray', hot: 0xfff6d8, body: 0xf2bf4e, edge: 0x8a5a1a, front: 0.18, crown: 0.5, mark: 1.0, height: 1.5, lean: 0.3, hdr: [1.25, 1],
    debris: [
      { shape: 'needle', color: 0xffdf94, count: 12, speed: [4, 9], up: [0.3, 1.6], life: [0.22, 0.45], size: [0.3, 0.7], grow: 0.3, gravity: 0, drag: 3.2, hdr: 1.5, from: [0.3, 0.7] },
      { shape: 'dot', color: 0xffd070, count: 8, speed: [0.2, 0.9], up: [0.5, 1.4], life: [0.8, 1.4], size: [0.1, 0.18], grow: 0.3, gravity: -0.5, drag: 1.2, hdr: 1.4, from: [0.2, 0.95] },
    ],
  },
  gravity: {
    weave: 'coil', hot: 0xdbe4ff, body: 0x3f60f0, edge: 0x0c1440, front: 0.2, crown: 0.62, mark: 1.15, height: 0.95, lean: -0.6, hdr: [1.3, 1.1],
    debris: [
      { shape: 'shard', color: 0x8a8478, count: 12, speed: [-4.5, -1.8], up: [2, 3.6], life: [0.4, 0.75], size: [0.09, 0.2], grow: 0.6, gravity: 9, drag: 0.4, hdr: 0.9, from: [0.75, 1] },
      { shape: 'needle', color: 0x7f9bff, count: 10, speed: [-7, -3.5], up: [0.2, 1], life: [0.18, 0.32], size: [0.3, 0.6], grow: 0.3, gravity: 0, drag: 0.2, hdr: 1.6, from: [0.85, 1] },
    ],
  },
  blood: {
    weave: 'splash', hot: 0xffb0b4, body: 0xd2142f, edge: 0x4c0612, front: 0.2, crown: 0.5, mark: 1.7, height: 1.1, lean: 0.62, hdr: [1.15, 1],
    debris: [
      { shape: 'shard', color: 0xd01832, count: 14, speed: [2, 6], up: [2.5, 5.5], life: [0.4, 0.8], size: [0.07, 0.16], grow: 0.8, gravity: 16, drag: 0.7, hdr: 1.1, from: [0.05, 0.4] },
      { shape: 'needle', color: 0xff4a5c, count: 7, speed: [5, 9], up: [1, 3], life: [0.18, 0.35], size: [0.25, 0.5], grow: 0.4, gravity: 12, drag: 1.5, hdr: 1.2, from: [0.1, 0.3] },
    ],
  },
  nature: {
    weave: 'sprout', hot: 0xeaffc8, body: 0x46d67c, edge: 0x11502f, front: 0.28, crown: 0.72, mark: 1.8, height: 1.1, lean: 0.34, hdr: [1.15, 1],
    debris: [
      { ...DUST, color: 0x55472f },
      { shape: 'shard', color: 0x5fe08e, count: 12, speed: [1, 3.8], up: [2, 4], life: [0.7, 1.3], size: [0.1, 0.18], grow: 0.8, gravity: 4, drag: 2.2, hdr: 1.1, from: [0.1, 0.7] },
      { shape: 'dot', color: 0xd8ff9a, count: 6, speed: [0.2, 0.8], up: [0.6, 1.3], life: [1, 1.7], size: [0.07, 0.13], grow: 0.5, gravity: -0.3, drag: 1, hdr: 1.3, from: [0.2, 0.9] },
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
