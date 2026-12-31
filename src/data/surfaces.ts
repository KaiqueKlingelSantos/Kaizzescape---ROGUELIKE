import type { RoomType } from '../world/dungeon';

/**
 * Sculpted environments (docs/visual-overhaul/BIOME_REDESIGN.md): how a biome's ground is made, what its localized
 * light looks like and which focal piece stands behind each room. A biome without a row keeps the older flat look.
 */
/**
 * A boss arena's floor (docs/visual-overhaul/BIOME_REDESIGN.md §11): one great figure centered on the room.
 * `radius`: where it ends (m). `tones`: its dark and pale stone, when not the biome's own `slab`. `inlay`: its light.
 */
export type ArenaFloor = { radius: number; tones?: readonly [number, number]; inlay: { color: number; strength: number } } & (
  /** Rings of plates (outer radii, m; plates per ring; which rings are wound with cable). */
  | { figure: 'reel'; rings: readonly number[]; plates: readonly number[]; wound: readonly number[] }
  | { figure: 'heartwood' | 'graves' | 'rose' | 'astrolabe' | 'whirl' }
);

/** The figure in a fight room's floor (docs/visual-overhaul/BIOME_REDESIGN.md §12), in the stone and light of `dais`. */
export type HeartFigure = 'wreath' | 'knell' | 'muster' | 'moons' | 'shards';

