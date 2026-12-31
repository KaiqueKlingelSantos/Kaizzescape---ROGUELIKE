import type { ElementId } from './elements';
import type { StatModifier } from './relics';

/**
 * Destructible objects (docs/world/DESTRUCTIBLE_OBJECTS.md): what each one is, what it holds and how many a floor
 * gets. An object is scenery with health, never an enemy: nothing aims at it, it blocks nobody for good, and it pays
 * its reward once. The reward is drawn when the floor is generated (src/world/props.ts); the rules that break it are in
 * src/sim/props.ts and its look in src/render/propView.ts.
 */
export type PropKindId =
  | 'prop.forest.cocoon' | 'prop.forest.sap_bloom' | 'prop.forest.sporeswell'
  | 'prop.catacombs.votive_jar' | 'prop.catacombs.candle_shrine' | 'prop.catacombs.cracked_bell'
  | 'prop.citadel.war_trunk' | 'prop.citadel.surgeon_basin' | 'prop.citadel.blood_cask'
  | 'prop.ruins.reading_desk' | 'prop.ruins.ink_well' | 'prop.ruins.unstable_prism'
  | 'prop.void.thread_spool' | 'prop.void.star_seed' | 'prop.void.collapsing_knot';

/** Drives the break sound and the debris. */
export type PropMaterial = 'silk' | 'sap' | 'spore' | 'clay' | 'wax' | 'bronze' | 'wood' | 'silver' | 'cask' | 'paper' | 'ink' | 'crystal' | 'thread' | 'star' | 'knot';

export type PropRewardType = 'none' | 'gold' | 'heal' | 'mana' | 'boon' | 'sigil';

/**
 * One line of a reward table. `weight` is a percentage (each table adds up to 100). `min`–`max` is the amount: gold
 * before the floor and relic multipliers, a share of maximum health, mana, or how many sigils are offered.
 */
export interface PropRewardRow {
  readonly type: PropRewardType;
  readonly weight: number;
  readonly min?: number;
  readonly max?: number;
}

/** A dangerous object: any hit lights the fuse, and its burst reaches foes and the hero alike. */
export interface PropBlast {
  /** Seconds between the first hit and the burst (the warning on the ground lasts exactly this long). */
  readonly fuse: number;
  readonly radius: number;
  readonly effect: PropExplosion | PropShove | PropSplit | PropCollapse;
}

/** Hurts whoever stands in the radius, and lights or breaks the objects in it. */
export interface PropExplosion {
  readonly kind: 'explosion';
  /** Damage to enemies and to the hero, before the floor's health and damage scaling. */
  readonly enemyDamage: number;
  readonly playerDamage: number;
  readonly element: ElementId;
}

/** Throws everyone in the radius outward without hurting them, and shatters the objects in it. */
export interface PropShove {
  readonly kind: 'shove';
  /** Outward speed in tiles per second at the center; about a tenth of it is the distance covered. */
  readonly speed: number;
}

/**
 * Draws everyone in the radius toward it while its fuse burns, then bursts and throws the foes out. The pull stays well
 * below the slowest hero's walk, so walking out always works.
 */
export interface PropCollapse {
  readonly kind: 'collapse';
  /** Pull in tiles per second. */
  readonly pull: number;
  readonly enemyDamage: number;
  readonly playerDamage: number;
  readonly element: ElementId;
  readonly knockback: number;
}

/**
 * Splits the spell that struck it into evenly spaced rays, the first one carrying on in the same direction. Whoever
 * stands between two rays is safe. The rays reach `length`; the blast's `radius` holds the same number.
 */
export interface PropSplit {
  readonly kind: 'split';
  readonly rays: number;
  readonly length: number;
  /** Half the width of a ray. */
  readonly width: number;
  readonly enemyDamage: number;
  readonly playerDamage: number;
  /** Element of the rays when nothing elemental struck it (a dash, a blade). */
  readonly element: ElementId;
}

export interface PropDef {
  readonly id: PropKindId;
  readonly name: string;
  readonly biome: string;
  readonly hp: number;
  readonly radius: number;
  readonly material: PropMaterial;
  /** Damage resisted per element (0.5 halves it, −0.5 adds half), as for enemies. */
  readonly resist: Readonly<Partial<Record<ElementId, number>>>;
  /** Color of its light and debris. */
  readonly accent: number;
  readonly rewards: readonly PropRewardRow[];
  readonly blast?: PropBlast;
}

