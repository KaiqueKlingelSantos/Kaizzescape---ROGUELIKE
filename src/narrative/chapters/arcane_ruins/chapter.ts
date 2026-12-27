import { tracesOf } from '../../../data/traces';
import type { BiomeChapter } from '../../types';
import { en } from './text.en';
import { pt } from './text.pt';

const creature = (name: string) => ({ id: `enemy.${name}`, plate: `ruins/${name}` });

/** A library that was declared complete while people were still writing (LORE_BIBLE §5.4). */
export const ARCANE_RUINS: BiomeChapter = {
  id: 'biome.arcane_ruins',
  kind: 'biome',
  ornament: 'script',
  ink: '#22355e',
  light: '#a9c4ff',
  cover: 'ruins/discovery',
  boss: 'enemy.archivist',
  pages: [
    { id: 'discovery', layout: 'plateLeft', plate: 'ruins/discovery' },
    { id: 'past', layout: 'plateRight', plate: 'ruins/past' },
    { id: 'corruption', layout: 'wide', plate: 'ruins/corruption' },
    { id: 'inhabitants', layout: 'wide', plate: 'ruins/inhabitants' },
    { id: 'guardian', layout: 'plateRight', plate: 'ruins/guardian' },
    { id: 'omen', layout: 'boss', plate: 'ruins/boss' },
  ],
  extras: [
    { id: 'footprints', layout: 'plateLeft', plate: 'ruins/footprints', unlock: { kind: 'secret', biome: 'biome.arcane_ruins' } },
    { id: 'open_hands', layout: 'plateRight', plate: 'ruins/open_hands', unlock: { kind: 'boss', enemy: 'enemy.archivist' } },
  ],
  creatures: ['wandering_glyph', 'prism_sentinel', 'bibliophage', 'scribe'].map(creature),
  traces: tracesOf('biome.arcane_ruins'),
  text: { en, pt },
};
