/** What a treasure is kept in, world by world (docs/loot-overhaul/EXPANSAO.md §1). The models are in render/chestForms.ts. */
export type ChestForm = 'log' | 'ossuary' | 'strongbox' | 'dial' | 'folded' | 'coffer';
/** What it is heard to be made of (audio/audio.ts, `chest`). */
export type ChestVoice = 'wood' | 'stone' | 'steel' | 'rune' | 'glass' | 'iron';

export interface ChestLook {
  form: ChestForm;
  voice: ChestVoice;
  /** Color of the lock, and of what it breaks into. */
  lock: number;
  /** Height its light comes out at (meters). */
  mouth: number;
  /** How far it is turned from square to the camera (rad). */
  yaw: number;
}

const COFFER: ChestLook = { form: 'coffer', voice: 'iron', lock: 0xffd27a, mouth: 0.42, yaw: 0 };

export const CHESTS: Readonly<Record<string, ChestLook>> = {
  'biome.forgotten_forest': { form: 'log', voice: 'wood', lock: 0xffa23a, mouth: 0.42, yaw: -0.42 },
  'biome.abyssal_catacombs': { form: 'ossuary', voice: 'stone', lock: 0x8fe8dc, mouth: 0.5, yaw: -0.38 },
  'biome.crimson_citadel': { form: 'strongbox', voice: 'steel', lock: 0xff8a5a, mouth: 0.45, yaw: -0.32 },
  'biome.arcane_ruins': { form: 'dial', voice: 'rune', lock: 0xffd070, mouth: 0.3, yaw: -0.5 },
  'biome.void_dimension': { form: 'folded', voice: 'glass', lock: 0xb89aff, mouth: 0.14, yaw: -0.5 },
  'biome.prison_heart': COFFER,
};

export const chestLook = (biome: string): ChestLook => CHESTS[biome] ?? COFFER;
/** The thread that ties a hidden chest shut: the Weave's own, as on the walls that hide it. */
export const TIE = 0x8ff0ff;
