import { DOOR_RULES, type DoorMove } from '../data/doors';

/**
 * The pictures of fight doors on their way in and out (docs/world-interaction/REACTIVE_ENVIRONMENT.md §2).
 * `DoorSet` says how far each tile stands, `doorPose` what that looks like in each world.
 */

/** Where one tile of a gate is, against how it stands shut: `x` along the door, `y` up, a lean across it (rad). */
export interface DoorPose { x: number; y: number; sx: number; sy: number; lean: number }

const ease = (k: number) => k * k * (3 - 2 * k);
/** Deep enough for the tallest gate to be under the floor. */
const DOWN = 1.95;

export function doorPose(move: DoorMove, k: number, closing: boolean, out: DoorPose): DoorPose {
  out.x = out.y = out.lean = 0;
  out.sx = out.sy = 1;
  if (k >= 1) return out;
  if (k <= 0) k = 0;
  switch (move) {
    case 'grow':
      // Past its height and back: something alive that was in a hurry.
      out.sy = closing ? ease(Math.min(1, k * 1.35)) + 0.12 * Math.sin(Math.max(0, k * 1.35 - 0.6) * 4.1) * (1 - k) * 2.4 : k * k;
      out.sx = 0.55 + 0.45 * ease(k);
      if (k === 0) out.sy = 0;
      break;
    case 'straighten':
      out.y = -DOWN * (1 - ease(Math.min(1, k * 1.15)));
      out.lean = (1 - k) * 0.55;
      break;
    case 'drop':
      if (!closing) { out.y = -DOWN * (1 - ease(k)); break; }
      // Free fall, then a shiver as the teeth find the floor.
      out.y = k < 0.7 ? 2.3 * (1 - (k / 0.7) ** 2) : 0.09 * Math.sin(((k - 0.7) / 0.3) * Math.PI);
      break;
    case 'unfold':
      out.sx = ease(k);
      out.x = -0.5 * (1 - out.sx);
      break;
    case 'bite':
      // From the middle of the air: up and down at once.
      out.sy = ease(k);
      out.y = 0.85 * (1 - out.sy);
      break;
    case 'rise':
      out.y = -DOWN * (1 - ease(k));
      break;
  }
  return out;
}

interface Leaf { idx: number; order: number; closing: boolean; from: number; at: number }

/** The gate tiles in sight: those shut, and those still on their way out. */
export class DoorSet {
  readonly cells: Leaf[] = [];
  private restAt = -1;

  constructor(private readonly width = 1) {}

  /** The doors that are shut now. Only what changed starts to move. */
  sync(shut: readonly number[], now: number): boolean {
    let changed = false;
    for (let i = 0; i < this.cells.length; i++) {
      const c = this.cells[i], closing = shut.includes(c.idx);
      if (closing === c.closing) continue;
      c.from = this.stand(i, now);
      c.closing = closing;
      c.at = now;
      changed = true;
    }
    for (const idx of shut) {
      if (this.cells.some((c) => c.idx === idx)) continue;
      this.cells.push({ idx, order: ((idx % this.width) + ((idx / this.width) | 0)) % 3, closing: true, from: 0, at: now });
      changed = true;
    }
    if (changed) this.restAt = now + (shut.length ? DOOR_RULES.close : 0) + DOOR_RULES.stagger * 2;
    if (this.cells.some((c) => !c.closing)) this.restAt = Math.max(this.restAt, now + DOOR_RULES.open + DOOR_RULES.stagger * 2);
    return changed;
  }

  /** How far tile `i` stands in the way: 0 not at all, 1 shut. */
  stand(i: number, now: number): number {
    const c = this.cells[i], k = Math.min(1, Math.max(0, (now - c.at - c.order * DOOR_RULES.stagger) / (c.closing ? DOOR_RULES.close : DOOR_RULES.open)));
    return c.closing ? c.from + (1 - c.from) * k : c.from * (1 - k);
  }

  moving(now: number): boolean { return now <= this.restAt; }

  /** Lets go of the tiles that have gone; true when there were any. */
  sweep(now: number): boolean {
    let kept = 0;
    for (let i = 0; i < this.cells.length; i++) if (this.cells[i].closing || this.stand(i, now) > 0) this.cells[kept++] = this.cells[i];
    const gone = kept < this.cells.length;
    this.cells.length = kept;
    return gone;
  }
}
