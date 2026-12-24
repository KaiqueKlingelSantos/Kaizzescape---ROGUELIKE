import type { HeroChapter } from '../../types';
import { en } from './text.en';
import { pt } from './text.pt';

/** Brann, who asked nobody why, and has asked himself since (LORE_BIBLE §6). */
export const BRANN: HeroChapter = {
  id: 'char.brann',
  kind: 'hero',
  ornament: 'chain',
  ink: '#4a3216',
  light: '#ffc65c',
  cover: 'brann/portrait',
  portrait: 'brann/portrait',
  pages: [
    { id: 'origin', layout: 'plateLeft', plate: 'brann/origin' },
    { id: 'order', layout: 'plateRight', plate: 'brann/order' },
    { id: 'lullaby', layout: 'wide', plate: 'brann/lullaby' },
    { id: 'craft', layout: 'craft', plate: 'brann/portrait' },
  ],
  extras: [
    { id: 'habits', layout: 'plateRight', plate: 'brann/habits', unlock: { kind: 'heroRuns', hero: 'char.brann', runs: 3 } },
    { id: 'tally', layout: 'plateLeft', plate: 'brann/tally', unlock: { kind: 'boss', enemy: 'enemy.morvane' } },
    { id: 'first_link', layout: 'plateRight', plate: 'brann/first_link', unlock: { kind: 'relic', relic: 'relic.debtors_chain' } },
    { id: 'last_key', layout: 'plateLeft', plate: 'brann/last_key', unlock: { kind: 'cleared', biome: 'biome.prison_heart' } },
  ],
  text: { en, pt },
};
