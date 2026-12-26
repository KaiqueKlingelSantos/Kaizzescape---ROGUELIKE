import * as THREE from 'three';
import { glowMat, mesh, rig, track, type ModelRig } from '../models';
import { bump, fade, finish, hide, hinge, leaf, loft, near, stand, strand, tone } from './anatomy';
import { blob, Hand, join, noise3, put, sculpted, surface, type Paint, type Pieces, type Vec3 } from '../sculpt';

/**
 * The Catacombs' sculpted bosses (docs/visual-overhaul/CREATURE_REDESIGN.md §2): Morvane and the Wax Twins. The Choir's
 * dead have no faces: a veil or running wax stands where the face should be. One painted material per boss; only the
 * weak point, cracks and what lies behind the veil or the mouth glow. Models face +z with their feet at y = 0.
 */

// ---------------------------------------------------------------- local forms

const TAU = Math.PI * 2;

/** `rows` of numbers read at `y` (the first number of each row, rising), eased between rows. */
function table(rows: readonly number[][], y: number): number[] {
  let i = 0;
  while (i < rows.length - 2 && y > rows[i + 1][0]) i++;
  const [a, b] = [rows[i], rows[i + 1]];
  const t = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0])));
  return a.map((v, k) => v + (b[k] - v) * t);
}

/**
 * Heavy wet cloth around the body. Each row is [y, x, z, half-width, half-depth, fold depth]. A fold is two points of
 * rounded cloth and one deep, narrow groove; no two are the same width, and they drift sideways as they fall.
 */
function cloth(rows: readonly number[][], folds: number, seed: number, how: Paint, o: { tongues?: number; crease?: number; drift?: number } = {}): THREE.BufferGeometry {
  const hand = new Hand(seed);
  const wide = Array.from({ length: folds }, () => hand.range(0.6, 1.5));
  const sum = wide.reduce((a, b) => a + b, 0);
  const at: number[] = [], deep: number[] = [], hang: number[] = [];
  let from = 0;
  for (const w of wide) {
    const span = (w / sum) * TAU, d = hand.range(0.6, 1.25), long = hand.range(0.1, 1);
    at.push(from, from + span * 0.36, from + span * 0.74);
    deep.push(d, -0.1, -0.28 * hand.range(0.3, 1.3));
    hang.push(0, long, long * hand.range(0.5, 0.9));
    from += span;
  }
  const n = at.length;
  return finish(loft(rows.map(([y, x, z, a, b, f], i) => at.map((t, j) => {
    const w = t + (o.drift ?? 0.05) * i * Math.sin(t * 2 + seed);
    const k = 1 - f * deep[j];
    return [x + Math.cos(w) * a * k, y - (i === 0 ? (o.tongues ?? 0) * hang[j] : 0), z + Math.sin(w) * b * k] as Vec3;
  })), (i, j) => (deep[j % n] > 0 ? Math.max(0.25, 1 - rows[i][5] * 4.5) : 1 + rows[i][5] * (j % 3 === 1 ? 1.9 : 0.7))), how, o.crease ?? 40);
}

/** Flattens part of the paint of each triangle to one tone, so patina and rust end at facets instead of melting into each other. */
function facets(g: THREE.BufferGeometry, share: number): THREE.BufferGeometry {
  const c = g.getAttribute('color') as THREE.BufferAttribute;
  for (let i = 0; i < c.count; i += 3) for (let k = 0; k < 3; k++) {
    const mean = (c.getComponent(i, k) + c.getComponent(i + 1, k) + c.getComponent(i + 2, k)) / 3;
    for (let v = 0; v < 3; v++) c.setComponent(i + v, k, c.getComponent(i + v, k) * (1 - share) + mean * share);
  }
  return g;
}

/** One link of a chain, centered on `at`, long along `along`, its flat side toward `facing`. 36 triangles. */
function link(at: Vec3, along: THREE.Vector3, facing: THREE.Vector3, len: number, wide: number, thick: number, how: Paint | number): THREE.BufferGeometry {
  const y = along.clone().normalize();
  const z = facing.clone().addScaledVector(y, -facing.dot(y)).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  const c = new THREE.Vector3(...at);
  const ring = Array.from({ length: 7 }, (_, i) => {
    const a = ((i % 6) / 6) * TAU + Math.PI / 6;
    const mid = c.clone().addScaledVector(x, Math.cos(a) * wide).addScaledVector(y, Math.sin(a) * len);
    const out = mid.clone().sub(c).normalize();
    return [0, 1, 2].map((k) => {
      const t = (k / 3) * TAU + 0.5;
      return mid.clone().addScaledVector(out, Math.cos(t) * thick).addScaledVector(z, Math.sin(t) * thick).toArray() as Vec3;
    });
  });
  return finish(loft(ring), how, 70);
}

/** Links along `path`, each turned a quarter from the last. */
export function chain(path: readonly Vec3[], size: number, how: Paint | number): THREE.BufferGeometry[] {
  const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)));
  const n = Math.max(1, Math.round(curve.getLength() / (size * 1.45)));
  return Array.from({ length: n }, (_, i) => {
    const u = (i + 0.5) / n;
    const t = curve.getTangentAt(u);
    const side = new THREE.Vector3(1, 0, 0.35);
    if (i % 2) side.crossVectors(t, side);
    return link(curve.getPointAt(u).toArray() as Vec3, t, side, size, size * 0.62, size * 0.24, how);
  });
}

// ---------------------------------------------------------------- Morvane

export const BELL: Vec3 = [0, 3.55, -0.55];
const CLAPPER: Vec3 = [0, -0.42, 0.1];
const GIANT: Vec3 = [1.15, 2.7, 0.2];

/** The bell's outside, bottom to top: [height, radius, wall]. */
const BELL_ROWS: ReadonlyArray<readonly [number, number, number]> = [
  [-0.88, 1.36, 0.03], [-0.77, 1.42, 0.16], [-0.6, 1.24, 0.17], [-0.38, 1.08, 0.11], [-0.33, 1.12, 0.15], [0.0, 0.97, 0.14],
  [0.05, 0.91, 0.1], [0.3, 0.83, 0.1], [0.58, 0.77, 0.11], [0.8, 0.62, 0.12], [0.94, 0.3, 0.12], [0.97, 0.06, 0.1],
];
/**
 * Where the bell is broken through, as degrees from its front toward its left: where each break starts and ends at
 * every row. Lip and band stay whole but for the crack; above them it is open on every side, so the clapper, its weak
 * point, shows whichever way the giant turns.
 */
const BREAKS: ReadonlyArray<readonly [readonly number[], readonly number[]]> = [
  [[-1, -3, -1, -4, -7, -30, -66, -64, -70, -40, 0, 0], [2, 1, 3, 2, 4, 16, 54, 74, 68, 46, 0, 0]],
  [[104, 104, 104, 104, 104, 101, 94, 98, 94, 101, 104, 104], [104, 104, 104, 104, 104, 106, 120, 132, 126, 114, 104, 104]],
  [[179, 178, 179, 178, 178, 175, 160, 149, 155, 162, 180, 180], [181, 181, 182, 181, 183, 189, 208, 204, 211, 192, 180, 180]],
  [[252, 252, 252, 252, 252, 250, 243, 236, 241, 247, 252, 252], [252, 252, 252, 252, 252, 256, 266, 274, 264, 257, 252, 252]],
];

