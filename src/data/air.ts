/** What drifts in the air of each world (docs/world-map-overhaul/PROJETO.md §8). Meters, seconds. */
export interface AirKind {
  id: string;
  /** One of the particle shapes: a dot of light, a needle along its flight, a turning facet. Mist is a wide, dim dot. */
  shape: 'dot' | 'needle' | 'shard';
  color: number;
  hdr: number;
  size: number;
  endSize: number;
  /** Seconds between two of them. */
  every: number;
  life: number;
  /** Where it starts, above the ground it hangs over. */
  from: readonly [number, number];
  /** Along the world's x and y, the same for all: the wind. */
  wind: readonly [number, number];
  /** Each one's own way, any direction. */
  wander: number;
  /** Up, or down when negative. */
  rise: number;
  over: 'floor' | 'beyond' | 'both';
}

export const AIR_RULES = {
  /** Half the width of the ground around the camera where things appear. */
  reach: 15,
  /** Largest over the floor, so nothing in the air passes for a shot or a pickup. */
  largest: 0.4,
  /** The most alive at once, at full density. */
  most: 110,
  /** How much rarer everything gets while a fight is on. */
  hush: 2,
  /** Places tried for a kind that belongs only to the floor or only beyond it. */
  tries: 4,
} as const;

export const AIR: Readonly<Record<string, { kinds: readonly AirKind[] }>> = {
  'biome.forgotten_forest': { kinds: [
    { id: 'leaf', shape: 'shard', color: 0x8c9440, hdr: 0.6, size: 0.38, endSize: 0.32, every: 0.13, life: 5.5, from: [2.2, 3.6], wind: [0.75, 0.35], wander: 0.25, rise: -0.5, over: 'both' },
    { id: 'firefly', shape: 'dot', color: 0xc8ff8a, hdr: 1.6, size: 0.24, endSize: 0.1, every: 0.11, life: 3.4, from: [0.4, 1.8], wind: [0, 0], wander: 0.35, rise: 0.04, over: 'both' },
  ] },
  'biome.abyssal_catacombs': { kinds: [
    { id: 'candlesoul', shape: 'dot', color: 0xc0b0ff, hdr: 1.5, size: 0.26, endSize: 0.08, every: 0.11, life: 3.6, from: [0.1, 0.8], wind: [0, 0], wander: 0.06, rise: 0.4, over: 'both' },
    { id: 'dust', shape: 'dot', color: 0xb8b0a0, hdr: 0.7, size: 0.15, endSize: 0.12, every: 0.14, life: 4.5, from: [0.4, 2.2], wind: [0, 0], wander: 0.08, rise: 0, over: 'floor' },
    { id: 'mist', shape: 'dot', color: 0x7a74b8, hdr: 0.16, size: 5, endSize: 7, every: 0.5, life: 6, from: [0.2, 0.7], wind: [0.18, -0.06], wander: 0.08, rise: 0, over: 'beyond' },
  ] },
  'biome.crimson_citadel': { kinds: [
    { id: 'ember', shape: 'dot', color: 0xffb050, hdr: 1.8, size: 0.32, endSize: 0.06, every: 0.11, life: 3.4, from: [0.1, 0.6], wind: [0.5, -0.2], wander: 0.25, rise: 1, over: 'both' },
    { id: 'ash', shape: 'shard', color: 0x9a8c88, hdr: 0.6, size: 0.24, endSize: 0.2, every: 0.14, life: 5, from: [2, 3.4], wind: [0.4, -0.15], wander: 0.12, rise: -0.45, over: 'both' },
    { id: 'smoke', shape: 'dot', color: 0xb0705a, hdr: 0.12, size: 4, endSize: 7, every: 0.5, life: 5, from: [0.5, 1.5], wind: [0.3, -0.12], wander: 0.05, rise: 0.35, over: 'beyond' },
  ] },
  'biome.arcane_ruins': { kinds: [
    { id: 'page', shape: 'shard', color: 0xe0d6b8, hdr: 0.8, size: 0.4, endSize: 0.4, every: 0.22, life: 6, from: [0.8, 2.6], wind: [-0.35, 0.3], wander: 0.2, rise: 0.02, over: 'both' },
    { id: 'glyphdust', shape: 'needle', color: 0xa8b8ff, hdr: 1.5, size: 0.38, endSize: 0.12, every: 0.11, life: 2.6, from: [0.05, 0.4], wind: [0, 0], wander: 0, rise: 0.7, over: 'floor' },
  ] },
  'biome.void_dimension': { kinds: [
    { id: 'shard', shape: 'shard', color: 0x7a68b8, hdr: 0.8, size: 0.34, endSize: 0.24, every: 0.15, life: 5, from: [0.1, 1], wind: [0, 0], wander: 0.1, rise: 0.35, over: 'both' },
    { id: 'stardust', shape: 'dot', color: 0xd8c8ff, hdr: 1.4, size: 0.2, endSize: 0.1, every: 0.11, life: 4, from: [0.4, 2.4], wind: [0, 0], wander: 0.05, rise: 0, over: 'both' },
  ] },
  'biome.prison_heart': { kinds: [
    { id: 'thread', shape: 'needle', color: 0xb8ffc8, hdr: 1, size: 0.4, endSize: 0.32, every: 0.17, life: 5, from: [2, 3.4], wind: [0, 0], wander: 0.12, rise: -0.45, over: 'both' },
    { id: 'dust', shape: 'dot', color: 0xb0a49c, hdr: 0.7, size: 0.15, endSize: 0.12, every: 0.13, life: 4.2, from: [0.4, 2.2], wind: [0, 0], wander: 0.08, rise: 0, over: 'floor' },
    { id: 'murk', shape: 'dot', color: 0x8a5a80, hdr: 0.13, size: 5, endSize: 7, every: 0.5, life: 6, from: [0.2, 0.8], wind: [-0.12, 0.1], wander: 0.06, rise: 0, over: 'beyond' },
  ] },
  'biome.hearth': { kinds: [
    { id: 'spark', shape: 'dot', color: 0xffc070, hdr: 1.4, size: 0.22, endSize: 0.06, every: 0.2, life: 2.8, from: [0.2, 0.9], wind: [0, 0], wander: 0.18, rise: 0.6, over: 'floor' },
    { id: 'lint', shape: 'needle', color: 0xd8ccff, hdr: 0.8, size: 0.34, endSize: 0.28, every: 0.19, life: 5.5, from: [0.6, 2.6], wind: [0.3, 0.12], wander: 0.12, rise: -0.08, over: 'both' },
  ] },
};
