import type { GearEventKind } from '../sim/gear';
import type { WeaponClass } from './gear';
import type { BlowShape } from './movesets';
import type { Rarity } from './sigils';

/** How weapons and equipment look at work (docs/equipment/PROJETO.md §10). Looks only: reach and angles come from the strike. */
export const STRIKE_VFX = {
  /** Marks drawn at once; a fast pair of daggers never needs more. */
  cap: 6,
  /** Seconds the mark takes to go once the blow is over, seconds the strike of bare hands takes to cross, and height (m) it is drawn at. */
  life: 0.2, bare: 0.1, height: 0.92,
  /** Brightness of the edge: at rest, for a readied blade, and with Reduce flashing on. */
  hdr: { edge: 1.7, strong: 2.6, reduced: 1.05 },
} as const;

/** Where a weapon rests on the hero: over the back or at the hip. Offsets in the socket's own space (m, rad). */
export const CARRY: Readonly<Record<WeaponClass, { at: 'back' | 'hip'; pos: readonly [number, number, number]; rot: readonly [number, number, number]; scale: number }>> = {
  sword: { at: 'back', pos: [-0.179, 0.06, 0.366], rot: [-1.571, 0, -0.521], scale: 0.95 },
  dagger: { at: 'hip', pos: [0.03, -0.115, 0.007], rot: [-0.621, 1.571, 0], scale: 0.8 },
  axe: { at: 'back', pos: [0.076, 0.06, -0.109], rot: [1.571, 3.142, -0.471], scale: 1.02 },
  staff: { at: 'back', pos: [0.087, 0.05, -0.171], rot: [1.571, 0, 0.371], scale: 0.92 },
  grimoire: { at: 'hip', pos: [0.05, 0.258, -0.079], rot: [3.021, -1.571, 0], scale: 0.6 },
  spear: { at: 'back', pos: [0.099, 0.05, -0.239], rot: [1.571, 0, 0.321], scale: 1.05 },
};

/** Which look of the strike shader each shape of blow has, by weapon; what is let go has none. */
export const STRIKE_KIND_BARE = 0;
export const STRIKE_KIND: Readonly<Record<WeaponClass, Partial<Record<BlowShape, number>>>> = {
  sword: { arc: 1, ring: 6 }, dagger: { arc: 2, line: 5 }, axe: { arc: 3, ring: 7 }, spear: { line: 4 }, staff: { ring: 8 }, grimoire: {},
};

/** What flies off a foe where a weapon meets it: how many, how fast (m/s), how wide they spread (rad), for how long, how big, how they fall. */
export interface StrikeImpact {
  count: number;
  speed: number;
  spread: number;
  life: number;
  size: number;
  fall: number;
  /** Across the way of the blow (a cut) instead of along it (a thrust). */
  across: boolean;
  /** Bits that glow, or matter that does not. */
  hdr: number;
}
export const STRIKE_IMPACTS: Readonly<Record<WeaponClass, StrikeImpact>> = {
  sword: { count: 6, speed: 6, spread: 0.35, life: 0.22, size: 0.13, fall: 4, across: true, hdr: 1.6 },
  dagger: { count: 3, speed: 5, spread: 0.7, life: 0.16, size: 0.09, fall: 2, across: true, hdr: 1.8 },
  axe: { count: 10, speed: 5, spread: 1.1, life: 0.42, size: 0.19, fall: 13, across: false, hdr: 0.8 },
  spear: { count: 5, speed: 9, spread: 0.14, life: 0.18, size: 0.11, fall: 1, across: false, hdr: 1.7 },
  staff: { count: 6, speed: 2.4, spread: 3.1, life: 0.4, size: 0.14, fall: -1, across: false, hdr: 1.5 },
  grimoire: { count: 4, speed: 1.6, spread: 3.1, life: 0.5, size: 0.13, fall: -2, across: false, hdr: 1.4 },
};
/** A blow gathered first, or the last of a sequence, throws this many times more. */
export const IMPACT_MORE = { heavy: 1.8, ender: 1.3 } as const;
/** Written runes over a foe, and on the ground. */
export const RUNE_COLOR = 0xd8b8ff;

interface Moment {
  color: number;
  /** Brightness, and seconds it stays. */
  hdr: number;
  life: number;
  /** Radius (m) of the wave it sends; the event's own radius where the rule has one. */
  ring?: number;
  /** A sign on the ground: about the hero, or as wide as the rule reaches. */
  sign?: 'hero' | 'area';
  /** Motes it lets go; with `inward` (m/s) they are pulled in instead. */
  motes: number;
  inward?: number;
}

/** What a weapon or a piece shows when its rule acts (sim/gear.ts `GearEventKind`). */
export const GEAR_MOMENTS: Readonly<Record<GearEventKind, Moment>> = {
  readied: { color: 0xffd98a, hdr: 1.5, life: 0.35, motes: 7 },
  focused: { color: 0xb98cff, hdr: 1.5, life: 0.45, motes: 10, inward: 2.4 },
  cut: { color: 0xff4d63, hdr: 1.6, life: 0.4, motes: 12, ring: 0.8 },
  pinned: { color: 0x8fd06a, hdr: 1.4, life: 0.6, motes: 8, sign: 'hero' },
  released: { color: 0xffa03c, hdr: 1.7, life: 0.5, motes: 26, ring: 3 },
  riftOpen: { color: 0x7a6bff, hdr: 1.4, life: 0.5, motes: 22, sign: 'area', inward: 3.2 },
  riftClose: { color: 0x7a6bff, hdr: 1.6, life: 0.4, motes: 16, ring: 2 },
  voidCast: { color: 0x9a5cff, hdr: 1.5, life: 0.55, motes: 28, sign: 'area', inward: 4 },
  storm: { color: 0x8fc7ff, hdr: 1.6, life: 0.4, motes: 14, sign: 'hero' },
  lastBreath: { color: 0xfff0c4, hdr: 1.7, life: 0.8, motes: 30, ring: 3 },
  tide: { color: 0x4fc3ff, hdr: 1.5, life: 0.6, motes: 20, inward: 2.6 },
  converged: { color: 0xe6c8ff, hdr: 1.4, life: 0.35, motes: 8 },
  gathered: { color: 0xfff0c4, hdr: 1.5, life: 0.3, motes: 6 },
  reactionMana: { color: 0x6fb4ff, hdr: 1.4, life: 0.45, motes: 8, inward: 2.2 },
};

/**
 * What is worn, on the body of the hero (render/wornGear.ts). Triangles of a piece and of a full set, bytes of a hero's file; how the
 * matter takes light; and the metal of a piece by its rarity, so a rare thing is known without a halo. A legendary keeps its own.
 */
export const WORN_LOOK = {
  budget: { piece: 2100, set: 7200, bytes: 1300 * 1024 },
  /** Light of what glows in a piece; how light the rarity's metal is painted (`art/blender/gear/dress.py`, TRIM_LIGHT). */
  light: 1.9, trimLight: 0.44,
  /** The light that climbs a piece as it is put on: seconds, strength, half width and height it goes to (metres). */
  sweep: { time: 0.45, light: 1.1, width: 0.16, height: 2.3 },
  trim: {
    common: { color: 0x6a6e76, glow: 0 },
    uncommon: { color: 0xb07a3c, glow: 0 },
    rare: { color: 0xc9dcf2, glow: 0.08 },
    epic: { color: 0xc79bff, glow: 0.45 },
    legendary: null,
  } satisfies Record<Rarity, { color: number; glow: number } | null> as Record<Rarity, { color: number; glow: number } | null>,
} as const;
