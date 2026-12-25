import { BIOME_BY_ID } from '../data/biomes';
import { generateFloor, type Floor } from '../world/dungeon';
import type { RunState } from './run';
import { World } from './world';

/** Generates the run's current floor: the plan's biome with the floor's own seed. */
export function generateRunFloor(run: RunState): Floor {
  const biome = BIOME_BY_ID.get(run.floorPlan.biomeId);
  if (!biome) throw new Error(`Unknown biome ${run.floorPlan.biomeId}`);
  return generateFloor(run.currentFloorSeed, biome, run.floorPlan.kind, { rift: run.riftOpen, explore: run.explore && { seenEvents: run.eventsSeen } });
}

/** A fresh simulation of the run's current floor. */
export function worldForRun(run: RunState): World {
  run.floorStart = run.snapshot();
  return new World(generateRunFloor(run), run);
}

/**
 * After `world.floorComplete`: moves the run to the next floor (carrying the player's HP) and returns
 * the new floor's World. Returns null when there is no next floor, or when the run was already lost.
 */
export function nextFloorWorld(world: World): World | null {
  if (!world.floorComplete || world.gameOver) return null;
  if (!world.run.advanceFloor(world.player.hp)) return null;
  return worldForRun(world.run);
}
