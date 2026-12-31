import type { Undoing } from '../data/undoing';

/** A body on its way out: shares of its width and height, how far it rose (m) and turned (rad), how much is gone (0–1), how far it trembles (m). */
export interface Undone { wide: number; tall: number; lift: number; turn: number; gone: number; shake: number }

/** Writes into `out` the body at `k` (0–1) of its end. */
export function undoBody(u: Undoing, k: number, out: Undone): Undone {
  const t = k <= u.hold ? 0 : (k - u.hold) / (1 - u.hold), e = t * t * (3 - 2 * t);
  out.wide = 1 + (u.wide - 1) * e;
  out.tall = 1 + (u.tall - 1) * e;
  out.lift = u.lift * e + 0;
  out.turn = u.turn * e;
  out.shake = t > 0 ? u.shake * (1 - t) : 0;
  out.gone = Math.pow(t, u.pace);
  return out;
}
