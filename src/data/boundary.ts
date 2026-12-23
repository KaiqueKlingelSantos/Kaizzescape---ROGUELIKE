import type { QualityPreset } from './quality';

/**
 * World boundary kits (docs/world/WORLD_BOUNDARY_SYSTEM.md, BIOME_BOUNDARY_DESIGN.md): what dresses the wall mass and
 * the space past the map in each biome. Pure data read by the planner (src/render/boundary.ts) and the view
 * (src/render/boundaryView.ts). Every piece is built from procedural primitives here (no external asset).
 *
 * Units are meters at scale 1. A part's `size` is its bounding box (width, height, depth; cones and cylinders use the
 * width as diameter) and `at` its center, relative to the piece's origin on the ground plane.
 */
export type BoundaryPrim = 'cone' | 'blob' | 'box' | 'cyl';
export interface BoundaryPart {
  prim: BoundaryPrim;
  size: readonly [number, number, number];
  at: readonly [number, number, number];
  color: number;
  /** Euler rotation (radians) of the part around its center. */
  rot?: readonly [number, number, number];
  /** Facets around (cones and cylinders); blobs use an icosahedron. */
  sides?: number;
}
/** mass: the large silhouettes of the midground and background; transition: low pieces at the plateau's foot; detail: small accents. */
export type BoundaryLayer = 'mass' | 'transition' | 'detail';
export interface BoundaryKind {
  /** Stable id, `<biome short>.<piece>`; never shared between biomes. */
  id: string;
  layer: BoundaryLayer;
  parts: readonly BoundaryPart[];
  /** Distance band (tiles from the nearest walkable tile, inclusive). */
  bands: readonly [number, number];
  /** Relative pick weight among the kinds of its layer eligible at a cell. */
  weight: number;
  /** Chance a lattice cell keeps its piece at full cluster value (before the preset multiplier). */
  density: number;
  scale: readonly [number, number];
  /** Meters sunk into the ground (partly buried); negative raises the piece. */
  sink: number;
  /** Random extra height (floating pieces). */
  lift?: readonly [number, number];
  /** Random lean, radians. */
  tilt?: number;
  /** Unlit-looking accent: the piece's emissive color and intensity (within the decor emissive cap 0.6). */
  glow?: { color: number; intensity: number };
  /** Lowest preset that draws the kind. */
  minPreset: QualityPreset;
}
export interface BiomeBoundary {
  kinds: readonly BoundaryKind[];
  /** Lattice step per layer (meters): one candidate per lattice cell. */
  spacing: Readonly<Record<BoundaryLayer, number>>;
  /** Grove noise: feature size (meters) and how much it gates density (0 = uniform, 1 = only in groves). */
  cluster: { scale: number; amount: number };
  /** Density multiplier past `from` tiles (the background thins out). */
  far: { from: number; mul: number };
  /** Outer ground shading (ENVIRONMENT_TRANSITIONS.md §2): darker at the plateau's foot, lifted toward the mist further out. */
  ground: { nearShade: number; farLift: number; liftAt: number; relief: number };
  /** Brightness multiplier on every piece (instance color): one knob per biome to sit the boundary in its value band. */
  tone: number;
}

/** Shared rules. `margin` is the reach past the map, from the camera footprint at 21:9 (WORLD_BOUNDARY_SYSTEM §2.5). */
export const BOUNDARY = {
  margin: 32,
  /** Nothing closer than this to walkable space (d = 1 is the wall ring). */
  minDistance: 2,
  /** Extra ground clearance (meters) kept between a piece's view shadow and walkable tiles. */
  occlusionMargin: 0.4,
  density: { low: 0.55, medium: 0.8, high: 1, ultra: 1 } as Record<QualityPreset, number>,
} as const;

const PRESET_RANK: Record<QualityPreset, number> = { low: 0, medium: 1, high: 2, ultra: 3 };
export function presetAllows(kind: BoundaryKind, preset: QualityPreset): boolean {
  return PRESET_RANK[preset] >= PRESET_RANK[kind.minPreset];
}

