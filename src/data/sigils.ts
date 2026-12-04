import type { ElementId } from './elements';

/**
 * Sigils are the interchangeable spell components woven into the Loom.
 * Kinds: delivery (what is cast), modifier (how it behaves), element (what it carries),
 * multicast (how many deliveries one cast draws).
 */
export type SigilKind = 'delivery' | 'modifier' | 'element' | 'multicast';
export type DeliveryKind = 'projectile' | 'beam' | 'explosion' | 'area' | 'summon' | 'trap' | 'orbital' | 'chain';
export const DELIVERY_KINDS: DeliveryKind[] = ['projectile', 'beam', 'explosion', 'area', 'summon', 'trap', 'orbital', 'chain'];
export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export const RARITIES: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
export type VisualShape = 'orb' | 'heavyOrb' | 'shard' | 'beam' | 'burst' | 'field' | 'wisp' | 'mine' | 'arc';

export interface DeliveryStats {
  damage: number;
  /** Projectile speed (m/s), orbital angular speed (rad/s), summon fire interval (s). */
  speed: number;
  /** Collision radius, explosion radius or area radius (m). */
  radius: number;
  /** Lifetime / duration (s). */
  lifetime: number;
  /** Max reach: beam length, chain range, placement distance (m). */
  range: number;
  /** Damage tick interval for areas, orbit re-hit cooldown (s). */
  tick: number;
  /** Shards for orbitals, jumps for chains. */
  count: number;
  shape: VisualShape;
}

/** Additive/multiplicative contributions of one modifier sigil. */
export interface ModifierEffect {
  extraCopies?: number;
  spreadDeg?: number;
  bounces?: number;
  pierce?: number;
  homing?: number;
  splits?: number;
  detonate?: boolean;
  speedMul?: number;
  areaMul?: number;
  damageMul?: number;
  echoes?: number;
  conversion?: boolean;
}

export interface SigilDef {
  id: string;
  name: string;
  kind: SigilKind;
  rarity: Rarity;
  mana: number;
  /** Added to the Loom cast delay when this sigil is part of a cast (s). */
  castDelay: number;
  description: string;
  delivery?: DeliveryKind;
  stats?: DeliveryStats;
  mod?: ModifierEffect;
  /** Deliveries this modifier changes; used for "no effect" diagnostics. */
  affects?: DeliveryKind[];
  element?: ElementId;
  draws?: number;
  /** In the drop pool from the first run (others are unlocked in the Sanctum). */
  starter: boolean;
  tags: string[];
}

const ALL: DeliveryKind[] = DELIVERY_KINDS;

const d = (s: Omit<SigilDef, 'kind'>): SigilDef => ({ ...s, kind: 'delivery' });
const m = (s: Omit<SigilDef, 'kind'>): SigilDef => ({ ...s, kind: 'modifier' });

