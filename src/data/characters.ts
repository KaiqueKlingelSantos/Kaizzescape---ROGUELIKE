import type { ElementId } from './elements';
import type { PlayerStats } from './relics';

/**
 * Hero traits (docs/specs/CONTENT_EXPANSION.md §3.1). Each hero has exactly one trait: a rule the hero plays
 * around, simulated in `sim/traits.ts`. Every number lives here so balance never touches code.
 */
export type HeroTrait =
  /** Kaizz: hits may leave glowing floor threads; the next cast pulls nearby threads to shorten the next Loom recharge. */
  | { kind: 'threads'; dropChance: number; pullRadius: number; windRadius: number; rechargeCutPerThread: number; maxRechargeCut: number; maxThreads: number; life: number }
  /** Brann: a dash through foes binds them; damage dealt to one bound foe is shared with the others. */
  | { kind: 'chainLinks'; maxBound: number; duration: number; share: number; reach: number }
  /** Vessa: a cast that lacks mana is paid in HP (never below 1); her Blood reactions heal her. */
  | { kind: 'bloodPrice'; hpPerMana: number; reactionHeal: number }
  /** Orin: time without casting aligns stars; the next cast spends them for damage and critical chance. */
  | { kind: 'constellation'; alignTime: number; maxStars: number; damagePerStar: number; critPerStar: number }
  /** Sefa: a dash pulls nearby enemy projectiles and turns them into her own, of her element. */
  | { kind: 'invertedGravity'; radius: number; element: ElementId; damageMul: number; speed: number; life: number; spreadDeg: number }
  /** Ilunë: once per room the first two casts fire as one, carrying both groups' elements, at a discount. */
  | { kind: 'hybridWeave'; costMul: number };

export type HeroTraitKind = HeroTrait['kind'];

export interface TraitText {
  /** Content id of the trait (PT-BR text lives in CONTENT_PT under this id). */
  id: string;
  name: string;
  description: string;
}

export type CharacterUnlock = { kind: 'default' } | { kind: 'echoes'; cost: number } | { kind: 'achievement'; id: string; text: string };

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
  unlock: CharacterUnlock;
  trait: HeroTrait;
  traitText: TraitText;
  /** How much the hero asks of the player, shown on the hero select: 1 simplest, 3 most advanced. */
  complexity: 1 | 2 | 3;
}

