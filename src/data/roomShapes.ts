/**
 * Room shapes (World Evolution W3b, docs/world/PROCEDURAL_GENERATION.md §4). A biome lists, per room type, the
 * shapes its rooms draw from (weighted). Only combat and elite rooms are shaped; a biome without a table keeps its
 * rectangles, so its floors stay exactly as before. No shape is shared between biomes.
 *
 * Forest (masks in src/world/roomShapes.ts):
 * - glade: rounded notches cut into the four corners (walls): the room reads as a clearing, not a box.
 * - grove: two colonnades of single trunk pillars (obstacles) along the long axis, kept off the center.
 * - ridge: a root ridge (obstacles) across the room, off center, broken by two gaps.
 * - hollow: the long walls step inward, leaving alcoves to duck into.
 * Catacombs:
 * - nave: two mirrored rows of columns, some of them joined by low tomb walls: three aisles.
 * - apse: one end of the room rounded like a chapel, with an altar tomb in it; the other end stays square.
 * - flooded: one side of the room lies under Black Water, with drowned columns; dry causeways lead to every door.
 * Citadel (docs/world-map-overhaul/PROJETO.md §2, with the two below):
 * - crosshall: a block of the fortress fills each corner, so the room is a cross.
 * - cloister: posts stand two steps in from the walls around an open court, breastworks closing some spans.
 * - siege: two breastworks, one each side of the center, held to opposite walls: crossing the room is an S.
 * Ruins:
 * - stacks: long rows of shelves with cross aisles.
 * - rotunda: the corners cut on the slant, and a ring of benches with four ways in around the open center.
 * - carrels: partitions out from both long walls, leaving study cells between them.
 * Void (chasm, Tile.Rift: feet stop, wings, shots and sight pass, the dash crosses):
 * - islands: two channels cut the room in three, joined by bridges.
 * - brokenring: a moat around the center, with bridges.
 * - torn: the edge of the room bitten away.
 * Boss arenas (PROJETO.md §5): one per boss, fixed. Corners outside the fighting circle, and the cover inside it.
 * Quiet rooms (PROJETO.md §6): one outline per world; the kind of room says how deep its corners go and what stands in it.
 */
export type RoomShapeId =
  | 'glade' | 'grove' | 'ridge' | 'hollow' | 'nave' | 'apse' | 'flooded'
  | 'crosshall' | 'cloister' | 'siege' | 'stacks' | 'rotunda' | 'carrels' | 'islands' | 'brokenring' | 'torn'
  | ArenaShapeId | QuietShapeId;
export type ArenaShapeId = 'rootring' | 'belfry' | 'throneward' | 'observatory' | 'unmoored';
export type QuietShapeId = 'glen' | 'chapel' | 'guardroom' | 'cabinet' | 'flotsam';
export type QuietRoomType = 'start' | 'treasure' | 'shop' | 'event';

/** Room types a shape table can name: all but the secret room, which has a scene of its own. */
export type ShapedRoomType = 'combat' | 'elite' | 'boss' | QuietRoomType;

export interface RoomShapeEntry {
  readonly id: RoomShapeId;
  readonly weight: number;
}

const FOREST_FIGHT: readonly RoomShapeEntry[] = [
  { id: 'glade', weight: 1 },
  { id: 'grove', weight: 1 },
  { id: 'ridge', weight: 1 },
  { id: 'hollow', weight: 1 },
];

const CATACOMB_FIGHT: readonly RoomShapeEntry[] = [
  { id: 'nave', weight: 1 },
  { id: 'apse', weight: 1 },
  { id: 'flooded', weight: 1 },
];

/** Weights make up for the shapes a room with many doors rules out more often, so each is met about as much. */
const table = (weights: Partial<Record<RoomShapeId, number>>): readonly RoomShapeEntry[] => Object.entries(weights).map(([id, weight]) => ({ id: id as RoomShapeId, weight }));
const CITADEL_FIGHT = table({ crosshall: 1, cloister: 2.4, siege: 0.8 });
const RUINS_FIGHT = table({ stacks: 1, rotunda: 1, carrels: 1 });
const VOID_FIGHT = table({ islands: 0.6, brokenring: 3, torn: 1.4 });

/** What a world gives its boss and its rooms without a fight. */
const calm = (arena: ArenaShapeId, quiet: QuietShapeId) => { const q = table({ [quiet]: 1 }); return { boss: table({ [arena]: 1 }), start: q, treasure: q, shop: q, event: q }; };

