import type { World } from '../sim/world';

/**
 * Gamepad aim (KZS-081). A stick gives a direction, never a place, so the spells that land on the ground take their
 * distance from the foe being aimed at. Pure over the world: it runs the same in the app and in tests.
 */
export const PAD_AIM = {
  /** Meters: the aim with the stick at rest, and at the two ends of its throw, when no foe is ahead. */
  idle: 5, near: 2.5, far: 8,
  /** Stick tilt at which aiming starts (`InputManager`). */
  stickMin: 0.35,
  range: 16,
  /** Half angle, in degrees, inside which a foe sets the distance. Wider than the assist: it bends nothing. */
  distanceCone: 30,
} as const;

const out = { dirX: 0, dirY: 1, distance: 8 };
const rad = (deg: number): number => (deg * Math.PI) / 180;

/**
 * Bends (dx, dy), a unit vector, toward the best foe inside a cone (`assist` 0–1, from the settings) and finds how far
 * the aim point lies. `tilt` is the stick's throw, 0 when the hero aims where they walk. Returns a reused object.
 */
export function padAim(world: World, dx: number, dy: number, tilt: number, assist: number): Readonly<typeof out> {
  const p = world.player;
  const cone = Math.cos(rad(8 + 14 * assist));
  const wide = Math.cos(rad(PAD_AIM.distanceCone));
  let bestScore = -Infinity;
  let bx = 0, by = 0, dot = 0;
  let distance = -1;
  for (const e of world.queryEnemiesOfTeam(p.team, p.x, p.y, PAD_AIM.range)) {
    const ex = e.x - p.x, ey = e.y - p.y;
    const d = Math.hypot(ex, ey) || 1;
    const along = (ex * dx + ey * dy) / d;
    if (along < wide) continue;
    const score = along * 2 - d / PAD_AIM.range;
    if (score <= bestScore) continue;
    bestScore = score; distance = d; dot = along; bx = ex / d; by = ey / d;
  }
  out.dirX = dx;
  out.dirY = dy;
  out.distance = distance >= 0 ? distance
    : tilt <= 0 ? PAD_AIM.idle
      : PAD_AIM.near + (PAD_AIM.far - PAD_AIM.near) * Math.min(1, Math.max(0, (tilt - PAD_AIM.stickMin) / (1 - PAD_AIM.stickMin)));
  if (assist > 0 && distance >= 0 && dot >= cone) {
    const k = 0.35 + 0.5 * assist;
    const nx = dx + (bx - dx) * k, ny = dy + (by - dy) * k;
    const l = Math.hypot(nx, ny) || 1;
    out.dirX = nx / l;
    out.dirY = ny / l;
  }
  return out;
}