function morvanePieces(color: number, accent: number): Pieces {
  const robe = tone(color, 2.1, 0x2b3a5c, 0.25), soaked = tone(color, 0.55, 0x0a1420, 0.4);
  const skin = 0xb9c6bb, bruise = 0x5d7280, bone = 0x9a9c88, boneDark = 0x4a4c48, wood = 0x4b4038, iron = 0x3a3d44;
  const bronze = 0x86683a, dark = 0x33291c, verdigris = 0x4f9a86, linen = 0xcfd6cd, weed = 0x54785c;
  const lamp = new THREE.Color(accent);
  /** Soaked cloth; what lies under the bell catches the clapper's light. */
  const wet = (seed: number, foot = 0): Paint => {
    const base = surface({ base: robe, mottle: soaked, mottleSize: 1.5, seed, ...(foot ? { footHeight: foot, foot: 0x0c1118 } : {}) });
    return (p, n, c) => {
      base(p, n, c);
      const d = Math.hypot(p.x - BELL[0] - CLAPPER[0], (p.y - BELL[1] - CLAPPER[1]) * 1.2, p.z - BELL[2] - CLAPPER[2]);
      if (!foot && seed !== 20 && d < 1.15) c.lerp(lamp, 0.6 * (1 - d / 1.15) * Math.max(0, n.y));
    };
  };
  const parts: THREE.BufferGeometry[] = [];

  // The robe: soaked cloth that drags on the floor, pushed out by the knee that carries the weight.
  parts.push(cloth([
    [0.0, 0.12, -0.02, 1.62, 1.56, 0.1], [0.12, 0.1, -0.02, 1.52, 1.46, 0.15], [0.55, 0.04, -0.06, 1.18, 1.14, 0.17],
    [1.0, 0, -0.14, 1.02, 0.98, 0.15], [1.5, -0.02, -0.18, 0.96, 0.86, 0.12], [2.1, 0, -0.16, 0.95, 0.76, 0.08],
  ], 12, 5, wet(2, 0.35), { drift: 0.09 }));
  // The mantle over back and shoulders, hanging in long wet points.
  parts.push(cloth([
    [1.65, 0, -0.1, 1.38, 1.14, 0.13], [2.0, 0, -0.08, 1.34, 1.08, 0.13], [2.4, 0, -0.04, 1.26, 0.98, 0.1],
    [2.6, 0, 0.0, 1.06, 0.86, 0.06], [2.7, 0, 0.0, 0.62, 0.6, 0.03], [2.72, 0, 0, 0.004, 0.004, 0],
  ], 10, 8, wet(4), { tongues: 0.75 }));

  // The head: thrust out from under the bell, hooded, a wet veil clinging to a face that is not there.
  const hood = (a: number, up: number, y: number, z: number, drop: number): Vec3[] => Array.from({ length: 13 }, (_, j) => {
    const t = (j / 12) * Math.PI * 1.3 - Math.PI * 0.15;
    const low = Math.max(0, 0.45 - Math.sin(t));
    return [Math.cos(t) * a * (1 + low * 0.25), y + Math.sin(t) * up - low * drop, z - low * 0.25] as Vec3;
  });
  parts.push(finish(loft([
    hood(0.86, 0.3, 2.3, 0.15, 0.3), hood(0.8, 0.54, 2.44, 0.55, 0.4), hood(0.64, 0.7, 2.62, 0.95, 0.5), hood(0.55, 0.72, 2.74, 1.3, 0.7), hood(0.46, 0.62, 2.78, 1.44, 0.7), hood(0.38, 0.5, 2.74, 1.2, 0.5),
  ], (i, j) => (i === 5 ? 0.3 : (j % 2 ? 0.62 : 1.2) * (i > 2 ? 1.35 : 1))), wet(6), 38));
  parts.push(...veil(linen, robe, lamp));

  // Ribs torn up through the mantle, closed around the bell like fingers.
  const rib = (path: Vec3[], w: number) => parts.push(finish(strand(path, [w * 0.95, w * 1.3, w * 0.9, w * 0.95, w * 0.62, 0.012], { sides: 6, rings: 9, flat: 0.72, up: [0, 1, 0], knots: 0.3, seed: parts.length }), fade(boneDark, bone, near(path[0], 1.5)), 40));
  for (const s of [-1, 1]) {
    rib([[0.3 * s, 2.3, -1.15], [1.05 * s, 2.3, -1.72], [1.68 * s, 2.75, -1.2], [1.68 * s, 3.3, -0.5], [1.34 * s, 3.62, 0.02], [0.92 * s, 3.62, 0.3]], s < 0 ? 0.17 : 0.15);
    rib([[0.2 * s, 2.5, -1.3], [0.85 * s, 2.75, -2.05], [1.5 * s, 3.4, -1.65], [1.36 * s, 4.05, -0.95], [0.98 * s, 4.3, -0.5]], 0.15);
    rib([[0.1 * s, 2.7, -1.4], [0.45 * s, 3.2, -2.15], [0.85 * s, 4.0, -1.85], [0.62 * s, 4.5, -1.2]], 0.12);
  }

  const out: Pieces = { flesh: join(parts), lit: join(veilLight()) };

  // The bell, broken open in front and split behind.
  const bell: THREE.BufferGeometry[] = [];
  const [brass, grime, rust] = [bronze, dark, verdigris].map((c) => new THREE.Color(c));
  const paint: Paint = (p, _n, c) => {
    const a = Math.atan2(p.z, p.x);
    c.copy(brass).lerp(grime, 0.75 * noise3(p.x * 1.5 + 4, p.y * 1.5 + 4, p.z * 1.5 + 4, 3));
    // Verdigris gathers under the shoulder and runs down over the lip.
    const run = noise3(Math.cos(a) * 2.6 + 9, p.y * 0.7 + 3, Math.sin(a) * 2.6 + 9, 7);
    c.lerp(rust, Math.min(0.7, Math.max(0, (run - 0.48) * 3)));
  };
  const inner = new THREE.Color(0x1c1712);
  /** The bronze between one break and the next. */
  const shard = (k: number, n: number): THREE.BufferGeometry => {
    const from = BREAKS[k][1], to = BREAKS[(k + 1) % 4][0].map((d) => (k === 3 ? d + 360 : d));
    const loops = BELL_ROWS.map(([y, r, w], i) => {
      const point = (j: number, q: number): Vec3 => {
        const a = THREE.MathUtils.degToRad(90 + from[i] + ((to[i] - from[i]) * j) / n);
        const d = q * (1 + 0.07 * (noise3(Math.cos(a) * 1.4 + 5, y * 1.6 + 5, Math.sin(a) * 1.4 + 5, 5) - 0.5));
        // The left side has sagged off the crown.
        const sag = k < 2 ? (0.97 - y) * 0.055 : 0;
        return [Math.cos(a) * d - sag, y - sag * 0.9, Math.sin(a) * d];
      };
      return [...Array.from({ length: n + 1 }, (_, j) => point(j, r)), ...Array.from({ length: n + 1 }, (_, j) => point(n - j, r - w))];
    });
    return facets(finish(loft(loops, (i, j) => {
      const [y, r] = BELL_ROWS[i];
      if (j > n) return inner.clone().lerp(lamp, Math.max(0, 0.62 - Math.hypot(y - CLAPPER[1], r - 0.75) * 0.75));
      const torn = (j === 0 || j === n) && i > 4 && i < 10;
      return i === 1 ? 1.7 : i === 0 ? 0.8 : torn ? 1.9 : i === 4 || i === 5 ? 1.3 : i === 3 || i === 6 ? 0.45 : i === 2 ? 0.75 : 1;
    }), paint, 30), 0.75);
  };
  bell.push(shard(0, 5), shard(1, 4), shard(2, 4), shard(3, 5));
  // The engraved band: a procession of bowed, faceless mourners.
  for (const [from, to, n] of [[118, 252, 9], [62, -72, 9]]) for (let k = 0; k < n; k++) {
    const a = THREE.MathUtils.degToRad(from + ((to - from) * k) / (n - 1));
    const [c, d] = [Math.cos(a), Math.sin(a)];
    const at = (y: number, q: number, t = 0): Vec3 => [c * q - d * t, y, d * q + c * t];
    bell.push(finish(leaf(at(-0.35, 1.12), at(0.02, 0.965, k % 2 ? 0.06 : 0.015), 0.15, [c, 0.42, d], 0.03, 0.17), tone(bronze, 1.2, 0xd8d2ac, 0.25), 24));
  }
  // Crown loops and the yoke, a beam that grew bark and sinew.
  for (const a of [0.4, 1.97, 3.54, 5.11]) bell.push(finish(strand([[Math.cos(a) * 0.36, 0.86, Math.sin(a) * 0.3], [Math.cos(a) * 0.36, 1.12, Math.sin(a) * 0.3], [Math.cos(a) * 0.05, 1.28, Math.sin(a) * 0.05]], [0.09, 0.08, 0.07], { sides: 5, rings: 3, cut: true }), paint, 40));
  const grain = surface({ base: tone(wood, 1.8, 0x8c8a78, 0.15), mottle: tone(wood, 0.7), mottleSize: 4 });
  bell.push(finish(strand([[-1.72, 0.86, -0.12], [-1.25, 1.2, 0.06], [-0.5, 1.26, 0.02], [0.3, 1.22, -0.06], [0.95, 1.32, 0.04], [1.5, 1.2, -0.16]], [0.12, 0.17, 0.2, 0.23, 0.19, 0.17], { sides: 8, rings: 11, flute: 0.3, twist: 0.5, knots: 0.22, cut: true }), grain, 30));
  // One end curls down like a horn; the other is splintered.
  bell.push(finish(strand([[-1.6, 0.98, -0.08], [-1.9, 0.7, -0.2], [-2.0, 0.34, -0.12], [-1.86, 0.1, 0.06]], [0.14, 0.12, 0.07, 0.01], { sides: 6, rings: 5, flute: 0.2, knots: 0.1 }), grain, 36));
  for (const [y, z, l] of [[0.05, 0.05, 0.42], [-0.05, 0.02, 0.24], [0.03, -0.09, 0.3]]) bell.push(finish(strand([[1.36, 1.24 + y, -0.12 + z], [1.48 + l, 1.2 + y * 3, -0.18 + z * 1.6]], [0.09, 0.008], { sides: 3, rings: 1 }), tone(wood, 2.6), 20));
  for (const x of [-0.42, 0.42]) bell.push(finish(strand([[x, 0.86, 0.3], [x, 1.32, 0.27], [x, 1.52, 0], [x, 1.32, -0.27], [x, 0.86, -0.3]], [0.05, 0.05, 0.05], { sides: 4, rings: 6, flat: 2, up: [1, 0, 0], cut: true }), iron, 40));
  // Weed from the river bed still hangs from the lip.
  for (const [deg, len, w] of [[168, 0.9, 0.11], [186, 1.25, 0.13], [212, 0.8, 0.1], [246, 1.35, 0.12], [292, 1.0, 0.13], [322, 1.4, 0.12], [350, 0.85, 0.11], [12, 1.05, 0.12]]) {
    const a = THREE.MathUtils.degToRad(deg), [c, d] = [Math.cos(a), Math.sin(a)];
    bell.push(finish(strand([[c * 1.3, -0.7, d * 1.3], [c * 1.42, -0.8 - len * 0.45, d * 1.42], [c * 1.36, -0.8 - len, d * 1.36]], [w, w * 0.9, 0.01], { sides: 4, rings: 4, flat: 0.3, up: [c, 0, d], knots: 0.35, seed: Math.round(deg) }), fade(weed, tone(weed, 0.4), (p) => (-0.8 - p.y) / len, deg), 30));
  }
  // The shaft the clapper hangs from.
  bell.push(finish(strand([[0, 0.9, 0], [-0.02, 0.4, 0.06], CLAPPER], [0.05, 0.05, 0.06], { sides: 5, rings: 3, cut: true }), iron, 50));
  // Broken chains hang from the yoke's ends; one still holds the halves together.
  bell.push(...chain([[-1.42, 1.02, 0.1], [-1.46, 0.6, 0.16], [-1.42, 0.12, 0.2]], 0.12, tone(iron, 1.5)));
  bell.push(...chain([[1.3, 1.1, 0.06], [1.36, 0.75, 0.1], [1.34, 0.5, 0.12]], 0.12, tone(iron, 1.5)));
  out.bell = join(bell);

  // The crack runs on from the break, over the bell's shoulder.
  const crack = (points: Array<[number, number]>, w: number): THREE.BufferGeometry => finish(strand(points.map(([deg, y]) => {
    const a = THREE.MathUtils.degToRad(deg);
    const r = table(BELL_ROWS as unknown as number[][], y)[1] + 0.012;
    return [Math.cos(a) * r, y, Math.sin(a) * r] as Vec3;
  }), [w * 0.8, w, w * 0.7, 0.004], { sides: 3, rings: (points.length - 1) * 2, flat: 0.6 }), 0xffffff);
  out.crack = join([
    crack([[92, 0.02], [97, -0.16], [86, -0.3], [93, -0.5], [88, -0.72]], 0.04),
    crack([[28, 0.3], [18, 0.26], [10, 0.06], [2, 0.1]], 0.03),
    crack([[150, 0.3], [160, 0.36], [166, 0.55], [180, 0.6]], 0.03),
    crack([[270, 0.05], [264, -0.2], [274, -0.4], [269, -0.72]], 0.035),
  ]);
  out.clapper = finish(blob([0.29, 0.34, 0.29], { detail: 2, lump: 0.14, grain: 1.7, seed: 4 }), 0xffffff);

  // Arms: sleeves heavy with water, and the long pale hands of the drowned.
  for (const s of [-1, 1]) {
    const w = s < 0 ? 1.12 : 1;
    const wrist: Vec3 = s < 0 ? [0.3 * s, -1.62, 0.72] : [0.42 * s, -1.42, 0.98];
    const elbow: Vec3 = [0.44 * s, -0.85, 0.02];
    const pieces: THREE.BufferGeometry[] = [];
    // The sleeve: narrow at the shoulder, its mouth so heavy with water that it hangs past the elbow.
    const N = 12;
    const sleeve = (x: number, y: number, z: number, a: number, b: number, tip: number, sag: number): Vec3[] => Array.from({ length: N }, (_, j) => {
      const t = (j / N) * TAU, k = 1 - (j % 2) * 0.14;
      const back = Math.max(0, -Math.sin(t));
      return [x * s + Math.cos(t) * a * k, y - Math.sin(t) * tip * b - back * sag * (0.75 + (j % 2) * 0.35), z + Math.sin(t) * b * k * Math.sqrt(1 - tip * tip)] as Vec3;
    });
    pieces.push(finish(loft([
      sleeve(-0.3, 0.14, -0.02, 0.2, 0.3, 0, 0), sleeve(0.02, 0.1, 0, 0.4, 0.42, 0.1, 0), sleeve(0.26, -0.32, 0.02, 0.38, 0.4, 0.2, 0.06), sleeve(0.38, -0.74, 0.1, 0.36, 0.4, 0.3, 0.2),
      sleeve(0.4, -1.02, 0.24, 0.42, 0.46, 0.35, 0.62), sleeve(0.4, -0.98, 0.22, 0.32, 0.36, 0.35, 0.5), sleeve(0.4, -0.7, 0.14, 0.16, 0.16, 0.3, 0),
    ], (i, j) => (i > 4 ? 0.22 : (j % 2 ? 0.45 : 1.25) * (i === 4 ? 1.3 : 1))), wet(20), 40));
    pieces.push(finish(strand([elbow, [(elbow[0] * 0.4 + wrist[0] * 0.6), -1.3, 0.5], wrist], [0.17 * w, 0.14 * w, 0.11 * w], { sides: 7, rings: 4, knots: 0.12, cut: true }), fade(bruise, skin, near(elbow, 0.9)), 50));
    for (const [a, len, up] of [[-0.75, 0.82, 0.1], [-0.26, 1.0, 0.16], [0.2, 1.02, 0.15], [0.66, 0.84, 0.08], [1.75, 0.56, 0]]) {
      const [c, d] = [Math.cos(a), Math.sin(a) * -s];
      const k = w * 1.05;
      const knuckle: Vec3 = [wrist[0] + d * 0.24 * k, wrist[1] - 0.06 + up * 0.4, wrist[2] + c * 0.3 * k];
      const joint: Vec3 = [wrist[0] + d * 0.52 * k, wrist[1] - 0.24 * len, wrist[2] + c * 0.56 * k];
      pieces.push(finish(strand([[wrist[0], wrist[1] + 0.05, wrist[2] - 0.05], knuckle, joint, [wrist[0] + d * 0.38 * k, wrist[1] - 0.82 * len, wrist[2] + c * 0.44 * k]], [0.11 * w, 0.085 * w, 0.055 * w, 0.012], { sides: 5, rings: 6, knots: 0.16 }), fade(skin, bruise, (p) => ((wrist[1] - 0.42 * len - p.y) / len) * 2.2), 50));
    }
    if (s < 0) {
      // A chain wound around the heavier wrist, its end dragging.
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        pieces.push(link([wrist[0] - 0.02 * s + Math.cos(a) * 0.17, wrist[1] + 0.2 + Math.sin(a) * 0.1, wrist[2] - 0.12 + Math.sin(a) * 0.16], new THREE.Vector3(-Math.sin(a), Math.cos(a) * 0.6, Math.cos(a)), new THREE.Vector3(Math.cos(a), i % 2 ? 1 : 0.2, Math.sin(a)), 0.12, 0.075, 0.03, tone(iron, 1.5)));
      }
      pieces.push(...chain([[wrist[0] + 0.2 * s, wrist[1] + 0.12, wrist[2] - 0.1], [wrist[0] + 0.28 * s, wrist[1] - 0.3, wrist[2] - 0.12], [wrist[0] + 0.26 * s, wrist[1] - 0.72, wrist[2] - 0.1]], 0.12, tone(iron, 1.5)));
    }
    out[s < 0 ? 'armL' : 'armR'] = join(pieces);
  }
  return out;
}