export const ROOM_SHAPES: Readonly<Record<string, Readonly<Partial<Record<ShapedRoomType, readonly RoomShapeEntry[]>>>>> = {
  'biome.forgotten_forest': { combat: FOREST_FIGHT, elite: FOREST_FIGHT, ...calm('rootring', 'glen') },
  'biome.abyssal_catacombs': { combat: CATACOMB_FIGHT, elite: CATACOMB_FIGHT, ...calm('belfry', 'chapel') },
  'biome.crimson_citadel': { combat: CITADEL_FIGHT, elite: CITADEL_FIGHT, ...calm('throneward', 'guardroom') },
  'biome.arcane_ruins': { combat: RUINS_FIGHT, elite: RUINS_FIGHT, ...calm('observatory', 'cabinet') },
  'biome.void_dimension': { combat: VOID_FIGHT, elite: VOID_FIGHT, ...calm('unmoored', 'flotsam') },
};

/** Tunables of the shape masks (tile units). */
export const SHAPE_RULES = {
  /**
   * Each door's approach stays open: `depth` tiles straight in from the door, `halfWidth` tiles either side of its
   * middle tile (the 3-tile door plus one), and anything within `radius` of a door tile (the opening's corners).
   */
  doorApproach: { depth: 5, halfWidth: 2, radius: 2.5 },
  /** No mask tile closer than this to the room center (the center is a fighting space and a validation point). */
  centerClear: 2.5,
  /** Tries per room before it is left a rectangle: each shape once in a weighted random order, then again in that order. */
  attempts: 6,
  /**
   * A try is kept only if the doors and the center left at least this share of the shape's main feature, and at
   * least `minCore` of its cells: a ridge or a stepped wall cut down to a few stubs no longer reads as one.
   */
  minKept: 0.6,
  minCore: {
    glade: 8, grove: 5, ridge: 8, hollow: 10, nave: 5, apse: 6, flooded: 18,
    crosshall: 24, cloister: 6, siege: 7, stacks: 10, rotunda: 20, carrels: 10, islands: 18, brokenring: 14, torn: 18,
    rootring: 30, belfry: 30, throneward: 30, observatory: 30, unmoored: 30,
    glen: 3, chapel: 3, guardroom: 3, cabinet: 3, flotsam: 3,
  },
  glade: {
    /** Notch radius as a share of sqrt(w × h), then jittered per corner; clamped to [min, max]. */
    radiusPerSize: 0.2,
    jitter: 0.6,
    min: 2,
    max: 4.6,
  },
  grove: {
    /** Pillar spacing along a colonnade. */
    spacing: 3,
    /** Distance of each colonnade from the center line, drawn in [min, max]. */
    offset: [3, 4] as const,
    /** Small corner notches (radius) so the room edge is not a perfect box. */
    notch: 2.4,
  },
  ridge: {
    thickness: 2,
    /** Distance of the ridge from the center line, drawn in [min, max] (and kept inside the room). */
    offset: [3, 5] as const,
    gaps: 2,
    gapWidth: 3,
    notch: 2,
  },
  hollow: {
    /** How far the long walls step inward. */
    depth: 2,
    /** Alcoves left open in the stepped walls, drawn in [min, max]. */
    alcoves: [2, 4] as const,
    alcoveWidth: [3, 4] as const,
  },
  nave: {
    spacing: 3,
    /** Distance of both rows from the center line, drawn in [min, max]. */
    offset: [3, 4] as const,
    /** Chance that a low tomb wall fills the span between two columns; never two spans in a row. */
    wallChance: 0.4,
  },
  apse: {
    /** Depth of the rounded end: half the room's width, but at most this share of its length. */
    maxDepthShare: 0.45,
    /** Free rows between the end wall and the altar, and the altar's half width. */
    altarInset: 2,
    altarHalf: 1,
  },
  flooded: {
    /** The water reaches the wall and covers at most `maxDepth` rows, starting no closer to the center line than `start`. */
    start: 2,
    maxDepth: 6,
    /** Chance that the shoreline steps back one tile at a position. */
    ragged: 0.35,
    /** Half width of the dry causeway to a door on the flooded side. */
    causeway: 1,
    /** Drowned columns: spacing, and the row they stand in, from the shoreline. */
    columnSpacing: 4,
    columnRow: 2,
  },
  crosshall: {
    /** Side of a corner block as a share of the room's, clamped to [min, max]. */
    share: 0.24,
    min: 3,
    max: 4,
  },
  cloister: {
    /** Steps from the wall to the posts, and from post to post. */
    inset: 2,
    spacing: 3,
    /** Chance that a breastwork closes the span between two posts; never two spans in a row. */
    wallChance: 0.45,
  },
  siege: {
    offset: [3, 4] as const,
    /** Share of the room each breastwork crosses. */
    reach: 0.6,
  },
  stacks: {
    /** Rows of shelves this far from the center line, on both sides, where they fit. */
    offsets: [3, 6] as const,
    /** Shelves in a row, then the aisle that crosses it. */
    length: 4,
    aisle: 2,
  },
  rotunda: {
    /** Size of the slanted cut at each corner, as a share of the room's short side. */
    cut: 0.32,
    /** Radius of the ring as a share of the short side, clamped to [min, max]; ways in are 2 × `way` + 1 tiles wide. */
    ring: 0.27,
    min: 3.5,
    max: 4.6,
    way: 1,
  },
  carrels: { depth: 3, spacing: 4 },
  islands: {
    offset: [3, 4] as const,
    thickness: 2,
    /** Chance that the channel steps aside at a position, and the bridges across each. */
    ragged: 0.3,
    bridges: 2,
    bridgeWidth: 3,
  },
  brokenring: {
    inner: 3.2,
    width: 1.7,
    bridges: 2,
    /** Half width of a bridge. */
    bridgeHalf: 1.3,
  },
  torn: {
    /** How deep the bites go, in tiles, and how many tiles pass between one depth and the next along the edge. */
    depth: [0, 3.1] as const,
    step: 3,
  },
  /**
   * Boss arenas. `corner`: how much of each corner is taken, in tiles. `cover`: the obstacles of the corner toward -x -y,
   * as steps from the middle of the arena; the others mirror it. The last `posts` of them stand alone as columns.
   */
  arena: {
    clear: 11,
    rootring: { corner: 12.1, cover: [[-8, -4], [-6, -6], [-4, -8]], posts: 3 },
    belfry: { corner: 4, cover: [[-8, -6], [-7, -6], [-6, -6], [-6, -8]], posts: 1 },
    throneward: { corner: 3, cover: [[-7, -7], [-6, -7], [-7, -6], [-5, -7]], posts: 0 },
    observatory: { corner: 6, cover: [[-7, -5], [-5, -7], [-7, -7]], posts: 3 },
    unmoored: { corner: 11.6, cover: [[-7, -6], [-5, -8], [-8, -4]], posts: 3 },
  },
  /**
   * Quiet rooms. `corner`: how deep the corners go; along the two far walls they leave `wall` tiles for the room's
   * landmark. `posts`: columns this far from the middle on both axes, or none.
   */
  quiet: {
    wall: 6,
    start: { corner: 3, posts: 0 },
    treasure: { corner: 3, posts: 0 },
    shop: { corner: 2, posts: 0 },
    event: { corner: 1, posts: 3 },
  },
  /** A hazard patch keeps this many tiles from a chasm: the two are holes that mean different things. */
  chasmApart: 2,
} as const;

/** How each world joins its rooms (docs/world-map-overhaul/PROJETO.md §7). The Prison Heart is drawn by hand. */
export type WayStyle = 'trail' | 'niches' | 'post' | 'gallery' | 'bridge';
export const WAY_STYLES: Readonly<Record<string, WayStyle>> = {
  'biome.forgotten_forest': 'trail',
  'biome.abyssal_catacombs': 'niches',
  'biome.crimson_citadel': 'post',
  'biome.arcane_ruins': 'gallery',
  'biome.void_dimension': 'bridge',
};

export const WAY_RULES = {
  /** Nothing changes closer than this (tiles) to a door. */
  door: 2,
  /** Trail: how long a wide stretch and the pause after it are, [least, most]. */
  trail: { wide: [2, 4], narrow: [1, 3] },
  /** Niches: one tile every this many, on a grid of the whole floor so that both sides face each other. */
  niches: 3,
  /** Guard post: how far from the middle of the way it reaches. */
  post: 3,
  /** Gallery: least length worth building, how deep the aisle is, and a column every so many tiles. */
  gallery: { length: 5, deep: 2, column: 3 },
  /** Bridge: how long a bite is, and the whole ground left before the next. */
  bridge: { bite: [2, 3], whole: [2, 3] },
} as const;
