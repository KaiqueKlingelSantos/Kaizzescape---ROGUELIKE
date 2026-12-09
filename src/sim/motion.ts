import type { TileMap } from '../world/tilemap';
import type { Actor } from './types';
import { length } from '../core/math';

/**
 * Kinematic circle movement against the tile grid with axis-separated sliding.
 * Large moves are sub-stepped so fast dashes/lunges never tunnel through walls.
 */
export function moveActor(map: TileMap, a: Actor, dx: number, dy: number, flying = false): void {
  moveActorWith(map, a, dx, dy, flying ? map.flyablePredicate : map.walkablePredicate);
}

/** `moveActor` with an explicit passability test (the player's dash crosses the chasm). */
export function moveActorWith(map: TileMap, a: Actor, dx: number, dy: number, passable: (t: number) => boolean): void {
  const dist = length(dx, dy);
  const steps = Math.max(1, Math.ceil(dist / 0.25));
  const sx = dx / steps;
  const sy = dy / steps;
  for (let i = 0; i < steps; i++) {
    if (sx !== 0 && map.circleFree(a.x + sx, a.y, a.radius, passable)) a.x += sx;
    if (sy !== 0 && map.circleFree(a.x, a.y + sy, a.radius, passable)) a.y += sy;
  }
}

/** Marches along a ray until a solid tile; returns the free distance (capped at maxDist). */
export function rayFreeDistance(map: TileMap, x: number, y: number, dirX: number, dirY: number, maxDist: number, step = 0.2): number {
  for (let d = step; d <= maxDist; d += step) {
    if (map.solidAt(x + dirX * d, y + dirY * d)) return Math.max(0, d - step);
  }
  return maxDist;
}

/** Line of sight between two points (projectile-solid tiles block). */
export function hasLineOfSight(map: TileMap, x0: number, y0: number, x1: number, y1: number): boolean {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = length(dx, dy);
  if (dist < 1e-4) return true;
  return rayFreeDistance(map, x0, y0, dx / dist, dy / dist, dist, 0.3) >= dist - 0.31;
}
