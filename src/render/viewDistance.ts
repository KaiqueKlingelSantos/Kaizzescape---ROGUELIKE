import { CAMERA_VIEW, type CameraDistance } from '../data/artDirection';
import { ISO } from './isoCamera';
import type { World } from '../sim/world';

function bossStands(world: World): boolean {
  for (const a of world.actors) if (a.alive && a.def?.archetype === 'boss') return true;
  return false;
}

/**
 * How much of the world the camera takes in: close enough in the rooms for a face and a gesture to be read, and always
 * the whole width of the arena while a boss stands, whatever the player's choice. Presentation only.
 */
export class ViewDistance {
  distance: CameraDistance = 'normal';
  /** Offset to add to the camera's target (m, ground plane): toward the middle of the room that is being fought in. */
  x = 0;
  y = 0;
  private meters = 0;

  /** The metres of height the camera should show now. */
  static wanted(world: World, distance: CameraDistance): number {
    return bossStands(world) ? CAMERA_VIEW.boss : CAMERA_VIEW[distance];
  }

  /** The zoom for this frame; the first one takes its place at once. */
  update(dt: number, world: World): number {
    const to = ViewDistance.wanted(world, this.distance);
    this.lean(dt, world);
    if (this.meters === 0 || Math.abs(to - this.meters) < 0.01) this.meters = to;
    else this.meters += (to - this.meters) * (1 - Math.exp(-CAMERA_VIEW.ease * dt));
    return ISO.viewHeight / this.meters;
  }

  /** Against a boss the frame is shared with the boss instead (bossFraming.ts). */
  private lean(dt: number, world: World): void {
    const L = CAMERA_VIEW.lean, p = world.player, at = world.rooms.current;
    let tx = 0, ty = 0;
    if (at >= 0 && p.alive && world.rooms.state[at].phase === 'active' && !bossStands(world)) {
      const r = world.floor.rooms[at];
      tx = (r.cx - p.x) * L.fraction;
      ty = (r.cy - p.y) * L.fraction;
      const m = Math.hypot(tx, ty);
      if (m > L.max) { tx *= L.max / m; ty *= L.max / m; }
    }
    const k = 1 - Math.exp(-L.ease * dt);
    this.x += (tx - this.x) * k;
    this.y += (ty - this.y) * k;
  }
}
