/** Gameplay happens on the XZ plane; simulation uses (x, y) where y maps to world Z. */
export interface Vec2 {
  x: number;
  y: number;
}

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function dist2(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function length(x: number, y: number): number {
  return Math.sqrt(x * x + y * y);
}

/** Normalizes in place into `out`; returns length. Zero vectors become (0,0). */
export function normalizeInto(x: number, y: number, out: Vec2): number {
  const len = Math.sqrt(x * x + y * y);
  if (len < 1e-8) {
    out.x = 0;
    out.y = 0;
    return 0;
  }
  out.x = x / len;
  out.y = y / len;
  return len;
}

export function rotate(x: number, y: number, angle: number, out: Vec2): Vec2 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  out.x = x * c - y * s;
  out.y = x * s + y * c;
  return out;
}

/** Frame-rate independent exponential smoothing factor. */
export function damp(lambda: number, dt: number): number {
  return 1 - Math.exp(-lambda * dt);
}

export function moveTowards(current: number, target: number, maxDelta: number): number {
  if (Math.abs(target - current) <= maxDelta) return target;
  return current + Math.sign(target - current) * maxDelta;
}

/** Signed smallest difference between two angles in radians. */
export function angleDelta(a: number, b: number): number {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
