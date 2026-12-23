import * as THREE from 'three';
import { glowMat, mesh, rig, track, type ModelRig } from '../models';
import { fade, finish, hide, hinge, leaf, loft, near, stand, strand, tone } from './anatomy';
import { Hand, join, noise3, plate, put, sculpted, surface, turned, type Paint, type Pieces, type Vec3 } from '../sculpt';

/**
 * Lady Hemora, castellan of the Crimson Citadel (docs/visual-overhaul/CREATURE_REDESIGN.md §3): the one who gave the
 * first blood, and the only body in the garrison that still has a face. She wears her gate: iron pales stand in her
 * collar and hang from her belt, her breastplate is two leaves swung open around the gem, and the keys are at her hip.
 * Three strips are torn from the cape; they are the hounds. She faces +z with the gown on the floor at y = 0.
 */

const TAU = Math.PI * 2;
const SHOULDER: Vec3 = [0.36, 2.45, 0];
const GEM: Vec3 = [0, 2.24, 0.33];
const CAPE: Vec3 = [0, 2.55, -0.18];
/** How the view holds the cape when she stands still (entities.ts); it is sculpted in that pose. */
const CAPE_REST = 0.18;
/**
 * What the cape's material is multiplied by. The view turns this color, not the paint, into frost, so the paint of the
 * cloth is only light and dark around it and frost reaches every fold.
 */
const CLOTH = 0x9c2032;

const smooth = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 1 at the center of an ellipse, 0 from its rim on. */
const dip = (x: number, y: number, rx: number, ry: number): number => { const d = Math.hypot(x / rx, y / ry); return d >= 1 ? 0 : (1 - d * d) ** 2; };
/** Rows of numbers read at `t` (their first number, rising), eased between rows. */
function table(rows: readonly number[][], t: number): number[] {
  let i = 0;
  while (i < rows.length - 2 && t > rows[i + 1][0]) i++;
  const [a, b] = [rows[i], rows[i + 1]];
  const k = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));
  return a.map((v, j) => v + (b[j] - v) * k);
}

/**
 * Cloth with two sides: `rows` × `cols` points of the outer face (the side away from `inside`), `thick` meters deep,
 * closed all around; with no thickness only the outer face is made. `shade(i, j, out)` lights each face on its own.
 */
function sheet(rows: number, cols: number, at: (i: number, j: number) => Vec3, inside: Vec3, thick: number, shade: (i: number, j: number, out: boolean) => number): THREE.BufferGeometry {
  const P = Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: cols + 1 }, (_c, j) => new THREE.Vector3(...at(i, j))));
  const pos: number[] = [], idx: number[] = [], shades: number[] = [];
  const u = new THREE.Vector3(), v = new THREE.Vector3(), core = new THREE.Vector3(...inside);
  const normal = (i: number, j: number) => {
    u.copy(P[Math.min(rows, i + 1)][j]).sub(P[Math.max(0, i - 1)][j]);
    v.copy(P[i][Math.min(cols, j + 1)]).sub(P[i][Math.max(0, j - 1)]);
    return u.clone().cross(v).normalize();
  };
  // The whole sheet agrees on its outer side.
  let side = 0;
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) side += normal(i, j).dot(v.copy(P[i][j]).sub(core).clone());
  const s = side < 0 ? -1 : 1;
  for (const out of thick ? [true, false] : [true]) for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
    const p = P[i][j].clone().addScaledVector(normal(i, j), out ? 0 : -s * thick);
    pos.push(p.x, p.y, p.z);
    shades.push(shade(i, j, out));
  }
  const n = cols + 1, back = (rows + 1) * n;
  const quad = (a: number, b: number, c: number, d: number) => { if (s > 0) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c); };
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const a = i * n + j;
    quad(a, a + n, a + n + 1, a + 1);
    if (thick) quad(back + a, back + a + 1, back + a + n + 1, back + a + n);
  }
  if (thick) for (let j = 0; j < cols; j++) { const z = rows * n + j; quad(j, j + 1, back + j + 1, back + j); quad(z + 1, z, back + z, back + z + 1); }
  if (thick) for (let i = 0; i < rows; i++) { const a = i * n, z = i * n + cols; quad(a + n, a, back + a, back + a + n); quad(z, z + n, back + z + n, back + z); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.userData.shade = shades;
  return g;
}

/** Folds of uneven width around a body: height −1…1 at `a` turns (0–1). */
function folds(count: number, seed: number): (a: number) => number {
  const hand = new Hand(seed);
  const edge = [0];
  for (let i = 0; i < count; i++) edge.push(edge[i] + hand.range(0.6, 1.5));
  const tall = Array.from({ length: count }, () => hand.range(0.55, 1.2));
  return (a) => {
    const x = (((a % 1) + 1) % 1) * edge[count];
    let i = 0;
    while (i < count - 1 && x > edge[i + 1]) i++;
    const t = (x - edge[i]) / (edge[i + 1] - edge[i]);
    // Rounded cloth between narrow, deep grooves.
    return (Math.pow(Math.sin(t * Math.PI), 0.55) * 1.55 - 0.75) * tall[i];
  };
}

