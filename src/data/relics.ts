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
  /** Multiplies damage the player takes (cursed relics raise it). */
  damageTakenMul: number;
  /** Multiplies healing the player receives. */
  healMul: number;
  /** Multiplies the mana cost of every cast. */
  manaCostMul: number;
  /** Multiplies the damage of the Weave strike alone, and of spells alone (`damageMul` covers both). */
  strikeMul: number;
  spellMul: number;
  /** Strikes per second, against the weapon's own pace. */
  strikeSpeed: number;
  /** Blunts every blow: damage × 100 / (100 + defense). */
  defense: number;
  /** Part of elemental damage shrugged off. */
  resist: number;
  /** Health per second, while a fight is on. */
  hpRegen: number;
}

export type StatKey = Exclude<keyof PlayerStats, 'elementDamage'>;

export interface StatModifier {
  stat: StatKey | `element.${ElementId}`;
  op: 'add' | 'mul';
  value: number;
}

/**
 * Where a relic can come from. `standard` relics (and set pieces) drop from relic rooms, shrines and shops;
 * `cursed` relics only from secret rooms; `boss` relics only from the choice a defeated boss leaves behind.
 */
export type RelicCategory = 'standard' | 'set' | 'cursed' | 'boss';

export interface RelicDef {
  id: string;
  name: string;
  rarity: Rarity;
  description: string;
  glyph: string;
  color: string;
  modifiers: StatModifier[];
  /** What it does when the hero acts, beyond its numbers (`DEED_RULES`; sim/deeds.ts). Its description says it too. */
  deed?: DeedId;
  /** Defaults to `standard`. */
  category?: RelicCategory;
  /** Set id for set pieces (see RELIC_SETS). */
  set?: string;
}

/**
 * Rules of the relics that act (docs/balance/RELIQUIAS_QUE_AGEM.md). Metres, seconds, metres a second; `damage` before the
 * hero's own multipliers; `pause` is the rest before the same deed may work again (for `dashRoot`, on the same foe).
 */
export const DEED_RULES = {
  dashRoot: { time: 1.2, reach: 0.4, pause: 4 },
  bell: { damage: 15, radius: 3, push: 7, pause: 1.5 },
  star: { damage: 30, radius: 1.8, delay: 0.35, pause: 1.5 },
  /** `most` shots pay mana in one dash. */
  unmake: { mana: 3, most: 5, reach: 0.35 },
  grail: { full: 30, damage: 40, radius: 3, push: 4 },
  contagion: { radius: 4, pause: 0.6 },
  undertow: { radius: 4, pull: 7, pause: 0.8 },
  dashEcho: { force: 0.6, delay: 0.22, pause: 3 },
  /** `damage` is one burn; the ground burns every `SYNERGY.lineTick`. */
  emberTrail: { life: 1.5, damage: 6 },
  shatter: { damage: 16, radius: 2.4, delay: 0.12 },
  recoil: { radius: 2.6, push: 10, pause: 4 },
  critDash: {},
} as const;
export type DeedId = keyof typeof DEED_RULES;

/** Three relics that grant extra bonuses when two or all three are owned. */
export interface RelicSetDef {
  id: string;
  name: string;
  color: string;
  pieces: readonly [string, string, string];
  bonus2: { description: string; modifiers: StatModifier[] };
  bonus3: { description: string; modifiers: StatModifier[] };
}

