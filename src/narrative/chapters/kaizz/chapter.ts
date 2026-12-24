import type { HeroChapter } from '../../types';
import { en } from './text.en';
import { pt } from './text.pt';

/** Kaizz, out on an errand when the world was folded (LORE_BIBLE §6). */
export const KAIZZ: HeroChapter = {
  id: 'char.kaizz',
  kind: 'hero',
  ornament: 'thread',
  ink: '#1f3f66',
  light: '#7cf3ff',
  cover: 'kaizz/portrait',
  portrait: 'kaizz/portrait',
  pages: [
    { id: 'origin', layout: 'plateRight', plate: 'kaizz/origin' },
    { id: 'folded', layout: 'plateLeft', plate: 'kaizz/folded' },
    { id: 'hearth', layout: 'wide', plate: 'kaizz/hearth' },
    { id: 'craft', layout: 'craft', plate: 'kaizz/portrait' },
  ],
  extras: [
    { id: 'habits', layout: 'plateLeft', plate: 'kaizz/habits', unlock: { kind: 'heroRuns', hero: 'char.kaizz', runs: 3 } },
    { id: 'reflection', layout: 'wide', plate: 'kaizz/reflection', unlock: { kind: 'boss', enemy: 'enemy.echo' } },
    { id: 'thimble', layout: 'plateRight', plate: 'kaizz/thimble', unlock: { kind: 'relic', relic: 'relic.weaver_thimble' } },
    { id: 'name', layout: 'plateLeft', plate: 'kaizz/name', unlock: { kind: 'cleared', biome: 'biome.prison_heart' } },
  ],
  text: { en, pt },
};
