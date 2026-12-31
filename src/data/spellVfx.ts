import type { ElementId, ReactionId } from './elements';
import { PALETTE, unionOf } from './harmony';

/**
 * Spell VFX catalog (art bible §8.1). Visuals are composed from these specs by `render/spellVfx.ts`:
 * one cast / trail / impact / residue spec per element, one shape program per reaction, and the hit
 * reads (crit, resisted, immune). Budgets live in `VFX` (`data/artDirection.ts`); every HDR value is
 * passed through `cappedHdr` at runtime. Sizes are meters, lives seconds, speeds m/s.
 */
export interface EmitterSpec {
  count: number;
  speed: number;
  life: number;
  size: number;
  gravity?: number;
  drag?: number;
  up?: number;
  /** 0 = sphere, 1 = flat on the ground plane. */
  flat?: number;
  /** Negative pulls particles toward the origin (implosion). */
  inward?: number;
  spread?: number;
  endSize?: number;
  /** Wanted HDR multiplier (capped by `cappedHdr` for the color). */
  hdr: number;
}

/** How a projectile leaves particles behind in flight: the element's motion signature. */
export type TrailMode = 'plain' | 'rise' | 'streak' | 'crackle' | 'drip' | 'orbit' | 'sink' | 'ribbon' | 'spiralIn' | 'arc' | 'flutter';

export interface TrailSpec {
  mode: TrailMode;
  life: number;
  /** Size as a multiple of the projectile radius. */
  size: number;
  endSize: number;
  hdr: number;
  /** Mode-specific magnitude: drift speed (rise, drip, sink, arc), offset radius (crackle, orbit, spiralIn), sway (flutter). */
  amount: number;
  gravity: number;
  drag: number;
}

export interface ElementVfx {
  cast: EmitterSpec;
  trail: TrailSpec;
  impact: EmitterSpec;
  residue: EmitterSpec;
  /** Adds the hexagonal glyph transient to the impact (arcane only). */
  impactGlyph?: boolean;
}

const t = (mode: TrailMode, life: number, size: number, endSize: number, hdr: number, amount: number, gravity: number, drag: number): TrailSpec =>
  ({ mode, life, size, endSize, hdr, amount, gravity, drag });