export const PROPS: readonly PropDef[] = [
  {
    // Plain: a traveler's belongings, wound in thread by the forest that kept them.
    id: 'prop.forest.cocoon', name: "Traveler's Cocoon", biome: 'biome.forgotten_forest',
    hp: 18, radius: 0.42, material: 'silk', resist: { fire: -0.5, nature: 0.5 }, accent: 0xd8d2b8,
    rewards: [
      { type: 'none', weight: 36 },
      { type: 'gold', weight: 42, min: 3, max: 5 },
      { type: 'mana', weight: 12, min: 30, max: 30 },
      { type: 'heal', weight: 4, min: 0.06, max: 0.06 },
      { type: 'boon', weight: 5 },
      { type: 'sigil', weight: 1, min: 2, max: 2 },
    ],
  },
  {
    // Heals, always: its green light is a promise the player can plan around.
    id: 'prop.forest.sap_bloom', name: 'Sap Bloom', biome: 'biome.forgotten_forest',
    hp: 12, radius: 0.42, material: 'sap', resist: { nature: 0.5, poison: 0.5 }, accent: 0x5cff8a,
    rewards: [{ type: 'heal', weight: 100, min: 0.12, max: 0.12 }],
  },
  {
    // Explosive: a tool first, a purse second.
    id: 'prop.forest.sporeswell', name: 'Sporeswell', biome: 'biome.forgotten_forest',
    hp: 1, radius: 0.45, material: 'spore', resist: {}, accent: 0xff9a3c,
    rewards: [
      { type: 'none', weight: 60 },
      { type: 'gold', weight: 40, min: 3, max: 5 },
    ],
    blast: { fuse: 0.8, radius: 2.6, effect: { kind: 'explosion', enemyDamage: 40, playerDamage: 14, element: 'poison' } },
  },
  {
    // Plain: what the mourners left. More mana and boons than the Forest's, for a slightly smaller share of coins.
    id: 'prop.catacombs.votive_jar', name: 'Votive Jar', biome: 'biome.abyssal_catacombs',
    hp: 16, radius: 0.4, material: 'clay', resist: { gravity: -0.5, poison: 0.5 }, accent: 0x9fc4ff,
    rewards: [
      { type: 'none', weight: 34 },
      { type: 'gold', weight: 38, min: 3, max: 6 },
      { type: 'mana', weight: 17, min: 30, max: 30 },
      { type: 'heal', weight: 4, min: 0.06, max: 0.06 },
      { type: 'boon', weight: 6 },
      { type: 'sigil', weight: 1, min: 2, max: 2 },
    ],
  },
  {
    // Heals, always, like the Sap Bloom: warm light in a cold place.
    id: 'prop.catacombs.candle_shrine', name: 'Candle Shrine', biome: 'biome.abyssal_catacombs',
    hp: 12, radius: 0.42, material: 'wax', resist: { fire: -0.5, ice: 0.5 }, accent: 0xffc46a,
    rewards: [{ type: 'heal', weight: 100, min: 0.12, max: 0.12 }],
  },
  {
    // Answers any blow by throwing everyone back: breathing room, or a bath in the Black Water.
    id: 'prop.catacombs.cracked_bell', name: 'Cracked Bell', biome: 'biome.abyssal_catacombs',
    hp: 1, radius: 0.45, material: 'bronze', resist: {}, accent: 0x7fd6c8,
    rewards: [
      { type: 'none', weight: 60 },
      { type: 'gold', weight: 40, min: 3, max: 6 },
    ],
    blast: { fuse: 0.65, radius: 3.4, effect: { kind: 'shove', speed: 26 } },
  },
  {
    // Plain: a soldier's locker, packed for a war that never came. Sturdier than the others, with a soldier's pay.
    id: 'prop.citadel.war_trunk', name: 'War Trunk', biome: 'biome.crimson_citadel',
    hp: 20, radius: 0.45, material: 'wood', resist: { fire: -0.5, blood: 0.5 }, accent: 0xd8a24a,
    rewards: [
      { type: 'none', weight: 34 },
      { type: 'gold', weight: 40, min: 3, max: 6 },
      { type: 'mana', weight: 15, min: 30, max: 30 },
      { type: 'heal', weight: 4, min: 0.06, max: 0.06 },
      { type: 'boon', weight: 6 },
      { type: 'sigil', weight: 1, min: 2, max: 2 },
    ],
  },
  {
    // Heals, always: the only clean water in the fortress, and the only pale light.
    id: 'prop.citadel.surgeon_basin', name: "Surgeon's Basin", biome: 'biome.crimson_citadel',
    hp: 12, radius: 0.42, material: 'silver', resist: { lightning: -0.5, light: 0.5 }, accent: 0x9fe8ff,
    rewards: [{ type: 'heal', weight: 100, min: 0.12, max: 0.12 }],
  },
  {
    // Explosive: the Bloodfont, casked under pressure. Foes caught in it are left bleeding.
    id: 'prop.citadel.blood_cask', name: 'Blood Cask', biome: 'biome.crimson_citadel',
    hp: 1, radius: 0.45, material: 'cask', resist: {}, accent: 0xff2a3c,
    rewards: [
      { type: 'none', weight: 60 },
      { type: 'gold', weight: 40, min: 3, max: 6 },
    ],
    blast: { fuse: 0.75, radius: 2.8, effect: { kind: 'explosion', enemyDamage: 42, playerDamage: 15, element: 'blood' } },
  },
  {
    // Plain: a study abandoned mid-sentence. The most mana of any plain object: scholars left more thought than coin.
    id: 'prop.ruins.reading_desk', name: 'Reading Desk', biome: 'biome.arcane_ruins',
    hp: 18, radius: 0.45, material: 'paper', resist: { fire: -0.5, arcane: 0.5 }, accent: 0xffcf8a,
    rewards: [
      { type: 'none', weight: 33 },
      { type: 'gold', weight: 38, min: 3, max: 6 },
      { type: 'mana', weight: 18, min: 30, max: 30 },
      { type: 'heal', weight: 4, min: 0.06, max: 0.06 },
      { type: 'boon', weight: 6 },
      { type: 'sigil', weight: 1, min: 2, max: 2 },
    ],
  },
  {
    // Heals, always: the ink the Archivist could not use, because what it writes comes true.
    id: 'prop.ruins.ink_well', name: 'Ink Well of Light', biome: 'biome.arcane_ruins',
    hp: 12, radius: 0.42, material: 'ink', resist: { shadow: -0.5, light: 0.5 }, accent: 0xffe6a0,
    rewards: [{ type: 'heal', weight: 100, min: 0.12, max: 0.12 }],
  },
  {
    // Dangerous: hands the spell on in five directions. Aim it and stand where you struck from.
    id: 'prop.ruins.unstable_prism', name: 'Unstable Prism', biome: 'biome.arcane_ruins',
    hp: 1, radius: 0.45, material: 'crystal', resist: {}, accent: 0xe79aff,
    rewards: [
      { type: 'none', weight: 60 },
      { type: 'gold', weight: 40, min: 3, max: 6 },
    ],
    blast: { fuse: 0.7, radius: 5.5, effect: { kind: 'split', rays: 5, length: 5.5, width: 0.4, enemyDamage: 48, playerDamage: 15, element: 'arcane' } },
  },
  {
    // Plain: thread it has already pulled out of other places. The most boons of any plain object: the thread remembers.
    id: 'prop.void.thread_spool', name: 'Thread Spool', biome: 'biome.void_dimension',
    hp: 18, radius: 0.45, material: 'thread', resist: { fire: -0.5, gravity: 0.5 }, accent: 0xc8a8ff,
    rewards: [
      { type: 'none', weight: 33 },
      { type: 'gold', weight: 38, min: 3, max: 6 },
      { type: 'mana', weight: 15, min: 30, max: 30 },
      { type: 'heal', weight: 4, min: 0.06, max: 0.06 },
      { type: 'boon', weight: 9 },
      { type: 'sigil', weight: 1, min: 2, max: 2 },
    ],
  },
  {
    // Heals, always: the only warm light the Void grew by itself.
    id: 'prop.void.star_seed', name: 'Star Seed', biome: 'biome.void_dimension',
    hp: 12, radius: 0.42, material: 'star', resist: { shadow: -0.5, light: 0.5 }, accent: 0xffe9a8,
    rewards: [{ type: 'heal', weight: 100, min: 0.12, max: 0.12 }],
  },
  {
    // Dangerous: gathers the room before it hurts it. Light it, walk out, and let the foes stay.
    id: 'prop.void.collapsing_knot', name: 'Collapsing Knot', biome: 'biome.void_dimension',
    hp: 1, radius: 0.45, material: 'knot', resist: {}, accent: 0xff5aa8,
    rewards: [
      { type: 'none', weight: 60 },
      { type: 'gold', weight: 40, min: 3, max: 6 },
    ],
    blast: { fuse: 0.9, radius: 3.2, effect: { kind: 'collapse', pull: 3, enemyDamage: 40, playerDamage: 14, element: 'gravity', knockback: 14 } },
  },
];

