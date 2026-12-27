import { tracesOf } from '../../../data/traces';
import type { BiomeChapter } from '../../types';
import { en } from './text.en';
import { pt } from './text.pt';

const creature = (name: string) => ({ id: `enemy.${name}`, plate: `citadel/${name}` });

/** A watch signed in blood, with the last line left blank (LORE_BIBLE §5.3). */
export const CRIMSON_CITADEL: BiomeChapter = {
  id: 'biome.crimson_citadel',
  kind: 'biome',
  ornament: 'ramparts',
  ink: '#571a22',
  light: '#ff8a6a',
  cover: 'citadel/discovery',
  boss: 'enemy.hemora',
  pages: [
    { id: 'discovery', layout: 'wide', plate: 'citadel/discovery' },
    { id: 'past', layout: 'plateLeft', plate: 'citadel/past' },
    { id: 'corruption', layout: 'plateRight', plate: 'citadel/corruption' },
    { id: 'inhabitants', layout: 'wide', plate: 'citadel/inhabitants' },
    { id: 'guardian', layout: 'plateLeft', plate: 'citadel/guardian' },
    { id: 'omen', layout: 'boss', plate: 'citadel/boss' },
  ],
  extras: [
    { id: 'outside', layout: 'plateRight', plate: 'citadel/outside', unlock: { kind: 'secret', biome: 'biome.crimson_citadel' } },
    { id: 'relieved', layout: 'plateLeft', plate: 'citadel/relieved', unlock: { kind: 'boss', enemy: 'enemy.hemora' } },
  ],
  creatures: ['shieldbearer', 'gargoyle', 'standard_bearer', 'executioner'].map(creature),
  traces: tracesOf('biome.crimson_citadel'),
  text: { en, pt },
};
