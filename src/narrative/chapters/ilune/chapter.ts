import type { HeroChapter } from '../../types';
import { en } from './text.en';
import { pt } from './text.pt';

/** Ilunë, who gave a frightened man a room (LORE_BIBLE §6). */
export const ILUNE: HeroChapter = {
  id: 'char.ilune',
  kind: 'hero',
  ornament: 'knots',
  ink: '#4f380c',
  light: '#ffd98a',
  cover: 'ilune/portrait',
  portrait: 'ilune/portrait',
  pages: [
    { id: 'origin', layout: 'plateRight', plate: 'ilune/origin' },
    { id: 'visitor', layout: 'plateLeft', plate: 'ilune/visitor' },
    { id: 'keystone', layout: 'wide', plate: 'ilune/keystone' },
    { id: 'craft', layout: 'craft', plate: 'ilune/portrait' },
  ],
  extras: [
    { id: 'knots', layout: 'plateLeft', plate: 'ilune/knots', unlock: { kind: 'heroRuns', hero: 'char.ilune', runs: 3 } },
    { id: 'exercise', layout: 'plateRight', plate: 'ilune/exercise', unlock: { kind: 'boss', enemy: 'enemy.archivist' } },
    { id: 'likeness', layout: 'plateLeft', plate: 'ilune/likeness', unlock: { kind: 'relic', relic: 'relic.loomkeeper_seal' } },
    { id: 'voice', layout: 'wide', plate: 'ilune/voice', unlock: { kind: 'heroRuns', hero: 'char.ilune', runs: 8 } },
  ],
  text: { en, pt },
};
