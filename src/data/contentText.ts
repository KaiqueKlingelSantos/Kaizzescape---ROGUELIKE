/**
 * PT-BR text for content that is defined in English in the data catalogs (heroes, enemies, bosses, biomes;
 * sigils, relics and the rest follow with docs/specs/CONTENT_EXPANSION.md step C2). English comes from the
 * data itself, so a missing entry falls back to it instead of breaking. `tests/content-text.test.ts` checks
 * that every covered catalog has an entry.
 */
export interface ContentText {
  name: string;
  title?: string;
  description?: string;
}

export const CONTENT_PT: Readonly<Record<string, ContentText>> = {
  // Biomes
  'biome.forgotten_forest': { name: 'A Floresta Esquecida' },
  'biome.abyssal_catacombs': { name: 'As Catacumbas Abissais' },
  'biome.crimson_citadel': { name: 'A Cidadela Carmesim' },
  'biome.arcane_ruins': { name: 'As Ruínas Arcanas' },
  'biome.void_dimension': { name: 'A Dimensão do Vazio' },
  'biome.prison_heart': { name: 'O Coração da Prisão' },

  // Heroes
  'char.kaizz': {
    name: 'Kaizz', title: 'O Último Tecelão',
    description: 'O último aprendiz dos Guardiões do Tear, desperto dentro da dimensão-prisão com um Tear rachado e um nome roubado.',
  },
  'char.vessa': {
    name: 'Vessa', title: 'A Ligadora de Sangue',
    description: 'Uma herege da Cidadela Carmesim que aprendeu que a Trama responde mais rápido quando paga com sangue.',
  },
  'char.orin': {
    name: 'Orin', title: 'O Astrífice',
    description: 'Um arquivista das Ruínas Arcanas que lê feitiços como constelações: frágil e assustadoramente preciso.',
  },

  // Enemies and bosses
  'enemy.thornling': { name: 'Espinhelo' },
  'enemy.sporecaster': { name: 'Esporista' },
  'enemy.duskstalker': { name: 'Espreitador do Crepúsculo' },
  'enemy.barkhide': { name: 'Bruto Casca-Grossa' },
  'enemy.shaman': { name: 'Xamã Oco' },
  'enemy.gloomwing': { name: 'Asa-Sombria' },
  'enemy.bramblebomb': { name: 'Bomba-Sarça' },
  'enemy.warden': { name: 'Thornveil, o Guardião Enraizado' },
};
