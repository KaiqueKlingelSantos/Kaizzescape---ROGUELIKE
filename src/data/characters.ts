import type { PlayerStats } from './relics';

export interface CharacterDef {
  id: string;
  name: string;
  title: string;
  lore: string;
  color: number;
  accent: number;
  stats: PlayerStats;
  loomSlots: number;
  startLoom: Array<string | null>;
  startBag: string[];
  unlock: { kind: 'default' } | { kind: 'echoes'; cost: number } | { kind: 'achievement'; id: string; text: string };
}

const BASE: PlayerStats = {
  maxHp: 100, maxMana: 110, manaRegen: 32, moveSpeed: 6.4, damageMul: 1, elementDamage: {},
  critChance: 0.05, critMul: 2, castDelayMul: 1, rechargeMul: 1, lifesteal: 0, potencyMul: 1,
  goldMul: 1, echoChance: 0, dashCharges: 2, dashDamage: 0, strikeDamage: 12, revives: 0, chilledBonus: 0,
  damageTakenMul: 1, healMul: 1, manaCostMul: 1,
};

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'char.kaizz', name: 'Kaizz', title: 'The Last Weaver', color: 0x2b3f6b, accent: 0x7cf3ff,
    lore: 'The final apprentice of the Loomkeepers, woken inside the prison-dimension with a cracked Loom and a stolen name.',
    stats: { ...BASE }, loomSlots: 6,
    startLoom: ['sigil.element.fire', 'sigil.spark_bolt', 'sigil.arc_chain', null, null, null],
    startBag: ['sigil.multishot', 'sigil.glyph_mine'],
    unlock: { kind: 'default' },
  },
  {
    id: 'char.vessa', name: 'Vessa', title: 'The Bloodbinder', color: 0x5a1222, accent: 0xff4d6d,
    lore: 'A Crimson Citadel heretic who learned that the Weave answers faster when paid in blood.',
    stats: { ...BASE, maxHp: 125, maxMana: 85, manaRegen: 28, lifesteal: 0.03, strikeDamage: 16 }, loomSlots: 6,
    startLoom: ['sigil.element.blood', 'sigil.orbit_shards', 'sigil.spark_bolt', null, null, null],
    startBag: ['sigil.piercing', 'sigil.empower'],
    unlock: { kind: 'echoes', cost: 60 },
  },
  {
    id: 'char.orin', name: 'Orin', title: 'The Starwright', color: 0x2a2150, accent: 0xc77dff,
    lore: 'An archivist of the Arcane Ruins who reads spells like constellations — fragile, and terrifyingly precise.',
    stats: { ...BASE, maxHp: 85, maxMana: 140, manaRegen: 40, critChance: 0.1 }, loomSlots: 7,
    startLoom: ['sigil.twin_cast', 'sigil.element.arcane', 'sigil.spark_bolt', 'sigil.prism_lance', null, null, null],
    startBag: ['sigil.echo'],
    unlock: { kind: 'achievement', id: 'ach.warden_slain', text: 'Defeat Thornveil, the Rootbound Warden.' },
  },
];

export const CHARACTER_BY_ID: ReadonlyMap<string, CharacterDef> = new Map(CHARACTERS.map((c) => [c.id, c]));