export const PROP_BY_ID = new Map<string, PropDef>(PROPS.map((p) => [p.id, p]));

export function getProp(id: PropKindId): PropDef {
  const def = PROP_BY_ID.get(id);
  if (!def) throw new Error(`Unknown object ${id}`);
  return def;
}

// ---------------------------------------------------------------- placement

/** Room types that may hold objects: never a boss or secret room, the shop, the Prison Heart or the Hearth. */
export type PropRoomType = 'start' | 'combat' | 'elite' | 'treasure' | 'event';

export interface PropTable {
  /** Plain objects per room of each type, inclusive range. */
  readonly plain: Readonly<Record<PropRoomType, readonly [number, number]>>;
  readonly plainId: PropKindId;
  /** The healing object: this many per floor, each in a different fight room. */
  readonly healId: PropKindId;
  readonly healPerFloor: readonly [number, number];
  /** The dangerous object: chance per fight room, one at most. */
  readonly blastId: PropKindId;
  readonly blastChance: number;
}

/** A biome without a table has no objects. */
export const PROP_TABLES: Readonly<Record<string, PropTable>> = {
  'biome.forgotten_forest': {
    plain: { start: [2, 2], combat: [1, 2], elite: [2, 3], treasure: [1, 1], event: [1, 1] },
    plainId: 'prop.forest.cocoon',
    healId: 'prop.forest.sap_bloom', healPerFloor: [1, 2],
    blastId: 'prop.forest.sporeswell', blastChance: 0.4,
  },
  'biome.abyssal_catacombs': {
    plain: { start: [2, 2], combat: [1, 2], elite: [2, 3], treasure: [2, 2], event: [1, 1] },
    plainId: 'prop.catacombs.votive_jar',
    healId: 'prop.catacombs.candle_shrine', healPerFloor: [1, 2],
    blastId: 'prop.catacombs.cracked_bell', blastChance: 0.4,
  },
  'biome.crimson_citadel': {
    plain: { start: [2, 2], combat: [1, 2], elite: [2, 3], treasure: [2, 2], event: [1, 1] },
    plainId: 'prop.citadel.war_trunk',
    healId: 'prop.citadel.surgeon_basin', healPerFloor: [1, 2],
    blastId: 'prop.citadel.blood_cask', blastChance: 0.4,
  },
  'biome.arcane_ruins': {
    plain: { start: [2, 2], combat: [1, 2], elite: [2, 3], treasure: [2, 2], event: [1, 1] },
    plainId: 'prop.ruins.reading_desk',
    healId: 'prop.ruins.ink_well', healPerFloor: [1, 2],
    blastId: 'prop.ruins.unstable_prism', blastChance: 0.4,
  },
  'biome.void_dimension': {
    plain: { start: [2, 2], combat: [1, 2], elite: [2, 3], treasure: [2, 2], event: [1, 1] },
    plainId: 'prop.void.thread_spool',
    healId: 'prop.void.star_seed', healPerFloor: [1, 2],
    blastId: 'prop.void.collapsing_knot', blastChance: 0.4,
  },
};