// ---------------------------------------------------------------- the cape

/** Height, half-width, depth behind her and center of the cape from the shoulders (0) to the hem (1), standing still. */
const CAPE_ROWS = [
  [0, 2.63, 0.3, 0.2, -0.1], [0.06, 2.56, 0.52, 0.33, -0.08], [0.16, 2.3, 0.68, 0.5, -0.08], [0.34, 1.8, 0.84, 0.68, -0.1],
  [0.55, 1.15, 1.08, 0.94, -0.12], [0.75, 0.55, 1.36, 1.24, -0.14], [0.9, 0.12, 1.6, 1.56, -0.14], [1, 0.02, 1.76, 1.8, -0.14],
];
const TEARS = [[-0.56, 0.3], [0.06, 0.36], [0.62, 0.24]] as const;
const capeFold = folds(13, 8);
/** A point of the cape's outer side in her body space: `u` from her right edge (−1) around her back to her left (1), `w` down the cloth. */
function capeOn(u: number, w: number, lift = 0): Vec3 {
  const [, y, a, b, z] = table(CAPE_ROWS, w);
  const turn = u * (1.62 + 0.22 * w);
  // The cloth is drawn smooth where her charge is sewn.
  const calm = 1 - (1 - smooth(0.26, 0.42, Math.abs(u))) * (1 - smooth(0.55, 0.8, w));
  const f = calm * capeFold(u * 0.5 + 0.5) * (0.012 + 0.085 * smooth(0.05, 0.8, w)) + lift / a;
  return [Math.sin(turn) * a * (1 + f) + 0.16 * w * w, y + Math.max(0, f) * 0.1 * w, z - Math.cos(turn) * b * (1 + f)];
}
/** The same with `v` from the shoulders (0) to the hem (1), wherever it ends: three strips are torn out, the rest is worn. */
function capeAt(u: number, v: number, lift = 0): Vec3 {
  let long = 1 - 0.05 * noise3(u * 9 + 20, 1, 1, 6);
  for (const [at, deep] of TEARS) long -= deep * Math.max(0, 1 - Math.abs(u - at) / 0.1);
  return capeOn(u, v * long, lift);
}
/** From her body space into the cape's own, undoing the angle it hangs at. */
const unhang = (g: THREE.BufferGeometry): THREE.BufferGeometry => put(g.translate(-CAPE[0], -CAPE[1], -CAPE[2]), [0, 0, 0], [-CAPE_REST, 0, 0]);

/** Heavy cloth as light and dark around the material's color. */
const weave = (low: number, high: number, seed: number): Paint => (p, _n, c) => {
  const k = noise3(p.x * 1.6 + 7, p.y * 1.1 + 7, p.z * 1.6 + 7, seed), t = noise3(p.x * 9 + 3, p.y * 2.4 + 3, p.z * 9 + 3, seed + 1);
  c.setScalar(low + (high - low) * (k * 0.7 + t * 0.3));
};

function capePieces(gold: Paint): { cape: THREE.BufferGeometry; trim: THREE.BufferGeometry } {
  const cols = 33, rows = 8;
  const v = (i: number) => Math.pow(i / rows, 0.9);
  const cape = finish(sheet(rows, cols, (i, j) => capeAt((j / cols) * 2 - 1, v(i)), [0, 1.2, 0.1], 0.045, (i, j, out) => {
    const f = capeFold(j / cols), hem = smooth(0.72, 1, v(i));
    // Soaked black at the hem outside; the lining keeps its color.
    return out ? (0.62 + 0.55 * f) * (1 - 0.62 * hem) : (1.35 - 0.6 * f) * (1 - 0.35 * hem) * (0.75 + 0.35 * v(i));
  }), weave(0.3, 0.52, 3), 46);

  const trim: THREE.BufferGeometry[] = [];
  // Tarnished braid along both front edges.
  for (const u of [-1, 1]) trim.push(finish(strand(Array.from({ length: 9 }, (_, i) => capeAt(u, 0.04 + (i / 8) * 0.95, 0.005)), [0.03, 0.032, 0.036, 0.034, 0.012], { sides: 4, rings: 9, cut: true }), gold, 40));
  // Her charge, sewn on the back in gold: a gate of five pales that ends in points, the longest in the middle.
  const sewn = (path: Array<[number, number]>, w: readonly number[]) => trim.push(finish(strand(path.map(([a, b]) => capeOn(a, b, 0.03)), w, { sides: 4, rings: path.length, flat: 0.5, up: [0, 0, -1] }), gold, 40));
  for (let k = -2; k <= 2; k++) {
    const end = 0.6 - Math.abs(k) * 0.05;
    sewn([[k * 0.1, 0.2], [k * 0.092, 0.34], [k * 0.086, end - 0.07], [k * 0.085, end]], [0.036, 0.034, 0.034, 0.07, 0.004]);
  }
  for (const at of [0.25, 0.38]) sewn([[-0.25, at], [-0.08, at], [0.08, at], [0.25, at]], [0.01, 0.034, 0.034, 0.01]);
  return { cape: unhang(cape), trim: unhang(join(trim)) };
}

