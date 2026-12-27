/**
 * How a room shuts for a fight and opens after it (docs/world-interaction/REACTIVE_ENVIRONMENT.md §2). Only the picture
 * and the sound: the way is shut and free in the very step the simulation says so.
 */
export type DoorMove = 'grow' | 'straighten' | 'drop' | 'unfold' | 'bite' | 'rise';
export type DoorVoice = 'briar' | 'bone' | 'grate' | 'dial' | 'glass' | 'thread';

export interface DoorLook {
  move: DoorMove;
  voice: DoorVoice;
  /** What it knocks loose as it lands and as it goes. */
  dust: number;
}

export const DOORS: Readonly<Record<string, DoorLook>> = {
  'biome.forgotten_forest': { move: 'grow', voice: 'briar', dust: 0x6f7a4a },
  'biome.abyssal_catacombs': { move: 'straighten', voice: 'bone', dust: 0xb0a690 },
  'biome.crimson_citadel': { move: 'drop', voice: 'grate', dust: 0x8f7c78 },
  'biome.arcane_ruins': { move: 'unfold', voice: 'dial', dust: 0xcfc6b0 },
  'biome.void_dimension': { move: 'bite', voice: 'glass', dust: 0x9a8cc8 },
  'biome.prison_heart': { move: 'rise', voice: 'thread', dust: 0x9a8f8a },
};

export const doorLook = (biome: string): DoorLook => DOORS[biome] ?? DOORS['biome.prison_heart'];

export const DOOR_RULES = {
  /** Seconds one tile takes to shut. Short: the way is already barred, and must not look passable. */
  close: 0.18,
  /** Seconds one tile takes to clear. The way is already free. */
  open: 0.5,
  /** Seconds between one tile of a door and the next. */
  stagger: 0.03,
} as const;
