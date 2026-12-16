/**
 * Room shapes (World Evolution W3b, docs/world/PROCEDURAL_GENERATION.md §4). A biome lists, per room type, the
 * shapes its rooms draw from (weighted). The Forest pilot shapes its combat and elite rooms only; every other biome
 * and room type keeps its rectangle, so their floors stay exactly as before.
 *
 * Shape vocabulary (masks in src/world/roomShapes.ts):
 * - glade: rounded notches cut into the four corners (walls): the room reads as a clearing, not a box.
 * - grove: two colonnades of single trunk pillars (obstacles) along the long axis, kept off the center.
 * - ridge: a root ridge (obstacles) across the room, off center, broken by two gaps.
 * - hollow: the long walls step inward, leaving alcoves to duck into.
 */
export type RoomShapeId = 'glade' | 'grove' | 'ridge' | 'hollow';

/** Room types a shape table can name (fight rooms only in the pilot). */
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

export const ROOM_SHAPES: Readonly<Record<string, Readonly<Partial<Record<ShapedRoomType, readonly RoomShapeEntry[]>>>>> = {
  'biome.forgotten_forest': { combat: FOREST_FIGHT, elite: FOREST_FIGHT },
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
  minCore: { glade: 8, grove: 5, ridge: 8, hollow: 10 },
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
} as const;