/**
 * The veil's surface: `u` across (−1…1), `v` from the crown (0) to its torn hem (1). Wet folds run over a brow, sunken
 * eyes and an open mouth, and never show more than that.
 */
function veilAt(u: number, v: number): { p: Vec3; k: number; light: number } {
  const y = 0.44 - v * 2.0;
  const side = Math.abs(u);
  const wide = table([[0, 0.24], [0.09, 0.36], [0.22, 0.38], [0.42, 0.31], [0.62, 0.37], [1, 0.5]], v)[1];
  const below = Math.max(0, v - 0.44);
  const dip = (cu: number, cv: number, ru: number, rv: number) => { const d = Math.hypot((u - cu) / ru, (v - cv) / rv); return d >= 1 ? 0 : (1 - d * d) ** 2; };
  const eyes = dip(0.42, 0.21, 0.4, 0.085) + dip(-0.42, 0.21, 0.4, 0.085), mouth = dip(0.02, 0.39, 0.36, 0.1);
  const nose = Math.max(0, 1 - side / 0.24) * (v > 0.13 && v < 0.33 ? (v - 0.08) / 0.2 : 0);
  const round = Math.sqrt(Math.max(0, 1 - u * u * 0.9));
  // Folds: shallow over the brow, deep once the cloth hangs free.
  const wave = Math.sin(u * 9.4 + Math.sin(v * 5) * 0.8);
  const fold = wave * (0.018 + Math.min(0.075, below * 0.24));
  const z = 0.38 * round * (v < 0.1 ? 0.7 + v * 3 : 1) + nose * 0.1 - eyes * 0.15 - mouth * 0.17 + fold - below * 1.05;
  return { p: [u * wide, y, z], k: 1.12 - eyes * 0.85 - mouth * 0.75 + nose * 0.15 + wave * (0.1 + Math.min(0.32, below * 1.4)), light: Math.max(eyes * 0.45, mouth * 0.8) };
}
const VEIL: { at: Vec3; rot: Vec3 } = { at: [0.02, 2.76, 1.4], rot: [-0.55, 0, 0.1] };

