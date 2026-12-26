import type { World } from '../sim/world';

/**
 * What a frame shows between two steps of the simulation (docs/character-movement/POLISH.md §1). Before each step it
 * notes where everything was; while a frame is put together, things stand between that place and the one they are at.
 * The simulation gets its own numbers back, to the last bit, before it goes on.
 */
interface Moving { id: number; x?: number; y?: number; active?: boolean; angle?: number; radius?: number }
/** What else moves by the step: a wave's radius, and an orbit's angle (all it has: its place is its owner's). */
type Extra = 'angle' | 'radius' | null;
interface Note { of: Moving | null; id: number; extra: Extra; x: number; y: number; e: number; toX: number; toY: number; toE: number; moved: boolean }

/** Farther than this in one step (m) is a teleport, and is shown where it ends. */
const LEAP = 1.5;

export class StepBlend {
  private readonly notes: Note[] = [];
  private count = 0;

  /** Call right before each step. */
  remember(w: World): void {
    this.count = 0;
    this.note(w.actors, null);
    this.note(w.projectiles, null);
    this.note(w.summons, null);
    this.note(w.pickups, null);
    this.note(w.areas, null);
    this.note(w.orbitals, 'angle');
    this.note(w.waves, 'radius');
  }

  private note(list: readonly Moving[], extra: Extra): void {
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (o.active === false) continue;
      const n = (this.notes[this.count++] ??= { of: null, id: 0, extra: null, x: 0, y: 0, e: 0, toX: 0, toY: 0, toE: 0, moved: false });
      n.of = o;
      n.id = o.id;
      n.extra = extra;
      n.x = o.x ?? 0;
      n.y = o.y ?? 0;
      n.e = extra ? o[extra]! : 0;
    }
  }

  /** The world as it is `k` (0–1) of the way through its last step. Always followed by `restore`. */
  apply(k: number): void {
    const back = 1 - Math.min(1, Math.max(0, k));
    for (let i = 0; i < this.count; i++) {
      const n = this.notes[i], o = n.of!;
      // A pooled slot may hold another thing by now.
      n.moved = o.id === n.id && o.active !== false && (n.extra === 'angle' || Math.hypot(o.x! - n.x, o.y! - n.y) <= LEAP);
      if (!n.moved) continue;
      if (n.extra !== 'angle') {
        n.toX = o.x!;
        n.toY = o.y!;
        o.x = n.toX + (n.x - n.toX) * back;
        o.y = n.toY + (n.y - n.toY) * back;
      }
      if (n.extra) { n.toE = o[n.extra]!; o[n.extra] = n.toE + (n.e - n.toE) * back; }
    }
  }

  restore(): void {
    for (let i = 0; i < this.count; i++) {
      const n = this.notes[i], o = n.of!;
      if (!n.moved) continue;
      n.moved = false;
      if (n.extra !== 'angle') { o.x = n.toX; o.y = n.toY; }
      if (n.extra) o[n.extra] = n.toE;
    }
  }

  /** Nothing to blend until the next step: the world is not running, or it is another one. */
  clear(): void {
    for (let i = 0; i < this.count; i++) this.notes[i].of = null;
    this.count = 0;
  }
}
