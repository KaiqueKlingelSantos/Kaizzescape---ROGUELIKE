import type { ElementId } from './elements';
import { PALETTE as P } from './harmony';
import { BLAST_VFX, type BlastWeave, type Debris } from './blastVfx';

/**
 * The player's shots and areas (docs/combat-overhaul/COMBAT_ART_DIRECTION.md, "O tiro do herói tem corpo, a área tem chão").
 * Colors and matter come from BLAST_VFX, so a bolt, its burst and the ground it leaves are one material. Looks only: speed,
 * radius and damage belong to the simulation.
 */
export const MATTER_OF: readonly (ElementId | 'raw')[] = ['raw', 'fire', 'ice', 'lightning', 'poison', 'arcane', 'shadow', 'light', 'gravity', 'blood', 'nature'];

/** How a shot is built, besides what it is made of. The number is what the shader reads. */
export const BOLT_BUILD = { bolt: 0, heavy: 1, blade: 2, orbit: 3 } as const;
export type BoltBuild = keyof typeof BOLT_BUILD;

export const BOLT = {
  /** How much of its own path the tail still holds (s), its longest (m), and how much longer a heavy shot's is. */
  tail: { seconds: 0.11, max: 2.1, heavy: 1.35 },
  /** Radius of the painted head in collision radii: never under 1, or it would hit before it touches. */
  head: 1.12,
  /** Half height of the sheet the shot is painted on, in collision radii. */
  sheet: 2.3,
  /** The sharpest the tail may curl (1/m), and how quickly it follows a turn (per second). */
  bend: { max: 0.55, follow: 14 },
  /** A turn sharper than this in one step (rad) is a ricochet, not steering. */
  ricochet: 0.5,
  /** The end of a shot: seconds, reach (m) as a base plus collision radii, what a shot that only ran out keeps of it, and the
   *  radius under which an explosion event is just that (it draws no blast of its own). */
  end: { life: 0.3, base: 0.5, perRadius: 1.7, spent: 0.55, cap: 48, small: 0.8 },
  /** A rune on its way down: height it comes from (m), its size and tail (m), and how far back it starts on the ground. */
  fall: { from: 9, radius: 0.5, tail: 2.8, back: 1.6 },
  /** Dust under a heavy shot: one puff every so many meters. */
  dust: 0.9,
  hdr: { hot: 1.1, reduced: 0.9 },
} as const;

/** Lances and chains. */
export const STRAND = {
  /** Seconds one stays, and how many pieces may be alive (a lance that bounces is several). */
  life: 0.24, cap: 96,
  /** Half height of the sheet in half widths, how fast its matter runs to the foe (half widths per second). */
  sheet: 1.6, stream: 34,
  /** Half width (m) a chain is drawn with, and how far it wanders from the straight way (in those). */
  chain: 0.2, wander: 1.1,
} as const;

export const FIELD = {
  /** Seconds to open, to fade, and the ring that leaves the center at every tick of damage. */
  open: 0.28, fade: 0.55, beat: 0.42,
  /** Largest share of the floor it may cover: enemies and warnings on it have to stay readable. */
  cover: 0.5,
  /** What is left of it in the middle, where the foes stand (the edge keeps all of it). */
  middle: 0.55,
  hdr: { hot: 1.15, reduced: 0.85 },
} as const;

/** What rises from standing magic: one piece at a time, `rate` per second and per square meter. */
export interface Mote { shape: Debris['shape']; color: number; rate: number; up: number; life: number; size: number; grow: number; gravity: number; hdr: number }
const mote = (shape: Mote['shape'], color: number, rate: number, up: number, life: number, size: number, grow: number, gravity: number, hdr: number): Mote => ({ shape, color, rate, up, life, size, grow, gravity, hdr });

export const MOTES: Readonly<Record<ElementId | 'raw', Mote>> = {
  raw: mote('needle', P.raw.light, 0.4, 1.3, 0.7, 0.3, 0.4, 0.8, 0.9),
  fire: mote('shard', P.fire.main, 0.8, 1.5, 0.8, 0.07, 0.3, -1, 1.9),
  ice: mote('smoke', P.ice.support, 0.22, 0.35, 1.2, 0.5, 1.7, 0, 0.6),
  lightning: mote('needle', P.lightning.light, 0.7, 2.6, 0.22, 0.32, 0.3, 5, 1.7),
  poison: mote('smoke', P.poison.second, 0.28, 0.5, 1.2, 0.45, 1.8, -0.1, 0.8),
  arcane: mote('shard', P.arcane.main, 0.5, 0.9, 0.9, 0.1, 0.4, -0.2, 1.3),
  shadow: mote('smoke', P.shadow.support, 0.35, 0.7, 1, 0.55, 0.5, 0, 1),
  light: mote('dot', P.light.main, 0.5, 0.8, 1.1, 0.13, 0.3, -0.4, 1.2),
  gravity: mote('shard', P.gravity.support, 0.45, 1.6, 0.9, 0.1, 0.6, 2.6, 0.9),
  blood: mote('shard', P.blood.main, 0.45, 2, 0.5, 0.08, 0.8, 9, 1),
  nature: mote('shard', P.nature.main, 0.4, 0.9, 1.3, 0.12, 0.8, -0.1, 1),
};

export const weaveOf = (e: ElementId | null | undefined): BlastWeave => BLAST_VFX[e ?? 'raw'].weave;

/** The piece that flies off each matter: in the trail, when it is cast and where it hits. */
export const SPLINTER: Readonly<Record<ElementId | 'raw', Debris['shape']>> = {
  raw: 'needle', fire: 'shard', ice: 'shard', lightning: 'needle', poison: 'dot', arcane: 'shard', shadow: 'smoke', light: 'needle', gravity: 'shard', blood: 'shard', nature: 'shard',
};
/** A facet or a needle is solid where a dot is a soft glow: the same piece needs another size. */
export const SPLINTER_SCALE: Readonly<Record<Debris['shape'], number>> = { dot: 0.7, needle: 1.5, shard: 0.55, smoke: 1.5 };
