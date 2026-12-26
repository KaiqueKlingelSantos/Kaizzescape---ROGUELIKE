import type { ElementId } from './elements';

/**
 * The ground that hurts has a weakness (docs/world-interaction/MAGICAL_INTERACTIONS.md §3): the hero's magic of one
 * element calms each world's hazard for a few seconds. Always a help, never needed: every patch can be walked round.
 */
export type CalmLook = 'ash' | 'ice' | 'clot' | 'script' | 'stones';

export interface GroundAnswer {
  readonly element: ElementId;
  /** What covers a calm tile, and its voice. */
  readonly look: CalmLook;
  /** Tiles it spreads beyond the ones struck. */
  readonly spread: number;
  /** Seconds a struck tile holds. */
  readonly last: number;
}

export const GROUND_ANSWERS: Readonly<Record<string, GroundAnswer | undefined>> = {
  'biome.forgotten_forest': { element: 'fire', look: 'ash', spread: 2, last: 6 },
  'biome.abyssal_catacombs': { element: 'ice', look: 'ice', spread: 1, last: 8 },
  'biome.crimson_citadel': { element: 'blood', look: 'clot', spread: 1, last: 7 },
  'biome.arcane_ruins': { element: 'arcane', look: 'script', spread: 1, last: 7 },
  'biome.void_dimension': { element: 'gravity', look: 'stones', spread: 1, last: 7 },
};

export const GROUND_RULES = {
  /** Seconds between one ring of a spread and the next. */
  spreadEvery: 0.14,
  /** Seconds before it hurts again that the cover starts to give. */
  warn: 1.5,
  /** A tile struck without pause renews its time only this often (s). */
  renewEvery: 0.25,
} as const;
