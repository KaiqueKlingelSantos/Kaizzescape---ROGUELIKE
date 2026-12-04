import { BIOMES } from '../src/data/biomes';
import type { StatModifier } from '../src/data/relics';
import { RunState } from '../src/sim/run';
import type { Actor } from '../src/sim/types';
import { EMPTY_INPUT, World, type SimInput } from '../src/sim/world';
import { generateFloor } from '../src/world/dungeon';

export const forest = BIOMES.find((b) => b.id === 'biome.forgotten_forest')!;
export const DT = 1 / 60;

export function makeWorld(seed = 4242, opts: { character?: string; meta?: StatModifier[] } = {}): World {
  return new World(generateFloor(seed, forest), new RunState(seed, opts.character ?? 'char.kaizz', opts.meta ?? [], []));
}

/** Spawns an enemy next to the player and skips its spawn portal so it can be hit immediately. */
export function readyEnemy(world: World, id: string, dx = 3, dy = 0): Actor {
  const p = world.player;
  const a = world.spawnEnemy(id, p.x + dx, p.y + dy, { room: world.floor.startRoom });
  a.ai!.state = 'chase';
  a.ai!.timer = 0;
  return a;
}

export function step(world: World, ticks: number, input: Partial<SimInput> = {}): void {
  const inp = { ...EMPTY_INPUT, aimX: world.player.x, aimY: world.player.y + 1, ...input };
  for (let i = 0; i < ticks; i++) world.update(DT, inp);
}

/** Records every emission of the given events. */
export function record<K extends string>(world: World, names: K[]): Record<K, unknown[]> {
  const out = {} as Record<K, unknown[]>;
  for (const n of names) {
    out[n] = [];
    (world.events as unknown as { on: (k: string, f: (p: unknown) => void) => void }).on(n, (p) => out[n].push(p));
  }
  return out;
}
