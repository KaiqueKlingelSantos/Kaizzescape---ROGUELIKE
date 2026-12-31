import type { LooseFeel } from '../gusts';
import type * as THREE from 'three';
import type { LandmarkId } from '../../data/surfaces';
import * as crypt from './catacombKit';
import * as citadel from './citadelKit';
import * as forest from './forestKit';
import * as hearth from './hearthKit';
import * as prison from './prisonKit';
import { PRISON_LANDMARKS } from './prisonLandmarks';
import * as ruins from './ruinsKit';
import { RUINS_LANDMARKS } from './ruinsLandmarks';
import * as nothing from './voidKit';
import { VOID_LANDMARKS } from './voidLandmarks';
import { CHASM, NULL_RIFT, riftContour, riftHole, riftRim } from './voidRift';
import { waterTile } from '../blackWater';
import type { RoomShapeId } from '../../data/roomShapes';

/**
 * A sculpted building kit: the pieces render/level.ts places when a biome has a row in `SURFACE_LOOK`. Each call
 * builds a new geometry (load time only). `fine` false is the lighter Low version.
 */
export interface LevelKit {
  /** Pieces that stand on the grid: walls keep their faces to the camera, obstacles and runs turn by quarters only. */
  square?: boolean;
  wallHigh(broken: boolean, fine: boolean): THREE.BufferGeometry;
  wallLow(fine: boolean): THREE.BufferGeometry;
  cliff(depth: number, fine: boolean): THREE.BufferGeometry;
  /** Two silhouettes for the ring around the rooms. */
  ring(kind: 0 | 1, fine: boolean): THREE.BufferGeometry;
  obstacle(kind: 0 | 1, fine: boolean): THREE.BufferGeometry;
  pillar(fine: boolean): THREE.BufferGeometry;
  run(fine: boolean): THREE.BufferGeometry;
  /** Room shapes whose runs are built of something else than `run`. */
  runs?: Partial<Record<RoomShapeId, (fine: boolean) => THREE.BufferGeometry>>;
  glowDecor(fine: boolean): THREE.BufferGeometry;
  scatter(fine: boolean): THREE.BufferGeometry;
  /** How the scatter answers a blast; without it, it never moves. */
  loose?: LooseFeel;
  door(fine: boolean): THREE.BufferGeometry;
  doorThreads(fine: boolean): THREE.BufferGeometry;
  /** One hazard tile, origin at its center. */
  hazard(fine: boolean): THREE.BufferGeometry;
  /** One hole over all hazard tiles, or all of a chasm's, instead of a piece per tile: its opening, and what stands round it. */
  rift?(kind: 'hazard' | 'chasm', cells: ReadonlySet<number>, width: number, walkable: (x: number, y: number) => boolean, edge: number, fine: boolean): { hole: THREE.BufferGeometry; rim: THREE.BufferGeometry | null };
  /** One tile of a gate that asks a price (docs/biome-exploration): only in biomes whose floors fork. */
  gate?(fine: boolean): THREE.BufferGeometry;
  raised(): THREE.BufferGeometry;
  /** Pieces of the world beyond the rooms, by boundary kind id; kinds without one keep their data parts. */
  boundary: Record<string, (fine: boolean) => THREE.BufferGeometry>;
  landmarks: Partial<Record<LandmarkId, () => THREE.BufferGeometry>>;
}

/** The Hearth is one court without doors, hazards or fights; its obstacles are props (render/hearthView.ts). */
const noRooms = (): never => { throw new Error('The Hearth has no room pieces'); };

