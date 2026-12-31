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
  /** Projectile path: `boomerang` flies out for half its life, then returns to the caster, hitting again. */
  trajectory?: 'boomerang';
  /** Areas pull enemies toward their center at this speed (m/s). */
  pull?: number;
  /** Traps and explosions root what they hit. */
  root?: boolean;
  /** Summons stay where they are placed instead of following the caster. */
  anchored?: boolean;
  /** Explosions come down `time` s after the cast; within `heart` m of the middle they deal `heartMul` times the damage. */
  fall?: { time: number; heart: number; heartMul: number };
  /** Orbitals wait, and each leaps once at a foe that comes within this many meters of it. */
  leap?: number;
  /** Chains draw the foes they tied together: the share of the way to the middle between them. */
  gather?: number;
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
  /** Damage bonus (0.4 = +40 %): the bonuses of one cast add up, then multiply its damage. */
  damageBonus?: number;
  /** Multiplies the damage after the bonuses: only for the price of another effect ("copies deal 85 %"). */
  damageMul?: number;
  echoes?: number;
  conversion?: boolean;
  /** HP paid per cast (never lethal: the cast stops at 1 HP). */
  hpCost?: number;
  /** Lifetime / duration multiplier for projectiles, areas, traps, orbitals and summons. */
  lifetimeMul?: number;
  /** Adds one copy fired in the opposite direction (projectiles, lances, chains). */
  mirror?: boolean;
  /** Sideways weave amplitude of projectiles (m). */
  wave?: number;
  /** Added critical chance. */
  critBonus?: number;
  /** Projectiles drag enemies within this radius toward their path (m). */
  pullRadius?: number;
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
  /** Modifiers: a blade that flies back and passes through everything has no use for it. */
  lostOnBoomerang?: boolean;
  element?: ElementId;
  draws?: number;
  /** In the drop pool from the first run (others are unlocked in the Sanctum). */
  starter: boolean;
  tags: string[];
  /** Node-local modifiers of this delivery, applied on top of its cast group (fusion sigils). */
  builtIn?: ModifierEffect;
  /** Elements this delivery always carries (fusion sigils); the cast's 2-element cap still applies. */
  builtInElements?: ElementId[];
  /** Made only at a Fusion Loom (data/fusions.ts), never dropped, sold or rolled as a choice. */
  fusion?: boolean;
  /** The path this delivery took in the run under way (data/sigilPaths.ts). */
  path?: string;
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
    stats: { damage: 4, speed: 0, radius: 2.6, lifetime: 3.5, range: 9, tick: 0.4, count: 0, shape: 'field' } }),
  d({ id: 'sigil.wisp_familiar', name: 'Wisp Familiar', rarity: 'rare', mana: 24, castDelay: 0.2, starter: false, tags: ['summon'], delivery: 'summon',
    description: 'Summons a wisp that circles you and fires at enemies (max 3).',
    stats: { damage: 6, speed: 0.7, radius: 0.18, lifetime: 9, range: 9, tick: 0, count: 1, shape: 'wisp' } }),
  d({ id: 'sigil.glyph_mine', name: 'Glyph Mine', rarity: 'common', mana: 13, castDelay: 0.08, starter: true, tags: ['trap'], delivery: 'trap',
    description: 'Places a mine that arms after a moment and explodes when enemies approach.',
    stats: { damage: 28, speed: 0, radius: 2.4, lifetime: 12, range: 8, tick: 0.5, count: 0, shape: 'mine' } }),
  d({ id: 'sigil.orbit_shards', name: 'Orbit Shards', rarity: 'uncommon', mana: 15, castDelay: 0.1, starter: false, tags: ['orbital'], delivery: 'orbital',
    description: 'Shards circle you, cutting anything they touch.',
    stats: { damage: 8, speed: 4.2, radius: 0.3, lifetime: 5, range: 1.9, tick: 0.4, count: 3, shape: 'shard' } }),
  // Content expansion C2 (docs/specs/CONTENT_EXPANSION.md §3.4)
  d({ id: 'sigil.boomerang_blade', name: 'Boomerang Blade', rarity: 'uncommon', mana: 11, castDelay: 0.06, starter: true, tags: ['projectile', 'trajectory'], delivery: 'projectile',
    description: 'A spinning blade that flies out, then returns to you, cutting through foes both ways.',
    stats: { damage: 12, speed: 15, radius: 0.32, lifetime: 1.3, range: 0, tick: 0, count: 0, shape: 'shard', trajectory: 'boomerang' } }),
  d({ id: 'sigil.coil_bolt', name: 'Coil Bolt', rarity: 'common', mana: 6, castDelay: 0.02, starter: true, tags: ['projectile', 'trajectory'], delivery: 'projectile',
    description: 'A bolt that weaves side to side, sweeping a wider lane.',
    stats: { damage: 10, speed: 17, radius: 0.24, lifetime: 1.3, range: 0, tick: 0, count: 0, shape: 'orb' }, builtIn: { wave: 0.9 } }),
  d({ id: 'sigil.meteor_rune', name: 'Meteor Rune', rarity: 'rare', mana: 26, castDelay: 0.24, starter: false, tags: ['explosion'], delivery: 'explosion',
    description: 'Calls down a heavy rune that lands a moment later in a huge blast. Whoever stands at its heart takes 30% more.',
    stats: { damage: 40, speed: 0, radius: 3.2, lifetime: 0.12, range: 10, tick: 0, count: 0, shape: 'burst', fall: { time: 0.7, heart: 1.1, heartMul: 1.3 } } }),
  d({ id: 'sigil.gravity_well', name: 'Gravity Well', rarity: 'rare', mana: 20, castDelay: 0.14, starter: false, tags: ['area', 'pull'], delivery: 'area',
    description: 'A field that drags enemies to its center while it hurts them.',
    stats: { damage: 4, speed: 0, radius: 3, lifetime: 3, range: 9, tick: 0.35, count: 0, shape: 'field', pull: 3.2 } }),
  d({ id: 'sigil.thread_snare', name: 'Thread Snare', rarity: 'uncommon', mana: 12, castDelay: 0.06, starter: true, tags: ['trap', 'root'], delivery: 'trap',
    description: 'A snare of thread that roots every enemy caught in its blast.',
    stats: { damage: 16, speed: 0, radius: 2.2, lifetime: 12, range: 8, tick: 0.4, count: 0, shape: 'mine', root: true } }),
  d({ id: 'sigil.bramble_totem', name: 'Bramble Totem', rarity: 'rare', mana: 22, castDelay: 0.18, starter: false, tags: ['summon'], delivery: 'summon',
    description: 'Plants a totem where you stand that fires at enemies until it withers (max 3).',
    stats: { damage: 8, speed: 0.55, radius: 0.18, lifetime: 10, range: 10, tick: 0, count: 1, shape: 'wisp', anchored: true } }),
  d({ id: 'sigil.crown_of_sparks', name: 'Crown of Sparks', rarity: 'uncommon', mana: 14, castDelay: 0.14, starter: true, tags: ['orbital'], delivery: 'orbital',
    description: 'Five sparks wait around you. Each one leaps at a foe that comes near, once.',
    stats: { damage: 8, speed: 6.5, radius: 0.22, lifetime: 6, range: 1.3, tick: 0.25, count: 5, shape: 'shard', leap: 2.6 } }),
  d({ id: 'sigil.weave_lash', name: 'Weave Lash', rarity: 'common', mana: 8, castDelay: 0.03, starter: true, tags: ['chain'], delivery: 'chain',
    description: 'A short whip of thread that ties up to six nearby foes and draws them together.',
    stats: { damage: 9, speed: 0, radius: 3.2, lifetime: 0.2, range: 5, tick: 0, count: 5, shape: 'arc', gather: 0.75 } }),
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
    mod: { bounces: 3 }, affects: ['projectile', 'beam', 'chain', 'summon'], lostOnBoomerang: true }),
  m({ id: 'sigil.piercing', name: 'Piercing', rarity: 'common', mana: 6, castDelay: 0, starter: true, tags: ['pierce'],
    description: 'Projectiles pass through 3 additional enemies.',
    mod: { pierce: 3 }, affects: ['projectile', 'summon'], lostOnBoomerang: true }),
  m({ id: 'sigil.homing', name: 'Homing', rarity: 'uncommon', mana: 7, castDelay: 0, starter: true, tags: ['homing'],
    description: 'Projectiles seek enemies. Fields and mines creep toward foes. Shards launch at foes when they expire.',
    mod: { homing: 7 }, affects: ['projectile', 'summon', 'area', 'trap', 'orbital'], lostOnBoomerang: true }),
  m({ id: 'sigil.splitting', name: 'Splitting', rarity: 'uncommon', mana: 9, castDelay: 0.03, starter: true, tags: ['split'],
    description: 'On impact, splits into 3 smaller copies (50% damage). Explosions and mines scatter cluster blasts.',
    mod: { splits: 3 }, affects: ['projectile', 'explosion', 'trap', 'orbital'], lostOnBoomerang: true }),
  m({ id: 'sigil.delayed_detonation', name: 'Delayed Detonation', rarity: 'uncommon', mana: 10, castDelay: 0.05, starter: true, tags: ['detonate'],
    description: 'The delivery ends in a delayed explosion (60% damage, 2m radius).',
    mod: { detonate: true }, affects: ['projectile', 'beam', 'area', 'orbital', 'chain', 'summon'], lostOnBoomerang: true }),
  m({ id: 'sigil.quickening', name: 'Quickening', rarity: 'common', mana: 5, castDelay: -0.03, starter: true, tags: ['velocity'],
    description: '+60% speed or reach, +10% damage.',
    mod: { speedMul: 1.6, damageBonus: 0.1 }, affects: ['projectile', 'beam', 'orbital', 'summon', 'chain'] }),
  m({ id: 'sigil.expansion', name: 'Expansion', rarity: 'common', mana: 8, castDelay: 0.03, starter: true, tags: ['area'],
    description: '+50% area, radius and width.',
    mod: { areaMul: 1.5 }, affects: ALL }),
  m({ id: 'sigil.echo', name: 'Echo', rarity: 'rare', mana: 12, castDelay: 0.1, starter: false, tags: ['echo'],
    description: 'The cast repeats itself once, a heartbeat later.',
    mod: { echoes: 1 }, affects: ALL }),
  m({ id: 'sigil.conversion', name: 'Elemental Conversion', rarity: 'rare', mana: 6, castDelay: 0, starter: false, tags: ['conversion'],
    description: 'Fully converts damage to the woven elements: +15% damage and double status potency. Needs an element.',
    mod: { conversion: true, damageBonus: 0.15 }, affects: ALL }),
  // Content expansion C2
  m({ id: 'sigil.blood_tithe', name: 'Blood Tithe', rarity: 'rare', mana: 0, castDelay: 0, starter: false, tags: ['blood', 'damage'],
    description: '+60% damage. The cast costs 3 HP (it never takes your last point of health).',
    mod: { damageBonus: 0.6, hpCost: 3 }, affects: ALL }),
  m({ id: 'sigil.overcharge', name: 'Overcharge', rarity: 'uncommon', mana: 14, castDelay: 0.15, starter: true, tags: ['damage'],
    description: '+85% damage, but the cast is slower.',
    mod: { damageBonus: 0.85 }, affects: ALL }),
  m({ id: 'sigil.long_fuse', name: 'Long Fuse', rarity: 'common', mana: 5, castDelay: 0, starter: true, tags: ['duration'],
    description: '+80% lifetime and duration.',
    mod: { lifetimeMul: 1.8 }, affects: ['projectile', 'area', 'trap', 'orbital', 'summon'] }),
  m({ id: 'sigil.quick_hands', name: 'Quick Hands', rarity: 'common', mana: 3, castDelay: -0.08, starter: true, tags: ['velocity'],
    description: 'Shortens the cast delay. −10% damage.',
    mod: { damageBonus: -0.1 }, affects: ALL }),
  m({ id: 'sigil.mirror_shard', name: 'Mirror Shard', rarity: 'uncommon', mana: 7, castDelay: 0.02, starter: true, tags: ['multishot'],
    description: 'Each projectile, lance and chain also fires backwards.',
    mod: { mirror: true }, affects: ['projectile', 'beam', 'chain'] }),
  m({ id: 'sigil.wave_path', name: 'Wave Path', rarity: 'common', mana: 4, castDelay: 0, starter: true, tags: ['trajectory'],
    description: 'Projectiles weave side to side.',
    mod: { wave: 0.8 }, affects: ['projectile'] }),
  m({ id: 'sigil.keen_weave', name: 'Keen Weave', rarity: 'uncommon', mana: 6, castDelay: 0, starter: true, tags: ['crit'],
    description: '+20% critical chance for this cast.',
    mod: { critBonus: 0.2 }, affects: ALL }),
  m({ id: 'sigil.inward_pull', name: 'Inward Pull', rarity: 'rare', mana: 9, castDelay: 0.03, starter: false, tags: ['pull'],
    description: 'Projectiles drag nearby enemies toward their path.',
    mod: { pullRadius: 2.2 }, affects: ['projectile'] }),
  m({ id: 'sigil.empower', name: 'Empower', rarity: 'uncommon', mana: 9, castDelay: 0.04, starter: true, tags: ['damage'],
    description: '+40% damage.',
    mod: { damageBonus: 0.4 }, affects: ALL }),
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

