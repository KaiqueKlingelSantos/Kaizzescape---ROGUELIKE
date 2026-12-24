import type { HeroChapter } from '../../types';
import { en } from './text.en';
import { pt } from './text.pt';

/** Vessa, who paid the Weave directly and was given a coat (LORE_BIBLE §6). */
export const VESSA: HeroChapter = {
  id: 'char.vessa',
  kind: 'hero',
  ornament: 'stitches',
  ink: '#6a1630',
  light: '#ff6d88',
  cover: 'vessa/portrait',
  portrait: 'vessa/portrait',
  pages: [
    { id: 'origin', layout: 'plateRight', plate: 'vessa/origin' },
    { id: 'heresy', layout: 'plateLeft', plate: 'vessa/heresy' },
    { id: 'coat', layout: 'wide', plate: 'vessa/coat' },
    { id: 'craft', layout: 'craft', plate: 'vessa/portrait' },
  ],
  extras: [
    { id: 'ledger', layout: 'plateLeft', plate: 'vessa/ledger', unlock: { kind: 'heroRuns', hero: 'char.vessa', runs: 3 } },
    { id: 'returned', layout: 'plateRight', plate: 'vessa/returned', unlock: { kind: 'boss', enemy: 'enemy.hemora' } },
    { id: 'bowl', layout: 'plateLeft', plate: 'vessa/bowl', unlock: { kind: 'relic', relic: 'relic.crimson_grail' } },
    { id: 'sixty', layout: 'plateRight', plate: 'vessa/sixty', unlock: { kind: 'heroRuns', hero: 'char.vessa', runs: 8 } },
  ],
  text: { en, pt },
};
