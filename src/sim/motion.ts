import type { TileMap } from '../world/tilemap';
import type { Actor, BeamSegment } from './types';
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
  const steps = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dy * dy) / 0.25));
  const sx = dx / steps;
  const sy = dy / steps;
  // The body takes the step and gives it back when it does not fit there.
  for (let i = 0; i < steps; i++) {
    const { x, y } = a;
    if (sx !== 0) { a.x = x + sx; if (!map.bodyFree(a, passable)) a.x = x; }
    if (sy !== 0) { a.y = y + sy; if (!map.bodyFree(a, passable)) a.y = y; }
  }
}

/** One tick of a body's own speed and of what pushes it (`vx + kx`, `vy + ky`), stopped by walls. */
export function driftActor(map: TileMap, a: Actor, dt: number, flying: boolean): void {
  const dx = (a.vx + a.kx) * dt, dy = (a.vy + a.ky) * dt;
  // Nearly every step is one short one: taken here, so that nothing is handed over.
  if (dx * dx + dy * dy > 0.0625) { moveActor(map, a, dx, dy, flying); return; }
  const passable = flying ? map.flyablePredicate : map.walkablePredicate, { x, y } = a;
  if (dx !== 0) { a.x = x + dx; if (!map.bodyFree(a, passable)) a.x = x; }
  if (dy !== 0) { a.y = y + dy; if (!map.bodyFree(a, passable)) a.y = y; }
}

/** How close to a tile (m) a body counts as touching it. */
const TOUCH = 0.08;

/**
 * Turns a wished direction along the walls the body touches, in place: the part that pushes into a tile is dropped and
 * the rest keeps the wished length. Routes run through tile centers, where a body wider than a tile does not fit beside a
 * corner; without this it pushed against the corner for good.
 */
export function slideAlongWalls(map: TileMap, a: Actor, dir: { x: number; y: number }): void {
  const wish = length(dir.x, dir.y);
  if (wish < 1e-4) return;
  const r = a.radius + TOUCH;
  for (let ty = Math.floor(a.y - r); ty <= Math.floor(a.y + r); ty++) {
    for (let tx = Math.floor(a.x - r); tx <= Math.floor(a.x + r); tx++) {
      if (map.isWalkableTile(map.get(tx, ty))) continue;
      const nx = a.x - Math.max(tx, Math.min(a.x, tx + 1));
      const ny = a.y - Math.max(ty, Math.min(a.y, ty + 1));
      const d = length(nx, ny);
      if (d < 1e-4 || d >= r) continue;
      const into = (dir.x * nx + dir.y * ny) / d;
      if (into >= 0) continue;
      dir.x -= (into * nx) / d;
      dir.y -= (into * ny) / d;
    }
  }
  const left = length(dir.x, dir.y);
  if (left < 0.05 * wish) return;
  dir.x *= wish / left;
  dir.y *= wish / left;
}

/**
 * Takes the push into an exposed corner out of a step, in place, so that a body that only grazes one goes round it instead
 * of stopping dead. A flat wall, or the joint between two of its tiles, changes nothing; the step never grows.
 */
export function roundCorners(map: TileMap, a: Actor, move: { x: number; y: number }): void {
  const r = a.radius + length(move.x, move.y);
  for (let ty = Math.floor(a.y - r); ty <= Math.floor(a.y + r); ty++) {
    for (let tx = Math.floor(a.x - r); tx <= Math.floor(a.x + r); tx++) {
      if (map.isWalkableTile(map.get(tx, ty))) continue;
      const nx = a.x - Math.max(tx, Math.min(a.x, tx + 1));
      const ny = a.y - Math.max(ty, Math.min(a.y, ty + 1));
      const d = length(nx, ny);
      if (nx === 0 || ny === 0 || d >= r) continue;
      if (!map.isWalkableTile(map.get(tx + Math.sign(nx), ty)) || !map.isWalkableTile(map.get(tx, ty + Math.sign(ny)))) continue;
      const into = (move.x * nx + move.y * ny) / d;
      if (into >= 0) continue;
      move.x -= (into * nx) / d;
      move.y -= (into * ny) / d;
    }
  }
}

/** Marches along a ray until a solid tile; returns the free distance (capped at maxDist). */
export function rayFreeDistance(map: TileMap, x: number, y: number, dirX: number, dirY: number, maxDist: number, step = 0.2): number {
  for (let d = step; d <= maxDist; d += step) {
    if (map.solidAt(x + dirX * d, y + dirY * d)) return Math.max(0, d - step);
  }
  return maxDist;
}

const COVER_STEP = 0.2;
const LOS_STEP = 0.3;

/**
 * How far one must go from (x, y) toward (tx, ty) to leave the cover right under it: 0 on open ground, the obstacle's
 * extent for a flyer hovering over one, -1 inside a tile no flyer enters or when the cover reaches (tx, ty).
 */