export interface SurfaceLook {
  /** Loose ground: two tones it drifts between, and what grows on it. */
  earth: readonly [number, number];
  growth: number;
  /** Paving slabs: two tones, one per slab. */
  slab: readonly [number, number];
  /** `field`: irregular stones (default). `dressed`: rows of cut slabs along the walls. `inlaid`: octagons with a dark stone (`slab[0]`) at each corner. `shattered`: large angular shards. `woven`: broad strips over and under one another. */
  laid?: 'field' | 'dressed' | 'inlaid' | 'shattered' | 'woven';
  /** Light from under the floor, in patches of its joints. */
  seam?: { color: number; strength: number };
  /** The great figure set into the boss room's floor (render/arenaFloors.ts). */
  dais?: ArenaFloor;
  /** The figure at the heart of each fight room (render/heartFloors.ts); needs `dais`. */
  heart?: HeartFigure;
  /** There is no ground beyond the rooms: a slow sky of clouds and stars lies there instead, unlit and without shadows. */
  abyss?: { deep: number; cloud: number; flare: number; star: number };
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
    dais: { figure: 'heartwood', radius: 9.8, tones: [0x48483a, 0x7b7862], inlay: { color: 0xa6e86a, strength: 0.42 } },
    heart: 'wreath',
  },
  // A paved crypt under a skin of bone dust. Candle light is violet and stays low; Black Water draws its own surface.
  'biome.abyssal_catacombs': {
    earth: [0x574c4c, 0x6c6058],
    growth: 0x7a6e5c,
    slab: [0x7a7060, 0x968a74],
    strayPaving: 0.62,
    paving: { start: 0.95, combat: 0.85, elite: 0.95, treasure: 0.95, shop: 0.9, event: 0.92, secret: 0.7, boss: 0.95 },
    hazardVein: { color: 0x6bffb0, strength: 0 },
    contact: 0.38,
    cool: { color: 0xa07cff, strength: 1.35 },
    warm: { color: 0xffb670, strength: 1.6 },
    decorLight: { radius: 2.6, strength: 0.95 },
    air: 0x2a2334,
    shaft: { color: 0xc9b4ff, opacity: 0.08 },
    dais: { figure: 'graves', radius: 9.4, tones: [0x5a5048, 0x9c9078], inlay: { color: 0xa07cff, strength: 0.45 } },
    heart: 'knell',
  },
  // A swept parade ground: dressed granite almost everywhere. Ward-fire is blue; torches and blood give the warm light.
  'biome.crimson_citadel': {
    earth: [0x4a4247, 0x5e545a],
    growth: 0x675c60,
    slab: [0x716a70, 0x918a8e],
    laid: 'dressed',
    strayPaving: 0.8,
    paving: { start: 0.98, combat: 0.92, elite: 0.96, treasure: 0.98, shop: 0.94, event: 0.96, secret: 0.6, boss: 0.98 },
    hazardVein: { color: 0xff5a4a, strength: 0 },
    contact: 0.38,
    cool: { color: 0x86a8ff, strength: 1.05 },
    warm: { color: 0xff8a50, strength: 1.75 },
    decorLight: { radius: 2.5, strength: 0.85 },
    air: 0x2e2731,
    shaft: { color: 0xffc8a8, opacity: 0.08 },
    dais: { figure: 'rose', radius: 9.8, tones: [0x54444a, 0xa09896], inlay: { color: 0xb8a27e, strength: 0.32 } },
    heart: 'muster',
  },
  // An academy hall: inlaid marble almost everywhere. Crystals give the cool light, reading lamps the warm one.
  'biome.arcane_ruins': {
    earth: [0x4e5062, 0x62636f],
    growth: 0x6a6a74,
    slab: [0x4c4f5c, 0x868486],
    laid: 'inlaid',
    strayPaving: 0.86,
    paving: { start: 0.98, combat: 0.94, elite: 0.98, treasure: 0.98, shop: 0.96, event: 0.98, secret: 0.7, boss: 0.99 },
    hazardVein: { color: 0xff5a4a, strength: 0 },
    contact: 0.38,
    cool: { color: 0x8fa8ff, strength: 1.05 },
    warm: { color: 0xffbe74, strength: 1.7 },
    decorLight: { radius: 2.5, strength: 0.85 },
    air: 0x262b42,
    shaft: { color: 0xdfe4ff, opacity: 0.09 },
    dais: { figure: 'astrolabe', radius: 9.6, tones: [0x40465c, 0x908e90], inlay: { color: 0x9fb4ff, strength: 0.45 } },
    heart: 'moons',
  },
  // One great slab, shattered over a light. The cool light is violet; the warm one belongs to lamps that came with their rooms.
  'biome.void_dimension': {
    earth: [0x4b4668, 0x5c577a],
    growth: 0x646084,
    slab: [0x716d92, 0x928eb0],
    laid: 'shattered',
    seam: { color: 0x9a5cff, strength: 0.58 },
    abyss: { deep: 0x231a4e, cloud: 0x5c3fa8, flare: 0xa04c9c, star: 0xe6dcff },
    strayPaving: 0.88,
    paving: { start: 0.97, combat: 0.92, elite: 0.96, treasure: 0.97, shop: 0.95, event: 0.97, secret: 0.9, boss: 0.98 },
    hazardVein: { color: 0xff5a4a, strength: 0 },
    contact: 0.42,
    cool: { color: 0xa06cff, strength: 1.25 },
    warm: { color: 0xffb070, strength: 1.7 },
    decorLight: { radius: 2.6, strength: 0.95 },
    air: 0x2b2248,
    shaft: { color: 0xc4a4ff, opacity: 0.09 },
    dais: { figure: 'whirl', radius: 9.8, tones: [0x5e5a80, 0x9a96b8], inlay: { color: 0x9a5cff, strength: 0.34 } },
    heart: 'shards',
  },
  // A floor woven of iron and dark timber, without a light of its own: green falls on it from live threads, amber from the lamps.
  'biome.prison_heart': {
    earth: [0x3a313c, 0x494049],
    growth: 0x575059,
    slab: [0x424a5e, 0x645d6e],
    laid: 'woven',
    dais: { figure: 'reel', radius: 9.4, rings: [1.25, 2.7, 4.3, 5.9, 8.0, 9.4], plates: [6, 12, 12, 24, 24, 48], wound: [1, 3], inlay: { color: 0x7fe0a0, strength: 0.34 } },
    strayPaving: 0.9,
    paving: { start: 0.98, combat: 0.94, elite: 0.96, treasure: 0.97, shop: 0.95, event: 0.97, secret: 0.9, boss: 0.99 },
    hazardVein: { color: 0xff5a4a, strength: 0 },
    contact: 0.38,
    cool: { color: 0x7fe0a4, strength: 0.8 },
    warm: { color: 0xffb478, strength: 1.6 },
    decorLight: { radius: 2.4, strength: 0.7 },
    air: 0x2a2432,
    shaft: { color: 0xd8f0dc, opacity: 0.08 },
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
  seamVeil: { radius: 3.6, strength: 0.7, warm: false },
  starTable: { radius: 3.6, strength: 0.7, warm: false },
  lectern: { radius: 3.8, strength: 1, warm: true },
} as const;

