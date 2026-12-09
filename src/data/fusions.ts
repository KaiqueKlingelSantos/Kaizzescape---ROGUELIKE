import { getSigil, SIGIL_BY_ID } from './sigils';

/**
 * Fusion recipes ("combinação de skills", docs/specs/CONTENT_EXPANSION.md §3.4): two specific sigils
 * become one fusion sigil at a Fusion Loom. Recipes are unordered pairs; each pair and each result is
 * unique (tests/loot.test.ts).
 */
export interface FusionRecipe {
  a: string;
  b: string;
  result: string;
}

export const FUSION_RECIPES: readonly FusionRecipe[] = [
  { a: 'sigil.spark_bolt', b: 'sigil.multishot', result: 'sigil.fusion.spark_volley' },
  { a: 'sigil.spark_bolt', b: 'sigil.arc_chain', result: 'sigil.fusion.thunderthread' },
  { a: 'sigil.heavy_orb', b: 'sigil.splitting', result: 'sigil.fusion.shatter_orb' },
  { a: 'sigil.heavy_orb', b: 'sigil.gravity_well', result: 'sigil.fusion.collapsar' },
  { a: 'sigil.prism_lance', b: 'sigil.ricochet', result: 'sigil.fusion.mirror_lance' },
  { a: 'sigil.prism_lance', b: 'sigil.multishot', result: 'sigil.fusion.prism_fan' },
  { a: 'sigil.rune_burst', b: 'sigil.delayed_detonation', result: 'sigil.fusion.twin_rune' },
  { a: 'sigil.rune_burst', b: 'sigil.meteor_rune', result: 'sigil.fusion.starfall' },
  { a: 'sigil.mire_field', b: 'sigil.homing', result: 'sigil.fusion.creeping_bog' },
  { a: 'sigil.glyph_mine', b: 'sigil.splitting', result: 'sigil.fusion.cluster_mine' },
  { a: 'sigil.glyph_mine', b: 'sigil.thread_snare', result: 'sigil.fusion.binding_glyph' },
  { a: 'sigil.orbit_shards', b: 'sigil.crown_of_sparks', result: 'sigil.fusion.halo_of_blades' },
  { a: 'sigil.wisp_familiar', b: 'sigil.bramble_totem', result: 'sigil.fusion.grove_warden' },
  { a: 'sigil.arc_chain', b: 'sigil.weave_lash', result: 'sigil.fusion.storm_loom' },
  { a: 'sigil.boomerang_blade', b: 'sigil.piercing', result: 'sigil.fusion.reaping_crescent' },
  { a: 'sigil.coil_bolt', b: 'sigil.homing', result: 'sigil.fusion.seeker_coil' },
];

const key = (x: string, y: string): string => (x < y ? `${x}|${y}` : `${y}|${x}`);
const BY_PAIR: ReadonlyMap<string, FusionRecipe> = new Map(FUSION_RECIPES.map((r) => [key(r.a, r.b), r]));

/** The recipe for two sigils, in either order, or undefined. */
export function fusionOf(x: string, y: string): FusionRecipe | undefined {
  return x === y ? undefined : BY_PAIR.get(key(x, y));
}

/**
 * Every recipe whose two ingredients are present in `owned` (bag and Loom together; a sigil counts as
 * many times as it appears, and one copy cannot fill both sides).
 */
export function availableFusions(owned: readonly string[]): FusionRecipe[] {
  const count = new Map<string, number>();
  for (const id of owned) count.set(id, (count.get(id) ?? 0) + 1);
  return FUSION_RECIPES.filter((r) => (count.get(r.a) ?? 0) > 0 && (count.get(r.b) ?? 0) > 0);
}

/** Recipes that use a given sigil (for hints and the collection). */
export function recipesUsing(id: string): FusionRecipe[] {
  return FUSION_RECIPES.filter((r) => r.a === id || r.b === id);
}

/** Validation used by tests: every id exists, results are fusion sigils, ingredients are not. */
export function validateRecipes(): string[] {
  const errors: string[] = [];
  for (const r of FUSION_RECIPES) {
    for (const id of [r.a, r.b, r.result]) if (!SIGIL_BY_ID.has(id)) errors.push(`unknown sigil ${id}`);
    if (SIGIL_BY_ID.has(r.result) && !getSigil(r.result).fusion) errors.push(`${r.result} is not a fusion sigil`);
    for (const id of [r.a, r.b]) if (SIGIL_BY_ID.has(id) && getSigil(id).fusion) errors.push(`${id} is a fusion used as an ingredient`);
  }
  return errors;
}
