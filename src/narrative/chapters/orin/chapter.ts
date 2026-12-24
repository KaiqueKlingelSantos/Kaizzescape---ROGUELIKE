import type { HeroChapter } from '../../types';
import { en } from './text.en';
import { pt } from './text.pt';

/** Orin, who counted the stars on a ceiling and found one too many (LORE_BIBLE §6). */
export const ORIN: HeroChapter = {
  id: 'char.orin',
  kind: 'hero',
  ornament: 'stars',
  ink: '#3d2f5c',
  light: '#c79bff',
  cover: 'orin/portrait',
  portrait: 'orin/portrait',
  pages: [
    { id: 'origin', layout: 'plateRight', plate: 'orin/origin' },
    { id: 'star', layout: 'plateLeft', plate: 'orin/past' },
    { id: 'road', layout: 'wide', plate: 'orin/road' },
    { id: 'craft', layout: 'craft', plate: 'orin/portrait' },
  ],
  extras: [
    { id: 'margins', layout: 'plateLeft', plate: 'orin/margins', unlock: { kind: 'heroRuns', hero: 'char.orin', runs: 3 } },
    { id: 'hands', layout: 'plateRight', plate: 'orin/hands', unlock: { kind: 'boss', enemy: 'enemy.archivist' } },
    { id: 'needle', layout: 'plateLeft', plate: 'orin/needle', unlock: { kind: 'relic', relic: 'relic.void_compass' } },
    { id: 'hole', layout: 'wide', plate: 'orin/star', unlock: { kind: 'cleared', biome: 'biome.void_dimension' } },
  ],
  text: { en, pt },
};