export const LEVEL_KITS: Record<string, LevelKit> = {
  'biome.forgotten_forest': {
    wallHigh: forest.wallHigh,
    wallLow: forest.wallLow,
    cliff: forest.cliff,
    ring: forest.tree,
    obstacle: (kind, fine) => (kind ? forest.stump(fine) : forest.boulder(fine)),
    pillar: forest.grovePillar,
    run: forest.ridgeRoot,
    glowDecor: forest.glowCaps,
    scatter: forest.tuft,
    loose: { bend: 0.3, tall: 0.42 },
    door: forest.doorBriar,
    doorThreads: forest.doorThreads,
    hazard: forest.bramble,
    gate: forest.gateRoots,
    raised: forest.rootWall,
    boundary: forest.FOREST_BOUNDARY,
    landmarks: forest.FOREST_LANDMARKS,
  },
  'biome.abyssal_catacombs': {
    square: true,
    wallHigh: crypt.wallHigh,
    wallLow: crypt.wallLow,
    cliff: crypt.cliff,
    ring: crypt.ring,
    obstacle: (kind, fine) => (kind ? crypt.sarcophagus(fine) : crypt.rubble(fine)),
    pillar: crypt.column,
    run: crypt.tombWall,
    glowDecor: crypt.votives,
    scatter: crypt.bones,
    loose: { hop: 0.2, hang: 0.3, turn: 0.7 },
    door: crypt.ribGate,
    doorThreads: forest.doorThreads,
    hazard: waterTile,
    raised: crypt.waxWall,
    boundary: crypt.CATACOMB_BOUNDARY,
    landmarks: crypt.CATACOMB_LANDMARKS,
  },
  'biome.crimson_citadel': {
    square: true,
    wallHigh: citadel.wallHigh,
    wallLow: citadel.wallLow,
    cliff: citadel.cliff,
    ring: citadel.ring,
    obstacle: (kind, fine) => (kind ? citadel.stores(fine) : citadel.rubble(fine)),
    pillar: citadel.post,
    run: citadel.parapet,
    glowDecor: citadel.wardFire,
    scatter: citadel.bolt,
    loose: { hop: 0.26, hang: 0.36, turn: 0.9 },
    door: citadel.portcullis,
    doorThreads: forest.doorThreads,
    hazard: waterTile,
    raised: citadel.clotBlock,
    boundary: citadel.CITADEL_BOUNDARY,
    landmarks: citadel.CITADEL_LANDMARKS,
  },
  'biome.arcane_ruins': {
    square: true,
    wallHigh: ruins.wallHigh,
    wallLow: ruins.wallLow,
    cliff: ruins.cliff,
    ring: ruins.ring,
    obstacle: (kind, fine) => (kind ? ruins.prism(fine) : ruins.cluster(fine)),
    pillar: ruins.pillar,
    run: ruins.ridge,
    runs: { stacks: ruins.shelf, carrels: ruins.shelf },
    glowDecor: ruins.sprouts,
    scatter: ruins.leaf,
    loose: { hop: 0.75, hang: 1.15, turn: 2.4 },
    door: ruins.dial,
    doorThreads: forest.doorThreads,
    hazard: waterTile,
    raised: ruins.risenShelf,
    boundary: ruins.RUINS_BOUNDARY,
    landmarks: RUINS_LANDMARKS,
  },
  'biome.void_dimension': {
    square: true,
    wallHigh: nothing.wallHigh,
    wallLow: nothing.wallLow,
    cliff: nothing.cliff,
    ring: nothing.ring,
    obstacle: (kind, fine) => (kind ? nothing.splitCube(fine) : nothing.blades(fine)),
    pillar: nothing.pillar,
    run: nothing.parapet,
    glowDecor: nothing.cracks,
    scatter: nothing.splinters,
    loose: { hop: 0.55, hang: 0.95, turn: 1.3 },
    door: nothing.teeth,
    doorThreads: forest.doorThreads,
    hazard: waterTile,
    rift: (kind, cells, width, walkable, edge, fine) => {
      const style = { ...(kind === 'chasm' ? CHASM : NULL_RIFT), edge };
      const loops = riftContour(cells, width, walkable, style.jag);
      return { hole: riftHole(loops), rim: riftRim(loops, cells, width, style, fine) };
    },
    // Nothing raises a wall here; a boss of another floor would raise the Void's own pillar.
    raised: () => nothing.pillar(true),
    boundary: nothing.VOID_BOUNDARY,
    landmarks: VOID_LANDMARKS,
  },
  'biome.prison_heart': {
    square: true,
    wallHigh: prison.wallHigh,
    wallLow: prison.wallLow,
    cliff: prison.cliff,
    ring: prison.ring,
    obstacle: (kind, fine) => (kind ? prison.capstan(fine) : prison.reel(fine)),
    pillar: prison.pillar,
    run: prison.drumRun,
    glowDecor: prison.needles,
    scatter: prison.snippet,
    loose: { hop: 0.34, hang: 0.5, turn: 1.2 },
    door: prison.reedGate,
    doorThreads: forest.doorThreads,
    // Its two rooms are authored without hazard tiles.
    hazard: waterTile,
    raised: prison.handBlock,
    boundary: prison.PRISON_BOUNDARY,
    landmarks: PRISON_LANDMARKS,
  },
  'biome.hearth': {
    wallHigh: hearth.wallHigh,
    wallLow: hearth.wallLow,
    cliff: hearth.cliff,
    ring: hearth.colonnade,
    obstacle: noRooms,
    pillar: noRooms,
    run: noRooms,
    glowDecor: hearth.candles,
    scatter: hearth.straw,
    door: noRooms,
    doorThreads: noRooms,
    hazard: noRooms,
    raised: noRooms,
    boundary: hearth.HEARTH_BOUNDARY,
    landmarks: {},
  },
};