export type LandmarkId =
  | 'forest.gate' | 'forest.watcher' | 'forest.arcade' | 'forest.elder' | 'forest.antlerStele'
  | 'forest.waystone' | 'forest.reliquary' | 'forest.menhirs' | 'forest.hollowTree' | 'forest.springhead' | 'forest.heartTree'
  | 'cata.stair' | 'cata.ossuary' | 'cata.mourner' | 'cata.chainedBell' | 'cata.candleNiche' | 'cata.choirStalls'
  | 'cata.reliquaryTomb' | 'cata.waxAltar' | 'cata.chandlery' | 'cata.boneWell' | 'cata.bellFrame'
  | 'cit.gatehouse' | 'cit.bannerWall' | 'cit.siegeBow' | 'cit.colossus' | 'cit.watchPost' | 'cit.winch'
  | 'cit.armory' | 'cit.bloodAltar' | 'cit.quartermaster' | 'cit.oubliette' | 'cit.regentSeat'
  | 'arc.academyGate' | 'arc.orrery' | 'arc.fallenLibrary' | 'arc.scholar' | 'arc.lectern' | 'arc.telescope'
  | 'arc.cabinet' | 'arc.runeCircle' | 'arc.bindery' | 'arc.weaverCage' | 'arc.greatIndex'
  | 'void.tornDoor' | 'void.invertedStair' | 'void.splitArch' | 'void.outsideRoom' | 'void.splitSphere' | 'void.brokenHour'
  | 'void.partedVault' | 'void.mirror' | 'void.raft' | 'void.twoChairs' | 'void.worldTapestry'
  | 'heart.spindleCore' | 'heart.greatWheel' | 'heart.threadWall' | 'heart.bobbinStand';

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
  /** May also stand on the room's other far wall, beside a first piece: the room is too wide for one. */
  second?: boolean;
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
  ],  'biome.abyssal_catacombs': [
    { id: 'cata.stair', rooms: ['start'], opens: true, halfWidth: 2.7, depth: 1.6, height: 4.2, lights: [glow(-2.2, 1.2), glow(2.2, 1.2), glow(0, 1.0, 3.6, 0.7)], shafts: [] },
    { id: 'cata.ossuary', rooms: ['combat'], opens: true, halfWidth: 2.9, depth: 1.4, height: 4.0, lights: [glow(-1.3, 1.0, 4, 1), glow(1.4, 1.0, 4, 1)], shafts: [] },
    { id: 'cata.mourner', rooms: ['combat', 'event'], opens: true, halfWidth: 1.9, depth: 1.8, height: 4.0, lights: [glow(0, 1.2, 5.2, 1.15)], shafts: [0.2] },
    { id: 'cata.chainedBell', rooms: ['combat'], opens: true, halfWidth: 2.6, depth: 1.5, height: 4.3, lights: [glow(1.4, 1.2, 4, 0.9), glow(-0.2, 1.1, 3.4, 0.7)], shafts: [-1.0] },
    { id: 'cata.candleNiche', rooms: ['combat', 'elite', 'boss'], opens: true, fallback: true, halfWidth: 1.1, depth: 1.1, height: 2.5, lights: [glow(0.1, 1.1, 4, 1.05)], shafts: [] },
    { id: 'cata.choirStalls', rooms: ['elite'], opens: true, halfWidth: 2.9, depth: 1.6, height: 4.0, lights: [glow(-1.9, 1.1, 4, 1), glow(1.9, 1.1, 4, 1), glow(0, 1.2, 4, 0.9)], shafts: [] },
    { id: 'cata.reliquaryTomb', rooms: ['treasure'], opens: true, halfWidth: 2.2, depth: 1.8, height: 4.0, lights: [lamp(0, 1.3, 5, 1.05), glow(-1.7, 1.1, 3.4, 0.9), glow(1.7, 1.1, 3.4, 0.9)], shafts: [0] },
    { id: 'cata.waxAltar', rooms: ['event'], opens: true, halfWidth: 2.4, depth: 1.6, height: 3.4, lights: [glow(0, 1.3, 6, 1.35)], shafts: [] },
    { id: 'cata.chandlery', rooms: ['shop'], opens: true, halfWidth: 2.4, depth: 1.7, height: 3.7, lights: [lamp(0.9, 1.2, 5, 0.95), glow(-1.2, 1.1, 4, 0.9)], shafts: [] },
    { id: 'cata.boneWell', rooms: ['secret'], opens: true, halfWidth: 1.8, depth: 1.7, height: 2.9, lights: [glow(0, 1.2, 5.5, 1.3)], shafts: [] },
    { id: 'cata.bellFrame', rooms: ['boss'], opens: true, halfWidth: 4.5, depth: 2.6, height: 6.6, lights: [glow(-3.7, 1.4, 5, 1.1), glow(3.7, 1.4, 5, 1.1), glow(0, 1.4, 6, 1)], shafts: [-1.2, 1.4] },
  ],
  'biome.crimson_citadel': [
    { id: 'cit.gatehouse', rooms: ['start'], opens: true, halfWidth: 2.7, depth: 1.6, height: 4.0, lights: [lamp(-1.0, 1.1, 4.4, 1), lamp(1.0, 1.1, 4.4, 1)], shafts: [] },
    { id: 'cit.bannerWall', rooms: ['combat'], opens: true, halfWidth: 2.9, depth: 1.2, height: 3.7, lights: [lamp(-1, 1.1, 4.2, 1), lamp(1, 1.1, 4.2, 1)], shafts: [] },
    { id: 'cit.siegeBow', rooms: ['combat'], opens: true, halfWidth: 2.6, depth: 2.0, height: 2.7, lights: [lamp(-1.2, 1.3, 4.8, 1.05)], shafts: [0.9] },
    { id: 'cit.colossus', rooms: ['combat', 'event'], opens: true, halfWidth: 1.9, depth: 1.8, height: 4.2, lights: [lamp(-1.4, 1.1, 4, 0.95), lamp(1.4, 1.1, 4, 0.95)], shafts: [0.1] },
    { id: 'cit.watchPost', rooms: ['combat', 'elite', 'boss'], opens: true, fallback: true, halfWidth: 1.1, depth: 1.1, height: 2.5, lights: [lamp(0.7, 1.1, 4, 1)], shafts: [] },
    { id: 'cit.winch', rooms: ['elite'], opens: true, halfWidth: 2.9, depth: 1.6, height: 3.6, lights: [lamp(-2.0, 1.1, 4.2, 1), lamp(0.7, 1.1, 4.2, 1)], shafts: [] },
    { id: 'cit.armory', rooms: ['treasure'], opens: true, halfWidth: 2.2, depth: 1.8, height: 3.6, lights: [lamp(0, 1.3, 5.5, 1.15)], shafts: [0] },
    { id: 'cit.bloodAltar', rooms: ['event'], opens: true, halfWidth: 2.4, depth: 1.7, height: 3.4, lights: [lamp(0, 1.2, 5, 1.1), lamp(-1.9, 1.1, 3.4, 0.8), lamp(1.9, 1.1, 3.4, 0.8)], shafts: [] },
    { id: 'cit.quartermaster', rooms: ['shop'], opens: true, halfWidth: 2.4, depth: 1.7, height: 3.5, lights: [lamp(0, 1.3, 5.8, 1.1)], shafts: [] },
    { id: 'cit.oubliette', rooms: ['secret'], opens: true, halfWidth: 1.8, depth: 1.7, height: 2.7, lights: [glow(0, 1.2, 5.2, 1.3)], shafts: [] },
    { id: 'cit.regentSeat', rooms: ['boss'], opens: true, halfWidth: 4.5, depth: 2.6, height: 6.6, lights: [lamp(-2.5, 1.3, 5, 1.1), lamp(2.5, 1.3, 5, 1.1), lamp(0, 1.5, 6.5, 1)], shafts: [-1.4, 1.4] },
  ],
  'biome.arcane_ruins': [
    { id: 'arc.academyGate', rooms: ['start'], opens: true, halfWidth: 2.7, depth: 1.6, height: 4.1, lights: [lamp(-2.1, 1.1, 4, 0.9), lamp(1.9, 1.2, 4, 0.9), glow(0, 1.1, 4.2, 0.9)], shafts: [] },
    { id: 'arc.orrery', rooms: ['combat'], opens: true, halfWidth: 2.6, depth: 1.9, height: 3.9, lights: [lamp(0, 1.2, 5, 1.05), glow(-1.6, 1.1, 3.4, 0.7)], shafts: [0.9] },
    { id: 'arc.fallenLibrary', rooms: ['combat'], opens: true, halfWidth: 2.9, depth: 1.5, height: 3.6, lights: [lamp(-1.4, 1.1, 4.2, 0.95), lamp(2.3, 1.1, 4, 0.9), glow(0.6, 1.0, 3.6, 0.8)], shafts: [0.2] },
    { id: 'arc.scholar', rooms: ['combat', 'event'], opens: true, halfWidth: 1.9, depth: 1.8, height: 4.3, lights: [lamp(-1.4, 1.1, 3.8, 0.85), lamp(1.4, 1.1, 3.8, 0.85), glow(0, 1.2, 4, 0.9)], shafts: [-0.6] },
    { id: 'arc.lectern', rooms: ['combat', 'elite', 'boss'], opens: true, fallback: true, halfWidth: 1.1, depth: 1.1, height: 2.4, lights: [lamp(0.6, 1.1, 3.8, 0.9), glow(-0.3, 1.0, 3.2, 0.7)], shafts: [] },
    { id: 'arc.telescope', rooms: ['elite'], opens: true, halfWidth: 2.7, depth: 2.0, height: 3.7, lights: [lamp(1.9, 1.2, 4.2, 0.95), lamp(-1.6, 1.2, 4.2, 0.95)], shafts: [-1.4] },
    { id: 'arc.cabinet', rooms: ['treasure'], opens: true, halfWidth: 2.2, depth: 1.8, height: 3.3, lights: [lamp(0, 1.3, 5.5, 1.1), glow(1.6, 1.1, 3, 0.7)], shafts: [0] },
    { id: 'arc.runeCircle', rooms: ['event'], opens: true, halfWidth: 2.4, depth: 1.7, height: 3.6, lights: [glow(0, 1.2, 5.5, 1.2), lamp(-1.9, 1.1, 3.4, 0.8), lamp(1.9, 1.1, 3.4, 0.8)], shafts: [] },
    { id: 'arc.bindery', rooms: ['shop'], opens: true, halfWidth: 2.4, depth: 1.7, height: 3.1, lights: [lamp(0.9, 1.3, 5.2, 1.05), lamp(-1.0, 1.2, 4.4, 0.9)], shafts: [] },
    { id: 'arc.weaverCage', rooms: ['secret'], opens: true, halfWidth: 1.8, depth: 1.7, height: 2.8, lights: [lamp(0, 1.2, 5, 1.2), glow(1.4, 1.1, 3.2, 0.8)], shafts: [0] },
    { id: 'arc.greatIndex', rooms: ['boss'], opens: true, halfWidth: 4.5, depth: 2.6, height: 6.6, lights: [lamp(-2.4, 1.3, 5, 1.05), lamp(2.4, 1.3, 5, 1.05), glow(0, 1.5, 6.5, 1.1)], shafts: [-1.3, 1.5] },
  ],
  'biome.void_dimension': [
    { id: 'void.tornDoor', rooms: ['start'], opens: true, halfWidth: 2.6, depth: 1.6, height: 4.2, lights: [lamp(-1.9, 1.1, 4, 0.9), glow(0.3, 1.3, 4.6, 1.05)], shafts: [] },
    { id: 'void.invertedStair', rooms: ['combat'], opens: true, halfWidth: 2.8, depth: 2.0, height: 4.4, lights: [glow(-0.8, 1.2, 4.6, 1), lamp(2.0, 1.1, 3.6, 0.8)], shafts: [0.4] },
    { id: 'void.splitArch', rooms: ['combat'], opens: true, halfWidth: 2.8, depth: 1.5, height: 4.4, lights: [glow(0, 1.3, 5.4, 1.15)], shafts: [0] },
    { id: 'void.outsideRoom', rooms: ['combat', 'event'], opens: true, halfWidth: 2.3, depth: 2.0, height: 4.2, lights: [lamp(0.3, 1.3, 4.8, 1.1), glow(-1.6, 1.0, 3.2, 0.8)], shafts: [] },
    { id: 'void.splitSphere', rooms: ['combat', 'elite', 'boss'], opens: true, fallback: true, halfWidth: 1.1, depth: 1.1, height: 2.5, lights: [glow(0, 1.1, 3.8, 1)], shafts: [] },
    { id: 'void.brokenHour', rooms: ['elite'], opens: true, halfWidth: 2.7, depth: 1.8, height: 4.4, lights: [glow(0, 1.3, 5, 1.05), lamp(-2.0, 1.1, 3.6, 0.85)], shafts: [1.2] },
    { id: 'void.partedVault', rooms: ['treasure'], opens: true, halfWidth: 2.2, depth: 1.8, height: 3.5, lights: [lamp(0, 1.3, 5.5, 1.15), glow(-1.5, 1.0, 3, 0.8)], shafts: [0] },
    { id: 'void.mirror', rooms: ['event'], opens: true, halfWidth: 2.3, depth: 1.5, height: 4.2, lights: [glow(0, 1.3, 5.2, 1.1)], shafts: [-0.8] },
    { id: 'void.raft', rooms: ['shop'], opens: true, halfWidth: 2.5, depth: 1.8, height: 4.0, lights: [lamp(-1.4, 1.2, 4.6, 1.0), lamp(1.5, 1.2, 4.4, 1.0)], shafts: [] },
    { id: 'void.twoChairs', rooms: ['secret'], opens: true, halfWidth: 1.8, depth: 1.6, height: 4.0, lights: [glow(0, 1.2, 5, 1.15)], shafts: [0] },
    { id: 'void.worldTapestry', rooms: ['boss'], opens: true, halfWidth: 4.5, depth: 2.6, height: 6.6, lights: [glow(-1.8, 1.4, 5.6, 1.05), glow(1.8, 1.4, 5.6, 1.05), lamp(-3.6, 1.2, 4, 0.8), lamp(3.6, 1.2, 4, 0.8)], shafts: [-1.6, 1.4] },
  ],
  'biome.prison_heart': [
    { id: 'heart.spindleCore', rooms: ['start'], opens: true, halfWidth: 2.5, depth: 1.8, height: 4.5, lights: [glow(0, 1.2, 5, 1.15), lamp(-2.0, 1.1, 3.8, 0.95), lamp(2.0, 1.1, 3.8, 0.95)], shafts: [] },
    { id: 'heart.greatWheel', rooms: ['boss'], opens: true, second: true, halfWidth: 4.5, depth: 2.6, height: 6.6, lights: [lamp(-3.7, 1.3, 5, 1.05), lamp(3.7, 1.3, 5, 1.05), glow(0, 1.4, 5, 0.8)], shafts: [-1.8] },
    { id: 'heart.threadWall', rooms: ['boss'], opens: true, second: true, halfWidth: 4.5, depth: 2.2, height: 6.4, lights: [glow(0, 1.4, 6.5, 1.1), lamp(-4.0, 1.2, 4.4, 0.95), lamp(4.0, 1.2, 4.4, 0.95)], shafts: [] },
    { id: 'heart.bobbinStand', rooms: ['start', 'boss'], opens: true, second: true, fallback: true, halfWidth: 1.1, depth: 1.1, height: 2.5, lights: [lamp(0.6, 1.1, 3.8, 0.95)], shafts: [] },
  ],
};
