import type { ElementId } from './elements';
import { PALETTE as P, type Union } from './harmony';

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
  /** Speed around the middle, as a share of the speed outward. */
  spin?: number;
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
    weave: 'thread', hot: P.raw.light, body: P.raw.main, edge: P.raw.contrast, front: 0.24, crown: 0.42, mark: 0.95, height: 1.0, lean: 0.34, hdr: [1.35, 1],
    debris: [
      DUST,
      { shape: 'needle', color: P.raw.light, count: 12, speed: [3, 9], up: [1.5, 4.5], life: [0.25, 0.6], size: [0.3, 0.75], grow: 0.4, gravity: 11, drag: 1.6, hdr: 1.5, from: [0.1, 0.35] },
      { shape: 'needle', color: P.raw.main, count: 6, speed: [0.3, 1], up: [0.8, 1.6], life: [0.7, 1.15], size: [0.25, 0.5], grow: 0.7, gravity: 1.6, drag: 1.8, hdr: 0.9, from: [0.3, 0.9] },
    ],
  },
  fire: {
    weave: 'flame', hot: P.fire.light, body: P.fire.main, edge: P.fire.contrast, front: 0.22, crown: 0.5, mark: 1.5, height: 1.15, lean: 0.16, hdr: [1.45, 1.15],
    debris: [
      DUST,
      { shape: 'smoke', color: P.fire.support, count: 9, speed: [0.3, 1.5], up: [1.4, 2.8], life: [0.9, 1.5], size: [0.75, 1.2], grow: 1.9, gravity: -0.6, drag: 1.7, hdr: 1, from: [0.1, 0.6] },
      { shape: 'needle', color: P.fire.light, count: 10, speed: [3, 8.5], up: [2, 5.5], life: [0.25, 0.6], size: [0.2, 0.5], grow: 0.3, gravity: 9, drag: 1.4, hdr: 2.2, from: [0.1, 0.4] },
      { shape: 'shard', color: P.fire.main, count: 7, speed: [0.4, 2], up: [1.2, 3.2], life: [0.8, 1.4], size: [0.05, 0.1], grow: 0.3, gravity: -0.8, drag: 1.3, hdr: 2.2, from: [0.2, 0.9] },
    ],
  },
  ice: {
    weave: 'crystal', hot: P.ice.light, body: P.ice.main, edge: P.ice.contrast, front: 0.16, crown: 0.62, mark: 1.3, height: 1.05, lean: 0.24, hdr: [1.3, 1],
    debris: [
      DUST,
      { shape: 'shard', color: P.ice.main, count: 14, speed: [2.5, 7], up: [2, 4.5], life: [0.35, 0.75], size: [0.1, 0.22], grow: 0.8, gravity: 13, drag: 1, hdr: 1.3, from: [0.2, 0.8] },
      { shape: 'smoke', color: P.ice.support, count: 6, speed: [0.6, 1.6], up: [0.1, 0.5], life: [0.8, 1.4], size: [0.6, 1], grow: 1.7, gravity: 0.1, drag: 2.2, hdr: 0.7, from: [0.4, 0.9] },
    ],
  },
  lightning: {
    weave: 'branch', hot: P.lightning.light, body: P.lightning.main, edge: P.lightning.contrast, front: 0.09, crown: 0.26, mark: 0.75, height: 1.35, lean: 0.4, hdr: [1.25, 1.1],
    debris: [
      { shape: 'needle', color: P.lightning.light, count: 14, speed: [7, 15], up: [0.5, 5], life: [0.1, 0.28], size: [0.25, 0.6], grow: 0.3, gravity: 4, drag: 4.5, hdr: 2, from: [0.1, 0.6] },
      { shape: 'smoke', color: P.lightning.support, count: 5, speed: [0.3, 1], up: [0.8, 1.6], life: [0.6, 1], size: [0.4, 0.7], grow: 1.7, gravity: -0.3, drag: 1.8, hdr: 1, from: [0.2, 0.8] },
    ],
  },
  poison: {
    weave: 'bubble', hot: P.poison.light, body: P.poison.main, edge: P.poison.contrast, front: 0.3, crown: 0.58, mark: 1.7, height: 0.9, lean: 0.3, hdr: [1.15, 1],
    debris: [
      { shape: 'shard', color: P.poison.main, count: 10, speed: [1.5, 4], up: [2.5, 4.5], life: [0.4, 0.8], size: [0.09, 0.18], grow: 0.7, gravity: 14, drag: 0.8, hdr: 1.1, from: [0.1, 0.5] },
      { shape: 'smoke', color: P.poison.second, count: 9, speed: [0.3, 1.3], up: [0.4, 1.1], life: [1, 1.7], size: [0.6, 1.05], grow: 1.8, gravity: -0.15, drag: 1.6, hdr: 0.9, from: [0.2, 0.9] },
    ],
  },
  arcane: {
    weave: 'rune', hot: P.arcane.light, body: P.arcane.main, edge: P.arcane.contrast, front: 0.26, crown: 0.6, mark: 1.25, height: 1.0, lean: 0, hdr: [1.15, 1],
    debris: [
      DUST,
      { shape: 'shard', color: P.arcane.main, count: 12, speed: [1, 3.5], up: [0.8, 2.6], life: [0.5, 1], size: [0.07, 0.15], grow: 0.5, gravity: 0.4, drag: 2.4, hdr: 1.6, from: [0.3, 0.9] },
    ],
  },
  shadow: {
    weave: 'hollow', hot: P.shadow.light, body: P.shadow.main, edge: P.shadow.contrast, front: 0.26, crown: 0.66, mark: 1.2, height: 1.05, lean: -0.42, hdr: [1.15, 1],
    debris: [
      { shape: 'smoke', color: P.shadow.support, count: 12, speed: [-2.6, -0.9], up: [0.4, 1.5], life: [0.6, 1.1], size: [0.6, 1], grow: 0.5, gravity: 0.2, drag: 0.9, hdr: 1, from: [0.7, 1] },
      { shape: 'needle', color: P.shadow.light, count: 9, speed: [-5, -2], up: [0.6, 1.8], life: [0.3, 0.55], size: [0.25, 0.5], grow: 0.4, gravity: 0, drag: 0.6, hdr: 1.4, from: [0.8, 1] },
    ],
  },
  light: {
    weave: 'ray', hot: P.light.light, body: P.light.main, edge: P.light.contrast, front: 0.18, crown: 0.5, mark: 1.0, height: 1.5, lean: 0.3, hdr: [1.25, 1],
    debris: [
      { shape: 'needle', color: P.light.light, count: 12, speed: [4, 9], up: [0.3, 1.6], life: [0.22, 0.45], size: [0.3, 0.7], grow: 0.3, gravity: 0, drag: 3.2, hdr: 1.5, from: [0.3, 0.7] },
      { shape: 'dot', color: P.light.main, count: 8, speed: [0.2, 0.9], up: [0.5, 1.4], life: [0.8, 1.4], size: [0.1, 0.18], grow: 0.3, gravity: -0.5, drag: 1.2, hdr: 1.4, from: [0.2, 0.95] },
    ],
  },
  gravity: {
    weave: 'coil', hot: P.gravity.light, body: P.gravity.main, edge: P.gravity.contrast, front: 0.2, crown: 0.62, mark: 1.15, height: 0.95, lean: -0.6, hdr: [1.3, 1.1],
    debris: [
      { shape: 'shard', color: P.gravity.support, count: 12, speed: [-4.5, -1.8], up: [2, 3.6], life: [0.4, 0.75], size: [0.09, 0.2], grow: 0.6, gravity: 9, drag: 0.4, hdr: 0.9, from: [0.75, 1] },
      { shape: 'needle', color: P.gravity.light, count: 10, speed: [-7, -3.5], up: [0.2, 1], life: [0.18, 0.32], size: [0.3, 0.6], grow: 0.3, gravity: 0, drag: 0.2, hdr: 1.6, from: [0.85, 1] },
    ],
  },
  blood: {
    weave: 'splash', hot: P.blood.light, body: P.blood.main, edge: P.blood.contrast, front: 0.2, crown: 0.5, mark: 1.7, height: 1.1, lean: 0.62, hdr: [1.15, 1],
    debris: [
      { shape: 'shard', color: P.blood.main, count: 14, speed: [2, 6], up: [2.5, 5.5], life: [0.4, 0.8], size: [0.07, 0.16], grow: 0.8, gravity: 16, drag: 0.7, hdr: 1.1, from: [0.05, 0.4] },
      { shape: 'needle', color: P.blood.light, count: 7, speed: [5, 9], up: [1, 3], life: [0.18, 0.35], size: [0.25, 0.5], grow: 0.4, gravity: 12, drag: 1.5, hdr: 1.2, from: [0.1, 0.3] },
    ],
  },
  nature: {
    weave: 'sprout', hot: P.nature.light, body: P.nature.main, edge: P.nature.contrast, front: 0.28, crown: 0.72, mark: 1.8, height: 1.1, lean: 0.34, hdr: [1.15, 1],
    debris: [
      { ...DUST, color: P.nature.support },
      { shape: 'shard', color: P.nature.main, count: 12, speed: [1, 3.8], up: [2, 4], life: [0.7, 1.3], size: [0.1, 0.18], grow: 0.8, gravity: 4, drag: 2.2, hdr: 1.1, from: [0.1, 0.7] },
      { shape: 'dot', color: P.nature.light, count: 6, speed: [0.2, 0.8], up: [0.6, 1.3], life: [1, 1.7], size: [0.07, 0.13], grow: 0.5, gravity: -0.3, drag: 1, hdr: 1.3, from: [0.2, 0.9] },
    ],
  },
};

