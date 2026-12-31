import { ATTACK_TEXT, type AnswerId } from '../data/attackText';
import { BIOME_BY_ID } from '../data/biomes';
import { ENEMY_BY_ID } from '../data/enemies';
import { PROP_BY_ID } from '../data/props';
import type { Wound } from '../sim/types';
import { contentName, t, type StringKey } from './i18n';

/** What the defeat screen says: who, with what, and how it is answered. */
export interface DefeatCause { who: string; how: string | null; answer: string }

const answer = (id: AnswerId): string => t(`answer.${id}`);
const LINGERING: Partial<Record<string, [StringKey, AnswerId]>> = {
  fire: ['defeat.burn', 'left_fire'], poison: ['defeat.poison', 'left_poison'], blood: ['defeat.bleed', 'left_blood'],
};

/** Null when the wound names nobody the game knows: the screen says so instead of guessing. */
export function defeatCause(w: Wound): DefeatCause | null {
  const foe = w.by ? ENEMY_BY_ID.get(w.by) : undefined;
  switch (w.cause) {
    case 'enemy': {
      const text = w.attack ? ATTACK_TEXT[w.attack] : undefined;
      return foe && text ? { who: contentName(foe.id, foe.name), how: contentName(w.attack!, text.name), answer: answer(text.answer) } : null;
    }
    case 'status': {
      const [name, how] = LINGERING[w.element ?? ''] ?? (['defeat.linger', 'left_other'] as const);
      return { who: t(name), how: foe ? t('defeat.left', { who: contentName(foe.id, foe.name) }) : null, answer: answer(how) };
    }
    case 'hazard': {
      const b = w.by ? BIOME_BY_ID.get(w.by) : undefined;
      return b?.hazard.name ? { who: contentName(b.id.replace('biome.', 'hazard.'), b.hazard.name), how: null, answer: answer('ground') } : null;
    }
    case 'object': {
      const p = w.by ? PROP_BY_ID.get(w.by) : undefined;
      return p ? { who: contentName(p.id, p.name), how: null, answer: answer('object') } : null;
    }
    default: return null;
  }
}