export const RELICS: RelicDef[] = [
  { id: 'relic.ember_heart', name: 'Ember Heart', rarity: 'uncommon', glyph: '🜂', color: '#ff7a3a', description: '+30% Fire damage. Dashing leaves a burning trail for 1.5 s.', deed: 'emberTrail', modifiers: [{ stat: 'element.fire', op: 'add', value: 0.3 }] },
  { id: 'relic.frost_lattice', name: 'Frost Lattice', rarity: 'uncommon', glyph: '❄', color: '#7fdcff', description: 'Chilled and frozen enemies take +20% damage. Chilled enemies shatter as they fall: 16 Ice damage within 2.4 m.', deed: 'shatter', modifiers: [{ stat: 'chilledBonus', op: 'add', value: 0.2 }] },
  { id: 'relic.stormglass_lens', name: 'Stormglass Lens', rarity: 'uncommon', glyph: '◈', color: '#fff35c', description: '+10% critical chance.', modifiers: [{ stat: 'critChance', op: 'add', value: 0.1 }] },
  { id: 'relic.wanderer_soles', name: "Wanderer's Soles", rarity: 'common', glyph: '➶', color: '#b8c2cc', description: '+12% movement speed.', modifiers: [{ stat: 'moveSpeed', op: 'mul', value: 1.12 }] },
  { id: 'relic.second_breath', name: 'Second Breath', rarity: 'rare', glyph: '✧', color: '#ffd27a', description: 'Once per run, rise again with 50% health when slain.', modifiers: [{ stat: 'revives', op: 'add', value: 1 }] },
  { id: 'relic.mana_lotus', name: 'Mana Lotus', rarity: 'common', glyph: '✿', color: '#7aa8ff', description: '+30% mana regeneration.', modifiers: [{ stat: 'manaRegen', op: 'mul', value: 1.3 }] },
  { id: 'relic.glass_focus', name: 'Glass Focus', rarity: 'rare', glyph: '◇', color: '#e9fbff', description: '+30% damage, −20% max health.', modifiers: [{ stat: 'damageMul', op: 'mul', value: 1.3 }, { stat: 'maxHp', op: 'mul', value: 0.8 }] },
  { id: 'relic.leech_fang', name: 'Leech Fang', rarity: 'uncommon', glyph: '⟆', color: '#ff4d6d', description: 'Heal for 2% of damage dealt.', modifiers: [{ stat: 'lifesteal', op: 'add', value: 0.02 }] },
  { id: 'relic.echo_chime', name: 'Echo Chime', rarity: 'rare', glyph: '♫', color: '#c77dff', description: '15% chance for any cast to echo.', modifiers: [{ stat: 'echoChance', op: 'add', value: 0.15 }] },
  { id: 'relic.prism_shard', name: 'Prism Shard', rarity: 'uncommon', glyph: '△', color: '#9dffef', description: '+35% status effect potency.', modifiers: [{ stat: 'potencyMul', op: 'mul', value: 1.35 }] },
  { id: 'relic.hoarders_purse', name: "Hoarder's Purse", rarity: 'common', glyph: '⛁', color: '#ffc94a', description: '+30% gold found.', modifiers: [{ stat: 'goldMul', op: 'mul', value: 1.3 }] },
  { id: 'relic.swift_weave', name: 'Swift Weave', rarity: 'uncommon', glyph: '≋', color: '#5fd38d', description: '−15% cast delay, −20% Loom recharge. Casts cost 10% less mana.', modifiers: [{ stat: 'manaCostMul', op: 'mul', value: 0.9 }, { stat: 'castDelayMul', op: 'mul', value: 0.85 }, { stat: 'rechargeMul', op: 'mul', value: 0.8 }] },
  { id: 'relic.thorn_mantle', name: 'Thorn Mantle', rarity: 'uncommon', glyph: '✶', color: '#9dff5c', description: 'Dashing through enemies deals 18 damage.', modifiers: [{ stat: 'dashDamage', op: 'add', value: 18 }] },
  { id: 'relic.titan_heart', name: 'Titan Heart', rarity: 'common', glyph: '♥', color: '#ff6b6b', description: '+30 max health. Being struck throws nearby enemies back.', deed: 'recoil', modifiers: [{ stat: 'maxHp', op: 'add', value: 30 }] },
  { id: 'relic.void_battery', name: 'Void Battery', rarity: 'common', glyph: '◉', color: '#7b4dff', description: '+40 max mana, +15% mana regeneration.', modifiers: [{ stat: 'maxMana', op: 'add', value: 40 }, { stat: 'manaRegen', op: 'mul', value: 1.15 }] },
  { id: 'relic.phase_anklet', name: 'Phase Anklet', rarity: 'rare', glyph: '⟡', color: '#6effff', description: '+1 dash charge.', modifiers: [{ stat: 'dashCharges', op: 'add', value: 1 }] },

  // ---- Set pieces (content expansion C2)
  { id: 'relic.weaver_spindle', name: "Weaver's Spindle", rarity: 'uncommon', category: 'set', set: 'set.weaver', glyph: '⟟', color: '#7cf3ff', description: '−10% cast delay. Casts cost 6% less mana.', modifiers: [{ stat: 'manaCostMul', op: 'mul', value: 0.94 }, { stat: 'castDelayMul', op: 'mul', value: 0.9 }] },
  { id: 'relic.weaver_shuttle', name: "Weaver's Shuttle", rarity: 'uncommon', category: 'set', set: 'set.weaver', glyph: '⧖', color: '#7cf3ff', description: '+20 max mana, +10% mana regeneration.', modifiers: [{ stat: 'maxMana', op: 'add', value: 20 }, { stat: 'manaRegen', op: 'mul', value: 1.1 }] },
  { id: 'relic.weaver_thimble', name: "Weaver's Thimble", rarity: 'uncommon', category: 'set', set: 'set.weaver', glyph: '⌓', color: '#7cf3ff', description: '+6% critical chance.', modifiers: [{ stat: 'critChance', op: 'add', value: 0.06 }] },
  { id: 'relic.pilgrim_censer', name: "Pilgrim's Censer", rarity: 'uncommon', category: 'set', set: 'set.pilgrim', glyph: '♨', color: '#ff9a4a', description: '+20% Fire damage.', modifiers: [{ stat: 'element.fire', op: 'add', value: 0.2 }] },
  { id: 'relic.pilgrim_staff', name: "Pilgrim's Staff", rarity: 'common', category: 'set', set: 'set.pilgrim', glyph: '⟊', color: '#ff9a4a', description: '+8% movement speed.', modifiers: [{ stat: 'moveSpeed', op: 'mul', value: 1.08 }] },
  { id: 'relic.pilgrim_cowl', name: "Pilgrim's Cowl", rarity: 'common', category: 'set', set: 'set.pilgrim', glyph: '⌂', color: '#ff9a4a', description: '+20 max health.', modifiers: [{ stat: 'maxHp', op: 'add', value: 20 }] },
  { id: 'relic.chorus_bell', name: 'Frost Bell', rarity: 'uncommon', category: 'set', set: 'set.chorus', glyph: '⍾', color: '#8fd8ff', description: '+20% Ice damage.', modifiers: [{ stat: 'element.ice', op: 'add', value: 0.2 }] },
  { id: 'relic.chorus_horn', name: 'Storm Horn', rarity: 'uncommon', category: 'set', set: 'set.chorus', glyph: '⟆', color: '#8fd8ff', description: '+20% Lightning damage.', modifiers: [{ stat: 'element.lightning', op: 'add', value: 0.2 }] },
  { id: 'relic.chorus_drum', name: 'Hollow Drum', rarity: 'uncommon', category: 'set', set: 'set.chorus', glyph: '◎', color: '#8fd8ff', description: 'Dashing through enemies deals 12 damage.', modifiers: [{ stat: 'dashDamage', op: 'add', value: 12 }] },
  { id: 'relic.hoard_coin', name: 'Oathbound Coin', rarity: 'common', category: 'set', set: 'set.hoard', glyph: '⊚', color: '#ffc94a', description: '+20% gold found.', modifiers: [{ stat: 'goldMul', op: 'mul', value: 1.2 }] },
  { id: 'relic.hoard_ledger', name: 'Debt Ledger', rarity: 'common', category: 'set', set: 'set.hoard', glyph: '▤', color: '#ffc94a', description: '+20% mana regeneration.', modifiers: [{ stat: 'manaRegen', op: 'mul', value: 1.2 }] },
  { id: 'relic.hoard_scale', name: "Merchant's Scale", rarity: 'uncommon', category: 'set', set: 'set.hoard', glyph: '⚖', color: '#ffc94a', description: '+6% damage.', modifiers: [{ stat: 'damageMul', op: 'mul', value: 1.06 }] },

  // ---- Cursed relics: power with a drawback, found in secret rooms only
  { id: 'relic.hungering_crown', name: 'Hungering Crown', rarity: 'rare', category: 'cursed', glyph: '♛', color: '#b03a5b', description: '+40% damage. You take 25% more damage.', modifiers: [{ stat: 'damageMul', op: 'mul', value: 1.4 }, { stat: 'damageTakenMul', op: 'mul', value: 1.25 }] },
  { id: 'relic.bleeding_quill', name: 'Bleeding Quill', rarity: 'rare', category: 'cursed', glyph: '✒', color: '#b03a5b', description: '−30% cast delay, +30% mana regeneration. Healing you receive is halved.', modifiers: [{ stat: 'manaRegen', op: 'mul', value: 1.3 }, { stat: 'castDelayMul', op: 'mul', value: 0.7 }, { stat: 'healMul', op: 'mul', value: 0.5 }] },
  { id: 'relic.hollow_lantern', name: 'Hollow Lantern', rarity: 'rare', category: 'cursed', glyph: '⏚', color: '#b03a5b', description: '+60 max mana, +40% mana regeneration. −25 max health.', modifiers: [{ stat: 'maxMana', op: 'add', value: 60 }, { stat: 'manaRegen', op: 'mul', value: 1.4 }, { stat: 'maxHp', op: 'add', value: -25 }] },
  { id: 'relic.debtors_chain', name: "Debtor's Chain", rarity: 'rare', category: 'cursed', glyph: '⛓', color: '#b03a5b', description: '+60% gold found. −10% movement speed.', modifiers: [{ stat: 'goldMul', op: 'mul', value: 1.6 }, { stat: 'moveSpeed', op: 'mul', value: 0.9 }] },
  { id: 'relic.split_mirror', name: 'Split Mirror', rarity: 'rare', category: 'cursed', glyph: '⧄', color: '#b03a5b', description: '45% chance for any cast to echo. Casts cost 15% more mana.', modifiers: [{ stat: 'echoChance', op: 'add', value: 0.45 }, { stat: 'manaCostMul', op: 'mul', value: 1.15 }] },
  { id: 'relic.ashen_vow', name: 'Ashen Vow', rarity: 'rare', category: 'cursed', glyph: '⚚', color: '#b03a5b', description: '+20% critical chance and +50% critical damage. −1 dash charge. Killing with a critical hit gives a dash charge back.', deed: 'critDash', modifiers: [{ stat: 'critChance', op: 'add', value: 0.2 }, { stat: 'critMul', op: 'add', value: 0.5 }, { stat: 'dashCharges', op: 'add', value: -1 }] },

  // ---- Boss relics: a defeated boss offers two, the player keeps one
  { id: 'relic.thornheart', name: 'Thornheart', rarity: 'legendary', category: 'boss', glyph: '❦', color: '#7bd66b', description: '+30% Nature damage. Dashing through enemies deals 30 damage. Those you dash through are rooted for 1.2 s.', deed: 'dashRoot', modifiers: [{ stat: 'element.nature', op: 'add', value: 0.3 }, { stat: 'dashDamage', op: 'add', value: 30 }] },
  { id: 'relic.loomkeeper_seal', name: "Loomkeeper's Seal", rarity: 'legendary', category: 'boss', glyph: '⌬', color: '#7cf3ff', description: '−25% Loom recharge, −20% cast delay. Casts cost 15% less mana. When the Loom is recharged a bell tolls: 15 damage and a push within 3 m.', deed: 'bell', modifiers: [{ stat: 'manaCostMul', op: 'mul', value: 0.85 }, { stat: 'rechargeMul', op: 'mul', value: 0.75 }, { stat: 'castDelayMul', op: 'mul', value: 0.8 }] },
  { id: 'relic.star_anvil', name: 'Star Anvil', rarity: 'legendary', category: 'boss', glyph: '✹', color: '#ffe08a', description: '+35% damage. A star falls on enemies thrown off balance: 30 damage within 1.8 m.', deed: 'star', modifiers: [{ stat: 'damageMul', op: 'mul', value: 1.35 }] },
  { id: 'relic.wraith_mantle', name: 'Wraith Mantle', rarity: 'legendary', category: 'boss', glyph: '☾', color: '#b9a6ff', description: '+1 dash charge, +10% movement speed. Your dash unmakes the enemy projectiles it touches; each gives 3 mana back.', deed: 'unmake', modifiers: [{ stat: 'dashCharges', op: 'add', value: 1 }, { stat: 'moveSpeed', op: 'mul', value: 1.1 }] },
  { id: 'relic.crimson_grail', name: 'Crimson Grail', rarity: 'legendary', category: 'boss', glyph: '♆', color: '#ff4d6d', description: 'Heal for 4% of damage dealt. +25 max health. Spare healing fills the Grail: at 30, your next cast spills 40 damage within 3 m.', deed: 'grail', modifiers: [{ stat: 'lifesteal', op: 'add', value: 0.04 }, { stat: 'maxHp', op: 'add', value: 25 }] },
  { id: 'relic.prism_core', name: 'Prism Core', rarity: 'legendary', category: 'boss', glyph: '⬙', color: '#9dffef', description: '+50% status effect potency, +10% critical chance. Critical hits pass the target’s status effects to the nearest enemy within 4 m.', deed: 'contagion', modifiers: [{ stat: 'potencyMul', op: 'mul', value: 1.5 }, { stat: 'critChance', op: 'add', value: 0.1 }] },
  { id: 'relic.void_compass', name: 'Void Compass', rarity: 'legendary', category: 'boss', glyph: '⊛', color: '#7b4dff', description: 'Casts cost 20% less mana. +40 max mana. Falling enemies pull the others within 4 m to where they fell.', deed: 'undertow', modifiers: [{ stat: 'manaCostMul', op: 'mul', value: 0.8 }, { stat: 'maxMana', op: 'add', value: 40 }] },
  { id: 'relic.echo_choir', name: 'Echo Choir', rarity: 'legendary', category: 'boss', glyph: '♬', color: '#c77dff', description: '25% chance for any cast to echo. Dashing repeats your last cast from where you stood, at 60% force.', deed: 'dashEcho', modifiers: [{ stat: 'echoChance', op: 'add', value: 0.25 }] },
];