function veil(linen: number, robe: number, lamp: THREE.Color): THREE.BufferGeometry[] {
  const cols = 14, rows = 15;
  const pale = new THREE.Color(linen), low = new THREE.Color(robe);
  const loops = Array.from({ length: rows }, (_, i) => {
    const v = i / (rows - 1);
    const front = Array.from({ length: cols + 1 }, (_c, j) => {
      const u = (j / cols) * 2 - 1;
      const q = veilAt(u, v);
      return [q.p[0], q.p[1] - (i === rows - 1 ? (j % 2 ? 0.02 : 0.36 * noise3(j * 1.7, 1, 1, 4) + 0.08) : 0), q.p[2]] as Vec3;
    });
    const z = front[0][2] - 0.05;
    return [...front, [front[cols][0] * 0.8, front[cols][1], z - 0.04] as Vec3, [front[0][0] * 0.8, front[0][1], z - 0.04] as Vec3];
  });
  return [put(finish(loft(loops, (i, j) => {
    if (j > cols) return 0.2;
    const q = veilAt((j / cols) * 2 - 1, i / (rows - 1));
    return pale.clone().multiplyScalar(Math.max(0.15, q.k)).lerp(low, Math.max(0, i / (rows - 1) - 0.72) * 1.6).lerp(lamp, q.light * 0.5);
  }), linen, 50), VEIL.at, VEIL.rot)];
}

/** What shines through the veil: tears in the cloth, one long as if wept. */
function veilLight(): THREE.BufferGeometry[] {
  const on = (u: number, v: number): Vec3 => { const p = veilAt(u, v).p; return [p[0], p[1], p[2] + 0.035]; };
  const tear = (points: Array<[number, number]>, w: number) => finish(strand(points.map(([u, v]) => on(u, v)), [w * 0.4, w, w * 0.6, 0.004], { sides: 4, rings: (points.length - 1) * 2, flat: 0.35, up: [0, 0, 1] }), 0xffffff);
  return [
    tear([[-0.5, 0.19], [-0.42, 0.215], [-0.4, 0.27], [-0.44, 0.36], [-0.4, 0.47]], 0.034),
    tear([[0.34, 0.195], [0.42, 0.215], [0.43, 0.25]], 0.032),
    tear([[0.02, 0.33], [0.06, 0.38], [0.0, 0.43], [0.03, 0.52]], 0.045),
  ].map((g) => put(g, VEIL.at, VEIL.rot));
}

/**
 * Morvane, the bellringer who became the bell's frame: a stooped, drowned giant whose own ribs have closed around the
 * cracked bell on its back. Parts: core (the clapper, its own glow) inside `swing` (bell and yoke), armL/armR.
 */
/** The pieces of Morvane, each its own copy: whoever takes one frees it. */
export const morvaneParts = (color: number, accent: number): Pieces => sculpted(`morvane ${color} ${accent}`, () => morvanePieces(color, accent));

export function morvane(color: number, accent: number): ModelRig {
  const g = morvaneParts(color, accent);
  const r = rig(4.8);
  const flesh = hide();
  const glow = glowMat(accent, 2.2);
  const core = glowMat(accent, 3.5);
  track(r, flesh, glow, core);
  r.glow.push(glow, core);
  r.body.add(mesh(g.flesh, flesh), mesh(g.lit, glow));
  const clapper = mesh(g.clapper, core, ...CLAPPER);
  hinge(r, 'swing', BELL, g.bell, flesh);
  r.parts.swing.add(mesh(g.crack, glow), clapper);
  r.parts.core = clapper;
  for (const [side, s] of [['L', -1], ['R', 1]] as const) hinge(r, `arm${side}`, [GIANT[0] * s, GIANT[1], GIANT[2]], g[`arm${side}`], flesh);
  return r;
}

