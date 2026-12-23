import type { RoomType } from '../world/dungeon';

/**
 * Sculpted environments (docs/visual-overhaul/BIOME_REDESIGN.md): how a biome's ground is made, what its localized
 * light looks like and which focal piece stands behind each room. A biome without a row keeps the older flat look.
 */
export interface SurfaceLook {
  /** Loose ground: two tones it drifts between, and what grows on it. */
  earth: readonly [number, number];
  growth: number;
  /** Paving slabs: two tones, one per slab. */
  slab: readonly [number, number];
  /** Share of stray slabs away from any path (0–1). */
  strayPaving: number;
  /** Paving at the heart of each room type (0–1): the worked floor tells a shrine from a wild clearing. */
  paving: Record<RoomType, number>;
  /** Light in the cracks of a hazard tile's ground. */
  hazardVein: { color: number; strength: number };
  /** Darkest value the ground takes at the foot of a wall. */
  contact: number;
  /** Localized light baked into the ground map: small living lights and lamp light. */
  cool: { color: number; strength: number };
  warm: { color: number; strength: number };
  /** Pool radius (tiles) and strength of one glowing plant or candle. */
  decorLight: { radius: number; strength: number };
  /**
   * Light the misty air gives every painted piece, on its shaded side: without it leaves and
   * walls turned from the key light fall to near black (WORLD_BOUNDARY_SYSTEM.md A1).
   */
  air: number;
  /** Shafts of light falling through the mist at some focal pieces. */
  shaft: { color: number; opacity: number };
}

export const SURFACE_LOOK: Record<string, SurfaceLook> = {
  'biome.forgotten_forest': {
    earth: [0x3a4232, 0x565240],
    growth: 0x4c6b3a,
    slab: [0x66705f, 0x7f8470],
    strayPaving: 0.1,
    paving: { start: 0.72, combat: 0.5, elite: 0.7, treasure: 0.85, shop: 0.4, event: 0.75, secret: 0.55, boss: 0.62 },
    hazardVein: { color: 0xff4a3c, strength: 0.32 },
    contact: 0.42,
    cool: { color: 0x59ffc0, strength: 0.95 },
    warm: { color: 0xffb060, strength: 2.1 },
    decorLight: { radius: 2.4, strength: 0.75 },
    air: 0x18292a,
    shaft: { color: 0xffe2b0, opacity: 0.11 },
  },
  // The Hearth is one swept court: paved almost everywhere, warm from the fire, lilac where the Weave is thin.
  'biome.hearth': {
    earth: [0x3c322c, 0x55463a],
    growth: 0x5c5038,
    slab: [0x6a5a4c, 0x84705c],
    strayPaving: 0.55,
    paving: { start: 0.9, combat: 0.9, elite: 0.9, treasure: 0.9, shop: 0.9, event: 0.9, secret: 0.9, boss: 0.9 },
    hazardVein: { color: 0xff4a3c, strength: 0 },
    contact: 0.4,
    cool: { color: 0xa88cff, strength: 0.95 },
    warm: { color: 0xff9a4c, strength: 2.0 },
    decorLight: { radius: 2, strength: 0.6 },
    air: 0x000000,
    shaft: { color: 0xffe2b0, opacity: 0.1 },
  },
};

/** Light that falls on the Hearth's ground from its fire, its forge and its seams (tiles; baked into the ground map). */
export const HEARTH_GROUND_LIGHT = {
  hearthFire: { radius: 9.5, strength: 1.3, warm: true },
  forge: { radius: 5, strength: 1, warm: true },
  stall: { radius: 4.5, strength: 0.8, warm: true },
  hallFacade: { radius: 5.5, strength: 0.8, warm: true },
  seamVeil: { radius: 3.6, strength: 1.3, warm: false },
} as const;

export type LandmarkId =
  | 'forest.gate' | 'forest.watcher' | 'forest.arcade' | 'forest.elder' | 'forest.antlerStele'
  | 'forest.waystone' | 'forest.reliquary' | 'forest.menhirs' | 'forest.hollowTree' | 'forest.springhead' | 'forest.heartTree';

