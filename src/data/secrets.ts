/**
 * The wall that hides a secret room, by world (docs/world-interaction/SECRET_DISCOVERY_DESIGN.md): how it is built and
 * comes apart (render/secretSeal.ts), what it sounds like, and the color of the cold dust that leaks from it.
 */
export type SealForm = 'rootbound' | 'waxed' | 'postern' | 'shelf' | 'adrift';
export type SealVoice = 'stone' | 'tomb' | 'hinge' | 'rail' | 'glass';

export interface SecretLook {
  seal: SealForm;
  voice: SealVoice;
  /** Dust knocked loose and thrown up by the pieces. */
  dust: number;
  /** The draft that leaks through the joints, and how bright it is. */
  draft: number;
  draftHdr: number;
}

export const SECRETS: Readonly<Record<string, SecretLook>> = {
  'biome.forgotten_forest': { seal: 'rootbound', voice: 'stone', dust: 0x9a927c, draft: 0xcfe8d8, draftHdr: 0.9 },
  'biome.abyssal_catacombs': { seal: 'waxed', voice: 'tomb', dust: 0xb0a690, draft: 0xbcd0ff, draftHdr: 0.9 },
  'biome.crimson_citadel': { seal: 'postern', voice: 'hinge', dust: 0x8f7c78, draft: 0xffd9b0, draftHdr: 0.9 },
  'biome.arcane_ruins': { seal: 'shelf', voice: 'rail', dust: 0xcfc6b0, draft: 0xffe6b8, draftHdr: 0.9 },
  'biome.void_dimension': { seal: 'adrift', voice: 'glass', dust: 0x9a8cc8, draft: 0xc8b0ff, draftHdr: 1.2 },
};

export const SECRET_RULES = {
  /** Least seconds between two answers of a wall struck during a fight. */
  knockGap: 0.5,
  /** Within this many tiles the draft shows; within the other, the wall whistles. */
  draftReach: 9,
  whistleReach: 4,
  draftEvery: 0.45,
  whistleEvery: 4.5,
  /** Seconds from the blow to the first hidden tile showing, and from one step to the next. */
  waveDelay: 0.2,
  waveStep: 0.032,
  /** Seconds from the blow to the discovery chord. */
  /** Light passing this near (tiles) makes the wall's seams shine, at most this often (s). */
  glimpseReach: 3.5,
  glimpseGap: 3,
  chordDelay: 0.45,
} as const;

/**
 * How a secret room is staged (§6): pieces that stand in it, one tile each, and where the chest and the cursed relics
 * go. Spots are [side, deep] in tiles from the room's middle, deep away from its way in. The Catacombs and the Void's
 * rift have no rows: a boss waits there and needs the floor.
 */
export type ScenePiece = 'lampDark' | 'lampLit' | 'rootClaw' | 'rack' | 'standard' | 'lectern' | 'vice' | 'fromForest' | 'fromCrypt' | 'fromCitadel' | 'fromRuins';
export type SceneSpot = readonly [side: number, deep: number];

export interface SecretScene {
  id: string;
  biome: string;
  /** What the pieces face: the middle of the room, the aisle that leads to the chest, or the camera. */
  face: 'middle' | 'aisle' | 'camera';
  pieces: readonly { kind: ScenePiece; at: SceneSpot }[];
  chest: SceneSpot;
  /** Where the relics lie; without it, beside the chest. */
  relics?: SceneSpot;
}

const CORNERS: readonly SceneSpot[] = [[-2, -2], [2, -2], [2, 2], [-2, 2]];
const AISLE: readonly SceneSpot[] = [[-2, 0], [2, 0], [-2, 2], [2, 2]];
const stand = (spots: readonly SceneSpot[], ...kinds: ScenePiece[]) => spots.map((at, i) => ({ kind: kinds[i % kinds.length], at }));

export const SECRET_SCENES: readonly SecretScene[] = [
  { id: 'forest.lamps', biome: 'biome.forgotten_forest', face: 'middle', pieces: stand(CORNERS, 'lampDark', 'lampDark', 'lampLit', 'lampDark'), chest: [0, 0] },
  { id: 'forest.nest', biome: 'biome.forgotten_forest', face: 'aisle', pieces: stand(AISLE, 'rootClaw'), chest: [0, 2], relics: [0, 0] },
  { id: 'citadel.armory', biome: 'biome.crimson_citadel', face: 'aisle', pieces: stand(AISLE, 'rack'), chest: [0, 2], relics: [0, 0] },
  { id: 'citadel.vigil', biome: 'biome.crimson_citadel', face: 'middle', pieces: stand(CORNERS, 'standard'), chest: [0, 0] },
  { id: 'ruins.reading', biome: 'biome.arcane_ruins', face: 'middle', pieces: stand(CORNERS, 'lectern'), chest: [0, 0] },
  { id: 'ruins.workshop', biome: 'biome.arcane_ruins', face: 'aisle', pieces: stand(AISLE, 'vice'), chest: [0, 2], relics: [0, 0] },
  { id: 'void.fallen', biome: 'biome.void_dimension', face: 'camera', pieces: stand(CORNERS, 'fromForest', 'fromCrypt', 'fromCitadel', 'fromRuins'), chest: [0, 0] },
];

/** The light a piece throws on the floor round it (tiles, strength; warm like a lamp or cool like the biome's own). */
export const SCENE_LIGHTS: Partial<Record<ScenePiece, { radius: number; strength: number; warm: boolean }>> = {
  lampLit: { radius: 4.2, strength: 1.3, warm: true },
  standard: { radius: 2.6, strength: 0.9, warm: false },
  lectern: { radius: 1.6, strength: 0.6, warm: false },
  vice: { radius: 1.8, strength: 0.7, warm: false },
  fromForest: { radius: 1.8, strength: 0.7, warm: true },
};

export function getScene(id: string): SecretScene {
  const scene = SECRET_SCENES.find((s) => s.id === id);
  if (!scene) throw new Error(`Unknown secret scene ${id}`);
  return scene;
}
