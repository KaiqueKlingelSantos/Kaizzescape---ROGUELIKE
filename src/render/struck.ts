import { ACTOR_LOOK } from '../data/artDirection';

const S = ACTOR_LOOK.struck;

/** The open place of the last blow on a boss: how open (0–1), since when, and where it is and is going. */
export interface Struck { open: number; peak: number; age: number; x: number; y: number; z: number; toX: number; toY: number; toZ: number }

export const unstruck = (): Struck => ({ open: 0, peak: 0, age: 9, x: 0, y: 0, z: 0, toX: 0, toY: 0, toZ: 0 });

/** A blow lands at a point of the body. An open place moves there; a closed one opens there at once. */
export function strikeAt(s: Struck, x: number, y: number, z: number, crit: boolean): void {
  s.toX = x; s.toY = y; s.toZ = z;
  if (s.open <= 0) { s.x = x; s.y = y; s.z = z; }
  s.peak = Math.max(s.open, S.open + (crit ? S.crit : 0));
  s.age = 0;
}

/** One frame: it holds, then closes, on its way to where the last blow fell. */
export function closeStruck(s: Struck, dt: number): void {
  s.age += dt;
  s.open = s.peak * Math.max(0, 1 - Math.max(0, s.age - S.hold) / S.close);
  if (s.open <= 0) return;
  const k = Math.min(1, dt * S.follow);
  s.x += (s.toX - s.x) * k;
  s.y += (s.toY - s.y) * k;
  s.z += (s.toZ - s.z) * k;
}

/** Turn of an enemy glyph: slow while it waits, faster and faster while its fuse burns, never a jump. `burnt`: seconds of fuse gone. */
export const glyphTurn = (seed: number, time: number, burnt: number): number => seed + time * 0.4 + burnt * burnt * 9;