export const ELEMENT_VFX: Record<ElementId, ElementVfx> = {
  fire: {
    cast: { count: 7, speed: 2.2, life: 0.22, size: 0.24, gravity: -5, up: 1.2, drag: 3, endSize: 0.04, hdr: 2.2 },
    trail: t('rise', 0.32, 1.25, 0.1, 1.9, 1.3, -2.5, 2),
    impact: { count: 16, speed: 3.5, life: 0.5, size: 0.3, gravity: -6, up: 1.5, drag: 2.5, endSize: 0.05, hdr: 2.2 },
    residue: { count: 3, speed: 0.4, life: 1.2, size: 0.12, gravity: -0.8, up: 0.6, drag: 1, spread: 0.6, endSize: 0.02, hdr: 1.6 },
  },
  ice: {
    cast: { count: 6, speed: 4, life: 0.18, size: 0.16, flat: 1, drag: 6, endSize: 0.06, hdr: 1.8 },
    trail: t('streak', 0.16, 0.8, 0.5, 1.6, 0, 0, 0),
    impact: { count: 14, speed: 6, life: 0.4, size: 0.2, flat: 0.6, gravity: 8, up: 1, drag: 2, endSize: 0.12, hdr: 1.9 },
    residue: { count: 4, speed: 1.6, life: 1.4, size: 0.14, flat: 1, drag: 9, endSize: 0.1, hdr: 1.2 },
  },
  lightning: {
    cast: { count: 6, speed: 8, life: 0.1, size: 0.12, drag: 6, endSize: 0, hdr: 2 },
    trail: t('crackle', 0.08, 0.7, 0.2, 2, 0.35, 0, 0),
    impact: { count: 18, speed: 11, life: 0.16, size: 0.15, drag: 4, endSize: 0, hdr: 2.2 },
    residue: { count: 2, speed: 0, life: 0.25, size: 0.18, endSize: 0.3, hdr: 1.2 },
  },
  poison: {
    cast: { count: 5, speed: 1.2, life: 0.22, size: 0.22, gravity: 3, drag: 2, endSize: 0.28, hdr: 1.6 },
    trail: t('drip', 0.4, 0.9, 0.5, 1.5, 0.4, 6, 1),
    impact: { count: 7, speed: 2.2, life: 0.45, size: 0.17, gravity: -1.6, drag: 2, spread: 0.7, endSize: 0.24, hdr: 1.1 },
    residue: { count: 3, speed: 0.15, life: 1.6, size: 0.1, gravity: -0.6, spread: 0.7, drag: 1, endSize: 0.16, hdr: 1.3 },
  },
  arcane: {
    cast: { count: 8, speed: 3.5, life: 0.2, size: 0.14, flat: 1, drag: 5, endSize: 0.04, hdr: 2 },
    trail: t('orbit', 0.28, 0.7, 0.1, 1.9, 0.32, 0, 2),
    impact: { count: 18, speed: 4.5, life: 0.42, size: 0.17, flat: 1, drag: 3, endSize: 0.05, hdr: 2.1 },
    residue: { count: 4, speed: 0.9, life: 1.1, size: 0.1, flat: 1, drag: 6, endSize: 0.04, hdr: 1.3 },
    impactGlyph: true,
  },
  shadow: {
    cast: { count: 6, speed: 0, life: 0.22, size: 0.26, inward: 2.5, endSize: 0.05, hdr: 1.6 },
    trail: t('sink', 0.45, 1.6, 0.3, 1.3, 0.9, 1.5, 1.5),
    impact: { count: 12, speed: 2.2, life: 0.5, size: 0.36, gravity: 0.5, inward: -3, endSize: 0.1, hdr: 1.6 },
    residue: { count: 3, speed: 0.3, life: 1.2, size: 0.24, gravity: 0.8, spread: 0.5, drag: 1.5, endSize: 0.05, hdr: 1.2 },
  },
  light: {
    cast: { count: 5, speed: 2.4, life: 0.2, size: 0.2, drag: 4, endSize: 0.05, hdr: 1.2 },
    trail: t('ribbon', 0.36, 0.8, 0.2, 1.1, 0, 0, 0),
    impact: { count: 14, speed: 6, life: 0.34, size: 0.28, flat: 0.6, drag: 5, endSize: 0.06, hdr: 1.2 },
    residue: { count: 1, speed: 0, life: 0.9, size: 0.4, endSize: 1.1, hdr: 0.9 },
  },
  gravity: {
    cast: { count: 7, speed: 0, life: 0.24, size: 0.16, inward: 3.5, endSize: 0.02, hdr: 2 },
    trail: t('spiralIn', 0.24, 0.8, 0.05, 1.9, 0.6, 0, 0),
    impact: { count: 18, speed: 0, life: 0.45, size: 0.2, inward: 4.5, endSize: 0.02, hdr: 2 },
    residue: { count: 4, speed: 0, life: 1.4, size: 0.12, inward: 1.2, endSize: 0.02, hdr: 1.3 },
  },
  blood: {
    cast: { count: 6, speed: 2.5, life: 0.22, size: 0.14, gravity: 12, up: 2.5, drag: 1, endSize: 0.08, hdr: 1.9 },
    trail: t('arc', 0.32, 0.75, 0.4, 1.8, 1.8, 12, 0.6),
    impact: { count: 14, speed: 5, life: 0.5, size: 0.18, gravity: 16, up: 4, drag: 0.8, endSize: 0.1, hdr: 1.9 },
    residue: { count: 3, speed: 0.4, life: 0.9, size: 0.1, gravity: 9, up: 1.2, spread: 0.5, drag: 1, endSize: 0.06, hdr: 1.5 },
  },
  nature: {
    cast: { count: 6, speed: 2.2, life: 0.24, size: 0.16, gravity: 2, up: 1.5, drag: 3, endSize: 0.12, hdr: 1.7 },
    trail: t('flutter', 0.5, 0.85, 0.6, 1.6, 1.2, 1.4, 1.2),
    impact: { count: 12, speed: 3, life: 0.5, size: 0.2, gravity: 2, up: 2.5, drag: 2.5, endSize: 0.16, hdr: 1.7 },
    residue: { count: 3, speed: 0.3, life: 1.6, size: 0.09, gravity: -0.5, spread: 0.8, drag: 1, endSize: 0.05, hdr: 1.4 },
  },
};