export const RELIC_SETS: RelicSetDef[] = [
  {
    id: 'set.weaver', name: "Weaver's Regalia", color: '#7cf3ff', pieces: ['relic.weaver_spindle', 'relic.weaver_shuttle', 'relic.weaver_thimble'],
    bonus2: { description: '−15% Loom recharge.', modifiers: [{ stat: 'rechargeMul', op: 'mul', value: 0.85 }] },
    bonus3: { description: '+15% damage, 10% chance for any cast to echo.', modifiers: [{ stat: 'damageMul', op: 'mul', value: 1.15 }, { stat: 'echoChance', op: 'add', value: 0.1 }] },
  },
  {
    id: 'set.pilgrim', name: 'Ashen Pilgrim', color: '#ff9a4a', pieces: ['relic.pilgrim_censer', 'relic.pilgrim_staff', 'relic.pilgrim_cowl'],
    bonus2: { description: '+25% status effect potency.', modifiers: [{ stat: 'potencyMul', op: 'mul', value: 1.25 }] },
    bonus3: { description: 'Heal for 2% of damage dealt, +20% Fire damage.', modifiers: [{ stat: 'lifesteal', op: 'add', value: 0.02 }, { stat: 'element.fire', op: 'add', value: 0.2 }] },
  },
  {
    id: 'set.chorus', name: 'Tidebound Chorus', color: '#8fd8ff', pieces: ['relic.chorus_bell', 'relic.chorus_horn', 'relic.chorus_drum'],
    bonus2: { description: 'Chilled and frozen enemies take +15% damage.', modifiers: [{ stat: 'chilledBonus', op: 'add', value: 0.15 }] },
    bonus3: { description: '+12% critical chance, +50% critical damage.', modifiers: [{ stat: 'critChance', op: 'add', value: 0.12 }, { stat: 'critMul', op: 'add', value: 0.5 }] },
  },
  {
    id: 'set.hoard', name: 'Gilded Hoard', color: '#ffc94a', pieces: ['relic.hoard_coin', 'relic.hoard_ledger', 'relic.hoard_scale'],
    bonus2: { description: '+25% gold found.', modifiers: [{ stat: 'goldMul', op: 'mul', value: 1.25 }] },
    bonus3: { description: '+12% damage.', modifiers: [{ stat: 'damageMul', op: 'mul', value: 1.12 }] },
  },
];