const DELIVERIES: SigilDef[] = [
  d({ id: 'sigil.spark_bolt', name: 'Spark Bolt', rarity: 'common', mana: 5, castDelay: 0, starter: true, tags: ['projectile'], delivery: 'projectile',
    description: 'A swift bolt of raw Weave.',
    stats: { damage: 9, speed: 22, radius: 0.22, lifetime: 1.1, range: 0, tick: 0, count: 0, shape: 'orb' } }),
  d({ id: 'sigil.heavy_orb', name: 'Heavy Orb', rarity: 'uncommon', mana: 13, castDelay: 0.12, starter: true, tags: ['projectile'], delivery: 'projectile',
    description: 'A slow, crushing sphere that knocks enemies back.',
    stats: { damage: 24, speed: 11, radius: 0.45, lifetime: 2.0, range: 0, tick: 0, count: 0, shape: 'heavyOrb' } }),
  d({ id: 'sigil.prism_lance', name: 'Prism Lance', rarity: 'uncommon', mana: 12, castDelay: 0.08, starter: true, tags: ['beam'], delivery: 'beam',
    description: 'An instant lance of light that pierces every foe in a line until it meets a wall.',
    stats: { damage: 13, speed: 0, radius: 0.35, lifetime: 0.18, range: 14, tick: 0, count: 0, shape: 'beam' } }),
  d({ id: 'sigil.rune_burst', name: 'Rune Burst', rarity: 'common', mana: 15, castDelay: 0.14, starter: true, tags: ['explosion'], delivery: 'explosion',
    description: 'Detonates a rune at the target point.',
    stats: { damage: 20, speed: 0, radius: 2.2, lifetime: 0.12, range: 9, tick: 0, count: 0, shape: 'burst' } }),
  d({ id: 'sigil.mire_field', name: 'Mire Field', rarity: 'uncommon', mana: 17, castDelay: 0.1, starter: true, tags: ['area'], delivery: 'area',
    description: 'A lingering field that damages enemies standing in it.',
    stats: { damage: 5, speed: 0, radius: 2.6, lifetime: 3.5, range: 9, tick: 0.4, count: 0, shape: 'field' } }),
  d({ id: 'sigil.wisp_familiar', name: 'Wisp Familiar', rarity: 'rare', mana: 24, castDelay: 0.2, starter: false, tags: ['summon'], delivery: 'summon',
    description: 'Summons a wisp that circles you and fires at enemies (max 3).',
    stats: { damage: 6, speed: 0.7, radius: 0.18, lifetime: 9, range: 9, tick: 0, count: 1, shape: 'wisp' } }),
  d({ id: 'sigil.glyph_mine', name: 'Glyph Mine', rarity: 'common', mana: 13, castDelay: 0.08, starter: true, tags: ['trap'], delivery: 'trap',
    description: 'Places a mine that arms after a moment and explodes when enemies approach.',
    stats: { damage: 28, speed: 0, radius: 2.4, lifetime: 12, range: 8, tick: 0.5, count: 0, shape: 'mine' } }),
  d({ id: 'sigil.orbit_shards', name: 'Orbit Shards', rarity: 'uncommon', mana: 15, castDelay: 0.1, starter: false, tags: ['orbital'], delivery: 'orbital',
    description: 'Shards circle you, cutting anything they touch.',
    stats: { damage: 8, speed: 4.2, radius: 0.3, lifetime: 5, range: 1.9, tick: 0.4, count: 3, shape: 'shard' } }),
  d({ id: 'sigil.arc_chain', name: 'Arc Chain', rarity: 'common', mana: 10, castDelay: 0.06, starter: true, tags: ['chain'], delivery: 'chain',
    description: 'Strikes the nearest foe in front of you and jumps between enemies.',
    stats: { damage: 11, speed: 0, radius: 4.5, lifetime: 0.2, range: 7.5, tick: 0, count: 3, shape: 'arc' } }),
];

const MODIFIERS: SigilDef[] = [
  m({ id: 'sigil.multishot', name: 'Multishot', rarity: 'common', mana: 9, castDelay: 0.04, starter: true, tags: ['multishot'],
    description: '+2 copies of each delivery, fanned out. Copies deal 85% damage.',
    mod: { extraCopies: 2, spreadDeg: 14, damageMul: 0.85 }, affects: ALL }),
  m({ id: 'sigil.ricochet', name: 'Ricochet', rarity: 'common', mana: 6, castDelay: 0, starter: true, tags: ['ricochet'],
    description: 'Projectiles and lances bounce off walls 3 times. Chains jump 2 more times.',
    mod: { bounces: 3 }, affects: ['projectile', 'beam', 'chain', 'summon'] }),
  m({ id: 'sigil.piercing', name: 'Piercing', rarity: 'common', mana: 6, castDelay: 0, starter: true, tags: ['pierce'],
    description: 'Projectiles pass through 3 additional enemies.',
    mod: { pierce: 3 }, affects: ['projectile', 'summon'] }),
  m({ id: 'sigil.homing', name: 'Homing', rarity: 'uncommon', mana: 7, castDelay: 0, starter: true, tags: ['homing'],
    description: 'Projectiles seek enemies. Fields and mines creep toward foes. Shards launch at foes when they expire.',
    mod: { homing: 7 }, affects: ['projectile', 'summon', 'area', 'trap', 'orbital'] }),
  m({ id: 'sigil.splitting', name: 'Splitting', rarity: 'uncommon', mana: 9, castDelay: 0.03, starter: true, tags: ['split'],
    description: 'On impact, splits into 3 smaller copies (50% damage). Explosions and mines scatter cluster blasts.',
    mod: { splits: 3 }, affects: ['projectile', 'explosion', 'trap', 'orbital'] }),
  m({ id: 'sigil.delayed_detonation', name: 'Delayed Detonation', rarity: 'uncommon', mana: 10, castDelay: 0.05, starter: true, tags: ['detonate'],
    description: 'The delivery ends in a delayed explosion (60% damage, 2m radius).',
    mod: { detonate: true }, affects: ['projectile', 'beam', 'area', 'orbital', 'chain', 'summon'] }),
  m({ id: 'sigil.quickening', name: 'Quickening', rarity: 'common', mana: 5, castDelay: -0.03, starter: true, tags: ['velocity'],
    description: '+60% speed or reach, +10% damage.',
    mod: { speedMul: 1.6, damageMul: 1.1 }, affects: ['projectile', 'beam', 'orbital', 'summon', 'chain'] }),
  m({ id: 'sigil.expansion', name: 'Expansion', rarity: 'common', mana: 8, castDelay: 0.03, starter: true, tags: ['area'],
    description: '+50% area, radius and width.',
    mod: { areaMul: 1.5 }, affects: ALL }),
  m({ id: 'sigil.echo', name: 'Echo', rarity: 'rare', mana: 12, castDelay: 0.1, starter: false, tags: ['echo'],
    description: 'The cast repeats itself once, a heartbeat later.',
    mod: { echoes: 1 }, affects: ALL }),
  m({ id: 'sigil.conversion', name: 'Elemental Conversion', rarity: 'rare', mana: 6, castDelay: 0, starter: false, tags: ['conversion'],
    description: 'Fully converts damage to the woven elements: +15% damage and double status potency. Needs an element.',
    mod: { conversion: true, damageMul: 1.15 }, affects: ALL }),
  m({ id: 'sigil.empower', name: 'Empower', rarity: 'uncommon', mana: 9, castDelay: 0.04, starter: true, tags: ['damage'],
    description: '+40% damage.',
    mod: { damageMul: 1.4 }, affects: ALL }),
];