// ---------------------------------------------------------------- the collar

const FAN: { at: Vec3; back: number; reach: number } = { at: [0, 2.5, -0.16], back: 0.42, reach: 1.55 };
/** A point of the collar, `phi` radians from straight up and `r` meters out; it curls forward around the shoulders. */
function fanAt(phi: number, r: number, push = 0): Vec3 {
  const c = Math.cos(phi) * r, z = 0.42 * Math.sin(phi) ** 2 * r + push + 0.1 * r * r;
  return [FAN.at[0] + Math.sin(phi) * r, FAN.at[1] + c * Math.cos(FAN.back) + z * Math.sin(FAN.back) * 0.4, FAN.at[2] - c * Math.sin(FAN.back) + z];
}
const PALES = 9;
const paleReach = (phi: number): number => 0.56 + 0.58 * Math.cos(phi * 0.52) ** 3;

function collarPieces(iron: Paint, gold: Paint): { cloth: THREE.BufferGeometry; pales: THREE.BufferGeometry[] } {
  const cols = (PALES - 1) * 2, rows = 2;
  const phi = (j: number) => ((j / cols) * 2 - 1) * FAN.reach;
  const cloth = finish(sheet(rows, cols, (i, j) => {
    const a = phi(j), pale = j % 2 === 0;
    const r = 0.17 + (paleReach(a) * (pale ? 0.8 : 0.64) - 0.17) * (i / rows);
    return fanAt(a, r, pale ? 0 : -0.085 * (0.4 + r));
  }, [0, 2.7, 1.5], 0.03, (i, j, out) => (out ? 0.7 : (j % 2 ? 0.5 : 1.25) * (0.42 + 0.45 * i))), weave(0.36, 0.56, 11), 40);
  const pales: THREE.BufferGeometry[] = [];
  for (let k = 0; k < PALES; k++) {
    const a = phi(k * 2), r = paleReach(a);
    const long = k % 2 ? 0.9 : 1;
    pales.push(finish(strand([fanAt(a, 0.16, 0.015), fanAt(a, r * 0.5, 0.03), fanAt(a, r * 0.84 * long, 0.03)], [0.02, 0.026, 0.02], { sides: 4, rings: 2, cut: true }), iron, 30));
    // A spear head on every pale, gilded.
    pales.push(finish(leaf(fanAt(a, r * 0.76 * long, 0.03), fanAt(a, r * 1.08 * long, 0.03), 0.115, [0, 0.5, 1], 0, 0.3), gold, 25));
  }
  return { cloth, pales };
}

// ---------------------------------------------------------------- the face

const HEAD: { at: Vec3; tilt: number } = { at: [0, 2.97, 0.1], tilt: -0.34 };
const FACE = [[0, 0.145], [0.14, 0.172], [0.32, 0.18], [0.5, 0.172], [0.66, 0.146], [0.8, 0.105], [0.92, 0.062], [1, 0.03]];
/** The face's surface in the head's own space: `u` across (−1…1), `v` from the hairline (0) to under the chin (1). */
function faceAt(u: number, v: number, lift = 0): Vec3 {
  const s = Math.abs(u);
  const wide = table(FACE, v)[1];
  const round = Math.sqrt(Math.max(0, 1 - (u * 0.94) ** 2));
  const nose = Math.max(0, 1 - s / 0.2) * smooth(0.28, 0.57, v) * (1 - smooth(0.585, 0.64, v));
  const z = 0.165 * round * (0.8 + 0.2 * Math.sin(Math.min(1, v * 1.5) * Math.PI * 0.5))
    + nose * 0.066 + 0.016 * dip(s - 0.4, v - 0.3, 0.42, 0.075) - 0.04 * dip(s - 0.42, v - 0.41, 0.32, 0.09)
    + 0.02 * dip(s - 0.66, v - 0.52, 0.3, 0.09) - 0.026 * dip(s - 0.62, v - 0.71, 0.34, 0.14)
    + 0.017 * dip(u, v - 0.745, 0.34, 0.035) + 0.015 * dip(u, v - 0.79, 0.3, 0.035) + 0.02 * dip(u, v - 0.91, 0.55, 0.075) - 0.02 * smooth(0.95, 1, v);
  return [u * wide, 0.22 - v * 0.47, z + lift];
}