/** Spells with no element (raw Weave): a neutral spec, distinct from every element. */
export const RAW_VFX: ElementVfx = {
  cast: { count: 5, speed: 2.5, life: 0.18, size: 0.2, drag: 4, endSize: 0.04, hdr: 1.8 },
  trail: t('plain', 0.22, 1.3, 0, 1.6, 0, 0, 2),
  impact: { count: 10, speed: 4, life: 0.3, size: 0.2, drag: 3, endSize: 0.04, hdr: 1.8 },
  residue: { count: 0, speed: 0, life: 0.5, size: 0.1, hdr: 1 },
};

/** Reaction shape programs (art bible §8.1): built from shape, never a filled bright disc (audit R1). */
export type ReactionShape =
  | 'steamColumns' | 'crackStar' | 'shardSpray' | 'doubleRing' | 'bubbleField'
  | 'flameRing' | 'rayHalo' | 'dropletFountain' | 'stormSpiral' | 'runeGlyph';

export interface ReactionVfx {
  shape: ReactionShape;
  /** Particles of the shape program at density 1. */
  count: number;
  life: number;
  size: number;
  hdr: number;
  /** Ground rings (expanding shock rings), 0–2. */
  rings: number;
  /** Fraction of the reaction radius kept clear of particles around the target's center. */
  clearCenter: number;
}

export const REACTION_VFX: Record<ReactionId, ReactionVfx> = {
  steamBurst: { shape: 'steamColumns', count: 32, life: 0.9, size: 0.26, hdr: 1.3, rings: 1, clearCenter: 0.4 },
  thermalShock: { shape: 'crackStar', count: 16, life: 0.35, size: 0.16, hdr: 2, rings: 1, clearCenter: 0.5 },
  shatter: { shape: 'shardSpray', count: 24, life: 0.6, size: 0.17, hdr: 1.4, rings: 1, clearCenter: 0.35 },
  superconduct: { shape: 'doubleRing', count: 24, life: 0.45, size: 0.14, hdr: 1.4, rings: 2, clearCenter: 0.6 },
  toxicBlaze: { shape: 'bubbleField', count: 30, life: 0.9, size: 0.24, hdr: 1.6, rings: 1, clearCenter: 0.3 },
  wildfire: { shape: 'flameRing', count: 40, life: 0.75, size: 0.24, hdr: 1.9, rings: 1, clearCenter: 0.8 },
  eclipse: { shape: 'rayHalo', count: 24, life: 0.7, size: 0.3, hdr: 1.2, rings: 1, clearCenter: 0.5 },
  hemorrhage: { shape: 'dropletFountain', count: 20, life: 0.6, size: 0.15, hdr: 1.8, rings: 0, clearCenter: 0 },
  // No ring: what it did is the lightning from one weighed-down foe to the next (`worldView.ts` strings it).
  stormCore: { shape: 'stormSpiral', count: 22, life: 0.5, size: 0.13, hdr: 1.15, rings: 0, clearCenter: 0.2 },
  arcaneDetonation: { shape: 'runeGlyph', count: 24, life: 0.55, size: 0.16, hdr: 1.9, rings: 1, clearCenter: 0.45 },
};