const BASE: PlayerStats = {
  maxHp: 100, maxMana: 110, manaRegen: 32, moveSpeed: 6.4, damageMul: 1, elementDamage: {},
  critChance: 0.05, critMul: 2, castDelayMul: 1, rechargeMul: 1, lifesteal: 0, potencyMul: 1,
  goldMul: 1, echoChance: 0, dashCharges: 2, dashDamage: 0, strikeDamage: 12, revives: 0, chilledBonus: 0,
  damageTakenMul: 1, healMul: 1, manaCostMul: 1,
  strikeMul: 1, spellMul: 1, strikeSpeed: 1, defense: 0, resist: 0, hpRegen: 0,
};

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'char.kaizz', name: 'Kaizz', title: 'The Last Weaver', color: 0x2b3f6b, accent: 0x7cf3ff,
    lore: 'The final apprentice of the Loomkeepers, woken inside the prison-dimension with a cracked Loom and a stolen name.',
    stats: { ...BASE }, loomSlots: 6,
    startLoom: ['sigil.element.fire', 'sigil.spark_bolt', 'sigil.arc_chain', null, null, null],
    startBag: ['sigil.multishot', 'sigil.glyph_mine'],
    complexity: 1,
    unlock: { kind: 'default' },
    trait: { kind: 'threads', dropChance: 0.2, pullRadius: 4, windRadius: 1.2, rechargeCutPerThread: 0.06, maxRechargeCut: 0.6, maxThreads: 10, life: 8 },
    traitText: {
      id: 'trait.threads', name: 'Threads',
      description: 'Hits may leave a glowing thread on the floor. Your next cast pulls in threads within 4 m; each one cuts your next Loom recharge by 6%. Dash over threads while the Loom recharges to shorten that recharge at once.',
    },
  },
  {
    id: 'char.brann', name: 'Brann', title: 'The Repentant Jailer', color: 0x3b3226, accent: 0xffc65c,
    lore: 'He once kept the keys of the prison-dimension. Now he walks its halls in chains he forged himself, carrying the lantern that lit his old rounds.',
    stats: { ...BASE, maxHp: 150, maxMana: 95, manaRegen: 28, moveSpeed: 5.7, damageMul: 0.85, strikeDamage: 18, dashDamage: 4 }, loomSlots: 6,
    startLoom: ['sigil.element.light', 'sigil.heavy_orb', 'sigil.weave_lash', null, null, null],
    startBag: ['sigil.thread_snare', 'sigil.piercing'],
    complexity: 1,
    unlock: { kind: 'echoes', cost: 30 },
    trait: { kind: 'chainLinks', maxBound: 3, duration: 4, share: 0.5, reach: 0.6 },
    traitText: {
      id: 'trait.chain_links', name: 'Chain-links',
      description: 'Dashing through foes binds up to 3 of them for 4 s. Damage you deal to one bound foe is shared at 50% with the others.',
    },
  },
  {
    id: 'char.vessa', name: 'Vessa', title: 'The Bloodbinder', color: 0x5a1222, accent: 0xff4d6d,
    lore: 'A Crimson Citadel heretic who learned that the Weave answers faster when paid in blood.',
    stats: { ...BASE, maxHp: 125, maxMana: 85, manaRegen: 28, lifesteal: 0.03, strikeDamage: 16 }, loomSlots: 6,
    startLoom: ['sigil.element.blood', 'sigil.orbit_shards', 'sigil.spark_bolt', null, null, null],
    startBag: ['sigil.piercing', 'sigil.empower'],
    complexity: 2,
    unlock: { kind: 'echoes', cost: 60 },
    trait: { kind: 'bloodPrice', hpPerMana: 0.5, reactionHeal: 6 },
    traitText: {
      id: 'trait.paid_in_blood', name: 'Paid in Blood',
      description: 'When mana runs short, the cast is paid in health instead: 1 HP per 2 mana, never below 1 HP. Your Blood reactions heal you for 6 HP.',
    },
  },
  {
    id: 'char.orin', name: 'Orin', title: 'The Starwright', color: 0x2a2150, accent: 0xc77dff,
    lore: 'An archivist of the Arcane Ruins who reads spells like constellations — fragile, and terrifyingly precise.',
    stats: { ...BASE, maxHp: 85, maxMana: 140, manaRegen: 40, critChance: 0.1 }, loomSlots: 7,
    startLoom: ['sigil.twin_cast', 'sigil.element.arcane', 'sigil.spark_bolt', 'sigil.prism_lance', null, null, null],
    startBag: ['sigil.echo'],
    complexity: 2,
    unlock: { kind: 'achievement', id: 'ach.warden_slain', text: 'Defeat Thornveil, the Rootbound Warden.' },
    trait: { kind: 'constellation', alignTime: 0.8, maxStars: 3, damagePerStar: 0.25, critPerStar: 0.05 },
    traitText: {
      id: 'trait.constellation', name: 'Constellation',
      description: 'Every 0.8 s without casting, and every Weave strike that lands, aligns a star (up to 3). Your next cast spends them: +25% damage and +5% critical chance per star.',
    },
  },
  {
    id: 'char.sefa', name: 'Sefa', title: 'The Inverted Anchor', color: 0x2c2f4a, accent: 0x8fa8ff,
    lore: 'A monk of the Arcane Ruins who fell upward when the prison closed. She walks on the ceiling of the world and drags everything thrown at her into her own orbit.',
    stats: { ...BASE, maxHp: 100, maxMana: 115, manaRegen: 34, moveSpeed: 6.6, dashCharges: 3 }, loomSlots: 6,
    startLoom: ['sigil.element.gravity', 'sigil.boomerang_blade', 'sigil.gravity_well', null, null, null],
    startBag: ['sigil.inward_pull', 'sigil.homing'],
    complexity: 3,
    unlock: { kind: 'achievement', id: 'ach.archivist_slain', text: 'Defeat the Archivist of a Thousand Hands.' },
    trait: { kind: 'invertedGravity', radius: 2.5, element: 'gravity', damageMul: 1.2, speed: 15, life: 1.4, spreadDeg: 9 },
    traitText: {
      id: 'trait.inverted_gravity', name: 'Inverted Gravity',
      description: 'Dashing pulls enemy projectiles within 2.5 m into your orbit and fires them back along your aim as Gravity projectiles.',
    },
  },
  {
    id: 'char.ilune', name: 'Ilunë', title: 'The First Weaver', color: 0xd9d0e6, accent: 0xffd27a,
    lore: 'The Weaver who wove the prison, faceless now behind her veil. She remembers every pattern, and she has four hands to weave them with.',
    stats: { ...BASE, maxHp: 95, maxMana: 130, manaRegen: 38, critChance: 0.07 }, loomSlots: 8,
    startLoom: ['sigil.element.fire', 'sigil.spark_bolt', 'sigil.element.ice', 'sigil.coil_bolt', null, null, null, null],
    startBag: ['sigil.twin_cast'],
    complexity: 3,
    unlock: { kind: 'achievement', id: 'ach.sovereign_slain', text: 'Defeat the Hollow Sovereign.' },
    trait: { kind: 'hybridWeave', costMul: 0.8 },
    traitText: {
      id: 'trait.hybrid_weave', name: 'Hybrid Weave',
      description: 'In each room, and again with every wave and boss phase, your first two casts fuse: they fire together, carry the elements of both groups and cost 80% of their sum.',
    },
  },
];

export const CHARACTER_BY_ID: ReadonlyMap<string, CharacterDef> = new Map(CHARACTERS.map((c) => [c.id, c]));