function headPieces(gold: Paint, iron: Paint): { flesh: THREE.BufferGeometry[]; lit: THREE.BufferGeometry[] } {
  const skin = new THREE.Color(0xead9d2), shade = new THREE.Color(0x9a7a80), ink = new THREE.Color(0x1a0a12), lip = new THREE.Color(0x5e0c1c);
  const out: THREE.BufferGeometry[] = [];
  const cols = 14, rows = 20, stain = new THREE.Color(0x7a0f1e);
  const loops = Array.from({ length: rows + 1 }, (_, i) => {
    const front = Array.from({ length: cols + 1 }, (_c, j) => faceAt((j / cols) * 2 - 1, i / rows));
    const [l, r] = [front[0], front[cols]];
    return [...front, [r[0] * 0.7, r[1], -0.06] as Vec3, [l[0] * 0.7, l[1], -0.06] as Vec3];
  });
  const c = new THREE.Color();
  out.push(finish(loft(loops, (i, j) => {
    if (j > cols) return shade;
    const u = (j / cols) * 2 - 1, v = i / rows, s = Math.abs(u);
    c.copy(skin).lerp(shade, 0.85 * dip(s - 0.66, v - 0.72, 0.34, 0.17) + 0.6 * smooth(0.86, 1, v) + 0.5 * smooth(0.8, 1, s));
    // Dark painted sockets drawn out toward the temples.
    c.lerp(ink, Math.min(1, 1.5 * dip(s - 0.45 - (0.4 - v) * 1.2, v - 0.405, 0.33, 0.07)));
    c.lerp(shade, 0.5 * dip(s - 0.17, v - 0.5, 0.1, 0.12));
    // Dark closed lips, and one line of the first blood from eye to jaw.
    c.lerp(lip, Math.min(1, 1.6 * dip(u, v - 0.765, 0.4, 0.045)));
    if (j === 4 && v > 0.46 && v < 0.93) c.lerp(stain, 0.85);
    return c.clone();
  }), 0xffffff, 60));
  const on = (u: number, v: number, lift: number) => faceAt(u, v, lift);
  for (const s of [-1, 1]) {
    // Thin brows pulled down to the nose.
    out.push(finish(strand([on(0.13 * s, 0.335, 0.006), on(0.42 * s, 0.27, 0.008), on(0.78 * s, 0.25, 0.004)], [0.012, 0.012, 0.003], { sides: 3, rings: 4 }), 0x1a0a12));
  }
  // Black hair drawn back hard from the brow, in ropes, into the collar. One lock went white with the first blood.
  const hair = surface({ base: 0x2c2028, mottle: 0x0c080c, mottleSize: 9 });
  const cap = (z: number, y: number, a: number, b: number): Vec3[] => Array.from({ length: 13 }, (_, j) => {
    const t = (j / 12) * Math.PI * 1.36 - Math.PI * 0.18, k = 1 + (j % 2) * 0.09;
    return [Math.cos(t) * a * k, y + Math.sin(t) * b * k, z] as Vec3;
  });
  out.push(finish(loft([cap(0.125, 0.05, 0.165, 0.175), cap(0.07, 0.05, 0.2, 0.235), cap(-0.05, 0.05, 0.215, 0.265), cap(-0.17, 0.02, 0.18, 0.23), cap(-0.26, -0.04, 0.08, 0.12)], (_, j) => (j % 2 ? 1.9 : 0.55)), hair, 34));
  for (const s of [-1, 1]) out.push(finish(strand([[0.17 * s, 0.12, 0.09], [0.205 * s, -0.04, 0.05], [0.19 * s, -0.22, -0.02], [0.13 * s, -0.36, -0.08]], [0.03, 0.036, 0.03, 0.01], { sides: 4, rings: 5, flute: 0.2 }), s < 0 ? 0xc9bfc4 : hair, 40));
  // The crown: a band of iron and five short pales, the tallest over the brow.
  const ring = (k: number): Vec3 => { const a = k * 1.25; return [Math.sin(a) * 0.205, 0.235 - 0.05 * (1 - Math.cos(a)), 0.02 + Math.cos(a) * 0.135]; };
  out.push(finish(strand([ring(-1.1), ring(-0.55), ring(0), ring(0.55), ring(1.1)], [0.02, 0.03, 0.036, 0.03, 0.02], { sides: 4, rings: 8, cut: true }), gold, 40));
  for (const [k, h] of [[0, 0.3], [0.45, 0.22], [0.9, 0.16]]) for (const s of k ? [-1, 1] : [1]) {
    const p = ring(k * s);
    out.push(finish(leaf([p[0], p[1] - 0.01, p[2]], [p[0] * 1.35, p[1] + h, p[2] + 0.01], 0.062, [0, 0.2, 1], 0, 0.4), k ? iron : gold, 25));
  }
  const lit: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) lit.push(finish(leaf(on(0.18 * s, 0.405, 0.018), on(0.72 * s, 0.325, 0.016), 0.046, [0, 0.3, 1], 0, 0.3), 0xffffff));
  const place = (g: THREE.BufferGeometry) => put(g, HEAD.at, [HEAD.tilt, 0, 0]);
  return { flesh: out.map(place), lit: lit.map(place) };
}

