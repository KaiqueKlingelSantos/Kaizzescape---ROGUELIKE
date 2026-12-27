import { tracesOf } from '../../../data/traces';
import type { BiomeChapter } from '../../types';
import { en } from './text.en';
import { pt } from './text.pt';

const creature = (name: string) => ({ id: `enemy.${name}`, plate: `void/${name}` });

/** The inside of a crease, and everything that fell in (LORE_BIBLE §5.5). */
export const VOID_DIMENSION: BiomeChapter = {
  id: 'biome.void_dimension',
  kind: 'biome',
  ornament: 'shards',
  ink: '#38265c',
  light: '#cdb2ff',
  cover: 'void/discovery',
  boss: 'enemy.unraveler',
  pages: [
    { id: 'discovery', layout: 'wide', plate: 'void/discovery' },
    { id: 'past', layout: 'plateRight', plate: 'void/past' },
    { id: 'corruption', layout: 'plateLeft', plate: 'void/corruption' },
    { id: 'inhabitants', layout: 'wide', plate: 'void/inhabitants' },
    { id: 'guardian', layout: 'plateLeft', plate: 'void/guardian' },
    { id: 'omen', layout: 'boss', plate: 'void/boss' },
  ],
  extras: [
    { id: 'two_chairs', layout: 'plateRight', plate: 'void/two_chairs', unlock: { kind: 'secret', biome: 'biome.void_dimension' } },
    { id: 'cuff', layout: 'plateLeft', plate: 'void/cuff', unlock: { kind: 'boss', enemy: 'enemy.unraveler' } },
    { id: 'echo', layout: 'wide', plate: 'void/echo', unlock: { kind: 'boss', enemy: 'enemy.echo' } },
  ],
  creatures: ['inverse_shard', 'light_devourer', 'unthreaded_weaver', 'broken_hourglass'].map(creature),
  traces: tracesOf('biome.void_dimension'),
  text: { en, pt },
};
