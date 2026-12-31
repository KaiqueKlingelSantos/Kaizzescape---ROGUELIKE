import { RUN_PLAN, type FloorPlan } from './runPlan';
import type { StatModifier } from './relics';

/**
 * The Weavers' Hearth (spec `docs/specs/HUB_AND_PROGRESSION.md`): the hub between expeditions, its seams (one per
 * biome, opened in order by first clears), the Threadsmith's forge and the Echo Peddler's supplies. Pure data;
 * the rules live in `meta/hearth.ts`.
 */

/** The hub's own biome id: a floor of kind 'hub', never part of a run plan. */
export const HEARTH_BIOME_ID = 'biome.hearth';

export interface SeamDef {
  /** Biome the seam leads to (one biome floor per expedition, spec D1). */
  biomeId: string;
  /** Difficulty tier: the biome's index in `RUN_PLAN`, so tier k scales like floor k + 1 of the Traversal (spec D4). */
  tier: number;
  /** The biome that must be cleared first (null: open from the start). */
  requires: string | null;
  /** Echoes paid once, on the first clear (spec D7). */
  firstClearEchoes: number;
}

export const EXPEDITION = {
  /** First-clear bonus: base + perTier × tier (spec D7). */
  firstClearBase: 25,
  firstClearPerTier: 15,
  /**
   * Echoes for every clear, × tier: later biomes take longer, so without it the Forest was the best farm by far
   * (31 Echoes per minute against 17 in the Void, measured with the autopilot).
   */
  clearPerTier: 8,
  /**
   * Catch-up kit for tier k (spec D4b): the loot a run would have found on its first k floors. Starting values,
   * tuned with the autopilot sweep in step H5.
   */
  kit: {
    sigilChoicesPerTier: 1,
    maxSigilChoices: 3,
    /** One relic choice every `tiersPerRelicChoice` tiers. */
    tiersPerRelicChoice: 2,
    goldPerTier: 40,
    /** On top, for a world that is only its boss (the Prison Heart): what its rooms would have given on the way. */
    noRooms: { sigilChoices: 1, relicChoices: 1 },
  },
  /** Loom slots never exceed this, whatever the upgrades (the Loom screen is laid out for up to 8). */
  maxLoomSlots: 8,
} as const;

/** The seams in run order, derived from `RUN_PLAN` so the two can never disagree. */
export const SEAMS: readonly SeamDef[] = RUN_PLAN.map((f, i) => ({
  biomeId: f.biomeId,
  tier: i,
  requires: i === 0 ? null : RUN_PLAN[i - 1].biomeId,
  firstClearEchoes: EXPEDITION.firstClearBase + EXPEDITION.firstClearPerTier * i,
}));

export const SEAM_BY_BIOME: ReadonlyMap<string, SeamDef> = new Map(SEAMS.map((s) => [s.biomeId, s]));

/** The Traversal (spec D3): today's continuous run, opened once the last seam's biome is cleared. */
export const TRAVERSAL = {
  id: 'seam.traversal',
  requires: RUN_PLAN[RUN_PLAN.length - 1].biomeId,
} as const;

/** What one level of a Hearth upgrade does. */
export type HearthEffect =
  | { kind: 'stats'; modifiers: StatModifier[] }
  | { kind: 'loomSlot' }
  | { kind: 'startGold'; amount: number }
  | { kind: 'catalyst' }
  | { kind: 'sigilChoice' }
  | { kind: 'relicChoice' };

export type HearthVendor = 'forge' | 'peddler';

export interface HearthUpgrade {
  id: string;
  vendor: HearthVendor;
  name: string;
  description: string;
  /** Effect of each level (levels stack). */
  effect: HearthEffect;
  /** Echo cost of each level, in order; its length is the level cap. */
  costs: readonly number[];
  /** Applies to the Traversal too (options, not power: spec §4.4). Forge gear always applies. */
  traversal: boolean;
}

