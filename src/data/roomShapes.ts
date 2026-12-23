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
 */
export type RoomShapeId = 'glade' | 'grove' | 'ridge' | 'hollow' | 'nave' | 'apse' | 'flooded';

/** Room types a shape table can name (fight rooms only). */
export type ShapedRoomType = 'combat' | 'elite';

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

export const ROOM_SHAPES: Readonly<Record<string, Readonly<Partial<Record<ShapedRoomType, readonly RoomShapeEntry[]>>>>> = {
  'biome.forgotten_forest': { combat: FOREST_FIGHT, elite: FOREST_FIGHT },
  'biome.abyssal_catacombs': { combat: CATACOMB_FIGHT, elite: CATACOMB_FIGHT },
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
  minCore: { glade: 8, grove: 5, ridge: 8, hollow: 10, nave: 5, apse: 6, flooded: 18 },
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
} as const;
