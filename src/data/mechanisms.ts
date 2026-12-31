/**
 * Things in a room that are plainly made to be used (docs/world-interaction/ENVIRONMENTAL_MECHANISMS.md). Each is the
 * second key to the floor's secret wall: a blow still opens it, none asks for an element, and none is on the way.
 */
export type MechanismRule =
  | 'together' // all alight at once, each burning only so long
  | 'echo' // ring back the order that was heard
  | 'haul' // turn it faster than it slips
  | 'sequence' // step on them in the order they are marked
  | 'still'; // stand in it and do not move
export type MechanismVoice = 'flame' | 'bell' | 'winch' | 'rune' | 'glass';

export interface MechanismDef {
  id: string;
  biome: string;
  rule: MechanismRule;
  voice: MechanismVoice;
  /** `post`: stands by a wall, takes its tile, is used by hand. `plate`: lies on the floor, is used by standing on it. */
  part: 'post' | 'plate';
  parts: number;
  /** `together`: seconds each burns. `haul`: turns it takes. `still`: seconds. Otherwise unused. */
  amount: number;
}

export const MECHANISMS: readonly MechanismDef[] = [
  { id: 'mechanism.forest_lamps', biome: 'biome.forgotten_forest', rule: 'together', voice: 'flame', part: 'post', parts: 3, amount: 12 },
  { id: 'mechanism.crypt_bells', biome: 'biome.abyssal_catacombs', rule: 'echo', voice: 'bell', part: 'post', parts: 3, amount: 0 },
  { id: 'mechanism.citadel_winch', biome: 'biome.crimson_citadel', rule: 'haul', voice: 'winch', part: 'post', parts: 1, amount: 5 },
  { id: 'mechanism.ruin_plates', biome: 'biome.arcane_ruins', rule: 'sequence', voice: 'rune', part: 'plate', parts: 3, amount: 0 },
  { id: 'mechanism.void_ring', biome: 'biome.void_dimension', rule: 'still', voice: 'glass', part: 'plate', parts: 1, amount: 2.5 },
];

export const MECHANISM_RULES = {
  /** Share of the floors with a secret wall that also have its mechanism. */
  chance: 0.5,
  /** Clearances (tiles): from doors, from the room's middle (more where goods stand), from objects, from foes' spots. */
  fromDoor: 3,
  fromMiddle: 2.5,
  fromGoods: 4.5,
  fromProp: 1.6,
  fromSpawn: 1.5,
  /** Between two posts, and between two plates. */
  apart: { post: 5, plate: 3.2 },
  /** And no farther than this (tiles), so the slowest hero can light all three lamps with half the time to spare. */
  within: 17,
  /** Reach of a plate (tiles). */
  plate: 0.8,
  ring: 1.15,
  /** The bells: how near the hero must be to be sung to, between notes, before the song again, and before a try is forgotten (s). */
  hear: 5.5,
  note: 0.6,
  again: 6,
  afterWrong: 1.2,
  forget: 8,
  /** The winch: seconds before it slips, and from one tooth to the next. */
  grace: 0.8,
  slip: 0.55,
  /** Slower than this (m/s) is standing still; what was gathered is lost this many times faster. */
  stillSpeed: 0.4,
  scatter: 2,
  /** Seconds from the last act to the wall opening: the light runs there. */
  payoff: 0.6,
} as const;

export const mechanismOf = (biome: string): MechanismDef | undefined => MECHANISMS.find((m) => m.biome === biome);

export function getMechanism(id: string): MechanismDef {
  const def = MECHANISMS.find((m) => m.id === id);
  if (!def) throw new Error(`Unknown mechanism ${id}`);
  return def;
}
