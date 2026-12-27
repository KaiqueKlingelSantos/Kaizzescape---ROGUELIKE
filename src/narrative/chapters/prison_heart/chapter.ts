import { tracesOf } from '../../../data/traces';
import type { BiomeChapter } from '../../types';
import { en } from './text.en';
import { pt } from './text.pt';

/** A shelter for one, turned inside out (LORE_BIBLE §5.6). Nobody walks here, so it keeps no creature records. */
export const PRISON_HEART: BiomeChapter = {
  id: 'biome.prison_heart',
  kind: 'biome',
  ornament: 'warp',
  ink: '#27402f',
  light: '#b8ffc8',
  cover: 'heart/discovery',
  boss: 'enemy.sovereign',
  pages: [
    { id: 'discovery', layout: 'plateLeft', plate: 'heart/discovery' },
    { id: 'past', layout: 'plateRight', plate: 'heart/past' },
    { id: 'corruption', layout: 'plateLeft', plate: 'heart/corruption' },
    { id: 'inhabitants', layout: 'wide', plate: 'heart/inhabitants' },
    { id: 'guardian', layout: 'plateRight', plate: 'heart/guardian' },
    { id: 'omen', layout: 'boss', plate: 'heart/boss' },
  ],
  extras: [
    { id: 'lining', layout: 'plateLeft', plate: 'heart/lining', unlock: { kind: 'boss', enemy: 'enemy.sovereign' } },
    { id: 'first_crown', layout: 'plateRight', plate: 'heart/first_crown', unlock: { kind: 'relic', relic: 'relic.hungering_crown' } },
  ],
  creatures: [],
  traces: tracesOf('biome.prison_heart'),
  text: { en, pt },
};
