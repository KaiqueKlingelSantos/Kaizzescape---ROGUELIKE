import type { ElementId } from '../data/elements';
import { GROUND_ANSWERS, GROUND_RULES, type GroundAnswer } from '../data/ground';
import type { Floor } from '../world/dungeon';
import { Tile } from '../world/tilemap';
import type { World } from './world';

/**
 * Hazard tiles calmed by the hero's magic (data/ground.ts). The tile stays a hazard on the map, so routes, rules and
 * the generator know nothing of this: only the hero's step asks `isCalm`. Rooms where a boss waits never answer.
 */
export interface Ground {
  readonly answer: GroundAnswer | undefined;
  /** Per tile: the simulation time until which it is calm. */
  readonly until: Float32Array;
  /** Tiles calm now. */
  readonly calm: number[];
  /** Tiles about to catch it from a neighbor, when, and how much further it goes from there. */
  readonly next: number[];
  readonly nextAt: Float32Array;
  readonly nextStep: Uint8Array;
}

export function createGround(floor: Floor): Ground {
  const n = floor.map.tiles.length;
  return { answer: GROUND_ANSWERS[floor.biomeId], until: new Float32Array(n), calm: [], next: [], nextAt: new Float32Array(n), nextStep: new Uint8Array(n) };
}

export const isCalm = (world: World, tile: number): boolean => world.ground.until[tile] > world.time;

/** What the hero's magic does to the world where it passes: a circle, given its elements. */
export function touchGround(world: World, x: number, y: number, r: number, elements: readonly ElementId[]): void {
  if (elements.includes('light')) world.rooms.glimpseSecret(x, y);
  const { answer } = world.ground;
  if (!answer || !elements.includes(answer.element)) return;
  const { map } = world, reach = r * r;
  strike(world, map.width * Math.floor(y) + Math.floor(x), answer.spread);
  // Then every tile whose middle lies inside.
  for (let ty = Math.floor(y - r); ty <= y + r; ty++) {
    for (let tx = Math.floor(x - r); tx <= x + r; tx++) {
      if (map.inBounds(tx, ty) && (tx + 0.5 - x) ** 2 + (ty + 0.5 - y) ** 2 <= reach) strike(world, ty * map.width + tx, answer.spread);
    }
  }
}

/** The same along a line already clipped to walls (beams, arcs, burning lines). */
export function touchGroundLine(world: World, x0: number, y0: number, x1: number, y1: number, elements: readonly ElementId[]): void {
  const { answer } = world.ground;
  if (!elements.includes('light') && (!answer || !elements.includes(answer.element))) return;
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.5));
  for (let i = 0; i <= steps; i++) touchGround(world, x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, 0, elements);
}

function strike(world: World, tile: number, spread: number): void {
  const { map, ground } = world;
  if (map.tiles[tile] !== Tile.Hazard) return;
  const room = world.floor.rooms[map.roomOf[tile]];
  if (!room || room.type === 'boss' || room.type === 'secret') return;
  const until = world.time + ground.answer!.last, was = ground.until[tile];
  if (until - was < GROUND_RULES.renewEvery) return;
  ground.until[tile] = until;
  if (was <= world.time) {
    if (!ground.calm.includes(tile)) ground.calm.push(tile);
    world.events.emit('groundCalmed', { tile, x: (tile % map.width) + 0.5, y: Math.floor(tile / map.width) + 0.5 });
  }
  if (spread === 0) return;
  for (let d = 0; d < 4; d++) {
    const n = tile + (d === 0 ? 1 : d === 1 ? -1 : d === 2 ? map.width : -map.width);
    // Nor back to where it came from: that tile holds nearly as long already.
    if (map.tiles[n] !== Tile.Hazard || until - ground.until[n] < GROUND_RULES.renewEvery || ground.next.includes(n)) continue;
    ground.next.push(n);
    ground.nextAt[n] = world.time + GROUND_RULES.spreadEvery;
    ground.nextStep[n] = spread - 1;
  }
}

export function updateGround(world: World, dt: number): void {
  const { ground, map, time } = world;
  for (let i = ground.next.length - 1; i >= 0; i--) {
    const tile = ground.next[i];
    if (ground.nextAt[tile] > time) continue;
    ground.next.splice(i, 1);
    strike(world, tile, ground.nextStep[tile]);
  }
  for (let i = ground.calm.length - 1; i >= 0; i--) {
    const tile = ground.calm[i], left = ground.until[tile] - time;
    const x = (tile % map.width) + 0.5, y = Math.floor(tile / map.width) + 0.5;
    if (left <= 0) {
      ground.calm.splice(i, 1);
      world.events.emit('groundReturns', { tile, x, y });
    } else if (left <= GROUND_RULES.warn && left + dt > GROUND_RULES.warn) world.events.emit('groundWarns', { tile, x, y });
  }
}
