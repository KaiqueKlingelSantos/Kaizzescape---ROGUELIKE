import * as THREE from 'three';
import { ROOMS } from '../data/balance';
import { CHESTS } from '../data/chests';
import { magicMat, paintedMat, piece, ROOT, smooth, tone, warp } from './interactables';
import { mesh, rig, track, type ModelRig } from './models';
import { blob, Hand, join, limb, noise3, put, sculpted, surface, turned, type Paint, type Pieces, type SurfacePaint, type Vec3 } from './sculpt';

/**
 * Chests (docs/loot-overhaul/PILOTO.md §2): how one opens, and the Forest's own. Pure pose first, so the rule can be
 * tested: a chest jolts, its lock goes, the lid gives before it swings, overshoots and rests open.
 */

/** When each part of the opening starts, in seconds from the touch; the contents come out at `ROOMS.chestOpening`. */
export const OPENING = { lock: 0.14, press: 0.16, swing: 0.24, up: 0.5, rest: 0.86, ember: 2.2 } as const;
/** How far a hinged lid turns when it rests open; the other forms read `lid / OPEN` as how far open they are. */
export const OPEN = 1.9;

export interface ChestPose {
  /** Seconds since the touch; 0 while shut. */
  t: number;
  /** Lean of the whole chest (rad) and how far it is pressed down (0–1). */
  jolt: number;
  /** 1 while the lock holds, 0 when it is gone; `free`: how far the clasps have let go. */
  lock: number;
  free: number;
  /** Lid angle, 0 shut; negative is pressed down. */
  lid: number;
  /** Light from inside, 0–1. */
  light: number;
}

export const chestPose = (t: number, out: ChestPose = { t: 0, jolt: 0, lock: 1, free: 0, lid: 0, light: 0 }): ChestPose => {
  const O = OPENING;
  out.t = Math.max(0, t);
  out.jolt = t <= 0 || t >= O.swing ? 0 : Math.sin((t / O.swing) * Math.PI * 4) * 0.055 * (1 - t / O.swing);
  out.lock = t < O.lock ? 1 : 0;
  out.free = smooth((t - O.lock) / 0.2);
  if (t < O.press) out.lid = 0;
  else if (t < O.swing) out.lid = -0.05 * Math.sin(((t - O.press) / (O.swing - O.press)) * Math.PI);
  else if (t < O.up) { const k = (t - O.swing) / (O.up - O.swing); out.lid = OPEN * 1.09 * k * k * (3 - 2 * k); }
  else out.lid = OPEN * (1 + 0.09 * Math.cos(Math.min(1, (t - O.up) / (O.rest - O.up)) * Math.PI * 1.5) * (1 - smooth((t - O.up) / (O.rest - O.up))));
  out.light = t < O.swing ? 0 : smooth((t - O.swing) / 0.16) * (1 - 0.85 * smooth((t - ROOMS.chestOpening - 0.5) / (O.ember - ROOMS.chestOpening - 0.5)));
  return out;
};

// ---------------------------------------------------------------- the Forest: a hollow log the roots have shut

const LOOK = CHESTS['biome.forgotten_forest'];
const [LEN, R, INNER, MID] = [1.26, 0.41, 0.32, 0.38];
const HINGE: Vec3 = [0, MID, -R + 0.04];
const FOOT: Vec3 = [0, 0.05, 0.56];
const BARK: SurfacePaint = { base: 0x9c7850, mottle: 0x5a4230, mottleSize: 6, moss: 0x7f9c44, mossCover: 0.3, seed: 4 };