// ---------------------------------------------------------------- The Wax Twins

/** A body of wax as rows of [height, x, z, half-width, half-depth], rising. */
type Trunk = readonly number[][];
const FLAME: Vec3 = [0, 2.72, 0];
const WAXER: Vec3 = [0.72, 1.5, 0];
const FRONT = Math.PI / 2;

/** A point on the trunk at angle `a` (front is π/2), `out` meters off its surface. */
function on(trunk: Trunk, a: number, y: number, out = 0): Vec3 {
  const [, x, z, w, d] = table(trunk, y);
  return [x + Math.cos(a) * (w + out), y, z + Math.sin(a) * (d + out)];
}

/** `finish` for wax: light goes into it, so its shaded parts turn deep and warm instead of grey. */
function waxen(form: THREE.BufferGeometry, how: Paint, crease = 55): THREE.BufferGeometry {
  const shade = form.userData.shade as number[], index = Array.from(form.index!.array);
  delete form.userData.shade;
  const g = finish(form, how, crease);
  const c = g.getAttribute('color') as THREE.BufferAttribute;
  index.forEach((v, i) => {
    const k = shade[v], deep = Math.min(1, k);
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k * deep ** 0.35, c.getZ(i) * k * deep ** 0.8);
  });
  return g;
}

/** A run of wax: [angle, half-width in radians, length]. Runs of one layer must not overlap. */
type Run = readonly [number, number, number];

/**
 * A layer of wax that ran over the trunk and set: it starts at `top(angle)`, hangs `len` and further down each run,
 * ends in rounded drops and tucks back in. It is dark where the layer above shades it and light at its thick edge.
 */
function drape(trunk: Trunk, top: (a: number) => number, len: number, swell: number, runs: readonly Run[], how: Paint, seed = 1): THREE.BufferGeometry {
  const longest = Math.max(...runs.map((r) => r[2]));
  const order = [...runs].sort((p, q) => p[0] - q[0]);
  const spots = order.flatMap(([a, w, l], i) => {
    const next = order[(i + 1) % order.length], gap = ((next[0] - next[1] + TAU - (a + w)) % TAU) / 2;
    return ([[a - w, 0.06], [a - w * 0.45, 0.8], [a + w * 0.05, 1], [a + w * 0.5, 0.76], [a + w, 0.08], [a + w + gap, -0.12]] as const).map(([at, k]) => ({ a: at, y: top(at), run: Math.max(0, k) * (l / longest), long: len * (0.85 + 0.3 * noise3(at * 2, seed, 1, seed)) + k * l }));
  });
  const ring = (down: number, out: number, drop: number) => spots.map(({ a, y, run, long }) => on(trunk, a, Math.max(0.012, y - long * down), swell * (out + drop * run)));
  return waxen(loft([ring(0, -0.6, 0), ring(0.12, 0.5, 0.1), ring(0.8, 0.7, 0.75), ring(1, 0.3, 0.5), ring(0.94, -0.8, 0)],
    (i, j) => [0.4, 0.78, 1 + 0.35 * spots[j].run, 1.1, 0.2][i]), how, 62);
}

/** The trunk itself. `shade` multiplies its paint at an angle and height. */
function trunkForm(trunk: Trunk, heights: readonly number[], sides: number, how: Paint, flute = 0, shade: (a: number, y: number) => number = () => 1): THREE.BufferGeometry {
  const at = Array.from({ length: sides }, (_, j) => (j / sides) * TAU);
  const cut = (a: number, y: number) => Math.sin(a * 7 + y * 2.2) * flute;
  return waxen(loft(heights.map((y) => at.map((a) => on(trunk, a, y, cut(a, y)))), (i, j) => shade(at[j], heights[i]) * (1 + cut(at[j], heights[i]) * 8)), how);
}

/**
 * A penitent's face thrown back toward the sky, or what the wax left of it: `u` across (−1…1), `v` from brow to jaw.
 * `half` is its half-width, `tall` its height, `wail` how far the mouth has been pulled down, `gone` how much of the
 * right and left half has run smooth.
 */
interface Mask { at: Vec3; rot: Vec3; half: number; tall: number; wail: number; gone: readonly [number, number] }
function maskAt(m: Mask, u: number, v: number): { p: Vec3; k: number } {
  const side = Math.abs(u);
  const dip = (cu: number, cv: number, ru: number, rv: number) => { const d = Math.hypot((u - cu) / ru, (v - cv) / rv); return d >= 1 ? 0 : (1 - d * d) ** 1.5; };
  const [R, L] = [1 - m.gone[0], 1 - m.gone[1]];
  const eyes = R * dip(0.44, 0.3, 0.38, 0.12) + L * dip(-0.42, 0.35, 0.4, 0.17), mouth = dip(0.04, 0.6 + m.wail * 0.08, 0.42, 0.16 + m.wail * 0.08);
  const nose = Math.max(0, 1 - side / 0.22) * (v > 0.2 && v < 0.5 ? (v - 0.14) / 0.34 : 0), brow = R * dip(0.42, 0.15, 0.6, 0.1) + L * dip(-0.42, 0.17, 0.6, 0.1);
  // Where a side has run, runs of wax hang over it instead.
  const run = (u > 0 ? m.gone[0] : m.gone[1]) * Math.max(0, 1 - Math.abs(v - 0.45) * 1.8) * Math.sin(side * 13 + 1);
  const cheek = dip(0.66, 0.5, 0.3, 0.12) + dip(-0.68, 0.54, 0.3, 0.14);
  const wide = table([[0, 0.72], [0.15, 0.95], [0.35, 1], [0.6, 0.86], [0.85, 0.68], [1, 0.42]], v)[1] * m.half;
  const z = (Math.sqrt(Math.max(0, 1 - u * u * 0.94)) * (v < 0.12 ? 0.75 + v * 2 : 1) + nose * 0.28 + brow * 0.2 + cheek * 0.16 + run * 0.09 - eyes * 0.36 - mouth * 0.75) * m.half;
  return { p: [u * wide, (0.5 - v) * m.tall, z], k: Math.max(0.07, 1.08 + nose * 0.25 + brow * 0.25 + cheek * 0.15 + run * 0.28 - eyes * 1.1 - mouth * 1.25) };
}

/** The mask as wax, and the light in its throat. */
function mask(m: Mask, how: Paint): { face: THREE.BufferGeometry; throat: THREE.BufferGeometry } {
  const cols = 12, rows = 12;
  const loops = Array.from({ length: rows }, (_, i) => {
    const row = Array.from({ length: cols + 1 }, (_c, j) => maskAt(m, (j / cols) * 2 - 1, i / (rows - 1)).p);
    const back = -0.35 * m.half;
    return [...row, [row[cols][0] * 0.8, row[cols][1], back] as Vec3, [row[0][0] * 0.8, row[0][1], back] as Vec3];
  });
  const form = put(loft(loops, (i, j) => (j > cols ? 0.5 : maskAt(m, (j / cols) * 2 - 1, i / (rows - 1)).k)), m.at, m.rot);
  const v = 0.6 + m.wail * 0.08, high = 0.13 + m.wail * 0.07;
  const on = (dv: number): Vec3 => { const p = maskAt(m, 0.02, v + dv).p; return [p[0], p[1], maskAt(m, 0.02, v).p[2] + 0.2 * m.half]; };
  return { face: waxen(form, how, 48), throat: put(finish(leaf(on(-high), on(high), m.half * 0.62, [0, 0, 1], 0, 0.1), 0xffffff), m.at, m.rot) };
}