// ---------------------------------------------------------------- the body

function hemoraPieces(color: number, accent: number): Pieces {
  const crimson = tone(color, 1.5, 0x5e0f20, 0.35), night = tone(color, 0.35, 0x120a10, 0.5);
  const lamp = new THREE.Color(accent);
  const iron = surface({ base: 0x4b4954, mottle: 0x24232b, mottleSize: 3, edge: 1.5, seed: 2 });
  const gold = surface({ base: 0xb48a48, mottle: 0x57401f, mottleSize: 5, edge: 0.4, seed: 5 });
  const steel: Paint = (p, n, c) => { c.setRGB(0.95, 0.9, 0.92).multiplyScalar(0.85 + 0.45 * Math.max(0, n.y) + 0.15 * noise3(p.z * 6, p.x * 6, 1, 3)); };
  /** Anything near the gem catches its light. */
  const lit = (how: Paint, k = 0.75): Paint => (p, n, c) => {
    how(p, n, c);
    const d = Math.hypot(p.x - GEM[0], p.y - GEM[1], p.z - GEM[2] - 0.1);
    if (d < 0.42) c.lerp(lamp, k * (1 - d / 0.42) ** 1.4);
  };
  const parts: THREE.BufferGeometry[] = [];

  // Under-gown: deep crimson pleats that pour to the floor.
  const pleat = folds(12, 5);
  const gown = (rows: readonly number[][], fold: (a: number) => number, from: number, to: number, cols: number, how: Paint, hang: (j: number) => number, thick: number, dark: number) =>
    finish(sheet(rows.length - 1, cols, (i, j) => {
      const a = from + (to - from) * (j / cols);
      const [y, w, d, f] = rows[i];
      const k = 1 + fold(a / TAU) * f;
      return [Math.sin(a) * w * k, y - (i === rows.length - 1 ? hang(j) : 0), Math.cos(a) * d * k + (rows[0][0] - y) * -0.02] as Vec3;
    }, [0, 0.9, 0], thick, (i, j, out) => (out ? 1 + fold((from + (to - from) * (j / cols)) / TAU) * (0.25 + rows[i][3] * 4) : dark)), how, 44);
  parts.push(gown([[1.74, 0.21, 0.17, 0.02], [1.45, 0.33, 0.28, 0.07], [1.0, 0.5, 0.46, 0.11], [0.5, 0.72, 0.68, 0.13], [0.12, 0.95, 0.9, 0.12], [0.0, 1.04, 0.98, 0.1]], pleat, 0, TAU, 36,
    surface({ base: crimson, mottle: tone(crimson, 0.5), mottleSize: 1.8, foot: night, footHeight: 0.5, seed: 4 }), () => 0, 0, 0.4));
  // Over-gown: black cloth, open in front, its hem cut into points like a row of pales.
  const over = folds(11, 9);
  parts.push(gown([[1.76, 0.225, 0.19, 0.02], [1.42, 0.4, 0.35, 0.05], [0.95, 0.62, 0.58, 0.08], [0.55, 0.82, 0.78, 0.1], [0.34, 0.93, 0.89, 0.1]], over, 0.5, TAU - 0.5, 30,
    surface({ base: tone(color, 0.6, 0x1c1620, 0.5), mottle: 0x0e0a10, mottleSize: 2.4, seed: 7 }), (j) => (j % 2 ? 0 : 0.2), 0, 0.5));
  for (const s of [-1, 1]) {
    // Gilded edge of the opening.
    const edge = [[1.72, 0.23, 0.2], [1.42, 0.41, 0.36], [0.95, 0.63, 0.59], [0.55, 0.84, 0.8], [0.18, 0.99, 0.95]].map(([y, w, d]) => [Math.sin(0.5) * w * 1.02 * s, y, Math.cos(0.5) * d * 1.02] as Vec3);
    parts.push(finish(strand(edge, [0.018, 0.024, 0.026, 0.02, 0.006], { sides: 4, rings: 8 }), gold, 40));
  }
  // The stole that runs from belt to floor, as if the gem had spilled.
  parts.push(finish(sheet(6, 4, (i, j) => {
    const v = i / 6, u = (j / 4) * 2 - 1;
    const y = 1.7 - v * 1.48 - (i === 6 ? 0.16 * (1 - Math.abs(u)) : 0);
    return [u * (0.085 + 0.09 * v), y, 0.215 + v * 0.71 + 0.055 * Math.sin(v * 3.1) - u * u * 0.03] as Vec3;
  }, [0, 1, 0], 0, (i, j, out) => (out ? (j === 0 || j === 4 ? 1.7 : 1 + 0.12 * (i % 2)) : 0.4)), (p, _n, c) => {
    c.set(0x8a1a2c).lerp(new THREE.Color(0x4a0c18), Math.min(1, Math.max(0, (1.75 - p.y) / 1.5))).multiplyScalar(0.8 + 0.4 * noise3(p.x * 9 + 3, p.y * 4, 2, 4));
    if (Math.abs(p.x) > 0.07 + 0.07 * (1.7 - p.y) / 1.48) c.set(0x9a743c);
  }, 40));

  // Cuirass: wasp-waisted iron, hollow around the gem.
  const waist = [[1.64, 0.27, 0.225], [1.72, 0.225, 0.185], [1.84, 0.195, 0.16], [2.0, 0.225, 0.185], [2.16, 0.275, 0.225], [2.32, 0.315, 0.24], [2.44, 0.325, 0.215], [2.54, 0.25, 0.16], [2.62, 0.1, 0.1]];
  parts.push(finish(loft(waist.map(([y, a, b]) => Array.from({ length: 18 }, (_, j) => {
    const t = (j / 18) * TAU, k = 1 - 0.05 * (j % 2);
    return [Math.sin(t) * a * k, y + 0.03 * Math.cos(t) * (y > 2.3 ? -1 : 1), Math.cos(t) * b * k] as Vec3;
  })), (i, j) => {
    const front = Math.min(j, 18 - j);
    return front < 3 && i > 2 && i < 7 ? 0.18 : j % 2 ? 0.6 : 1.25;
  }), lit(iron, 0.9), 36));
  for (const s of [-1, 1]) {
    // The two leaves of the breastplate, swung open like a gate, with their gilded edge toward the gem.
    const leafOf = (k: number, t: number) => put(plate(0.56, [0.05, 0.1, 0.112, 0.116, 0.1, 0.012].map((w) => w * k), t, { bow: 0.025, cols: 2 }), [0.225 * s, 1.97, 0.2], [0.04, 0.72 * s, -0.12 * s]);
    parts.push(finish(leafOf(1.18, 0.02), gold, 30), finish(put(leafOf(1, 0.045), [0.012 * s, 0, 0.016]), iron, 30));
    // Claws that hold the gem.
    for (const [y, dy] of [[2.42, -0.1], [2.06, 0.1]]) parts.push(finish(strand([[0.13 * s, y, 0.2], [0.145 * s, y + dy * 0.3, 0.33], [0.1 * s, y + dy * 0.8, 0.385]], [0.02, 0.018, 0.004], { sides: 4, rings: 4 }), gold, 40));
  }
  // The belt, and the iron pales that hang from it.
  parts.push(finish(turned([[0.2, 1.69], [0.255, 1.71], [0.262, 1.76], [0.2, 1.79]], 14), gold, 30).scale(1, 1, 0.86));
  for (const [deg, len] of [[42, 0.62], [78, 0.78], [116, 0.7], [160, 0.6]]) for (const s of [-1, 1]) {
    const a = THREE.MathUtils.degToRad(deg) * s;
    const g = plate(len, [0.004, 0.095, 0.095, 0.075], 0.035, { bow: 0.03, cols: 2 });
    parts.push(finish(put(put(g, [0, -len, 0]), [Math.sin(a) * 0.25, 1.72, Math.cos(a) * 0.215], [-0.5, a, 0]), iron, 28));
  }
  // The castellan's keys.
  const keyring: Vec3[] = Array.from({ length: 7 }, (_, i) => { const a = (i / 6) * TAU; return [-0.33 + Math.sin(a) * 0.075, 1.5 + Math.cos(a) * 0.085, 0.36 + Math.cos(a) * -0.03]; });
  parts.push(finish(strand(keyring, [0.014, 0.014], { sides: 4, rings: 8, cut: true }), gold, 40));
  for (const [x, l] of [[-0.05, 0.3], [0.02, 0.36], [0.08, 0.27]]) {
    const top: Vec3 = [-0.34 + x, 1.42, 0.42], end: Vec3 = [-0.35 + x * 1.8, 1.42 - l, 0.42 + l * 0.42];
    parts.push(finish(strand([top, end], [0.016, 0.014], { sides: 4, rings: 1, cut: true }), gold, 40));
    parts.push(finish(leaf([end[0], end[1] + 0.05, end[2]], [end[0] + 0.09, end[1] + 0.03, end[2]], 0.08, [0, 0, 1], 0, 0.3), gold, 30));
  }
  // Neck.
  parts.push(finish(strand([[0, 2.5, -0.02], [0, 2.66, 0.0], [0, 2.86, 0.03]], [0.12, 0.075, 0.08], { sides: 8, rings: 3, cut: true }), fade(0x8c6a70, 0xc4aca8, (p) => (p.y - 2.55) / 0.3), 60));

  const collar = collarPieces(iron, gold);
  const head = headPieces(gold, iron);
  parts.push(...collar.pales, ...head.flesh);
  const cape = capePieces(gold);

  // The gem: cut like a drop, all facets.
  const cut = [[-0.2, 0.004], [-0.1, 0.1], [0.02, 0.135], [0.1, 0.1], [0.17, 0.004]];
  const core = finish(loft(cut.map(([y, r], i) => (r < 0.01 ? [[0, y, 0.01]] : Array.from({ length: 8 }, (_, j) => { const a = ((j + (i % 2) * 0.5) / 8) * TAU; return [Math.sin(a) * r, y, Math.cos(a) * r * 0.8] as Vec3; })))), (_p, n, c) => {
    // Each facet burns at its own strength, so the gem reads as cut stone and not as a lamp.
    c.setScalar(0.16 + 0.5 * noise3(n.x * 4 + 9, n.y * 4 + 9, n.z * 4 + 9, 2) ** 1.5);
  }, 1);

  const out: Pieces = { flesh: join(parts), collar: collar.cloth, lit: join(head.lit), core, cape: cape.cape, trim: cape.trim };

  for (const s of [-1, 1]) {
    const right = s > 0;
    const elbow: Vec3 = [(right ? 0.17 : 0.24) * s, -0.44, -0.1];
    const hand: Vec3 = right ? [0.13, -0.6, 0.36] : [-0.33, -0.68, 0.32];
    const mix = (k: number): Vec3 => { const v = new THREE.Vector3(...elbow).lerp(new THREE.Vector3(...hand), k); return [v.x, v.y, v.z]; };
    const arm: THREE.BufferGeometry[] = [];
    const sleeve = surface({ base: crimson, mottle: tone(crimson, 0.45), mottleSize: 5, seed: 12 });
    arm.push(finish(strand([[-0.06 * s, 0.06, 0], [0.07 * s, -0.08, -0.02], elbow, mix(0.45)], [0.12, 0.13, 0.095, 0.08], { sides: 8, rings: 7, flute: 0.14, cut: true }), sleeve, 40));
    // A long torn over-sleeve falls from the elbow.
    arm.push(finish(sheet(3, 4, (i, j) => {
      const v = i / 3, u = (j / 4) * 2 - 1;
      const p = [elbow[0] + 0.02 * s, elbow[1] + 0.06, elbow[2] + 0.02];
      return [p[0] + s * (0.075 + 0.05 * Math.sin(v * 3) - 0.05 * u * u), p[1] - v * (right ? 0.7 : 0.95) - (i === 3 ? (j % 2 ? 0.16 : 0) : 0) + 0.06 * u * (1 - v), p[2] + u * (0.09 + 0.07 * v) - 0.12 * v + 0.05] as Vec3;
    }, [elbow[0] - s, elbow[1] - 0.4, elbow[2]], 0.025, (i, j, o) => (o ? (j % 2 ? 1.25 : 0.65) * (1 - i * 0.12) : 0.4)), sleeve, 40));
    // Shoulder: two broad lames that end in a point, like the pales, over a gilded rim.
    for (const [w, len, drop, turn, how] of [[1.1, 0.5, -0.03, -0.62, gold], [1, 0.48, 0.0, -0.58, iron], [0.82, 0.36, 0.055, -0.22, iron]] as const) {
      const g = plate(len, [0.12, 0.165, 0.15, 0.09, 0.005].map((k) => k * w), 0.035, { bow: 0.09, curl: 0.07, cols: 3 });
      arm.push(finish(stand(g, [-0.12 * s, 0.1 + drop, -0.01], [s, turn, 0], [-turn * s, 1, 0.1]), how, 30));
    }
    // Gauntlet with a flared, gilded cuff.
    arm.push(finish(strand([mix(0.3), mix(0.42), hand], [0.125, 0.085, 0.052], { sides: 8, rings: 3, flute: 0.12, cut: true }), iron, 34));
    arm.push(finish(strand([mix(0.27), mix(0.33)], [0.13, 0.122], { sides: 8, rings: 1, cut: true }), gold, 34));
    if (right) {
      // The fist, then the rapier: swept guard, long bright blade, a dark fuller for the blood.
      const tip: Vec3 = [0.02, -0.4, 2.02];
      const dir = new THREE.Vector3(...tip).sub(new THREE.Vector3(...hand)).normalize();
      const on = (d: number, x = 0, y = 0): Vec3 => [hand[0] + dir.x * d + x, hand[1] + dir.y * d + y, hand[2] + dir.z * d];
      arm.push(finish(strand([on(-0.03), on(0.05), on(0.11)], [0.05, 0.068, 0.05], { sides: 6, rings: 2, cut: true }), iron, 34));
      for (let k = 0; k < 4; k++) arm.push(finish(strand([on(0.09, 0.05, 0.045 - k * 0.03), on(0.14, 0.0, 0.055 - k * 0.034), on(0.07, -0.052, 0.04 - k * 0.03)], [0.017, 0.019, 0.01], { sides: 4, rings: 3 }), iron, 40));
      arm.push(finish(strand([on(-0.2), on(-0.15), on(-0.05)], [0.02, 0.045, 0.022], { sides: 6, rings: 3, cut: true }), gold, 34));
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * TAU + 0.5;
        arm.push(finish(strand([on(-0.12, Math.cos(a) * 0.03, Math.sin(a) * 0.03), on(0.05, Math.cos(a) * 0.13, Math.sin(a) * 0.13), on(0.2, Math.cos(a + 1.1) * 0.11, Math.sin(a + 1.1) * 0.11), on(0.24)], [0.012, 0.016, 0.016, 0.014], { sides: 4, rings: 5, cut: true }), gold, 40));
      }
      arm.push(finish(strand([on(0.2, -0.17, 0.02), on(0.21), on(0.2, 0.17, -0.02)], [0.008, 0.022, 0.008], { sides: 4, rings: 4, cut: true }), gold, 40));
      arm.push(finish(strand([on(0.18), on(0.5), on(1.2), tip], [0.052, 0.046, 0.036, 0.004], { sides: 4, rings: 4, flat: 0.45, up: [0, 1, 0] }), steel, 20));
    } else {
      // The open hand: long iron fingers, spread as if holding leashes.
      for (const [spread, len, drop] of [[-0.75, 0.24, 0.02], [-0.3, 0.3, 0.05], [0.12, 0.31, 0.04], [0.52, 0.27, 0]]) {
        const d = new THREE.Vector3(Math.sin(spread) - 0.25, 0, Math.cos(spread)).normalize();
        const k = (l: number, y: number): Vec3 => [hand[0] + d.x * l, hand[1] + y, hand[2] + d.z * l];
        arm.push(finish(strand([k(-0.02, 0.0), k(len * 0.45, 0.045 + drop), k(len * 0.8, -0.005 + drop), k(len, -0.09 + drop)], [0.034, 0.03, 0.022, 0.004], { sides: 4, rings: 5, knots: 0.1 }), fade(0x34323a, 0x8c8890, near(hand, 0.34)), 40));
      }
      arm.push(finish(strand([[hand[0] + 0.02, hand[1], hand[2] - 0.02], [hand[0] + 0.13, hand[1] - 0.02, hand[2] + 0.07], [hand[0] + 0.15, hand[1] - 0.06, hand[2] + 0.17]], [0.034, 0.026, 0.004], { sides: 4, rings: 4 }), fade(0x34323a, 0x8c8890, near(hand, 0.3)), 40));
    }
    out[right ? 'armR' : 'armL'] = join(arm);
  }
  return out;
}