/** Distances in tiles between an object's center and what it must stay clear of. */
export const PROP_PLACEMENT = {
  doorClearance: 3.5,
  /** The fight center, where room rewards also land. */
  centerClearance: 2.5,
  spawnClearance: 1.2,
  spacing: 1.3,
  /** Largest offset from the tile center, so a wall never reads as a row of identical slots. */
  jitter: 0.07,
  /** Least walkable tiles among the eight around it: objects keep out of narrow passages. */
  minOpenNeighbors: 5,
  maxPerFloor: 32,
  /** How many tiles in from a room's outline a chasm still counts as its edge, and objects stand along it. */
  brink: 3,
} as const;

/** How objects react to bodies. */
export const PROP_RULES = {
  /** Extra reach of a dash or a charging enemy: it shatters any object it passes. */
  bodyReach: 0.2,
  /** Damage of a dash or a charge: breaks everything in one pass. */
  bodyDamage: 1000,
  /** A blast keeps full damage inside this share of its radius, then falls to `edge`. */
  blastCore: 0.5,
  blastEdge: 0.6,
} as const;

// ---------------------------------------------------------------- boons

/** A short upgrade found in objects. Taking the same one again restarts its time; it never stacks. */
export interface BoonDef {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly duration: number;
  readonly modifiers: readonly StatModifier[];
}

export const BOONS: readonly BoonDef[] = [
  { id: 'boon.quick_sap', name: 'Quick Sap', description: 'Move 12% faster.', duration: 20, modifiers: [{ stat: 'moveSpeed', op: 'mul', value: 1.12 }] },
  { id: 'boon.deep_thread', name: 'Deep Thread', description: 'Mana returns 35% faster.', duration: 20, modifiers: [{ stat: 'manaRegen', op: 'mul', value: 1.35 }] },
];

export const BOON_BY_ID = new Map(BOONS.map((b) => [b.id, b]));

export function getBoon(id: string): BoonDef {
  const def = BOON_BY_ID.get(id);
  if (!def) throw new Error(`Unknown boon ${id}`);
  return def;
}