export const RELIC_SET_BY_ID: ReadonlyMap<string, RelicSetDef> = new Map(RELIC_SETS.map((s) => [s.id, s]));

export function relicCategory(r: RelicDef): RelicCategory {
  return r.category ?? 'standard';
}

/** Pieces owned per set, and the bonus modifiers they grant (2 pieces: bonus2; 3 pieces: bonus2 + bonus3). */
export function setProgress(relics: readonly string[]): Array<{ set: RelicSetDef; owned: number; modifiers: StatModifier[] }> {
  const out: Array<{ set: RelicSetDef; owned: number; modifiers: StatModifier[] }> = [];
  for (const set of RELIC_SETS) {
    const owned = set.pieces.filter((id) => relics.includes(id)).length;
    if (owned === 0) continue;
    const modifiers = [...(owned >= 2 ? set.bonus2.modifiers : []), ...(owned >= 3 ? set.bonus3.modifiers : [])];
    out.push({ set, owned, modifiers });
  }
  return out;
}

/** Every stat modifier a relic list grants, set bonuses included. */
export function relicModifiers(relics: readonly string[]): StatModifier[] {
  return [...relics.flatMap((id) => getRelic(id).modifiers), ...setProgress(relics).flatMap((p) => p.modifiers)];
}

export const RELIC_BY_ID: ReadonlyMap<string, RelicDef> = new Map(RELICS.map((r) => [r.id, r]));
export function getRelic(id: string): RelicDef {
  const r = RELIC_BY_ID.get(id);
  if (!r) throw new Error(`Unknown relic id: ${id}`);
  return r;
}

/**
 * Bonuses to these add up: two relics of +30 % and +40 % give +70 %, not +82 %. Multiplying them made eight relics worth
 * four times the damage (docs/balance/AUDITORIA.md, A1). What lowers one still multiplies.
 */
const POOLED: ReadonlySet<StatKey> = new Set(['damageMul', 'potencyMul', 'goldMul', 'manaRegen']);

/** The next value of a stat that started the reckoning at `base`. */
export function modified(base: number, now: number, m: StatModifier): number {
  if (m.op === 'add') return now + m.value;
  return m.value > 1 && POOLED.has(m.stat as StatKey) ? now + base * (m.value - 1) : now * m.value;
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
      s[key] = modified(base[key], s[key], m);
    }
  }
  return s;
}
