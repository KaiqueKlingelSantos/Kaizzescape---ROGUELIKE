import type { HeroChapter } from '../../types';
import { en } from './text.en';
import { pt } from './text.pt';

/** Sefa, who was filed under birds (LORE_BIBLE §6). */
export const SEFA: HeroChapter = {
  id: 'char.sefa',
  kind: 'hero',
  ornament: 'orbits',
  ink: '#2f3a6b',
  light: '#a9bcff',
  cover: 'sefa/portrait',
  portrait: 'sefa/portrait',
  pages: [
    { id: 'origin', layout: 'plateLeft', plate: 'sefa/origin' },
    { id: 'up', layout: 'plateRight', plate: 'sefa/up' },
    { id: 'shelved', layout: 'wide', plate: 'sefa/shelved' },
    { id: 'craft', layout: 'craft', plate: 'sefa/portrait' },
  ],
  extras: [
    { id: 'habits', layout: 'plateRight', plate: 'sefa/habits', unlock: { kind: 'heroRuns', hero: 'char.sefa', runs: 3 } },
    { id: 'goat', layout: 'plateLeft', plate: 'sefa/goat', unlock: { kind: 'relic', relic: 'relic.phase_anklet' } },
    { id: 'level', layout: 'wide', plate: 'sefa/level', unlock: { kind: 'cleared', biome: 'biome.void_dimension' } },
    { id: 'tower', layout: 'plateRight', plate: 'sefa/tower', unlock: { kind: 'cleared', biome: 'biome.arcane_ruins' } },
  ],
  text: { en, pt },
};
