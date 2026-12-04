import type { ElementId } from './elements';
import type { Rarity } from './sigils';

/** Derived player stats. Characters set the base; relics and Sanctum upgrades modify it. */
export interface PlayerStats {
  maxHp: number;
  maxMana: number;
  manaRegen: number;
  moveSpeed: number;
  damageMul: number;
  elementDamage: Partial<Record<ElementId, number>>;
  critChance: number;
  critMul: number;
  castDelayMul: number;
  rechargeMul: number;
  lifesteal: number;
  potencyMul: number;
  goldMul: number;
  echoChance: number;
  dashCharges: number;
  dashDamage: number;
  strikeDamage: number;
  revives: number;
  chilledBonus: number;
}

export type StatKey = Exclude<keyof PlayerStats, 'elementDamage'>;

export interface StatModifier {
  stat: StatKey | `element.${ElementId}`;
  op: 'add' | 'mul';
  value: number;
}

export interface RelicDef {
  id: string;
  name: string;
  rarity: Rarity;
  description: string;
  glyph: string;
  color: string;
  modifiers: StatModifier[];
}

export const RELICS: RelicDef[] = [
  { id: 'relic.ember_heart', name: 'Ember Heart', rarity: 'uncommon', glyph: '🜂', color: '#ff7a3a', description: '+30% Fire damage.', modifiers: [{ stat: 'element.fire', op: 'add', value: 0.3 }] },
  { id: 'relic.frost_lattice', name: 'Frost Lattice', rarity: 'uncommon', glyph: '❄', color: '#7fdcff', description: 'Chilled and frozen enemies take +20% damage.', modifiers: [{ stat: 'chilledBonus', op: 'add', value: 0.2 }] },
  { id: 'relic.stormglass_lens', name: 'Stormglass Lens', rarity: 'uncommon', glyph: '◈', color: '#fff35c', description: '+10% critical chance.', modifiers: [{ stat: 'critChance', op: 'add', value: 0.1 }] },
  { id: 'relic.wanderer_soles', name: "Wanderer's Soles", rarity: 'common', glyph: '➶', color: '#b8c2cc', description: '+12% movement speed.', modifiers: [{ stat: 'moveSpeed', op: 'mul', value: 1.12 }] },
  { id: 'relic.second_breath', name: 'Second Breath', rarity: 'rare', glyph: '✧', color: '#ffd27a', description: 'Once per run, rise again with 50% health when slain.', modifiers: [{ stat: 'revives', op: 'add', value: 1 }] },
  { id: 'relic.mana_lotus', name: 'Mana Lotus', rarity: 'common', glyph: '✿', color: '#7aa8ff', description: '+30% mana regeneration.', modifiers: [{ stat: 'manaRegen', op: 'mul', value: 1.3 }] },
  { id: 'relic.glass_focus', name: 'Glass Focus', rarity: 'rare', glyph: '◇', color: '#e9fbff', description: '+30% damage, −20% max health.', modifiers: [{ stat: 'damageMul', op: 'mul', value: 1.3 }, { stat: 'maxHp', op: 'mul', value: 0.8 }] },
  { id: 'relic.leech_fang', name: 'Leech Fang', rarity: 'uncommon', glyph: '⟆', color: '#ff4d6d', description: 'Heal for 2% of damage dealt.', modifiers: [{ stat: 'lifesteal', op: 'add', value: 0.02 }] },
  { id: 'relic.echo_chime', name: 'Echo Chime', rarity: 'rare', glyph: '♫', color: '#c77dff', description: '15% chance for any cast to echo.', modifiers: [{ stat: 'echoChance', op: 'add', value: 0.15 }] },
  { id: 'relic.prism_shard', name: 'Prism Shard', rarity: 'uncommon', glyph: '△', color: '#9dffef', description: '+35% status effect potency.', modifiers: [{ stat: 'potencyMul', op: 'mul', value: 1.35 }] },
  { id: 'relic.hoarders_purse', name: "Hoarder's Purse", rarity: 'common', glyph: '⛁', color: '#ffc94a', description: '+30% gold found.', modifiers: [{ stat: 'goldMul', op: 'mul', value: 1.3 }] },
  { id: 'relic.swift_weave', name: 'Swift Weave', rarity: 'uncommon', glyph: '≋', color: '#5fd38d', description: '−15% cast delay, −20% Loom recharge.', modifiers: [{ stat: 'castDelayMul', op: 'mul', value: 0.85 }, { stat: 'rechargeMul', op: 'mul', value: 0.8 }] },
  { id: 'relic.thorn_mantle', name: 'Thorn Mantle', rarity: 'uncommon', glyph: '✶', color: '#9dff5c', description: 'Dashing through enemies deals 18 damage.', modifiers: [{ stat: 'dashDamage', op: 'add', value: 18 }] },
  { id: 'relic.titan_heart', name: 'Titan Heart', rarity: 'common', glyph: '♥', color: '#ff6b6b', description: '+30 max health.', modifiers: [{ stat: 'maxHp', op: 'add', value: 30 }] },
  { id: 'relic.void_battery', name: 'Void Battery', rarity: 'common', glyph: '◉', color: '#7b4dff', description: '+40 max mana.', modifiers: [{ stat: 'maxMana', op: 'add', value: 40 }] },
  { id: 'relic.phase_anklet', name: 'Phase Anklet', rarity: 'rare', glyph: '⟡', color: '#6effff', description: '+1 dash charge.', modifiers: [{ stat: 'dashCharges', op: 'add', value: 1 }] },
];

export const RELIC_BY_ID: ReadonlyMap<string, RelicDef> = new Map(RELICS.map((r) => [r.id, r]));
export function getRelic(id: string): RelicDef {
  const r = RELIC_BY_ID.get(id);
  if (!r) throw new Error(`Unknown relic id: ${id}`);
  return r;
}

export function applyModifiers(base: PlayerStats, mods: readonly StatModifier[]): PlayerStats {
  const s: PlayerStats = { ...base, elementDamage: { ...base.elementDamage } };
  for (const m of mods) {
    if (m.stat.startsWith('element.')) {
      const el = m.stat.slice(8) as ElementId;
      const cur = s.elementDamage[el] ?? 0;
      s.elementDamage[el] = m.op === 'add' ? cur + m.value : cur * m.value;
    } else {
      const key = m.stat as StatKey;
      s[key] = m.op === 'add' ? s[key] + m.value : s[key] * m.value;
    }
  }
  return s;
}