/** What a pair of elements leaves in the air: few pieces, in the motion that is theirs alone. */
const MOTION: Readonly<Record<Union['vestige']['motion'], Pick<Debris, 'speed' | 'up' | 'life' | 'gravity' | 'drag' | 'from' | 'spin'>>> = {
  rise: { speed: [0.2, 0.9], up: [1.4, 2.8], life: [0.8, 1.4], gravity: -0.5, drag: 1.4, from: [0.2, 0.85] },
  fall: { speed: [0.6, 1.8], up: [3.2, 5], life: [0.7, 1.1], gravity: 11, drag: 0.8, from: [0.15, 0.7] },
  orbit: { speed: [0.5, 0.9], up: [0.3, 0.8], life: [0.8, 1.2], gravity: 0, drag: 0.7, from: [0.55, 0.85], spin: 5 },
  in: { speed: [-3.4, -1.8], up: [0.3, 1.2], life: [0.35, 0.6], gravity: 0, drag: 0.3, from: [0.75, 1] },
  out: { speed: [4.5, 9], up: [0.4, 2], life: [0.25, 0.45], gravity: 1, drag: 3, from: [0.2, 0.5] },
  hang: { speed: [0.1, 0.5], up: [0.5, 1.2], life: [1, 1.7], gravity: 0.3, drag: 2.2, from: [0.2, 0.95] },
};
export const VESTIGE = {
  count: 8, size: { dot: [0.11, 0.19], needle: [0.28, 0.55], shard: [0.09, 0.18], smoke: [0.5, 0.85] },
  hdr: { dot: 1.3, needle: 1.4, shard: 1.2, smoke: 1 }, grow: { dot: 0.4, needle: 0.4, shard: 0.6, smoke: 1.7 },
} as const;
const vestiges = new Map<Union, Debris>();
export function vestigeOf(union: Union): Debris {
  let d = vestiges.get(union);
  if (!d) {
    const { shape, color, motion } = union.vestige;
    vestiges.set(union, (d = { shape, color, count: VESTIGE.count, size: VESTIGE.size[shape], grow: VESTIGE.grow[shape], hdr: VESTIGE.hdr[shape], ...MOTION[motion] }));
  }
  return d;
}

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