/** A closed form wound so that it faces outward. */
function solid(pos: number[], idx: number[]): THREE.BufferGeometry {
  const at = (i: number) => new THREE.Vector3().fromArray(pos, idx[i] * 3);
  let volume = 0;
  for (let i = 0; i < idx.length; i += 3) volume += at(i).dot(at(i + 1).cross(at(i + 2)));
  if (volume < 0) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/** Half a hollow trunk along x, from angle `a0` to `a0` + π, its middle at the origin. */
function shell(a0: number, seed: number): THREE.BufferGeometry {
  const [arc, rings] = [12, 9];
  const pos: number[] = [], idx: number[] = [], n = (arc + 1) * 2;
  for (let i = 0; i <= rings; i++) {
    const x = (i / rings - 0.5) * LEN;
    for (let side = 0; side < 2; side++) for (let q = 0; q <= arc; q++) {
      const j = side ? arc - q : q, a = a0 + (j / arc) * Math.PI;
      // Ridges run along the trunk; the ends are broken, not sawn.
      const r = side ? INNER : R + (j % 2 ? 0.034 : -0.02) + (noise3(x * 2.4, j * 1.7, 3, seed) - 0.5) * 0.07;
      const end = i === 0 || i === rings ? (noise3(j * 1.1, side, i, seed + 5) - 0.5) * 0.1 : 0;
      pos.push(x + end, Math.sin(a) * r, Math.cos(a) * r);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < n; j++) {
    const a = i * n + j, d = i * n + ((j + 1) % n);
    idx.push(a, a + n, d, d, a + n, d + n);
  }
  for (const [i, turn] of [[0, 1], [rings, 0]]) for (let j = 0; j < arc; j++) {
    const [a, b, c, d] = [i * n + j, i * n + j + 1, i * n + n - 2 - j, i * n + n - 1 - j];
    if (turn) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c);
  }
  return solid(pos, idx);
}

/** Half a round of wood closing an end: the year rings on the outside, the dark of the hollow on the inside. */
function round(a0: number, side: number): THREE.BufferGeometry {
  const radii = [0, 0.06, 0.12, 0.18, 0.24, INNER + 0.015], arc = 8, pos: number[] = [], idx: number[] = [];
  for (const x of [0, 0.05]) for (const r of radii) for (let j = 0; j <= arc; j++) {
    const a = a0 + (j / arc) * Math.PI;
    pos.push(side * (LEN / 2 - 0.045 - x), Math.sin(a) * r, Math.cos(a) * r);
  }
  const row = arc + 1, half = radii.length * row;
  for (const f of [0, half]) for (let i = 0; i < radii.length - 1; i++) for (let j = 0; j < arc; j++) {
    const a = f + i * row + j, quad = [a, a + row, a + 1, a + 1, a + row, a + row + 1];
    idx.push(...((side > 0) !== (f > 0) ? [quad[0], quad[2], quad[1], quad[3], quad[5], quad[4]] : quad));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

const bark = surface(BARK);
/** Bark outside, pale wood where it broke, dark in the hollow. */
const trunk: Paint = (p, n, out) => {
  const r = Math.hypot(p.y, p.z), away = (n.y * p.y + n.z * p.z) / (r || 1);
  if (r > INNER + 0.03 && away > 0.3) bark(p, n, out);
  else if (away < -0.4) out.set(0x2c1a10);
  else out.set(0xc9a06a).multiplyScalar(0.7 + 0.3 * noise3(p.x * 9, p.y * 9, p.z * 9, 2));
};
const yearRings = (side: number): Paint => (p, n, out) => {
  if (n.x * side < 0) { out.set(0x24150c); return; }
  out.set(0xd8b078).lerp(tone(0x8a5c34), 0.5 + 0.5 * Math.sin(Math.hypot(p.y, p.z) * 52));
};
const half = (a0: number, seed: number) => [piece(shell(a0, seed), trunk, 0, 40), ...[-1, 1].map((s) => piece(round(a0, s), yearRings(s), 0, 40))];

function mushroom(at: Vec3, r: number, lean: number): THREE.BufferGeometry[] {
  return [piece(put(turned([[0, -0.02], [r * 0.7, 0], [r, 0.02], [r * 0.8, r * 0.45], [r * 0.3, r * 0.66], [0, r * 0.7]], 8, { wobble: 0.12, seed: r * 90 }), at, [0, 0, lean]),
    (p, n, out) => out.set(n.y > 0.1 ? 0xd98a4a : 0xf0dcb8).multiplyScalar(0.75 + 0.25 * noise3(p.x * 20, p.y * 20, p.z * 20, 3)), (_p, n) => (n.y < 0 ? 0.35 : 0.06))];
}

function forestPieces(): Pieces {
  const hand = new Hand(21);
  const root = (path: Vec3[], radii: number[], seed: number) => piece(limb(path, radii, { sides: 6, rings: path.length * 3, ridge: 0.12, knots: 0.2, seed }), surface({ ...ROOT, base: 0xa07c5c, mottle: 0x5e4634, foot: 0x43332a, seed }));
  const base = [
    ...half(Math.PI, 11).map((g) => g.translate(0, MID, 0)),
    // What it kept: old coin and wound thread, lit by themselves.
    piece(warp(blob([0.5, 0.12, 0.25], { detail: 2, lump: 0.35, grain: 2.6, seed: 4 }), (p) => { p.y = Math.max(p.y, -0.05); }), (p, _n, out) => out.set(0x3a1e06).lerp(tone(0xa06a18), smooth(p.y * 8)), 0.7, 20).translate(0, 0.2, 0),
    ...Array.from({ length: 13 }, (_, i) => piece(put(turned([[0.07, 0], [0.07, 0.02], [0, 0.024]], 7), [-0.42 + (i % 7) * 0.14 + hand.off(0.04), 0.3 + hand.off(0.02), (i < 7 ? 0.1 : -0.08) + hand.off(0.04)], [hand.off(0.7), 0, hand.off(0.7)]), (_p, n, out) => out.set(0xffb040).multiplyScalar(n.y > 0.5 ? 1 : 0.5), 0.7, 30)),
    // Roots that hold the foot.
    root([[-0.86, -0.03, 0.3], [-0.62, 0.05, 0.27], [-0.42, 0.16, 0.36], [-0.1, 0.1, 0.44], [0.1, -0.02, 0.6]], [0.02, 0.075, 0.08, 0.06, 0.015], 3),
    root([[0.88, -0.03, 0.14], [0.66, 0.06, 0.2], [0.46, 0.2, 0.36], [0.24, 0.1, 0.46], [0.2, -0.03, 0.64]], [0.02, 0.07, 0.07, 0.05, 0.012], 5),
    root([[0.7, -0.03, -0.5], [0.52, 0.08, -0.4], [0.2, 0.12, -0.42], [-0.3, 0.1, -0.44], [-0.72, -0.03, -0.5]], [0.02, 0.075, 0.07, 0.07, 0.02], 7),
  ];
  const lid = [
    ...half(0, 17),
    piece(blob([0.26, 0.06, 0.17], { detail: 1, lump: 0.5, grain: 5, seed: 6 }), surface({ base: 0x86a548, mottle: 0x4d6a2c, mottleSize: 12 }), 0, 20).translate(-0.3, R - 0.02, -0.03),
    ...mushroom([0.44, R - 0.03, 0.06], 0.13, -0.3), ...mushroom([0.52, R - 0.12, 0.2], 0.09, -0.5), ...mushroom([0.33, R - 0.01, -0.06], 0.075, -0.1),
  ].map((g) => g.translate(0, MID - HINGE[1], -HINGE[2]));
  // Two roots grown over the lid from the front; they meet at the resin.
  const clasps = [
    root([[-0.4, 0.02, 0.6], [-0.36, 0.22, 0.53], [-0.3, 0.52, 0.46], [-0.27, 0.77, 0.26], [-0.31, 0.86, 0.0], [-0.24, 0.82, -0.18]], [0.07, 0.066, 0.06, 0.052, 0.04, 0.01], 9),
    root([[0.34, 0.02, 0.61], [0.3, 0.24, 0.53], [0.22, 0.53, 0.46], [0.2, 0.78, 0.25], [0.12, 0.86, 0.04], [0.15, 0.83, -0.12]], [0.065, 0.06, 0.056, 0.05, 0.035, 0.01], 12),
    root([[-0.33, 0.36, 0.5], [-0.18, 0.42, 0.52], [-0.05, 0.44, 0.52]], [0.045, 0.04, 0.02], 14), root([[0.27, 0.38, 0.5], [0.15, 0.36, 0.52], [0.05, 0.4, 0.52]], [0.042, 0.038, 0.02], 15),
  ].map((g) => g.translate(-FOOT[0], -FOOT[1], -FOOT[2]));
  const lock = piece(blob([0.13, 0.155, 0.09], { detail: 1, lump: 0.18, seed: 3 }), (p, n, out) => out.setScalar(0.3 + 0.5 * smooth(0.5 + p.y * 4) + 0.2 * Math.max(0, n.z)), 1, 12);
  return { base: join(base), lid: join(lid), clasps: join(clasps), lock };
}

/** The Forest's chest. Parts: `lid` (hinged at the back), `clasps` (they fall forward), `lock`. */
export function forestChest(): ModelRig {
  const r = rig(1.1), wood = paintedMat(), glow = magicMat(LOOK.lock, 1.5);
  track(r, wood, glow);
  r.glow.push(glow);
  const g = sculpted('chest.forest', forestPieces);
  const [lid, clasps, lock] = [mesh(g.lid, wood, ...HINGE), mesh(g.clasps, wood, ...FOOT), mesh(g.lock, glow, 0, 0.41, 0.52)];
  lock.castShadow = false;
  r.body.add(mesh(g.base, wood), lid, clasps, lock);
  Object.assign(r.parts, { lid, clasps, lock });
  // Turned a little, so its cut end and its rings are seen: a log, not a box.
  r.body.rotation.y = LOOK.yaw;
  r.body.scale.setScalar(1.12);
  return r;
}