const MULTICASTS: SigilDef[] = [
  { id: 'sigil.twin_cast', name: 'Twin Cast', kind: 'multicast', rarity: 'uncommon', mana: 4, castDelay: 0.05, starter: true, tags: ['multicast'], draws: 2,
    description: 'The next 2 deliveries are cast together, sharing modifiers and elements.' },
  { id: 'sigil.triple_cast', name: 'Triple Cast', kind: 'multicast', rarity: 'epic', mana: 8, castDelay: 0.1, starter: false, tags: ['multicast'], draws: 3,
    description: 'The next 3 deliveries are cast together, sharing modifiers and elements.' },
];

const ELEMENT_SIGILS: SigilDef[] = (
  [
    ['fire', 'Ember Sigil', 'common', true],
    ['ice', 'Frost Sigil', 'common', true],
    ['lightning', 'Storm Sigil', 'common', true],
    ['poison', 'Venom Sigil', 'common', true],
    ['arcane', 'Arcane Sigil', 'uncommon', true],
    ['shadow', 'Umbral Sigil', 'uncommon', false],
    ['light', 'Radiant Sigil', 'uncommon', false],
    ['nature', 'Verdant Sigil', 'common', true],
    ['blood', 'Sanguine Sigil', 'rare', false],
    ['gravity', 'Gravity Sigil', 'rare', false],
  ] as const
).map(([element, name, rarity, starter]) => ({
  id: `sigil.element.${element}`,
  name,
  kind: 'element' as const,
  rarity,
  mana: 4,
  castDelay: 0,
  starter,
  tags: ['element', element],
  element,
  description: `Infuses the deliveries of this cast with ${element[0].toUpperCase()}${element.slice(1)}. Max 2 elements per cast.`,
}));

export const SIGILS: SigilDef[] = [...DELIVERIES, ...MODIFIERS, ...MULTICASTS, ...ELEMENT_SIGILS];
export const SIGIL_BY_ID: ReadonlyMap<string, SigilDef> = new Map(SIGILS.map((s) => [s.id, s]));

export function getSigil(id: string): SigilDef {
  const s = SIGIL_BY_ID.get(id);
  if (!s) throw new Error(`Unknown sigil id: ${id}`);
  return s;
}

export const RARITY_COLOR: Record<Rarity, string> = {
  common: '#b8c2cc',
  uncommon: '#5fd38d',
  rare: '#4fa8ff',
  epic: '#c27dff',
  legendary: '#ffb547',
};