export const HEARTH_UPGRADES: readonly HearthUpgrade[] = [
  // The Forge (Garrow Vane, the Threadsmith): gear, capped vertical power. Few levels, each one felt (PRG-4).
  {
    id: 'forge.thread_mail', vendor: 'forge', name: 'Thread Mail', description: 'Take 9% less damage.',
    effect: { kind: 'stats', modifiers: [{ stat: 'damageTakenMul', op: 'mul', value: 0.91 }] }, costs: [190], traversal: true,
  },
  {
    id: 'forge.honed_needle', vendor: 'forge', name: 'Honed Needle', description: '+6 strike damage per level.',
    effect: { kind: 'stats', modifiers: [{ stat: 'strikeDamage', op: 'add', value: 6 }] }, costs: [35, 120], traversal: true,
  },
  {
    id: 'forge.tempered_reservoir', vendor: 'forge', name: 'Tempered Reservoir', description: '+20 max mana.',
    effect: { kind: 'stats', modifiers: [{ stat: 'maxMana', op: 'add', value: 20 }] }, costs: [120], traversal: true,
  },
  {
    id: 'forge.loom_brace', vendor: 'forge', name: 'Loom Brace', description: '+1 Loom slot (8 at most).',
    effect: { kind: 'loomSlot' }, costs: [180], traversal: true,
  },
  // The Peddler (Sel Marrow, the Echo Peddler): expedition supplies, options over power.
  {
    id: 'shop.purse', vendor: 'peddler', name: "Traveler's Purse", description: 'Start every run with 25 more gold per level.',
    effect: { kind: 'startGold', amount: 25 }, costs: [20, 40, 60], traversal: true,
  },
  {
    id: 'shop.catalyst', vendor: 'peddler', name: 'Spare Catalyst', description: 'Start every run with a fusion catalyst.',
    effect: { kind: 'catalyst' }, costs: [90], traversal: true,
  },
  {
    id: 'shop.pathfinder', vendor: 'peddler', name: "Pathfinder's Choice", description: 'The first room of an expedition offers a sigil choice.',
    effect: { kind: 'sigilChoice' }, costs: [70], traversal: false,
  },
  {
    id: 'shop.heirloom', vendor: 'peddler', name: 'Heirloom Choice', description: 'The first room of an expedition offers a relic choice.',
    effect: { kind: 'relicChoice' }, costs: [150], traversal: false,
  },
];

export const HEARTH_UPGRADE_BY_ID: ReadonlyMap<string, HearthUpgrade> = new Map(HEARTH_UPGRADES.map((u) => [u.id, u]));

/** The plan of an expedition into one biome: that biome's floor, at its tier. */
export function expeditionPlan(biomeId: string): FloorPlan[] {
  const seam = SEAM_BY_BIOME.get(biomeId);
  const entry = RUN_PLAN.find((f) => f.biomeId === biomeId);
  if (!seam || !entry) throw new Error(`No seam leads to ${biomeId}`);
  return [{ biomeId, kind: entry.kind, tier: seam.tier }];
}

// ---------------------------------------------------------------- the Hearth floor (spec H3, D11)

/** The hub's run plan: one floor of kind 'hub' (a World needs a RunState; nothing in the Hearth ends a run). */
export const HEARTH_PLAN: FloorPlan[] = [{ biomeId: HEARTH_BIOME_ID, kind: 'hub' }];

export type HearthStationKind = 'forge' | 'peddler' | 'starTable' | 'hall' | 'codex' | 'seam';

/** A place in the Hearth the player walks up to: Interact there opens its screen (presentation, steps H3b–H5). */
export interface HearthStationDef {
  id: string;
  kind: HearthStationKind;
  /** The character that marks the station's spot in `HEARTH_LAYOUT`. */
  glyph: string;
  /** What a seam leads to: a biome id, or the Traversal's id. Null for the other stations. */
  target: string | null;
}

/**
 * The stations (spec D8, D9, D13): Garrow Vane's forge, Sel Marrow's stall, the Star Table (Constellation), the Hall
 * of Weavers (3D select) and the seams, one per biome in `RUN_PLAN` order (glyphs 1–6, derived from `SEAMS`) and the
 * Traversal (glyph T).
 */
export const HEARTH_STATIONS: readonly HearthStationDef[] = [
  { id: 'station.forge', kind: 'forge', glyph: 'F', target: null },
  { id: 'station.peddler', kind: 'peddler', glyph: 'P', target: null },
  { id: 'station.star_table', kind: 'starTable', glyph: 'S', target: null },
  { id: 'station.hall', kind: 'hall', glyph: 'H', target: null },
  { id: 'station.codex', kind: 'codex', glyph: 'C', target: null },
  ...SEAMS.map((s, i) => ({ id: `station.seam.${s.biomeId.replace(/^biome\./, '')}`, kind: 'seam' as const, glyph: String(i + 1), target: s.biomeId })),
  { id: 'station.seam.traversal', kind: 'seam', glyph: 'T', target: TRAVERSAL.id },
];

export const HEARTH_STATION_BY_ID: ReadonlyMap<string, HearthStationDef> = new Map(HEARTH_STATIONS.map((s) => [s.id, s]));

/** Layout rules the floor validator enforces (world/hub.ts). Distances in meters (1 tile = 1 m), between tile centers. */
export const HEARTH_RULES = {
  /** Two stations' prompts never compete: more than twice the interact radius (ROOMS.interactRadius 1.7) apart. */
  minStationSpacing: 4,
  /** The arrival spot is outside every station's prompt. */
  arrivalClearance: 5,
} as const;

/**
 * The Hearth's authored layout (1 tile = 1 m; row = y, column = x). `#` wall, `.` floor, `o` a prop's footprint
 * (an obstacle: cabin, forge, anvil, stall, crate, Star Table, the Hall's facade, a seam's veil, the hearth fire, and
 * the two NPCs, Garrow Vane at the anvil and Sel Marrow at the stall; `HEARTH_PROPS` says which is which),
 * `@` the arrival, and each station's glyph on the floor tile where its prompt sits.
 *
 * Composed for the isometric camera (ISO yaw 45°: the map's north-west is the top of the screen): the seams arc over
 * the top of the plaza, the forge sits on the left, the Peddler on the right, the Star Table and the Hall below them,
 * and the arrival at the bottom, south-east of the hearth fire. Original layout; it copies no other game's hub.
 */