/** Lady Hemora. Parts: core (the gem, a glow of its own), cape (cloth that frosts, with its braid), armL, armR (the rapier). */
export function hemora(color: number, accent: number): ModelRig {
  const g = sculpted(`hemora ${color} ${accent}`, () => hemoraPieces(color, accent));
  const r = rig(3.6);
  const flesh = hide();
  // Ice coagulates the cape and the collar: the view tints this material toward frost with the charges (entities.ts).
  const cloth = hide();
  cloth.color.set(CLOTH);
  cloth.userData.frost = true;
  cloth.userData.baseColor = cloth.color.clone();
  const glow = glowMat(accent, 2.4);
  const gem = glowMat(accent, 2.5);
  gem.vertexColors = true;
  track(r, flesh, cloth, glow, gem);
  r.glow.push(glow, gem);
  const core = mesh(g.core, gem, ...GEM);
  r.body.add(mesh(g.flesh, flesh), mesh(g.collar, cloth), mesh(g.lit, glow), core);
  r.parts.core = core;
  hinge(r, 'cape', CAPE, g.cape, cloth);
  r.parts.cape.add(mesh(g.trim, flesh));
  r.parts.cape.rotation.x = CAPE_REST;
  for (const [side, s] of [['L', -1], ['R', 1]] as const) hinge(r, `arm${side}`, [SHOULDER[0] * s, SHOULDER[1], SHOULDER[2]], g[`arm${side}`], flesh);
  return r;
}