export interface LandmarkLight { x: number; z: number; radius: number; strength: number; warm: boolean }

/**
 * A focal piece. It stands on the wall cells of one of the room's two far walls, facing the room (local +z), and
 * never on a walkable tile. Sizes in meters at scale 1; `x` and `z` of lights and shafts are local.
 */
export interface LandmarkSpec {
  id: LandmarkId;
  rooms: readonly RoomType[];
  /** The piece replaces the room's wall where it stands; otherwise it grows over the wall. */
  opens?: boolean;
  /** A small piece for rooms where no other fits. */
  fallback?: boolean;
  halfWidth: number;
  depth: number;
  height: number;
  lights: readonly LandmarkLight[];
  /** Local x of the light shafts that fall in front of it. */
  shafts: readonly number[];
}

const lamp = (x: number, z: number, radius = 4.2, strength = 0.9): LandmarkLight => ({ x, z, radius, strength, warm: true });
const glow = (x: number, z: number, radius = 4, strength = 0.9): LandmarkLight => ({ x, z, radius, strength, warm: false });

export const LANDMARKS: Record<string, readonly LandmarkSpec[]> = {
  'biome.forgotten_forest': [
    { id: 'forest.gate', rooms: ['start'], opens: true, halfWidth: 2.6, depth: 1.6, height: 4.4, lights: [lamp(-1.7, 1.2), lamp(1.7, 1.2)], shafts: [0.2] },
    { id: 'forest.watcher', rooms: ['combat'], halfWidth: 2.6, depth: 2.2, height: 3.8, lights: [glow(0, 1.4, 5, 0.8)], shafts: [-1.4] },
    { id: 'forest.arcade', rooms: ['combat'], opens: true, halfWidth: 3.4, depth: 1.4, height: 4.1, lights: [glow(-2.2, 1.2, 3.2, 0.7), lamp(1.2, 1.1, 3.6, 0.7)], shafts: [1.0, -0.9] },
    { id: 'forest.elder', rooms: ['combat', 'event'], halfWidth: 2.7, depth: 2.4, height: 5.5, lights: [glow(0.4, 1.3, 4.6, 0.85)], shafts: [] },
    { id: 'forest.waystone', rooms: ['combat', 'elite', 'boss'], opens: true, fallback: true, halfWidth: 1.1, depth: 1.1, height: 2.5, lights: [lamp(0.7, 1.1, 3.8, 0.9)], shafts: [] },
    { id: 'forest.antlerStele', rooms: ['elite'], opens: true, halfWidth: 2.2, depth: 1.6, height: 4.4, lights: [lamp(-1.6, 1.2, 4.4, 1), lamp(1.6, 1.2, 4.4, 1)], shafts: [] },
    { id: 'forest.reliquary', rooms: ['treasure'], opens: true, halfWidth: 2.2, depth: 1.8, height: 3.9, lights: [lamp(0, 1.4, 5.5, 1.1)], shafts: [0] },
    { id: 'forest.menhirs', rooms: ['event'], opens: true, halfWidth: 2.6, depth: 1.6, height: 3.4, lights: [glow(-1, 1.3, 4.4, 1), glow(1.2, 1.3, 4.4, 1)], shafts: [] },
    { id: 'forest.hollowTree', rooms: ['shop'], halfWidth: 2.4, depth: 2.4, height: 5.1, lights: [lamp(0, 1.5, 6, 1.2)], shafts: [] },
    { id: 'forest.springhead', rooms: ['secret'], halfWidth: 1.7, depth: 1.4, height: 2.6, lights: [glow(0, 1.2, 5, 1.2)], shafts: [] },
    { id: 'forest.heartTree', rooms: ['boss'], halfWidth: 4.4, depth: 3.6, height: 6.9, lights: [glow(0, 2.4, 9, 1), lamp(-4.2, 1.4, 5, 1), lamp(4.2, 1.4, 5, 1)], shafts: [-2.6, 2.8] },
  ],
};