/**
 * Fusion sigils: made at a Fusion Loom from two specific sigils (recipes in data/fusions.ts). Each is a
 * delivery with node-local built-in modifiers and elements, so it is stronger than its parts and looks
 * different from both (its elements drive its VFX layers).
 */
const f = (s: Omit<SigilDef, 'kind' | 'starter' | 'fusion' | 'rarity'> & { rarity?: Rarity }): SigilDef =>
  ({ rarity: 'epic', ...s, kind: 'delivery', starter: false, fusion: true });

const FUSIONS: SigilDef[] = [
  f({ id: 'sigil.fusion.spark_volley', name: 'Spark Volley', mana: 12, castDelay: 0.04, tags: ['projectile', 'multishot', 'fusion'], delivery: 'projectile',
    description: 'Five swift bolts in a wide fan.', builtIn: { extraCopies: 4, spreadDeg: 11, damageMul: 0.95 },
    stats: { damage: 10, speed: 23, radius: 0.22, lifetime: 1.1, range: 0, tick: 0, count: 0, shape: 'orb' } }),
  f({ id: 'sigil.fusion.thunderthread', name: 'Thunderthread', mana: 14, castDelay: 0.06, tags: ['chain', 'fusion'], delivery: 'chain',
    description: 'A lightning arc that leaps between six foes.', builtInElements: ['lightning'],
    stats: { damage: 15, speed: 0, radius: 5, lifetime: 0.2, range: 8.5, tick: 0, count: 6, shape: 'arc' } }),
  f({ id: 'sigil.fusion.shatter_orb', name: 'Shatter Orb', mana: 18, castDelay: 0.12, tags: ['projectile', 'split', 'fusion'], delivery: 'projectile',
    description: 'A crushing orb that bursts into five shards on impact.', builtIn: { splits: 5 },
    stats: { damage: 28, speed: 11, radius: 0.48, lifetime: 2, range: 0, tick: 0, count: 0, shape: 'heavyOrb' } }),
  f({ id: 'sigil.fusion.collapsar', name: 'Collapsar', rarity: 'legendary', mana: 28, castDelay: 0.18, tags: ['area', 'pull', 'fusion'], delivery: 'area',
    description: 'A gravity field that drags foes inward, then collapses in a blast.', builtIn: { detonate: true }, builtInElements: ['gravity'],
    stats: { damage: 6, speed: 0, radius: 3.4, lifetime: 2.6, range: 9, tick: 0.3, count: 0, shape: 'field', pull: 4.5 } }),
  f({ id: 'sigil.fusion.mirror_lance', name: 'Mirror Lance', mana: 15, castDelay: 0.08, tags: ['beam', 'ricochet', 'fusion'], delivery: 'beam',
    description: 'A lance that reflects off four walls.', builtIn: { bounces: 4 }, builtInElements: ['light'],
    stats: { damage: 16, speed: 0, radius: 0.38, lifetime: 0.18, range: 16, tick: 0, count: 0, shape: 'beam' } }),
  f({ id: 'sigil.fusion.prism_fan', name: 'Prism Fan', mana: 18, castDelay: 0.1, tags: ['beam', 'multishot', 'fusion'], delivery: 'beam',
    description: 'Three lances fanned out at once.', builtIn: { extraCopies: 2, spreadDeg: 22 },
    stats: { damage: 13, speed: 0, radius: 0.35, lifetime: 0.18, range: 14, tick: 0, count: 0, shape: 'beam' } }),
  f({ id: 'sigil.fusion.twin_rune', name: 'Twin Rune', mana: 20, castDelay: 0.14, tags: ['explosion', 'detonate', 'fusion'], delivery: 'explosion',
    description: 'A rune that bursts twice: once on arrival and again a moment later.', builtIn: { detonate: true, areaMul: 1.2 },
    stats: { damage: 24, speed: 0, radius: 2.4, lifetime: 0.12, range: 9, tick: 0, count: 0, shape: 'burst' } }),
  f({ id: 'sigil.fusion.starfall', name: 'Starfall', rarity: 'legendary', mana: 34, castDelay: 0.26, tags: ['explosion', 'split', 'fusion'], delivery: 'explosion',
    description: 'A falling star: an enormous blast that scatters four cluster bursts.', builtIn: { splits: 4 }, builtInElements: ['light'],
    stats: { damage: 60, speed: 0, radius: 3.6, lifetime: 0.12, range: 10, tick: 0, count: 0, shape: 'burst' } }),
  f({ id: 'sigil.fusion.creeping_bog', name: 'Creeping Bog', mana: 20, castDelay: 0.1, tags: ['area', 'homing', 'fusion'], delivery: 'area',
    description: 'A poison mire that crawls after enemies.', builtIn: { homing: 4, areaMul: 1.3 }, builtInElements: ['poison'],
    stats: { damage: 6, speed: 0, radius: 2.6, lifetime: 4.5, range: 9, tick: 0.4, count: 0, shape: 'field' } }),
  f({ id: 'sigil.fusion.cluster_mine', name: 'Cluster Mine', mana: 17, castDelay: 0.08, tags: ['trap', 'split', 'fusion'], delivery: 'trap',
    description: 'A mine that scatters four more blasts when it goes off.', builtIn: { splits: 4 },
    stats: { damage: 30, speed: 0, radius: 2.5, lifetime: 12, range: 8, tick: 0.45, count: 0, shape: 'mine' } }),
  f({ id: 'sigil.fusion.binding_glyph', name: 'Binding Glyph', mana: 16, castDelay: 0.07, tags: ['trap', 'root', 'fusion'], delivery: 'trap',
    description: 'A heavy glyph that roots and crushes everything in its blast.', builtInElements: ['nature'],
    stats: { damage: 34, speed: 0, radius: 2.6, lifetime: 12, range: 8, tick: 0.45, count: 0, shape: 'mine', root: true } }),
  f({ id: 'sigil.fusion.halo_of_blades', name: 'Halo of Blades', mana: 20, castDelay: 0.1, tags: ['orbital', 'fusion'], delivery: 'orbital',
    description: 'Six blades circle you, hitting hard and often.',
    stats: { damage: 10, speed: 5, radius: 0.32, lifetime: 6, range: 1.8, tick: 0.3, count: 6, shape: 'shard' } }),
  f({ id: 'sigil.fusion.grove_warden', name: 'Grove Warden', rarity: 'legendary', mana: 30, castDelay: 0.2, tags: ['summon', 'fusion'], delivery: 'summon',
    description: 'Plants a warden totem that fires three thorns at a time (max 3).', builtInElements: ['nature'],
    stats: { damage: 9, speed: 0.6, radius: 0.18, lifetime: 12, range: 10, tick: 0, count: 3, shape: 'wisp', anchored: true } }),
  f({ id: 'sigil.fusion.storm_loom', name: 'Storm Loom', mana: 16, castDelay: 0.06, tags: ['chain', 'fusion'], delivery: 'chain',
    description: 'A storm of thread that jumps between eight foes.',
    stats: { damage: 10, speed: 0, radius: 5.5, lifetime: 0.2, range: 8, tick: 0, count: 8, shape: 'arc' } }),
  f({ id: 'sigil.fusion.reaping_crescent', name: 'Reaping Crescent', mana: 16, castDelay: 0.08, tags: ['projectile', 'trajectory', 'pierce', 'fusion'], delivery: 'projectile',
    description: 'A wide crescent that returns to you and passes through everything.', builtIn: { pierce: 99, areaMul: 1.3 },
    stats: { damage: 16, speed: 15, radius: 0.4, lifetime: 1.4, range: 0, tick: 0, count: 0, shape: 'shard', trajectory: 'boomerang' } }),
  f({ id: 'sigil.fusion.seeker_coil', name: 'Seeker Coil', mana: 11, castDelay: 0.03, tags: ['projectile', 'homing', 'fusion'], delivery: 'projectile',
    description: 'A weaving bolt that hunts its target.', builtIn: { wave: 0.7, homing: 7 },
    stats: { damage: 13, speed: 18, radius: 0.24, lifetime: 1.6, range: 0, tick: 0, count: 0, shape: 'orb' } }),
];

export const SIGILS: SigilDef[] = [...DELIVERIES, ...MODIFIERS, ...MULTICASTS, ...ELEMENT_SIGILS, ...FUSIONS];
/** Sigils that can drop, be sold or be offered as a choice (fusions are made, not found). */
export const LOOT_SIGILS: SigilDef[] = SIGILS.filter((s) => !s.fusion);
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
