/**
 * What falls away from a reward as it appears, world by world (docs/loot-overhaul/LOOT_ART_DIRECTION.md §3). The reward
 * itself keeps its own form and color everywhere: it has to be known at a glance.
 */
export type Husk = 'leaf' | 'ash' | 'scale' | 'rune' | 'splinter';

const HUSKS: Readonly<Record<string, Husk>> = {
  'biome.forgotten_forest': 'leaf',
  'biome.abyssal_catacombs': 'ash',
  'biome.crimson_citadel': 'scale',
  'biome.arcane_ruins': 'rune',
  'biome.void_dimension': 'splinter',
  'biome.prison_heart': 'splinter',
};
export const huskOf = (biome: string): Husk => HUSKS[biome] ?? 'leaf';

export const HUSK_RULES = {
  /** Seconds they last. */
  life: 1.15,
  /** How many leave with one flask, splinter or braid, and with a purse of each size. */
  drop: 4,
  purse: [0, 5, 10],
  /** What waits on the floor sheds again this often (s), smaller. */
  again: 3.6,
  small: 0.6,
} as const;