/**
 * The next spell gathering in the hand while the Loom rewinds and the button is held (combat audit CA-3): threads of its
 * matter fly to the point it will leave from, more of them as it gets ready. Seconds and meters. It adds no wait.
 */
export const GATHERING = {
  /** Ahead of the hero and above the floor: at the hand, where a cast leaves. */
  reach: 0.55, height: 1.2,
  /** Threads per second as the rewind starts and as it ends. */
  rate: [12, 46] as readonly [number, number],
  /** How far away a thread starts, and its flight. */
  from: [0.45, 0.8] as readonly [number, number], life: 0.2, shortest: 0.07,
  size: 0.26, endSize: 0.16, hdr: 1.8,
  /** The knot they make in the hand: its size as the rewind starts and as it ends, and how long each layer of it lasts. */
  knot: [0.14, 0.5] as readonly [number, number], knotLife: 0.075,
} as const;

/** Hit reads: crit, resisted and immune must look different from a normal hit (art bible §8.1). */
export const HIT_READS = {
  /** Critical: evenly spaced flat star plus a small capped core. */
  crit: { points: 8, speed: 9, life: 0.2, size: 0.13, drag: 9, coreSize: 0.36, coreLife: 0.12, hdr: 2.2, impactScale: 1.25 },
  /** Resisted when the hit's resist multiplier is at or below this (the target resists ≥ 15%). */
  resist: { threshold: 0.85, count: 6, speed: 1.1, life: 0.42, size: 0.32, drag: 3, desaturate: 0.6, hdr: 0.85 },
  /** Immune: hexagonal shield ripple around the target (no particles on the body). */
  immune: { color: 0xbfe0ff, radiusMul: 1.5, life: 0.3, hdr: 1.1 },
  /** Impacts sit on the silhouette edge facing the source, as a fraction of the target radius (audit R7). */
  contactOffset: 0.9,
  /** Impact height above the ground (body middle). */
  impactHeight: 0.85,
  /** Impact count multiplier for normal (non-crit) hits, and how many of the pieces are a pair's own. */
  normalScale: 0.7,
  vestiges: 5,
} as const;

/** Cue of a synergy that did something (docs/specs/LOOM_2.md §3): one motion each, readable without its color. */
export type SynergyMotion = 'splinters' | 'harvest' | 'swallow' | 'thorns' | 'return' | 'embers' | 'rune';

export interface SynergyVfx {
  motion: SynergyMotion;
  color: number;
  count: number;
  life: number;
  size: number;
  hdr: number;
}

export const SYNERGY_VFX: Readonly<Record<string, SynergyVfx>> = {
  'syn.briar_conduit': { motion: 'splinters', color: unionOf('nature', 'lightning')!.bond, count: 14, life: 0.5, size: 0.15, hdr: 1.8 },
  'syn.gilded_blight': { motion: 'harvest', color: unionOf('poison', 'light')!.bond, count: 10, life: 0.5, size: 0.17, hdr: 1.6 },
  'syn.nightfall_anchor': { motion: 'swallow', color: unionOf('shadow', 'gravity')!.bond, count: 18, life: 0.45, size: 0.2, hdr: 1.8 },
  'syn.winter_briar': { motion: 'thorns', color: unionOf('ice', 'nature')!.bond, count: 26, life: 0.75, size: 0.24, hdr: 1.6 },
  'syn.debt_current': { motion: 'return', color: unionOf('blood', 'lightning')!.bond, count: 14, life: 0.45, size: 0.18, hdr: 2 },
  'syn.ashen_mirror': { motion: 'embers', color: unionOf('fire', 'light')!.bond, count: 16, life: 0.8, size: 0.14, hdr: 1.8 },
  'syn.silent_command': { motion: 'rune', color: PALETTE.arcane.main, count: 0, life: 0.45, size: 0, hdr: 1.6 },
};
