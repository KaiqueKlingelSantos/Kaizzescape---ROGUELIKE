import type { EnemyDef } from './enemies';

/** What makes an elite its own fight (docs/enemy-boss-overhaul/ELITES.md): one trait each, with one rule the HUD states. */
export const ELITE_TRAIT_IDS = ['wick', 'knot', 'bond', 'step', 'trail', 'echo'] as const;
export type EliteTraitId = (typeof ELITE_TRAIT_IDS)[number];

export const ELITE_TRAITS = {
  /** The ground where it fell bursts. */
  wick: { delay: 1.1, radius: 2.6, damage: 14 },
  /** Lets `taken` of the damage through until `hits` blows undo it; back after `mend` seconds. */
  knot: { taken: 0.3, hits: 3, mend: 8 },
  /** Allies within `radius` take `taken` of the damage while it lives. */
  bond: { radius: 7, taken: 0.5 },
  /** Every `share` of its health lost, it marks a place `near`–`far` m from the hero and is there `delay` later. */
  step: { share: 0.22, delay: 0.7, near: 4.5, far: 7.5 },
  /** Drops a burst every `every` m it walks. */
  trail: { every: 1.6, delay: 1.2, radius: 1.1, damage: 8 },
  /** Every blow lands again where the hero stood. */
  echo: { delay: 0.9, radius: 1.5, damage: 8 },
} as const;

/** Traits an enemy cannot carry: a second shield, a second web of threads, or steps from one who stands still. */
export function traitFits(def: EnemyDef, trait: EliteTraitId): boolean {
  if (trait === 'knot') return !def.guard;
  if (trait === 'bond') return !def.weaves;
  if (trait === 'trail' || trait === 'step') return def.speed > 0.5;
  return true;
}