/** A small dead candle stuck on by its own wax, leaning along `up`. */
function stub(at: Vec3, up: Vec3, h: number, r: number, how: Paint, seed: number): THREE.BufferGeometry[] {
  const ring = (y: number, q: number, slant = 0): Vec3[] => Array.from({ length: 6 }, (_, j) => { const a = (j / 6) * TAU; const k = q * (0.85 + 0.3 * noise3(j * 1.3, y * 3, seed, seed)); return [Math.cos(a) * k, y + slant * r * Math.cos(a + seed), Math.sin(a) * k] as Vec3; });
  const body = waxen(loft([ring(-0.08, r * 2), ring(0.07, r * 1.05), ring(h, r * 1.05, 0.5), [[0, h * 0.9, 0]]], (i) => [0.45, 0.85, 1.3, 0.35][i]), how, 75);
  const wick = finish(strand([[0, h * 0.85, 0], [0, h + 0.07, 0], [0.06, h + 0.13, 0.02]], [0.028, 0.024, 0.016], { sides: 3, rings: 2 }), 0x14100d);
  return [body, wick].map((g) => stand(g, at, up, [0, 0, 1]));
}

/** How far a pool of set wax spreads at angle `a`: a few round tongues of different reach. */
const pool = (a: number, r: number, seed: number): number => r * (0.84 + 0.2 * Math.abs(Math.sin(a * 3.5 + seed)) * (0.5 + noise3(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + 5, 1, seed)));

/** A flame around its own middle: `h` tall, `r` wide, blown `lean` sideways, with a lesser tongue beside it. */
function flame(h: number, r: number, lean: number, seed: number): THREE.BufferGeometry {
  const S = 8;
  const rows: ReadonlyArray<readonly [number, number]> = [[0.06, 0.55], [0.2, 0.97], [0.34, 1], [0.5, 0.74], [0.66, 0.44], [0.82, 0.2]];
  const x = (t: number) => lean * (Math.sin(t * 5) * 0.5 + t * t * 1.3);
  const main = loft([[[0, -h * 0.4, 0]], ...rows.map(([t, q], i) => Array.from({ length: S }, (_, j) => {
    const a = (j / S) * TAU, k = r * q * (0.92 + 0.16 * noise3(i, j, seed, seed));
    return [x(t) + Math.cos(a) * k, (t - 0.4) * h, Math.sin(a) * k] as Vec3;
  })), [[x(1), h * 0.6, 0]]]);
  const s = lean < 0 ? 1 : -1;
  const lick = strand([[s * r * 0.5, -h * 0.22, r * 0.1], [s * r * 1.12, -h * 0.04, r * 0.15], [s * r * 1.05, h * 0.2, r * 0.05]], [r * 0.45, r * 0.24, 0.005], { sides: 5, rings: 4 });
  return join([finish(main, 0xffffff, 80), finish(lick, 0xffffff, 80)]);
}

/** Wax: its own mottled tone, clean and lit from within toward the flame, dirty at the foot. */
function waxPaint(base: number, hot: number, dirt: number, off: Vec3 = [0, 0, 0], soot?: (p: THREE.Vector3, c: THREE.Color) => void): Paint {
  const [b, h, d] = [base, hot, dirt].map((c) => new THREE.Color(c));
  const q = new THREE.Vector3();
  return (p, _n, c) => {
    q.set(p.x + off[0], p.y + off[1], p.z + off[2]);
    c.copy(b).multiplyScalar(0.82 + 0.36 * noise3(q.x * 3 + 5, q.y * 1.4 + 5, q.z * 3 + 5, 6));
    c.lerp(d, 0.85 * Math.max(0, 1 - q.y / 1.5) ** 1.3);
    c.lerp(h, 0.85 * Math.max(0, 1 - Math.hypot(q.x - FLAME[0], (q.y - FLAME[1]) * 0.8, q.z - FLAME[2]) / 1.15) ** 1.2);
    soot?.(q, c);
  };
}

