import { UI_TOKENS } from '../data/artDirection';
import { CHARACTERS, type CharacterDef } from '../data/characters';
import type { StatKey } from '../data/relics';
import { decimal, type StringKey } from './i18n';

/**
 * The hero select's stat panel (spec HUB_AND_PROGRESSION §8): every number comes from `CharacterDef` (the stats a
 * run starts with), and each bar is normalized between the lowest and highest hero of the roster. Pure, so the
 * "equal to the game" rule is tested without a DOM.
 */
export type HeroStat = Extract<StatKey, 'maxHp' | 'maxMana' | 'manaRegen' | 'moveSpeed' | 'critChance' | 'strikeDamage' | 'dashCharges'> | 'loomSlots';

export const HERO_STATS: ReadonlyArray<{ stat: HeroStat; label: StringKey; format: (v: number) => string }> = [
  { stat: 'maxHp', label: 'char.stat.hp', format: (v) => String(Math.round(v)) },
  { stat: 'maxMana', label: 'char.stat.mana', format: (v) => String(Math.round(v)) },
  { stat: 'manaRegen', label: 'char.stat.regen', format: (v) => `${decimal(v, 1)}/s` },
  { stat: 'moveSpeed', label: 'char.stat.speed', format: (v) => decimal(v, 1, false) },
  { stat: 'critChance', label: 'char.stat.crit', format: (v) => `${Math.round(v * 100)}%` },
  { stat: 'strikeDamage', label: 'char.stat.strike', format: (v) => String(Math.round(v)) },
  { stat: 'dashCharges', label: 'char.stat.dashes', format: (v) => String(v) },
  { stat: 'loomSlots', label: 'char.stat.slots', format: (v) => String(v) },
];

export interface HeroStatRow {
  stat: HeroStat;
  label: StringKey;
  value: number;
  /** The number shown next to the bar. */
  text: string;
  /** Bar fill in [UI_TOKENS.statBar.floor, 1]: the roster's lowest value gets the floor, the highest a full bar. */
  fill: number;
}

export function heroStatValue(c: CharacterDef, stat: HeroStat): number {
  return stat === 'loomSlots' ? c.loomSlots : c.stats[stat];
}

export function heroStatRows(c: CharacterDef, roster: readonly CharacterDef[] = CHARACTERS): HeroStatRow[] {
  const floor = UI_TOKENS.statBar.floor;
  return HERO_STATS.map(({ stat, label, format }) => {
    const value = heroStatValue(c, stat);
    const all = roster.map((r) => heroStatValue(r, stat));
    const min = Math.min(...all);
    const max = Math.max(...all);
    const fill = max === min ? 1 : floor + (1 - floor) * ((value - min) / (max - min));
    return { stat, label, value, text: format(value), fill };
  });
}
