import { FEEDBACK } from '../data/artDirection';
import type { World } from '../sim/world';

/**
 * Boss fights share the frame between the hero and the boss (BOS-1): the camera's focus moves toward the boss, far
 * enough that a boss up the screen stays clear of its own bar, and the aim pulls the view less. Presentation only.
 */
export class BossFraming {
  /** Offset to add to the camera's target (m, ground plane). */
  x = 0;
  y = 0;
  /** 0 = the usual camera, 1 = the fight's. */
  weight = 0;
  private towardX = 0;
  private towardY = 0;

  /** Share of the usual look-ahead left at the current weight. */
  get lookAhead(): number {
    return 1 - this.weight * (1 - FEEDBACK.bossFrame.lookAhead);
  }

  update(dt: number, world: World): void {
    const F = FEEDBACK.bossFrame;
    let n = 0;
    let bx = 0;
    let by = 0;
    // A pair is framed by its middle.
    for (const a of world.actors) {
      if (!a.alive || a.def?.archetype !== 'boss') continue;
      bx += a.x;
      by += a.y;
      n++;
    }
    const on = n > 0 && world.player.alive;
    if (on) {
      let tx = (bx / n - world.player.x) * F.fraction;
      let ty = (by / n - world.player.y) * F.fraction;
      const m = Math.hypot(tx, ty);
      if (m > F.max) { tx *= F.max / m; ty *= F.max / m; }
      // A boss that leaps or blinks is followed at the camera's pace, not at its own.
      const k = this.weight < 0.01 ? 1 : 1 - Math.exp(-F.sharpness * dt);
      this.towardX += (tx - this.towardX) * k;
      this.towardY += (ty - this.towardY) * k;
    }
    this.weight += ((on ? 1 : 0) - this.weight) * (1 - Math.exp(-F.ease * dt));
    this.x = this.towardX * this.weight;
    this.y = this.towardY * this.weight;
  }
}
