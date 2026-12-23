import type * as THREE from 'three';
import type { LandmarkId } from '../../data/surfaces';
import * as crypt from './catacombKit';
import * as citadel from './citadelKit';
import * as forest from './forestKit';
import * as hearth from './hearthKit';
import * as ruins from './ruinsKit';
import { RUINS_LANDMARKS } from './ruinsLandmarks';
import { waterTile } from '../blackWater';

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
  glowDecor(fine: boolean): THREE.BufferGeometry;
  scatter(fine: boolean): THREE.BufferGeometry;
  door(fine: boolean): THREE.BufferGeometry;
  doorThreads(fine: boolean): THREE.BufferGeometry;
  /** One hazard tile, origin at its center. */
  hazard(fine: boolean): THREE.BufferGeometry;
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
    door: forest.doorBriar,
    doorThreads: forest.doorThreads,
    hazard: forest.bramble,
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
    glowDecor: ruins.sprouts,
    scatter: ruins.leaf,
    door: ruins.dial,
    doorThreads: forest.doorThreads,
    hazard: waterTile,
    raised: ruins.risenShelf,
    boundary: ruins.RUINS_BOUNDARY,
    landmarks: RUINS_LANDMARKS,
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