function tallowPieces(color: number): Pieces {
  const wax = tone(color, 1.25, 0xc9a45c, 0.25), hot = 0xffe6a0, dirt = tone(color, 0.3, 0x2c1c10, 0.5), pale = tone(color, 1.75, 0xf0dca0, 0.35);
  const soot = (p: THREE.Vector3, c: THREE.Color): void => { c.multiplyScalar(1 - 0.5 * Math.max(0, noise3(Math.atan2(p.z, p.x) * 4 + 9, p.y * 0.7, 3, 4) - 0.55) * 2); };
  const paint = waxPaint(wax, hot, dirt, [0, 0, 0], soot), fresh = waxPaint(pale, hot, tone(color, 0.6), [0, 0, 0], soot);
  const trunk: Trunk = [
    [0, 0.02, -0.04, 1.2, 1.12], [0.35, 0.02, -0.03, 1.08, 1.02], [0.8, 0.03, -0.02, 1.02, 0.96], [1.2, 0.04, -0.02, 0.98, 0.9],
    [1.5, 0.03, -0.02, 0.88, 0.78], [1.72, 0.0, 0.0, 0.62, 0.58], [2.0, -0.01, 0.0, 0.46, 0.46], [2.3, 0, 0, 0.42, 0.42], [2.5, 0, 0, 0.43, 0.43],
  ];
  const parts: THREE.BufferGeometry[] = [];
  // The mass under the folds, and the candle stump that is its head.
  parts.push(trunkForm(trunk, [0, 0.5, 1.1, 1.5, 1.74, 2.1, 2.5], 18, paint, 0, (_a, y) => (y < 1.6 ? 0.45 : 0.95)));
  const { face, throat } = mask({ at: [0, 1.86, 0.44], rot: [-0.62, 0, 0.06], half: 0.46, tall: 1.12, wail: 1, gone: [0.85, 0.1] }, fresh);
  parts.push(face);
  // Wax that has run from the brim over the face.
  for (const [x, y0, y1, w] of [[0.33, 2.44, 1.62, 0.075], [0.15, 2.46, 2.0, 0.055], [-0.38, 2.42, 1.86, 0.06]]) {
    const z = (y: number) => 0.5 + (2.46 - y) * 0.72;
    parts.push(waxen(strand([[x * 0.8, y0, 0.4], [x, (y0 + y1) / 2, z((y0 + y1) / 2) + 0.05], [x * 1.05, y1, z(y1) + 0.03]], [w * 0.8, w * 0.6, w * 0.75, w * 1.3], { sides: 5, rings: 4 }), fresh, 75));
  }
  // The crater the wick stands in, full of clear wax.
  const brim = (y: number, out: number): Vec3[] => Array.from({ length: 12 }, (_, j) => { const p = on(trunk, (j / 12) * TAU, 2.5, out); return [p[0], y, p[2]] as Vec3; });
  parts.push(waxen(loft([brim(2.46, 0.05), brim(2.58, 0.02), brim(2.49, -0.11), [[0, 2.45, 0]]], (i) => [0.8, 1.35, 0.7, 1.25][i]), fresh, 50));
  // Folds of wax, one over another: rim, shawl and robe.
  const open = (a: number, y: number, dip: number) => y - dip * bump(a, FRONT, 1.2);
  parts.push(drape(trunk, () => 2.52, 0.08, 0.08, [[FRONT - 0.86, 0.17, 0.5], [FRONT + 0.8, 0.15, 0.36], [3.3, 0.2, 0.62], [4.1, 0.18, 0.34], [4.85, 0.22, 0.72], [5.7, 0.2, 0.46]], fresh, 3));
  parts.push(drape(trunk, (a) => open(a, 1.78, 0.42), 0.26, 0.18, [[0.25, 0.17, 0.62], [0.95, 0.12, 0.3], [1.55, 0.13, 0.42], [2.2, 0.15, 0.62], [2.9, 0.16, 0.36], [3.65, 0.19, 0.8], [4.5, 0.17, 0.4], [5.35, 0.2, 0.78]], fresh, 5));
  parts.push(drape(trunk, (a) => open(a, 1.05, 0.06), 0.34, 0.2, [[0.55, 0.15, 0.62], [1.2, 0.12, 0.34], [1.82, 0.14, 0.66], [2.55, 0.16, 0.42], [3.25, 0.15, 0.64], [4.1, 0.18, 0.46], [4.95, 0.16, 0.66], [5.75, 0.16, 0.42]], paint, 7));
  // The pool it stands in.
  parts.push(waxen(loft([[[0, 0.14, 0]], ...[[0.9, 0.1], [1, 0.06], [1.03, 0.0]].map(([k, y]) => Array.from({ length: 18 }, (_, j) => { const a = (j / 18) * TAU, q = k * pool(a, 1.32, 3); return [Math.cos(a) * q, y, Math.sin(a) * q * 0.96] as Vec3; }))], (i) => [0.5, 0.8, 1.7, 0.8][i]), paint, 50));
  // Dead candles crowd its shoulders, and one has slipped to its knee.
  for (const [a, y, h, r, tilt] of [[0.62, 1.66, 0.34, 0.1, 0.3], [0.16, 1.62, 0.62, 0.115, 0.22], [2.62, 1.66, 0.5, 0.11, 0.25], [3.1, 1.62, 0.3, 0.1, 0.4], [4.1, 1.66, 0.66, 0.12, 0.2], [4.75, 1.62, 0.36, 0.1, 0.35], [1.95, 0.74, 0.26, 0.09, 0.45]]) {
    parts.push(...stub(on(trunk, a, y, 0.14), [Math.cos(a) * tilt, 1, Math.sin(a) * tilt], h, r, fresh, Math.round(a * 10 + 40)));
  }
  parts.push(finish(strand([[0, 2.38, 0], [0.01, 2.52, 0], [-0.02, 2.64, 0]], [0.04, 0.035, 0.03], { sides: 5, rings: 2, cut: true }), 0x15100c, 50));
  const out: Pieces = { flesh: join(parts), lit: throat, flame: flame(0.74, 0.22, 0.05, 2) };
  for (const s of [-1, 1]) {
    const off: Vec3 = [WAXER[0] * s, WAXER[1], WAXER[2]];
    const mine = waxPaint(pale, hot, tone(color, 0.36, 0x2c1c10, 0.3), off), low = s < 0 ? 0 : 0.08;
    const hand: Vec3 = [0.36 * s, -0.98 + low, 0.6];
    const pieces = [finish(strand([[-0.1 * s, 0.14, 0], [0.3 * s, -0.08, 0.04], [0.5 * s, -0.5, 0.2], hand], [0.28, 0.34, 0.28, 0.19], { sides: 9, rings: 6, knots: 0.16, cut: true, seed: 4 + s }), mine, 60)];
    // Wax sags off the forearm; the fingers have run together.
    for (const [x, y, z, l, w] of [[0.58, -0.62, 0.34, 0.4, 0.09], [0.4, -0.72, 0.3, 0.32, 0.08], [0.62, -0.42, 0.12, 0.42, 0.1]]) pieces.push(finish(strand([[x * s, y, z], [(x + 0.03) * s, y - l * 0.6, z], [(x + 0.02) * s, y - l, z]], [w, w * 0.7, w * 0.95], { sides: 5, rings: 3, cut: true }), mine, 60));
    const arm: Trunk = [[-0.9, 0.42 * s, 0.4, 0.26, 0.26], [-0.45, 0.48 * s, 0.18, 0.31, 0.31], [-0.05, 0.28 * s, 0.03, 0.38, 0.38], [0.2, 0.05 * s, 0, 0.26, 0.28], [0.3, 0, 0, 0.1, 0.1]];
    pieces.push(drape(arm, () => 0.26, 0.26, 0.09, [[0.3, 0.3, 0.3], [1.5, 0.28, 0.42], [2.7, 0.32, 0.26], [4.0, 0.3, 0.38], [5.2, 0.32, 0.44]], mine, 11 + s));
    for (const [a, l, w] of [[-0.7, 0.24, 0.1], [-0.15, 0.32, 0.11], [0.4, 0.27, 0.1], [1.25, 0.2, 0.09]]) pieces.push(finish(strand([[hand[0], hand[1] + 0.06, hand[2] - 0.02], [hand[0] - Math.sin(a) * 0.2 * s, hand[1] - 0.04, hand[2] + Math.cos(a) * 0.22], [hand[0] - Math.sin(a) * 0.25 * s, hand[1] - l, hand[2] + Math.cos(a) * 0.26]], [w * 1.1, w, w * 0.75], { sides: 5, rings: 3, cut: true }), mine, 60));
    out[s < 0 ? 'armL' : 'armR'] = join(pieces);
  }
  return out;
}

