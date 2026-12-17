import { BIOME_BY_ID } from './biomes';

/**
 * The order of floors in a run (docs/specs/CONTENT_EXPANSION.md §3.2): one biome per floor, then the Prison
 * Heart, a boss-only floor. A run visits only the entries whose biome is implemented, so unfinished biomes
 * are skipped instead of shipped as placeholders.
 */
export type FloorKind = 'floor' | 'heart' | 'hub';

export interface FloorPlan {
  biomeId: string;
  kind: FloorKind;
  /**
   * Difficulty tier of the floor (spec HUB_AND_PROGRESSION D4): an expedition through a Hearth seam is one floor
   * that scales like floor `tier` of the Traversal. Absent in the Traversal, which scales by floor index.
   */
  tier?: number;
}

export const RUN_PLAN: readonly FloorPlan[] = [
  { biomeId: 'biome.forgotten_forest', kind: 'floor' },
  { biomeId: 'biome.abyssal_catacombs', kind: 'floor' },
  { biomeId: 'biome.crimson_citadel', kind: 'floor' },
  { biomeId: 'biome.arcane_ruins', kind: 'floor' },
  { biomeId: 'biome.void_dimension', kind: 'floor' },
  { biomeId: 'biome.prison_heart', kind: 'heart' },
];

/**
 * The layout kind a biome is generated with: 'hub' for the Weavers' Hearth, else its run-plan entry's kind (a biome
 * outside the plan is a normal floor).
 */
export function floorKindOf(biomeId: string, plan: readonly FloorPlan[] = RUN_PLAN): FloorKind {
  if (BIOME_BY_ID.get(biomeId)?.hub) return 'hub';
  return plan.find((f) => f.biomeId === biomeId)?.kind ?? 'floor';
}

/** The floors a run actually visits, in order. */
export function activeRunPlan(plan: readonly FloorPlan[] = RUN_PLAN): FloorPlan[] {
  return plan.filter((f) => BIOME_BY_ID.get(f.biomeId)?.implemented === true);
}

/**
 * Seed of floor `index`. Floor 0 keeps the run seed, so single-floor determinism is unchanged; later floors
 * hash the run seed with the index (murmur3 finalizer) so neighbouring floors are unrelated.
 */
export function floorSeed(runSeed: number, index: number): number {
  if (index === 0) return runSeed >>> 0;
  let h = (runSeed ^ Math.imul(index, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}