export const HEARTH_LAYOUT: readonly string[] = [
  '#####################################',
  '#####################################',
  '###############......################',
  '############o..ooo..ooo..############',
  '###########o....6....T....###########',
  '########..o.5.............###########',
  '########o.................###########',
  '#######o.....................########',
  '#####.o.4....................o#######',
  '#####.......................oo#######',
  '#####o....................P....######',
  '####o..........................o#####',
  '###o.3........................#######',
  '###........................##########',
  '###.........................#########',
  '###o.....................o..#########',
  '###o2..................C....#....####',
  '###o.............oo..............####',
  '##...............oo..............####',
  '##...........................H..ooo##',
  '##.o............................ooo##',
  '###o1...........................ooo##',
  '###o..................@....##########',
  '###........................##########',
  '###.......................###########',
  '####..o..................############',
  '#######...F.............#############',
  '#######....o##........###############',
  '#######....o#####.....###############',
  '########ooo#####...S..###############',
  '########ooo#####......###############',
  '########ooo#####...oo################',
  '################...oo################',
  '#####################################',
  '#####################################',
];

export type HearthPropKind =
  | 'seamVeil' | 'forge' | 'anvil' | 'cabin' | 'stall' | 'crate' | 'hallFacade' | 'starTable' | 'hearthFire' | 'threadsmith' | 'peddler' | 'gateFoot' | 'lectern';

/** What stands on a block of `o` tiles in `HEARTH_LAYOUT` (presentation: render/hearthView.ts builds it). */
export interface HearthPropDef {
  kind: HearthPropKind;
  /** Footprint in tiles: the top-left tile, then width (x) and height (y). */
  x: number;
  y: number;
  w: number;
  h: number;
  /** The station the prop dresses (a veil its seam, the anvil the forge), or null for the hearth fire and crates. */
  station: string | null;
}

/** Each seam's veil, on the wall side of its prompt tile (keyed by the station's glyph). */
const VEIL_TILES: Readonly<Record<string, readonly [number, number]>> = {
  '1': [3, 21], '2': [3, 16], '3': [4, 11], '4': [7, 7], '5': [11, 4], '6': [16, 3], T: [21, 3],
};

/** The tiles the two feet of each gate stand on, beside its opening. */
const GATE_FEET: Readonly<Record<string, ReadonlyArray<readonly [number, number]>>> = {
  '1': [[3, 22], [3, 20]],
  '2': [[3, 17], [3, 15]],
  '3': [[3, 12], [5, 10]],
  '4': [[6, 8], [8, 6]],
  '5': [[10, 5], [12, 3]],
  '6': [[15, 3], [17, 3]],
  T: [[20, 3], [22, 3]],
};

/**
 * The props on the Hearth's `o` tiles: every `o` tile belongs to exactly one prop (tests/hub.test.ts). Garrow Vane
 * (the Threadsmith) works the anvil beside the forge's prompt and Sel Marrow (the Peddler) stands at the stall's
 * counter; both are 1×1 and solid, within reach of their station's prompt.
 */
export const HEARTH_PROPS: readonly HearthPropDef[] = [
  ...HEARTH_STATIONS.filter((s) => s.kind === 'seam').map((s) => {
    const [x, y] = VEIL_TILES[s.glyph];
    return { kind: 'seamVeil' as const, x, y, w: 1, h: 1, station: s.id };
  }),
  ...HEARTH_STATIONS.filter((s) => s.kind === 'seam').flatMap((s) => GATE_FEET[s.glyph].map(([x, y]) => ({ kind: 'gateFoot' as const, x, y, w: 1, h: 1, station: s.id }))),
  { kind: 'forge', x: 6, y: 25, w: 1, h: 1, station: 'station.forge' },
  { kind: 'anvil', x: 11, y: 28, w: 1, h: 1, station: 'station.forge' },
  { kind: 'cabin', x: 8, y: 29, w: 3, h: 3, station: 'station.forge' },
  { kind: 'threadsmith', x: 11, y: 27, w: 1, h: 1, station: 'station.forge' },
  { kind: 'stall', x: 29, y: 8, w: 1, h: 2, station: 'station.peddler' },
  { kind: 'crate', x: 31, y: 11, w: 1, h: 1, station: null },
  { kind: 'peddler', x: 28, y: 9, w: 1, h: 1, station: 'station.peddler' },
  { kind: 'hallFacade', x: 32, y: 19, w: 3, h: 3, station: 'station.hall' },
  { kind: 'starTable', x: 19, y: 31, w: 2, h: 2, station: 'station.star_table' },
  { kind: 'lectern', x: 25, y: 15, w: 1, h: 1, station: 'station.codex' },
  { kind: 'hearthFire', x: 17, y: 17, w: 2, h: 2, station: null },
];
