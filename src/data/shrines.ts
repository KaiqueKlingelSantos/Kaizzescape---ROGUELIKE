/**
 * Where each world takes its offering (docs/world-interaction/BIOME_INTERACTIONS.md §2). One rule for all of them
 * (`event.shrine`, `ROOMS.shrineHpCost`): the same price and the same three relics. Its words are `shrine.<form>.*`.
 */
export type ShrineForm = 'roots' | 'font' | 'scale' | 'page' | 'halves';
export type ShrineVoice = 'root' | 'bone' | 'iron' | 'pen' | 'glass';

export interface ShrineLook {
  form: ShrineForm;
  voice: ShrineVoice;
  /** What wakes in it once it is paid. */
  light: number;
}

export const SHRINES: Readonly<Record<string, ShrineLook>> = {
  'biome.forgotten_forest': { form: 'roots', voice: 'root', light: 0xff8aa0 },
  'biome.abyssal_catacombs': { form: 'font', voice: 'bone', light: 0x8fe8dc },
  'biome.crimson_citadel': { form: 'scale', voice: 'iron', light: 0xff8a5a },
  'biome.arcane_ruins': { form: 'page', voice: 'pen', light: 0xffd070 },
  'biome.void_dimension': { form: 'halves', voice: 'glass', light: 0xb89aff },
};

export const shrineLook = (biome: string): ShrineLook => SHRINES[biome] ?? SHRINES['biome.forgotten_forest'];
