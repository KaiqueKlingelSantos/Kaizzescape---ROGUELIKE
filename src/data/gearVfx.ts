import type { GearEventKind } from '../sim/gear';
import type { WeaponClass } from './gear';

/** How weapons and equipment look at work (docs/equipment/PROJETO.md §10). Looks only: reach and angles come from the strike. */
export const STRIKE_VFX = {
  /** Strikes drawn at once; a fast pair of daggers never needs more. */
  cap: 6,
  /** Seconds the mark of a strike stays, and height (m) it is drawn at. */
  life: 0.26, height: 0.72,
  /** Brightness of the edge: at rest, for a readied blade, and with Reduce flashing on. */
  hdr: { edge: 1.7, strong: 2.6, reduced: 1.05 },
  /** Share of the life in which the weapon itself is seen going through. */
  sweep: 0.62,
} as const;

/** Where a weapon rests on the hero: over the back or at the hip. Offsets in the socket's own space (m, rad). */
export const CARRY: Readonly<Record<WeaponClass, { at: 'back' | 'hip'; pos: readonly [number, number, number]; rot: readonly [number, number, number]; scale: number }>> = {
  sword: { at: 'back', pos: [0.2, 0.05, 0.3], rot: [-1.62, 0, -0.62], scale: 0.62 },
  dagger: { at: 'hip', pos: [0.05, -0.1, -0.08], rot: [0.25, 0, 0.1], scale: 0.62 },
  staff: { at: 'back', pos: [-0.07, 0.08, -0.1], rot: [1.5, 0, -0.5], scale: 0.7 },
  grimoire: { at: 'hip', pos: [0.06, 0.02, -0.04], rot: [0, 1.4, 0.12], scale: 0.62 },
  spear: { at: 'back', pos: [-0.09, 0.09, -0.22], rot: [1.5, 0, -0.48], scale: 0.72 },
};

/** Number each class has in the strike shader; 0 is the bare thread. */
export const STRIKE_KIND: Readonly<Record<WeaponClass | 'bare', number>> = { bare: 0, sword: 1, dagger: 2, staff: 3, grimoire: 4, spear: 5 };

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
  reactionMana: { color: 0x6fb4ff, hdr: 1.4, life: 0.45, motes: 8, inward: 2.2 },
};