function coverUnder(map: TileMap, x: number, y: number, dirX: number, dirY: number, dist: number): number {
  for (let d = 0; d < dist; d += COVER_STEP) {
    const t = map.get(Math.floor(x + dirX * d), Math.floor(y + dirY * d));
    if (!map.isSolidTile(t)) return d;
    if (!map.isFlyableTile(t)) return -1;
  }
  return dist < COVER_STEP ? 0 : -1;
}

/**
 * Line of sight from a point to an actor. A flyer may hover over an obstacle, whose tile is solid to spells: the
 * cover right under either end does not hide it (a chain also leaves from a flyer), everything in between still does.
 */
export function canReach(map: TileMap, x: number, y: number, a: Actor): boolean {
  // Open ground under both, as almost always: asked too seldom for V8 to optimize, so nothing is worked out before this.
  if (!map.solidAt(x, y) && !map.solidAt(a.x, a.y)) return hasLineOfSight(map, x, y, a.x, a.y);
  const dx = a.x - x;
  const dy = a.y - y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist < 1e-4) return true;
  const ux = dx / dist;
  const uy = dy / dist;
  const from = coverUnder(map, x, y, ux, uy, dist);
  const to = coverUnder(map, a.x, a.y, -ux, -uy, dist);
  if (from < 0 || to < 0) return sameCover(map, x, y, ux, uy, dist);
  if (from + to >= dist) return true;
  return hasLineOfSight(map, x + ux * from, y + uy * from, a.x - ux * to, a.y - uy * to);
}

/** Both ends hover over the same obstacle: nothing but tiles a flyer can cross lies between them. */
function sameCover(map: TileMap, x: number, y: number, ux: number, uy: number, dist: number): boolean {
  for (let d = 0; d <= dist; d += COVER_STEP) if (!map.isFlyableTile(map.get(Math.floor(x + ux * d), Math.floor(y + uy * d)))) return false;
  return true;
}

/**
 * Puts an actor that was carried without collision (a latched gargoyle) back on ground it fits on: its own place,
 * else the closest free point on rings around (x, y), else (x, y) itself.
 */
export function settleActor(map: TileMap, a: Actor, x: number, y: number, passable: (t: number) => boolean): void {
  if (map.circleFree(a.x, a.y, a.radius, passable)) return;
  a.x = x;
  a.y = y;
  if (map.circleFree(x, y, a.radius, passable)) return;
  for (let r = 0.2; r <= 1.6; r += 0.2) {
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const px = x + Math.cos(ang) * r;
      const py = y + Math.sin(ang) * r;
      if (!map.circleFree(px, py, a.radius, passable)) continue;
      a.x = px;
      a.y = py;
      return;
    }
  }
}

/** Line of sight between two points (projectile-solid tiles block). */
export function hasLineOfSight(map: TileMap, x0: number, y0: number, x1: number, y1: number): boolean {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist < 1e-4) return true;
  // `rayFreeDistance` written out: asked hundreds of times a second, and every fraction handed over is an object to V8.
  const ux = dx / dist, uy = dy / dist;
  for (let d = LOS_STEP; d <= dist; d += LOS_STEP) {
    if (map.isSolidTile(map.get(Math.floor(x0 + ux * d), Math.floor(y0 + uy * d)))) return d - LOS_STEP >= dist - LOS_STEP - 0.01;
  }
  return true;
}

/**
 * How far a burst at (x, y) gets in each direction before a wall, as a share of `radius`: out[i] is the angle
 * `turn` + 2π·i / out.length. The same ray as `hasLineOfSight`, so what is drawn with it is what is hit. The cover right under a
 * flyer does not count.
 */
export function shelteredReach(map: TileMap, x: number, y: number, radius: number, out: Float32Array, turn = 0): void {
  for (let i = 0; i < out.length; i++) {
    const ang = turn + (i / out.length) * Math.PI * 2;
    const ux = Math.cos(ang);
    const uy = Math.sin(ang);
    const from = Math.max(0, coverUnder(map, x, y, ux, uy, radius));
    const left = radius - from;
    const free = rayFreeDistance(map, x + ux * from, y + uy * from, ux, uy, left, LOS_STEP);
    out[i] = free >= left ? 1 : (from + free + LOS_STEP) / radius;
  }
}

/** Distance from a point to a beam segment. */
/** Whether a body of radius `r` touches the strip that runs `length` m from (x, y) along `angle`, `width` m across: the rectangle its warning draws. */
export function touchesStrip(px: number, py: number, r: number, x: number, y: number, angle: number, length: number, width: number): boolean {
  const c = Math.cos(angle), s = Math.sin(angle), dx = px - x, dy = py - y;
  const along = dx * c + dy * s;
  return along >= -r && along <= length + r && Math.abs(dy * c - dx * s) <= width / 2 + r;
}

export function distToSegment(px: number, py: number, s: BeamSegment): number {
  const vx = s.x1 - s.x0;
  const vy = s.y1 - s.y0;
  const len2 = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, ((px - s.x0) * vx + (py - s.y0) * vy) / len2));
  return length(px - (s.x0 + vx * t), py - (s.y0 + vy * t));
}
