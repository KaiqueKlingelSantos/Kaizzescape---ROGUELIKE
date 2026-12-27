import { tracesOf } from '../../../data/traces';
import type { BiomeChapter } from '../../types';
import { en } from './text.en';
import { pt } from './text.pt';

const creature = (name: string) => ({ id: `enemy.${name}`, plate: `catacombs/${name}` });

/** The Choir that sang the dead to sleep, and the one line it still owes them (LORE_BIBLE §5.2). */
export const ABYSSAL_CATACOMBS: BiomeChapter = {
  id: 'biome.abyssal_catacombs',
  kind: 'biome',
  ornament: 'bells',
  ink: '#23384a',
  light: '#8fe8d6',
  cover: 'catacombs/discovery',
  boss: 'enemy.morvane',
  pages: [
    { id: 'discovery', layout: 'plateRight', plate: 'catacombs/discovery' },
    { id: 'past', layout: 'wide', plate: 'catacombs/past' },
    { id: 'corruption', layout: 'plateLeft', plate: 'catacombs/corruption' },
    { id: 'inhabitants', layout: 'wide', plate: 'catacombs/inhabitants' },
    { id: 'guardian', layout: 'plateRight', plate: 'catacombs/guardian' },
    { id: 'omen', layout: 'boss', plate: 'catacombs/boss' },
  ],
  extras: [
    { id: 'vigil', layout: 'plateLeft', plate: 'catacombs/vigil', unlock: { kind: 'secret', biome: 'biome.abyssal_catacombs' } },
    { id: 'last_line', layout: 'plateRight', plate: 'catacombs/last_line', unlock: { kind: 'boss', enemy: 'enemy.morvane' } },
  ],
  creatures: ['crawler', 'lamplighter', 'echo_thief', 'carillon'].map(creature),
  traces: tracesOf('biome.abyssal_catacombs'),
  text: { en, pt },
};