type V3 = readonly [number, number, number];
const part = (prim: BoundaryPrim, size: V3, at: V3, color: number, rot?: V3, sides?: number): BoundaryPart => ({ prim, size, at, color, rot, sides });
const cone = (w: number, h: number, at: V3, color: number, sides = 7, rot?: V3) => part('cone', [w, h, w], at, color, rot, sides);
const cyl = (w: number, h: number, at: V3, color: number, sides = 7, rot?: V3) => part('cyl', [w, h, w], at, color, rot, sides);
const blob = (size: V3, at: V3, color: number, rot?: V3) => part('blob', size, at, color, rot);
const box = (size: V3, at: V3, color: number, rot?: V3) => part('box', size, at, color, rot);
const LYING: V3 = [0, 0, Math.PI / 2];

const FAR_BANDS = [3, 255] as const;

export const BIOME_BOUNDARY: Record<string, BiomeBoundary> = {
  // The forest goes on past the rooms: a roof of pines and broad crowns, dead snags, boulders and bushes at the
  // plateau's foot, a few pale caps glowing in the undergrowth.
  'biome.forgotten_forest': {
    spacing: { mass: 1.9, transition: 1.5, detail: 2.6 },
    tone: 1.2,
    cluster: { scale: 9, amount: 0.45 },
    far: { from: 14, mul: 0.75 },
    ground: { nearShade: 0.6, farLift: 1.5, liftAt: 9, relief: 0.35 },
    kinds: [
      { id: 'forest.pine', layer: 'mass', bands: FAR_BANDS, weight: 3, density: 0.95, scale: [0.85, 1.3], sink: 0, tilt: 0.05, minPreset: 'low',
        parts: [cyl(0.34, 1.6, [0, 0.8, 0], 0x2a2119, 6), cone(2.1, 2.4, [0, 2.2, 0], 0x25483a), cone(1.6, 2.0, [0, 3.3, 0], 0x2b5239), cone(0.95, 1.4, [0, 4.3, 0], 0x325b3f)] },
      { id: 'forest.broadcrown', layer: 'mass', bands: FAR_BANDS, weight: 2, density: 0.95, scale: [0.8, 1.25], sink: 0, tilt: 0.04, minPreset: 'low',
        parts: [cyl(0.42, 1.9, [0, 0.95, 0], 0x2c2219, 6), blob([2.7, 2.0, 2.6], [0, 2.7, 0], 0x2b4729), blob([1.9, 1.5, 1.8], [0.65, 3.4, 0.3], 0x335230), blob([1.6, 1.3, 1.6], [-0.6, 3.2, -0.45], 0x284229)] },
      { id: 'forest.snag', layer: 'mass', bands: [4, 255], weight: 0.5, density: 0.9, scale: [0.8, 1.2], sink: 0, tilt: 0.12, minPreset: 'medium',
        parts: [cyl(0.36, 3.3, [0, 1.65, 0], 0x3a332b, 5), cyl(0.14, 1.3, [0.42, 2.45, 0], 0x3a332b, 4, [0, 0, -0.9]), cyl(0.12, 0.9, [-0.3, 2.9, 0.1], 0x35302a, 4, [0.3, 0, 0.8])] },
      { id: 'forest.boulder', layer: 'transition', bands: [2, 7], weight: 1.2, density: 0.7, scale: [0.8, 1.35], sink: 0.15, minPreset: 'low',
        parts: [blob([1.4, 0.95, 1.15], [0, 0.4, 0], 0x3b433d), blob([0.75, 0.55, 0.65], [0.65, 0.22, 0.35], 0x474d43), blob([1.0, 0.28, 0.85], [-0.05, 0.84, 0], 0x3d5934)] },
      { id: 'forest.bush', layer: 'transition', bands: [2, 9], weight: 1.6, density: 0.75, scale: [0.85, 1.4], sink: 0.1, minPreset: 'low',
        parts: [blob([1.3, 0.85, 1.25], [0, 0.42, 0], 0x284530), blob([0.85, 0.65, 0.85], [0.55, 0.34, 0.25], 0x2f4f2e), blob([0.7, 0.5, 0.7], [-0.45, 0.28, -0.3], 0x26402c)] },
      { id: 'forest.log', layer: 'transition', bands: [2, 8], weight: 0.6, density: 0.7, scale: [0.85, 1.25], sink: 0.12, minPreset: 'medium',
        parts: [cyl(0.48, 2.5, [0, 0.24, 0], 0x382c21, 7, LYING), blob([0.55, 0.22, 0.7], [0.35, 0.47, 0], 0x3c5833)] },
      { id: 'forest.glowcap', layer: 'detail', bands: [2, 10], weight: 1, density: 0.35, scale: [0.8, 1.3], sink: 0, glow: { color: 0x9dff5c, intensity: 0.45 }, minPreset: 'medium',
        parts: [cyl(0.07, 0.3, [0, 0.15, 0], 0xb8d8a0, 4), blob([0.26, 0.13, 0.26], [0, 0.32, 0], 0xc8ff9a), blob([0.18, 0.09, 0.18], [0.22, 0.2, 0.1], 0xc8ff9a)] },
    ],
  },
  // A drowned cavern: faceted rock walls and stalagmites rising out of the abyss, scree of stone and bone at the
  // plateau's foot, a few candles nobody should have lit.
  'biome.abyssal_catacombs': {
    spacing: { mass: 2.1, transition: 1.6, detail: 3.0 },
    tone: 1.3,
    cluster: { scale: 11, amount: 0.4 },
    far: { from: 14, mul: 0.75 },
    ground: { nearShade: 0.6, farLift: 1.6, liftAt: 9, relief: 0.4 },
    kinds: [
      { id: 'cata.rockwall', layer: 'mass', bands: FAR_BANDS, weight: 3, density: 0.95, scale: [0.85, 1.3], sink: 0.3, tilt: 0.06, minPreset: 'low',
        parts: [blob([2.7, 2.3, 2.3], [0, 1.15, 0], 0x25223a), blob([1.9, 1.9, 1.7], [0.5, 2.7, 0.2], 0x2c2945), blob([1.3, 1.3, 1.2], [-0.3, 3.75, -0.2], 0x332f4e)] },
      { id: 'cata.stalagmite', layer: 'mass', bands: FAR_BANDS, weight: 2, density: 0.95, scale: [0.8, 1.3], sink: 0.1, tilt: 0.05, minPreset: 'low',
        parts: [cone(1.2, 3.8, [0, 1.9, 0], 0x2a2740, 6), cone(0.65, 2.1, [0.6, 1.05, 0.3], 0x302c48, 6), cone(0.5, 1.5, [-0.5, 0.75, -0.25], 0x29263d, 5)] },
      { id: 'cata.scree', layer: 'transition', bands: [2, 8], weight: 1.5, density: 0.75, scale: [0.8, 1.35], sink: 0.12, minPreset: 'low',
        parts: [blob([1.0, 0.55, 0.85], [0, 0.25, 0], 0x35324a), blob([0.65, 0.45, 0.55], [0.6, 0.2, 0.25], 0x3c3852), blob([0.55, 0.35, 0.6], [-0.45, 0.16, -0.3], 0x312e45),
          box([0.62, 0.08, 0.1], [0.15, 0.5, 0.2], 0x8c8778, [0, 0.6, 0.2]), box([0.45, 0.07, 0.09], [-0.25, 0.4, 0.1], 0x7f7a6c, [0, -0.4, 0.1])] },
      { id: 'cata.fissure', layer: 'transition', bands: [3, 10], weight: 0.6, density: 0.6, scale: [0.9, 1.3], sink: 0.05, minPreset: 'medium',
        parts: [box([2.2, 0.18, 0.35], [0, 0.06, 0], 0x0d0b16), box([0.5, 0.35, 0.4], [-0.9, 0.17, 0.3], 0x302d46), box([0.45, 0.3, 0.38], [0.85, 0.15, -0.28], 0x2c2942)] },
      { id: 'cata.votive', layer: 'detail', bands: [2, 12], weight: 1, density: 0.3, scale: [0.8, 1.3], sink: 0.05, glow: { color: 0xa684ff, intensity: 0.5 }, minPreset: 'medium',
        parts: [cyl(0.2, 0.42, [0, 0.21, 0], 0xd8c8b0, 6), cyl(0.16, 0.24, [0.24, 0.12, 0.1], 0xd8c8b0, 6), cone(0.13, 0.3, [0, 0.56, 0], 0xe6d8ff, 5), cone(0.11, 0.24, [0.24, 0.36, 0.1], 0xe6d8ff, 5)] },
    ],
  },
  // The fortress around the keep: broken ramparts and tower stumps under oxblood roofs, tumbled blocks and broken
  // stairs at the plateau's foot, a few dying embers.
  'biome.crimson_citadel': {
    spacing: { mass: 2.4, transition: 1.6, detail: 3.2 },
    tone: 1.6,
    cluster: { scale: 10, amount: 0.45 },
    far: { from: 14, mul: 0.75 },
    ground: { nearShade: 0.6, farLift: 1.5, liftAt: 9, relief: 0.3 },
    kinds: [
      { id: 'cit.rampart', layer: 'mass', bands: FAR_BANDS, weight: 2.5, density: 0.9, scale: [0.85, 1.2], sink: 0.2, tilt: 0.04, minPreset: 'low',
        parts: [box([3.3, 2.5, 1.05], [0, 1.25, 0], 0x3b2a2e), box([0.62, 0.55, 1.05], [-1.3, 2.77, 0], 0x42302f), box([0.62, 0.55, 1.05], [0, 2.77, 0], 0x42302f), box([0.62, 0.4, 1.05], [1.3, 2.7, 0], 0x3e2c2d)] },
      { id: 'cit.tower', layer: 'mass', bands: FAR_BANDS, weight: 1.4, density: 0.9, scale: [0.8, 1.25], sink: 0.2, tilt: 0.03, minPreset: 'low',
        parts: [cyl(1.7, 4.0, [0, 2.0, 0], 0x3c2a2f, 8), cyl(1.9, 0.3, [0, 4.1, 0], 0x452f33, 8), cone(2.1, 1.7, [0, 5.05, 0], 0x4a1b22, 8)] },
      { id: 'cit.rubble', layer: 'transition', bands: [2, 9], weight: 1.5, density: 0.75, scale: [0.8, 1.35], sink: 0.1, minPreset: 'low',
        parts: [box([0.85, 0.5, 0.7], [0, 0.25, 0], 0x4a393c, [0, 0.3, 0.12]), box([0.6, 0.42, 0.55], [0.62, 0.2, 0.32], 0x433336, [0.2, -0.5, 0]), blob([0.95, 0.42, 0.85], [-0.45, 0.18, -0.2], 0x3e2f31)] },
      { id: 'cit.stair', layer: 'transition', bands: [3, 10], weight: 0.5, density: 0.65, scale: [0.9, 1.2], sink: 0.05, minPreset: 'medium',
        parts: [box([1.5, 0.3, 0.55], [0, 0.15, 0], 0x4d3a3e), box([1.5, 0.3, 0.55], [0, 0.45, -0.5], 0x4a383b), box([0.9, 0.3, 0.55], [-0.3, 0.75, -1.0], 0x47353a), box([0.4, 0.25, 0.4], [0.7, 0.12, 0.5], 0x45343a, [0.3, 0.4, 0])] },
      { id: 'cit.ember', layer: 'detail', bands: [3, 12], weight: 1, density: 0.25, scale: [0.85, 1.2], sink: 0, glow: { color: 0xff6a3a, intensity: 0.5 }, minPreset: 'medium',
        parts: [blob([0.34, 0.16, 0.3], [0, 0.08, 0], 0xff8a5a), blob([0.22, 0.12, 0.2], [0.25, 0.06, 0.12], 0xff7a4a)] },
    ],
  },
  // The drowned academies: columns and arches still standing, a robed scholar's statue, stacked blocks and ivy
  // climbing the stone, pale crystals.
  'biome.arcane_ruins': {
    spacing: { mass: 2.3, transition: 1.6, detail: 3.0 },
    tone: 0.95,
    cluster: { scale: 10, amount: 0.4 },
    far: { from: 14, mul: 0.75 },
    ground: { nearShade: 0.6, farLift: 1.5, liftAt: 9, relief: 0.3 },
    kinds: [
      { id: 'arc.column', layer: 'mass', bands: FAR_BANDS, weight: 2.5, density: 0.92, scale: [0.75, 1.25], sink: 0.15, tilt: 0.05, minPreset: 'low',
        parts: [box([1.15, 0.4, 1.15], [0, 0.2, 0], 0x40466a), cyl(0.82, 3.6, [0, 2.2, 0], 0x3a3f5f, 10), box([1.15, 0.32, 1.15], [0, 4.16, 0], 0x454b70)] },
      { id: 'arc.arch', layer: 'mass', bands: [4, 255], weight: 1, density: 0.85, scale: [0.85, 1.2], sink: 0.15, minPreset: 'low',
        parts: [cyl(0.62, 3.3, [-1.15, 1.65, 0], 0x3c4163, 8), cyl(0.62, 3.3, [1.15, 1.65, 0], 0x3c4163, 8), box([3.1, 0.5, 0.72], [0, 3.55, 0], 0x42476b), box([0.8, 0.35, 0.72], [0, 3.97, 0], 0x464c71)] },
      { id: 'arc.statue', layer: 'mass', bands: [4, 255], weight: 0.5, density: 0.85, scale: [0.85, 1.15], sink: 0.1, tilt: 0.06, minPreset: 'medium',
        parts: [box([1.25, 0.55, 1.25], [0, 0.28, 0], 0x40466a), cone(1.05, 2.6, [0, 1.85, 0], 0x4a4f72, 8), blob([0.5, 0.55, 0.5], [0, 3.35, 0], 0x50567a), box([1.3, 0.14, 0.3], [0, 2.3, 0.12], 0x484d70)] },
      { id: 'arc.blocks', layer: 'transition', bands: [2, 9], weight: 1.4, density: 0.75, scale: [0.8, 1.3], sink: 0.08, minPreset: 'low',
        parts: [box([1.0, 0.6, 0.8], [0, 0.3, 0], 0x41466a), box([0.8, 0.5, 0.7], [0.15, 0.85, 0.05], 0x464b6f, [0, 0.35, 0]), box([0.6, 0.4, 0.6], [-0.15, 1.3, -0.05], 0x3d4264, [0, -0.25, 0])] },
      { id: 'arc.ivy', layer: 'transition', bands: [2, 10], weight: 1, density: 0.7, scale: [0.85, 1.35], sink: 0.1, minPreset: 'medium',
        parts: [blob([1.25, 0.6, 1.1], [0, 0.28, 0], 0x2d4846), blob([0.8, 0.5, 0.8], [0.55, 0.24, 0.3], 0x33524c), blob([0.6, 0.4, 0.55], [-0.45, 0.2, -0.3], 0x2a4442)] },
      { id: 'arc.crystal', layer: 'detail', bands: [2, 12], weight: 1, density: 0.3, scale: [0.8, 1.3], sink: 0.05, glow: { color: 0x9ad8ff, intensity: 0.45 }, minPreset: 'medium',
        parts: [cone(0.32, 1.1, [0, 0.55, 0], 0xb0e4ff, 4), cone(0.22, 0.7, [0.25, 0.35, 0.05], 0xb0e4ff, 4, [0, 0, -0.4])] },
    ],
  },
  // Where the world came apart: broken islands of floor drifting at different heights, tall crystal monoliths,
  // floating debris near the edge and a far field of pale motes. The dark stays, but it has depth.
  'biome.void_dimension': {
    spacing: { mass: 2.6, transition: 1.8, detail: 1.6 },
    tone: 1.0,
    cluster: { scale: 12, amount: 0.35 },
    far: { from: 14, mul: 0.8 },
    ground: { nearShade: 1.35, farLift: 1.35, liftAt: 10, relief: 0.2 },
    kinds: [
      { id: 'void.island', layer: 'mass', bands: FAR_BANDS, weight: 2.5, density: 0.88, scale: [0.8, 1.35], sink: 0, lift: [0.9, 2.0], tilt: 0.08, minPreset: 'low',
        parts: [cone(2.9, 2.6, [0, -1.3, 0], 0x221c37, 7, [Math.PI, 0, 0]), blob([3.1, 0.55, 3.0], [0, 0.12, 0], 0x2e2649), cone(0.42, 1.0, [0.7, 0.85, 0.35], 0x3a3062, 4), blob([0.6, 0.4, 0.6], [-0.8, 0.5, -0.5], 0x342b55)] },
      { id: 'void.monolith', layer: 'mass', bands: FAR_BANDS, weight: 1.5, density: 0.88, scale: [0.8, 1.3], sink: 0, lift: [0, 0.8], tilt: 0.1, minPreset: 'low',
        parts: [cone(1.0, 4.4, [0, 2.2, 0], 0x2a2346, 4), cone(0.55, 2.4, [0.55, 1.2, 0.2], 0x302851, 4), box([1.15, 0.12, 1.15], [0, 1.6, 0], 0x4a3f7a, [0, 0.78, 0])] },
      { id: 'void.debris', layer: 'transition', bands: [2, 9], weight: 1.5, density: 0.52, scale: [0.8, 1.5], sink: 0, lift: [0.3, 1.3], tilt: 0.4, minPreset: 'low',
        parts: [blob([0.55, 0.42, 0.5], [0, 0.4, 0], 0x2b2541), blob([0.32, 0.26, 0.3], [0.7, 0.95, 0.2], 0x302a48), blob([0.38, 0.3, 0.42], [-0.55, 0.72, -0.4], 0x29233d)] },
      { id: 'void.mote', layer: 'detail', bands: [2, 255], weight: 1, density: 0.55, scale: [0.7, 1.4], sink: 0, lift: [0, 2.4], glow: { color: 0xc8b0ff, intensity: 0.55 }, minPreset: 'low',
        parts: [blob([0.13, 0.13, 0.13], [0, 0, 0], 0xd8c8ff)] },
    ],
  },
  // The loom that holds the prison: frames strung with thread, chained pillars, empty cages, tangles of cut thread at
  // the plateau's foot and drifting mint wisps.
  'biome.prison_heart': {
    spacing: { mass: 2.4, transition: 1.6, detail: 2.8 },
    tone: 1.45,
    cluster: { scale: 9, amount: 0.4 },
    far: { from: 14, mul: 0.75 },
    ground: { nearShade: 0.6, farLift: 1.5, liftAt: 9, relief: 0.25 },
    kinds: [
      { id: 'heart.loomframe', layer: 'mass', bands: FAR_BANDS, weight: 2, density: 0.9, scale: [0.85, 1.2], sink: 0.2, minPreset: 'low',
        parts: [box([0.36, 4.1, 0.36], [-1.35, 2.05, 0], 0x2e1f28), box([0.36, 4.1, 0.36], [1.35, 2.05, 0], 0x2e1f28), box([3.3, 0.42, 0.46], [0, 4.2, 0], 0x35242e),
          box([0.07, 3.6, 0.07], [-0.8, 2.2, 0], 0x6a3a58), box([0.07, 3.6, 0.07], [-0.27, 2.2, 0], 0x6a3a58), box([0.07, 3.6, 0.07], [0.27, 2.2, 0], 0x6a3a58), box([0.07, 3.6, 0.07], [0.8, 2.2, 0], 0x6a3a58)] },
      { id: 'heart.chainpillar', layer: 'mass', bands: FAR_BANDS, weight: 2, density: 0.9, scale: [0.8, 1.25], sink: 0.2, tilt: 0.04, minPreset: 'low',
        parts: [cyl(1.25, 4.7, [0, 2.35, 0], 0x2c1d26, 6), cyl(1.45, 0.26, [0, 1.2, 0], 0x3d2a35, 6), cyl(1.45, 0.26, [0, 2.6, 0], 0x3d2a35, 6), cyl(1.45, 0.26, [0, 3.95, 0], 0x3d2a35, 6)] },
      { id: 'heart.cage', layer: 'mass', bands: [4, 255], weight: 0.8, density: 0.85, scale: [0.85, 1.2], sink: 0.1, tilt: 0.06, minPreset: 'medium',
        parts: [box([1.45, 0.2, 1.45], [0, 0.1, 0], 0x2a2228), box([1.4, 0.15, 1.4], [0, 2.35, 0], 0x2a2228), box([0.09, 2.2, 0.09], [-0.65, 1.25, -0.65], 0x332a30), box([0.09, 2.2, 0.09], [0.65, 1.25, -0.65], 0x332a30),
          box([0.09, 2.2, 0.09], [-0.65, 1.25, 0.65], 0x332a30), box([0.09, 2.2, 0.09], [0.65, 1.25, 0.65], 0x332a30), box([0.07, 2.2, 0.07], [0, 1.25, 0.65], 0x332a30)] },
      { id: 'heart.tangle', layer: 'transition', bands: [2, 9], weight: 1.5, density: 0.75, scale: [0.8, 1.35], sink: 0.1, minPreset: 'low',
        parts: [blob([1.15, 0.6, 1.0], [0, 0.28, 0], 0x4a2a40), blob([0.75, 0.5, 0.7], [0.55, 0.22, 0.3], 0x553048), cyl(0.06, 1.6, [0, 0.45, 0], 0x7a4566, 4, [0.4, 0, 1.2])] },
      { id: 'heart.wisp', layer: 'detail', bands: [2, 12], weight: 1, density: 0.35, scale: [0.8, 1.3], sink: 0, lift: [0.4, 2.0], glow: { color: 0xb8ffc8, intensity: 0.45 }, minPreset: 'medium',
        parts: [blob([0.18, 0.18, 0.18], [0, 0, 0], 0xc8ffd8), blob([0.1, 0.1, 0.1], [0.25, 0.15, 0.05], 0xc8ffd8)] },
    ],
  },
  // The Weavers' Hearth sits in a sheltered dell: old elms and dark cypresses, standing stones, hedges at the
  // plateau's foot and a few fireflies.
  'biome.hearth': {
    spacing: { mass: 2.1, transition: 1.6, detail: 2.4 },
    tone: 1.0,
    cluster: { scale: 9, amount: 0.45 },
    far: { from: 14, mul: 0.75 },
    ground: { nearShade: 0.6, farLift: 1.5, liftAt: 9, relief: 0.3 },
    kinds: [
      { id: 'hearth.elm', layer: 'mass', bands: FAR_BANDS, weight: 2.5, density: 0.95, scale: [0.85, 1.25], sink: 0, tilt: 0.04, minPreset: 'low',
        parts: [cyl(0.44, 2.0, [0, 1.0, 0], 0x33271c, 6), blob([2.8, 2.0, 2.7], [0, 2.8, 0], 0x334125), blob([1.9, 1.5, 1.8], [0.6, 3.5, 0.3], 0x3c4b29), blob([1.6, 1.3, 1.6], [-0.65, 3.3, -0.4], 0x303d25)] },
      { id: 'hearth.cypress', layer: 'mass', bands: FAR_BANDS, weight: 1.5, density: 0.95, scale: [0.85, 1.3], sink: 0, tilt: 0.03, minPreset: 'low',
        parts: [cyl(0.3, 1.0, [0, 0.5, 0], 0x30251b, 5), cone(1.25, 4.4, [0, 2.9, 0], 0x34492f, 8)] },
      { id: 'hearth.stone', layer: 'mass', bands: [4, 255], weight: 0.5, density: 0.8, scale: [0.85, 1.2], sink: 0.1, tilt: 0.12, minPreset: 'medium',
        parts: [box([0.75, 2.1, 0.5], [0, 1.05, 0], 0x5a5550), box([0.8, 0.18, 0.55], [0, 2.18, 0], 0x4a5a3a)] },
      { id: 'hearth.hedge', layer: 'transition', bands: [2, 9], weight: 1.5, density: 0.75, scale: [0.85, 1.35], sink: 0.1, minPreset: 'low',
        parts: [blob([1.7, 0.75, 0.95], [0, 0.36, 0], 0x34472b), blob([1.0, 0.6, 0.8], [0.7, 0.3, 0.25], 0x3c5130)] },
      { id: 'hearth.firefly', layer: 'detail', bands: [2, 12], weight: 1, density: 0.3, scale: [0.8, 1.3], sink: 0, lift: [0.8, 2.6], glow: { color: 0xffc070, intensity: 0.5 }, minPreset: 'medium',
        parts: [blob([0.12, 0.12, 0.12], [0, 0, 0], 0xffd8a0)] },
    ],
  },
};

/** The kit of a biome (throws for a biome without one, so a new biome cannot ship with a black boundary). */
export function boundaryKit(biomeId: string): BiomeBoundary {
  const kit = BIOME_BOUNDARY[biomeId];
  if (!kit) throw new Error(`No boundary kit for ${biomeId}`);
  return kit;
}
