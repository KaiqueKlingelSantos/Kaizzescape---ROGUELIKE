import { tracesOf } from '../../../data/traces';
import type { BiomeChapter } from '../../types';
import { en } from './text.en';
import { pt } from './text.pt';

const creature = (name: string) => ({ id: `enemy.${name}`, plate: `forest/${name}` });

/** Osmery, the city that lit lamps for people who were not home yet (LORE_BIBLE §5). */
export const FORGOTTEN_FOREST: BiomeChapter = {
  id: 'biome.forgotten_forest',
  kind: 'biome',
  ornament: 'roots',
  ink: '#2c4028',
  light: '#7fd59a',
  cover: 'forest/discovery',
  boss: 'enemy.warden',
  pages: [
    { id: 'discovery', layout: 'plateLeft', plate: 'forest/discovery' },
    { id: 'past', layout: 'wide', plate: 'forest/past' },
    { id: 'corruption', layout: 'plateRight', plate: 'forest/corruption' },
    { id: 'inhabitants', layout: 'wide', plate: 'forest/inhabitants' },
    { id: 'guardian', layout: 'plateLeft', plate: 'forest/guardian' },
    { id: 'omen', layout: 'boss', plate: 'forest/boss' },
  ],
  extras: [
    { id: 'springhead', layout: 'plateRight', plate: 'forest/springhead', unlock: { kind: 'secret', biome: 'biome.forgotten_forest' } },
    { id: 'heart', layout: 'plateLeft', plate: 'forest/heart', unlock: { kind: 'boss', enemy: 'enemy.warden' } },
  ],
  creatures: ['thornling', 'sporecaster', 'duskstalker', 'barkhide', 'shaman', 'gloomwing', 'bramblebomb', 'lantern_stag'].map(creature),
  traces: tracesOf('biome.forgotten_forest'),
  text: { en, pt },
};