function emberPieces(color: number, accent: number): Pieces {
  const wax = tone(color, 1.2), hot = 0xf59a50, char = new THREE.Color(0x120d0c), fire = new THREE.Color(accent);
  const trunk: Trunk = [
    [0, 0.26, -0.06, 0.72, 0.68], [0.15, 0.26, -0.06, 0.54, 0.52], [0.5, 0.25, -0.08, 0.42, 0.4], [0.95, 0.14, -0.08, 0.34, 0.31], [1.3, -0.02, -0.04, 0.37, 0.29],
    [1.5, -0.12, 0.02, 0.4, 0.26], [1.66, -0.19, 0.08, 0.2, 0.2], [1.8, -0.21, 0.1, 0.23, 0.25], [2.02, -0.2, 0.07, 0.26, 0.28], [2.28, -0.13, 0.0, 0.21, 0.22], [2.46, -0.08, -0.02, 0.16, 0.17],
  ];
  // Where it has burned through: from the mouth down the breast, and up the flank from below.
  const cracks: Array<{ at: Array<[number, number]>; w: number }> = [
    { at: [[1.5, 1.6], [1.75, 1.46], [1.5, 1.3], [1.72, 1.12], [1.45, 0.96], [1.62, 0.74]], w: 0.06 },
    { at: [[1.75, 1.46], [2.15, 1.42], [2.4, 1.26]], w: 0.035 }, { at: [[1.72, 1.12], [1.2, 1.06], [0.95, 0.9]], w: 0.035 },
    { at: [[0.5, 0.36], [0.75, 0.6], [0.55, 0.8], [0.8, 1.02]], w: 0.035 }, { at: [[4.4, 0.7], [4.75, 1.0], [4.5, 1.24], [4.8, 1.46]], w: 0.045 }, { at: [[3.1, 0.4], [3.3, 0.7], [3.05, 0.9]], w: 0.03 },
  ];
  const line = cracks.flatMap(({ at }) => at.flatMap(([a, y], i) => i ? [0, 0.5].map((t) => on(trunk, at[i - 1][0] + (a - at[i - 1][0]) * t, at[i - 1][1] + (y - at[i - 1][1]) * t)) : []));
  const burn = (p: THREE.Vector3, c: THREE.Color): void => {
    let d = Infinity;
    for (const q of line) d = Math.min(d, Math.hypot(p.x - q[0], p.y - q[1], p.z - q[2]));
    const black = Math.max(0, noise3(p.x * 2.4 + 3, p.y * 1.6 + 3, p.z * 2.4 + 3, 12) - 0.36) * 3.2 + Math.max(0, 1 - d / 0.24) * 1.1 - Math.max(0, p.y - 2.1);
    c.lerp(char, Math.min(0.9, black));
    if (d < 0.1) c.lerp(fire, 0.5 * (1 - d / 0.1));
  };
  const paint = waxPaint(wax, hot, 0x2a100c, [0, 0, 0], burn);
  const parts: THREE.BufferGeometry[] = [];
  // Shaft and gaunt head in one pour.
  parts.push(trunkForm(trunk, [0, 0.15, 0.4, 0.7, 1.0, 1.25, 1.45, 1.6, 1.72, 1.95, 2.2, 2.46], 18, paint, 0.035));
  const { face, throat } = mask({ at: [-0.2, 1.93, 0.22], rot: [-0.58, 0, 0.24], half: 0.28, tall: 0.8, wail: 0.8, gone: [0.2, 0.9] }, paint);
  parts.push(face);
  // The burnt rim: high on one side, eaten away on the other.
  const rim = (k: number, y: number, tall: number): Vec3[] => Array.from({ length: 11 }, (_, j) => { const a = (j / 11) * TAU; const p = on(trunk, a, 2.46, 0); return [p[0] * k + trunk[10][1] * (1 - k), y + tall * (0.5 + 0.5 * Math.cos(a - 3.5)) * (j % 2 ? 0.75 : 1.1), p[2] * k + trunk[10][2] * (1 - k)] as Vec3; });
  parts.push(finish(loft([rim(1.0, 2.4, 0), rim(1.22, 2.42, 0.2), rim(0.95, 2.42, 0.22), [[-0.04, 2.36, -0.02]]], (i) => [0.7, 0.9, 1.5, 0.6][i]), paint, 36));
  parts.push(drape(trunk, () => 2.42, 0.06, 0.05, [[0.1, 0.24, 0.5], [2.75, 0.22, 0.36], [3.6, 0.24, 0.62], [4.5, 0.22, 0.4], [5.4, 0.24, 0.68]], paint, 3));
  // The robe is burned open over the breast.
  parts.push(drape(trunk, (a) => 1.3 - 0.42 * bump(a, FRONT, 0.95), 0.1, 0.08, [[0.35, 0.18, 0.62], [1.12, 0.12, 0.3], [2.12, 0.14, 0.42], [2.8, 0.17, 0.72], [3.6, 0.2, 0.42], [5.4, 0.2, 0.7]], paint, 5));
  parts.push(drape(trunk, () => 0.56, 0.16, 0.1, [[0.95, 0.2, 0.4], [1.75, 0.18, 0.34], [2.6, 0.2, 0.42], [3.5, 0.2, 0.36], [4.2, 0.18, 0.42], [5.1, 0.2, 0.36], [5.9, 0.2, 0.42]], paint, 7));
  // Shoulders: bare spars of wax with drips hanging along them like a torn sleeve.
  for (const s of [-1, 1]) {
    const tip: Vec3 = [WAXER[0] * s, WAXER[1] + 0.02, WAXER[2]];
    parts.push(finish(strand([[-0.16 + 0.05 * s, 1.5, 0.05], [0.3 * s - 0.1, s < 0 ? 1.56 : 1.66, 0.02], tip], [0.17, 0.12, 0.13], { sides: 7, rings: 5, knots: 0.2 }), paint, 50));
    for (const [t, l, w] of [[0.3, 0.42, 0.06], [0.5, 0.62, 0.055], [0.7, 0.36, 0.05], [0.86, 0.5, 0.05]]) { const x = tip[0] * t - 0.05; parts.push(finish(strand([[x, 1.58, 0.02], [x + 0.01, 1.52 - l * 0.6, 0.03], [x, 1.52 - l, 0.03]], [w, w * 0.55, w * 0.8], { sides: 4, rings: 4, cut: true }), paint, 60)); }
  }
  // The pool.
  parts.push(finish(loft([[[0.14, 0.1, 0]], ...[[0.86, 0.09], [1, 0.05], [1.05, 0.0]].map(([k, y]) => Array.from({ length: 20 }, (_, j) => { const a = (j / 20) * TAU, q = k * pool(a, 0.86, 8); return [0.22 + Math.cos(a) * q, y, -0.04 + Math.sin(a) * q * 0.92] as Vec3; }))], (i) => [0.5, 0.8, 1.4, 0.7][i]), paint, 50));
  // The wick, bent over by its own heat.
  parts.push(finish(strand([[-0.08, 2.36, -0.02], [-0.14, 2.52, -0.02], [-0.05, 2.62, 0.0], [0.09, 2.56, 0.02], [0.2, 2.46, 0.04]], [0.05, 0.045, 0.04, 0.035, 0.025], { sides: 5, rings: 7, knots: 0.2, cut: true }), 0x15100c, 50));
  const lit = join([throat, ...cracks.map(({ at, w }) => finish(strand(at.map(([a, y]) => on(trunk, a, y, 0.045)), [w * 0.7, w, w * 0.8, 0.004], { sides: 4, rings: (at.length - 1) * 2, flat: 0.4, up: [Math.cos(at[0][0]), 0, Math.sin(at[0][0])] }), 0xffffff, 30))]);
  const out: Pieces = { flesh: join(parts), lit, flame: flame(0.86, 0.2, 0.14, 5) };
  for (const s of [-1, 1]) {
    const off: Vec3 = [WAXER[0] * s, WAXER[1], WAXER[2]];
    const mine = waxPaint(wax, hot, 0x2a100c, off, (p, c) => { c.lerp(char, Math.min(0.92, Math.max(0, 1.15 - p.y) * (s < 0 ? 1.5 : 1.1) + Math.max(0, noise3(p.x * 4, p.y * 3, p.z * 4, 3) - 0.55))); });
    const wrist: Vec3 = s < 0 ? [0.1 * s, -0.78, 0.42] : [0.2 * s, -0.66, 0.5];
    const pieces = [finish(strand([[-0.03 * s, 0.06, 0], [0.14 * s, -0.12, -0.04], [0.2 * s, -0.42, 0.04], wrist], [0.12, 0.12, 0.08, 0.065], { sides: 7, rings: 7, knots: 0.24, cut: true, seed: 5 + s }), mine, 50)];
    for (const [t, l] of [[-0.18, 0.34], [-0.34, 0.24], [-0.5, 0.3]]) pieces.push(finish(strand([[0.19 * s, t, 0.02 - t * 0.12], [0.2 * s, t - l * 0.6, 0.02 - t * 0.12], [0.2 * s, t - l, 0.02 - t * 0.12]], [0.05, 0.028, 0.04], { sides: 4, rings: 4, cut: true }), mine, 60));
    for (const [a, l] of [[-0.8, 0.34], [-0.28, 0.44], [0.25, 0.42], [0.8, 0.32], [1.9, 0.24]]) pieces.push(finish(strand([wrist, [wrist[0] - Math.sin(a) * 0.15 * s, wrist[1] - 0.06, wrist[2] + Math.cos(a) * 0.16], [wrist[0] - Math.sin(a) * 0.22 * s, wrist[1] - l, wrist[2] + Math.cos(a) * 0.2]], [0.055, 0.045, 0.006], { sides: 4, rings: 4, knots: 0.2 }), mine, 50));
    out[s < 0 ? 'armL' : 'armR'] = join(pieces);
  }
  return out;
}

/**
 * Wax Twin: a candle poured in the shape of a penitent, its wick flame the weak point (`core`). The color says which:
 * red wax is Ember, thin, leaning and burned through; pale wax is Tallow, wide, melted and stuck with dead candles.
 */
export function waxTwin(color: number, accent: number): ModelRig {
  const c = new THREE.Color(color);
  const ember = c.r > c.g * 1.8;
  const g = sculpted(`waxTwin ${color} ${accent}`, () => (ember ? emberPieces(color, accent) : tallowPieces(color)));
  const r = rig(3.0);
  const flesh = hide();
  flesh.roughness = 0.55;
  const glow = glowMat(accent, 2.2);
  const core = glowMat(accent, 3.5);
  track(r, flesh, glow, core);
  r.glow.push(glow, core);
  const wick = mesh(g.flame, core, ...FLAME);
  r.body.add(mesh(g.flesh, flesh), mesh(g.lit, glow), wick);
  r.parts.core = wick;
  for (const [side, s] of [['L', -1], ['R', 1]] as const) hinge(r, `arm${side}`, [WAXER[0] * s, WAXER[1], WAXER[2]], g[`arm${side}`], flesh);
  return r;
}
