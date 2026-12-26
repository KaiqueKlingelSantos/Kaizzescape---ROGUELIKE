import * as THREE from 'three';
import { glowMat, mesh, rig, track, type ModelRig } from '../models';
import { finish, hide, hinge, leaf, loft, stand, strand, tone } from './anatomy';
import { block, Hand, join, noise3, plate, put, sculpted, surface, type Paint, type Pieces, type Vec3 } from '../sculpt';

/**
 * The Archivist of a Thousand Hands (docs/visual-overhaul/CREATURE_REDESIGN.md §4): the librarian who rewrote himself as
 * the library. A hunched hill of robe with the shelves he emptied bound to its back, a hood that holds only lines of
 * script, a broken brass wheel of paper hands behind him and the open grimoire before him. Nothing in him has joints:
 * hands, hood and book keep their places with a gap around them. He faces +z with the robe on the floor at y = 0.
 */

const TAU = Math.PI * 2;
const HALO: Vec3 = [0, 2.6, -0.65];
const BOOK: Vec3 = [0, 2.0, 0.95];
const SHOULDER: Vec3 = [0.7, 2.45, 0.2];
const CORE: Vec3 = [0, 2.3, 0.62];
/** The open pages lean toward whoever stands before him, so they still show when a read tips the book up (entities.ts). */
const BOOK_TILT = 0.2;

const PARCHMENT = 0xd8c9a2, BRASS = 0xb98d45, WALNUT = 0x4a3022;

const smooth = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
/** Rows of numbers read at `t` (their first number, rising), eased between rows. */
function table(rows: readonly number[][], t: number): number[] {
  let i = 0;
  while (i < rows.length - 2 && t > rows[i + 1][0]) i++;
  const [a, b] = [rows[i], rows[i + 1]];
  const k = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));
  return a.map((v, j) => v + (b[j] - v) * k);
}

/** An open grid of points. Its face looks along (down a row) × (along a row); `back` adds the other face. */
function grid(rows: number, cols: number, at: (i: number, j: number) => Vec3, shade: (i: number, j: number, front: boolean) => number = () => 1, back = false): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], shades: number[] = [];
  const n = cols + 1;
  for (const front of back ? [true, false] : [true]) {
    const base = pos.length / 3;
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) { pos.push(...at(i, j)); shades.push(shade(i, j, front)); }
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const a = base + i * n + j, b = a + 1, c = a + n, d = c + 1;
      if (front) idx.push(a, c, d, a, d, b); else idx.push(a, d, c, a, b, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.userData.shade = shades;
  return g;
}

/** Folds of uneven width around a body: height −1…1 at `a` turns. */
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
    return (Math.pow(Math.sin(t * Math.PI), 0.55) * 1.55 - 0.75) * tall[i];
  };
}

const paper = (seed: number, base = PARCHMENT): Paint => surface({ base, mottle: tone(base, 0.62, 0x8a6a48, 0.3), mottleSize: 5, seed });
const brass = surface({ base: BRASS, mottle: 0x5a431f, mottleSize: 5, edge: 0.5, seed: 5 });
const walnut = surface({ base: WALNUT, mottle: 0x22140f, mottleSize: 4, edge: 0.7, seed: 6 });

// ---------------------------------------------------------------- paper hands

/** How far each finger is bent (0 straight, 1 closed), index to little finger, then the thumb; `spread` opens them. */
interface Gesture { bend: readonly [number, number, number, number, number]; spread: number }
const GESTURES = {
  open: { bend: [0.05, 0, 0.06, 0.12, 0.1], spread: 1.25 },
  point: { bend: [0, 0.95, 1, 1, 0.75], spread: 0.35 },
  bless: { bend: [0.02, 0.04, 0.95, 1, 0.7], spread: 0.4 },
  pinch: { bend: [0.62, 0.55, 0.3, 0.12, 0.62], spread: 0.7 },
  claw: { bend: [0.42, 0.38, 0.42, 0.5, 0.4], spread: 1.3 },
  grip: { bend: [0.8, 0.84, 0.86, 0.9, 0.8], spread: 0.2 },
  reach: { bend: [0.12, 0.2, 0.3, 0.42, 0.05], spread: 0.8 },
} satisfies Record<string, Gesture>;
type GestureName = keyof typeof GESTURES;

/**
 * A hand folded out of pages: wrist at the origin, fingers along +y, palm toward +z, about 0.52 long. It is not
 * attached to anything; the torn cuff below the wrist is all the arm it has.
 */
export function paperHand(name: GestureName, seed: number, left = false): THREE.BufferGeometry[] {
  const { bend, spread } = GESTURES[name];
  const m = left ? -1 : 1;
  const out: THREE.BufferGeometry[] = [];
  const skin = paper(seed, 0xe6d8b4);
  // The palm: narrow wrist, broad knuckles, a hollow in the middle.
  const palm = [[0, 0.045, 0.034, 0], [0.09, 0.078, 0.04, 0.004], [0.185, 0.108, 0.034, 0], [0.235, 0.1, 0.022, 0]].map(([y, w, d, z]) =>
    ([[-1, 0], [-0.55, 1], [0.55, 1], [1, 0], [0.55, -1], [-0.55, -1]] as const).map(([x, k]) => [x * w * m, y - 0.018 * Math.abs(x) * (y > 0.2 ? 1 : 0), z + k * d - (k > 0 ? 0.012 : 0)] as Vec3));
  out.push(finish(loft([...palm, [[0, 0.25, 0]]], (i, j) => (j === 1 || j === 2 ? 0.8 : 1.05) * (0.82 + i * 0.07)), skin, 24));
  const finger = (root: Vec3, lean: number, len: number, b: number, w: number) => {
    const path: Vec3[] = [root];
    let turn = b * 0.5;
    for (const k of [0.42, 0.32, 0.26]) {
      const p = path[path.length - 1], c = Math.cos(turn);
      path.push([p[0] + Math.sin(lean) * c * len * k, p[1] + Math.cos(lean) * c * len * k, p[2] + Math.sin(turn) * len * k]);
      turn += b * 1.35;
    }
    out.push(finish(strand(path, [w, w * 1.08, w * 0.98, 0.005], { sides: 4, rings: 3, up: [0, 0, 1], flat: 0.8 }), skin, 20));
  };
  [[-0.082, 0.21, 0.25], [-0.029, 0.226, 0.285], [0.027, 0.222, 0.265], [0.08, 0.198, 0.205]].forEach(([x, y, len], i) =>
    finger([x * m, y, 0], (i - 1.5) * 0.24 * spread * m, len, bend[i], 0.029 - (i === 3 ? 0.004 : 0)));
  finger([-0.06 * m, 0.075, 0.01], (-0.75 - 0.25 * spread) * m, 0.215, bend[4] * 0.7, 0.032);
  // The cuff: one page rolled around nothing, torn at its lower edge.
  const hand = new Hand(seed + 40);
  const torn = Array.from({ length: 7 }, () => hand.range(0, 0.09));
  out.push(finish(loft([[0.075, 0.05], [0.02, 0.062], [-0.075, 0.105]].map(([y, r], i) => Array.from({ length: 7 }, (_, j) => {
    const a = (j / 7) * TAU;
    return [Math.sin(a) * r, y - (i === 2 ? torn[j] : 0), Math.cos(a) * r * 0.75] as Vec3;
  })), (i, j) => (i === 2 ? 0.62 : j % 2 ? 0.9 : 1.1)), paper(seed + 3, 0xb9a57c), 24));
  return out;
}

/** A quill through a pinching hand: a pale vane with a dark shaft and a brass nib. */
function quill(at: Vec3, along: Vec3, len: number): THREE.BufferGeometry[] {
  const d = new THREE.Vector3(...along).normalize().toArray() as Vec3;
  return [
    finish(strand([add(at, d, -0.16), add(at, d, len * 0.5)], [0.012, 0.012], { sides: 4, rings: 1 }), 0x2a2434),
    finish(leaf(add(at, d, 0.06), add(add(at, d, len), [0.05, 0, -0.03]), 0.19, [0.2, 0, 1], 0.09, 0.08), surface({ base: 0xc4cfe6, mottle: 0x7684b4, mottleSize: 9, seed: 8 }), 20),
    finish(leaf(add(at, d, -0.12), add(at, d, -0.25), 0.04, [0, 0, 1], 0, 0.4), brass),
  ];
}
const page = (w: number, h: number, seed: number): THREE.BufferGeometry[] => [
  finish(plate(h, [w * 0.48, w * 0.5, w * 0.46], 0.02, { bow: 0.03, curl: 0.05, cols: 2 }), paper(seed)),
  ...[0.72, 0.56, 0.4, 0.24].map((v, i) => finish(grid(1, 1, (a, b) => [(b - 0.5) * w * (i === 3 ? 0.4 : 0.7), h * (v + 0.045 * (0.5 - a)), 0.012 - 0.05 * v * v]), 0x3a2f3c)),
];

/** The wheel, in the space of its hub: broken brass rims, snapped spokes, and the hands that keep turning without it. */
function wheelPieces(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const deg = THREE.MathUtils.degToRad;
  const rim = (r: number, from: number, to: number, w: number, how: Paint, z = 0) => {
    const n = Math.max(2, Math.round((to - from) / 15));
    parts.push(finish(strand(Array.from({ length: n + 1 }, (_, i) => { const a = deg(from + ((to - from) * i) / n); return [Math.cos(a) * r, Math.sin(a) * r, z] as Vec3; }), [w * 0.55, w, w, w, w * 0.5], { sides: 4, rings: n, up: [0, 0, 1], flat: 0.62, cut: true }), how, 24));
  };
  rim(0.89, 24, 142, 0.062, brass);
  rim(0.89, 158, 236, 0.062, brass);
  rim(0.88, 254, 338, 0.062, brass, 0.03);
  rim(0.74, 40, 128, 0.036, walnut);
  rim(0.74, 176, 318, 0.036, walnut);
  // Spokes: six were made, two are snapped.
  for (const [a, to] of [[52, 0.89], [96, 0.89], [140, 0.58], [200, 0.89], [282, 0.9], [326, 0.64]]) {
    const d: Vec3 = [Math.cos(deg(a)), Math.sin(deg(a)), 0];
    parts.push(finish(strand([add([0, 0, 0], d, 0.12), add([0, 0, 0], d, to)], [0.05, 0.034], { sides: 4, rings: 1, cut: to > 0.8 }), walnut, 30));
  }
  const hands: Array<[number, GestureName, number, number, boolean]> = [
    // angle, gesture, size, roll about its own length, left hand
    [30, 'pinch', 1.08, -0.15, false], [58, 'open', 1.12, 0.1, true], [88, 'bless', 1.14, 0, false], [118, 'claw', 1.12, 0.15, true], [147, 'pinch', 1.1, 0.1, true],
    [177, 'open', 1.1, -0.1, false], [205, 'grip', 1.12, 0.2, true], [233, 'reach', 1.12, 0, false], [262, 'point', 1.1, 0.1, true], [291, 'claw', 1.12, -0.1, false], [321, 'open', 1.1, 0.2, true],
  ];
  hands.forEach(([a, name, size, roll, left], i) => {
    const g = paperHand(name, i + 1, left);
    const m = left ? -1 : 1;
    if (name === 'pinch') g.push(...quill([-0.075 * m, 0.36, 0.1], [-0.8 * m, 0.42, 0.3], 0.36));
    if (i === 6) g.push(finish(strand([[-0.24, 0.27, 0.075], [0.24, 0.29, 0.075]], [0.05, 0.05], { sides: 6, rings: 1, cut: true }), paper(77), 30));
    if (i === 5) g.push(...page(0.28, 0.3, 21).map((x) => put(x, [0.02, 0.2, 0.045], [-0.1, 0, 0.2])));
    const r = 1.17 + (i % 3) * 0.02;
    for (const x of g) parts.push(put(put(x, [0, 0, 0], [0.12, roll, 0], size), [Math.cos(deg(a)) * r, Math.sin(deg(a)) * r, 0.02], [0, 0, deg(a) - Math.PI / 2 + (i % 2 ? 0.12 : -0.1)]));
  });
  return join(parts);
}

// ---------------------------------------------------------------- books and scrolls

const COVERS = [0x5e3c29, 0x384468, 0x4e3444, 0x33504c, 0x70573a, 0x44405a];

/** A cover board: a flat box whose worn edges are lighter than its faces. */
function board(w: number, t: number, d: number): THREE.BufferGeometry {
  const at = (x: number, y: number, z: number): Vec3 => [(x * w) / 2, y, (z * d) / 2];
  const rim = (y: number) => [at(-1, y, 1), at(1, y, 1), at(1, y, -1), at(-1, y, -1)];
  const mid = (y: number, k: number): Vec3[] => rim(y).map(([x, , z]) => [x * k, y, z * k]);
  return loft([mid(0, 0.001), rim(0), rim(0), rim(t), rim(t), mid(t, 0.001)].map((l, i) => (i === 0 || i === 5 ? [[0, l[0][1], 0]] as Vec3[] : l)).filter((_, i) => i !== 2 && i !== 3), (i, j) => (i === 1 || i === 2 ? 1.45 + (j % 2) * 0.3 : 0.95));
}

/** A closed book lying flat: `w` along the spine, `h` thick, `d` deep, centered on its footprint, its page edges toward +z. */
function tome(w: number, h: number, d: number, cover: number, seed: number): THREE.BufferGeometry[] {
  const how = surface({ base: cover, mottle: tone(cover, 0.45), mottleSize: 5, edge: 0.9, seed });
  const t = Math.min(0.045, h * 0.2);
  const leaves = [[0, t], [0, h - t]].map(([, y]) => [[-w / 2 + 0.03, y, d / 2 - 0.035], [w / 2 - 0.03, y, d / 2 - 0.035], [w / 2 - 0.03, y, -d / 2 + 0.02], [-w / 2 + 0.03, y, -d / 2 + 0.02]] as Vec3[]);
  const spine = (out: number, u0: number, u1: number) => grid(1, 3, (i, j) => {
    const a = (j / 3) * Math.PI;
    return [w * (i ? u1 : u0), h / 2 - Math.cos(a) * (h / 2 + out), -d / 2 + 0.015 - Math.sin(a) * (0.05 + out)];
  }, (_, j) => (j === 0 || j === 3 ? 0.75 : 1.2));
  return [
    ...[0, h - t].map((y) => finish(put(board(w, t, d), [0, y, 0]), how, 20)),
    finish(loft(leaves), paper(seed, 0xcbbb92)),
    finish(spine(0, -0.5, 0.5), how, 30),
    finish(spine(0.014, -0.34, -0.26), brass, 30),
    finish(spine(0.014, 0.26, 0.34), brass, 30),
  ];
}

/** A rolled scroll from `a` to `b` with a walnut rod through it and a tie of ink-blue ribbon. */
function scroll(a: Vec3, b: Vec3, r: number, seed: number): THREE.BufferGeometry[] {
  const mix = (k: number): Vec3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  return [
    finish(strand([a, b], [r, r], { sides: 7, rings: 1, cut: true }), paper(seed), 30),
    finish(strand([mix(0.97), mix(1.13)], [r * 0.45, r * 0.55], { sides: 5, rings: 1, cut: true }), brass, 30),
    finish(strand([mix(0.6), mix(0.7)], [r * 1.12, r * 1.12], { sides: 7, rings: 1, cut: true }), 0x34406e, 30),
  ];
}

// ---------------------------------------------------------------- the robe and the hood

/** Height, half-width, reach to the front and to the back of the robe. The back is a hump; it stays clear of the wheel. */
const ROBE = [
  [0, 1.5, 1.22, 0.92], [0.1, 1.43, 1.15, 0.84], [0.45, 1.22, 0.97, 0.6], [0.95, 1.06, 0.82, 0.44], [1.5, 0.98, 0.7, 0.42],
  [1.95, 0.96, 0.6, 0.46], [2.35, 0.9, 0.5, 0.52], [2.7, 0.7, 0.36, 0.56], [2.95, 0.42, 0.2, 0.48], [3.08, 0.12, -0.02, 0.3],
];
const robeFold = folds(15, 12);
/** A point of the robe, `a` radians from the front toward his left. */
function robeAt(a: number, y: number, lift = 0): Vec3 {
  const [, w, f, b] = table(ROBE, y);
  // Deep pleats at the hem, drawn tight over the hump; the front stays calm where the scroll and the core are.
  const calm = smooth(0.25, 0.6, Math.abs(Math.atan2(Math.sin(a), Math.cos(a))));
  const k = 1 + robeFold(a / TAU) * (0.025 + 0.075 * (1 - smooth(0.1, 2.2, y))) * (0.3 + 0.7 * calm);
  const c = Math.cos(a);
  return [Math.sin(a) * (w * k + lift), y, c * ((c > 0 ? f : b) * k + lift)];
}

const HOOD: { at: Vec3; tilt: number } = { at: [0, 3.0, 0.3], tilt: -0.42 };
/** Loops of the hood in its own space, from its tip behind to the rim and back into the dark. */
function hoodLoops(): Vec3[][] {
  const cols = 14;
  const ring = (z: number, w: number, up: number, down: number, sag = 0): Vec3[] => Array.from({ length: cols }, (_, j) => {
    const a = ((j + 0.5) / cols) * TAU, c = Math.cos(a), s = Math.sin(a);
    // Pointed at the crown, open and heavy at the sides.
    const top = c > 0 ? up * (c + 0.16 * c ** 6) : down * c;
    return [s * w * (1 - 0.18 * Math.max(0, c)), top + sag, z + 0.09 * Math.max(0, c) ** 2 - 0.05 * Math.max(0, -c)];
  });
  return [
    [[0.05, 0.12, -0.78]], ring(-0.56, 0.14, 0.13, 0.12, 0.13), ring(-0.32, 0.31, 0.32, 0.28, 0.06), ring(-0.05, 0.43, 0.45, 0.4), ring(0.2, 0.46, 0.5, 0.43), ring(0.36, 0.45, 0.51, 0.44),
    ring(0.34, 0.37, 0.42, 0.37), ring(0.08, 0.32, 0.34, 0.32), [[0, 0, -0.12]],
  ];
}

/** Lines of script hanging in the dark of the hood where a face would be: two words burn where the eyes were. */
function scriptPieces(): THREE.BufferGeometry {
  const hand = new Hand(31);
  const out: THREE.BufferGeometry[] = [];
  const word = (x: number, y: number, w: number, h: number, bright: number, slant = 0) => {
    const at = (u: number, v: number): Vec3 => { const px = x + u * w; return [px, y + v * h + u * slant, 0.21 - px * px * 0.9 - Math.abs(y) * 0.12]; };
    out.push(finish(grid(1, 1, (i, j) => at(j - 0.5, 0.5 - i)), new THREE.Color().setScalar(bright).getHex(THREE.LinearSRGBColorSpace)));
  };
  for (const [y, half] of [[0.27, 0.11], [0.2, 0.19], [-0.02, 0.23], [-0.09, 0.22], [-0.16, 0.19], [-0.23, 0.15], [-0.3, 0.09]]) {
    let x = -half;
    while (x < half - 0.02) {
      const w = Math.min(half - x, hand.range(0.04, 0.13));
      word(x + w / 2, y, w, 0.026, hand.range(0.1, 0.3));
      x += w + 0.022;
    }
  }
  for (const s of [-1, 1]) for (const [y, w, h] of [[0.115, 0.14, 0.045], [0.07, 0.09, 0.028]]) word(0.115 * s, y, w, h, 1, 0.05 * s);
  return put(join(out), HOOD.at, [HOOD.tilt, 0, 0]);
}

function bodyPieces(color: number, accent: number): THREE.BufferGeometry {
  const cloth = tone(color, 1.15, 0x333a5c, 0.45), lamp = new THREE.Color(accent);
  const parts: THREE.BufferGeometry[] = [];
  const robe = surface({ base: cloth, mottle: tone(cloth, 0.5), mottleSize: 1.7, foot: tone(cloth, 0.3), footHeight: 0.35, seed: 4 });
  const cols = 45, ys = [0, 0.1, 0.45, 0.95, 1.5, 1.95, 2.35, 2.7, 2.95, 3.08];
  parts.push(finish(loft(ys.map((y) => Array.from({ length: cols }, (_, j) => robeAt((j / cols) * TAU, y))), (i, j) => {
    const f = robeFold(j / cols);
    return i < 6 ? 0.95 + 0.85 * f : 1.05 + 0.35 * f;
  }), (p, n, c) => {
    robe(p, n, c);
    // A dark well in the chest, lit at its rim by the ink that burns in it.
    const d = Math.hypot(p.x - CORE[0], p.y - CORE[1]);
    if (p.z > 0 && d < 0.55) c.lerp(lamp, 0.35 * (1 - d / 0.55));
  }, 46));
  // Brass thread along the hem.
  parts.push(finish(strand(Array.from({ length: 46 }, (_, i) => robeAt((i / 45) * TAU, 0.13, 0.024)), [0.026, 0.026], { sides: 3, rings: 45, cut: true }), brass, 40));

  // Words sewn in brass above it, of uneven length and height.
  const hand = new Hand(17);
  for (let i = 0; i < 26; i++) {
    const a = (i < 13 ? -1 : 1) * (0.42 + (i % 13) * 0.15), tall = i % 3 === 1 ? 0.11 : 0.05, wide = hand.range(0.03, 0.05), y = 0.27 + (i % 3 === 2 ? 0.05 : 0);
    parts.push(finish(grid(1, 1, (k, j) => robeAt(a + (j - 0.5) * 2 * wide, y + (1 - k) * tall, 0.022)), brass));
  }

  // The mantle: two tiers of loose pages laid over his back like feathers.
  for (const [y, n, len, from] of [[1.5, 5, 0.6, 2.2], [2.25, 4, 0.6, 2.35]] as const) for (let i = 0; i < n; i++) {
    const a = from + ((TAU - from * 2) * i) / (n - 1) + hand.off(0.04);
    const at = robeAt(a, y + 0.22, 0.03), low = robeAt(a, y - 0.12, 0.1);
    const w = hand.range(0.17, 0.22);
    const g = plate(len * hand.range(0.85, 1.12), [w * 0.8, w, w * 0.92], 0.026, { bow: 0.05, cols: 2 });
    const down: Vec3 = [low[0] - at[0], low[1] - at[1], low[2] - at[2]];
    parts.push(finish(stand(g, at, down, [Math.sin(a), 0.4, Math.cos(a)]), paper(60 + i, i % 4 === 1 ? 0xa8926a : 0xc9b88c), 26));
  }

  // The hood: ink-blue outside, nothing inside.
  const night = new THREE.Color(0x05050c);
  const lining = surface({ base: tone(cloth, 1.15), mottle: tone(cloth, 0.6), mottleSize: 3, seed: 9 });
  parts.push(put(finish(loft(hoodLoops(), (i, j) => (i >= 6 ? night : (j % 2 ? 0.72 : 1.25) * (i === 5 ? 1.2 : 1))), lining, 44), HOOD.at, [HOOD.tilt, 0, 0]));
  const rimLoop = hoodLoops()[5];
  parts.push(put(finish(strand([...rimLoop, rimLoop[0]], [0.034, 0.034], { sides: 4, rings: 28, cut: true }), brass, 40), HOOD.at, [HOOD.tilt, 0, 0]));

  // The shelves he emptied: books strapped to each shoulder, no two square to each other.
  const shelf: Array<[number, number, number, number, number, number, number, number]> = [
    // x, y, z, width, thickness, depth, turn, cover
    [-0.86, 2.42, -0.06, 0.74, 0.2, 0.52, 1.75, 0], [-0.8, 2.63, -0.1, 0.66, 0.16, 0.48, 1.35, 1], [-0.84, 2.8, -0.06, 0.52, 0.19, 0.4, 1.95, 4], [-0.76, 3.0, -0.1, 0.44, 0.12, 0.34, 1.5, 2],
    [0.86, 2.42, -0.06, 0.72, 0.24, 0.5, -1.65, 3], [0.8, 2.67, -0.1, 0.6, 0.15, 0.44, -2.0, 0],
  ];
  shelf.forEach(([x, y, z, w, h, d, turn, c], i) => {
    for (const g of tome(w, h, d, COVERS[c], i * 3 + 1)) parts.push(put(g, [x, y, z], [0, turn, -0.1 * Math.sign(x)]));
  });
  // Books sunk into the skirts.
  for (const [a, y, w, h, d, turn, c] of [[0.95, 0.62, 0.62, 0.17, 0.44, 0.3, 4], [-1.05, 0.5, 0.66, 0.2, 0.46, -0.25, 5], [-0.78, 1.18, 0.48, 0.15, 0.36, 0.35, 2], [1.75, 0.95, 0.56, 0.18, 0.4, -0.3, 1], [-1.95, 0.9, 0.6, 0.18, 0.4, 0.2, 0]]) {
    const at = robeAt(a, y, y < 0.8 ? 0.13 : 0.03);
    for (const g of tome(w, h, d, COVERS[c], Math.round(a * 10) + 40)) parts.push(put(g, at, [0.12, a + turn * 0.6, turn * 0.4]));
  }
  // Scrolls stand out of the hump and the belt like quills on a boar.
  for (const [a, y, lean, len, r] of [[2.2, 2.55, 0.75, 0.62, 0.075], [2.75, 2.72, 0.95, 0.5, 0.06], [-2.35, 2.6, 0.7, 0.55, 0.07], [0.72, 1.35, -0.1, 0.42, 0.065], [0.95, 1.4, 0.05, 0.36, 0.05], [-0.62, 1.52, -0.05, 0.34, 0.055]]) {
    const at = robeAt(a, y, -0.12);
    parts.push(...scroll(at, [at[0] + Math.sin(a) * len * 0.7, at[1] + len * lean, at[2] + (y > 2 ? 0 : Math.cos(a) * len * 0.75)], r, Math.round(a * 7) + 30));
  }

  // One long page runs from under the book to the floor and rolls up there: the catalog of what he has read.
  const sheetAt = (u: number, v: number, lift = 0): Vec3 => {
    const y = 1.92 - v * 1.88;
    const [, , f] = table(ROBE, Math.max(0, y));
    return [u * (0.25 + 0.06 * v) + 0.1 * Math.sin(v * 3), y, f + 0.09 + 0.05 * v + lift + 0.03 * Math.sin(v * 5) - u * u * 0.012];
  };
  parts.push(finish(grid(8, 4, (i, j) => sheetAt((j / 4) * 2 - 1, i / 8), (_, j) => (j === 0 || j === 4 ? 0.7 : 1.05)), paper(90, 0xd6c79e), 50));
  for (const s of [-1, 1]) parts.push(finish(strand([0, 0.25, 0.5, 0.75, 1].map((v) => sheetAt(s, v)), [0.02, 0.024], { sides: 4, rings: 6, cut: true }), brass, 40));
  for (let i = 0; i < 12; i++) {
    const v = 0.12 + i * 0.07, a = hand.range(-0.72, -0.55), b = hand.range(-0.05, 0.25), c = hand.range(0.5, 0.75);
    for (const [u0, u1] of i % 5 === 4 ? [[a, b]] : [[a, b], [b + 0.12, c]]) parts.push(finish(grid(1, 1, (k, j) => sheetAt(j ? u1 : u0, v + k * 0.022, 0.016)), 0x37304a));
  }
  parts.push(finish(strand([[-0.3, 0.1, 1.42], [0.36, 0.1, 1.36]], [0.1, 0.1], { sides: 8, rings: 1, cut: true }), paper(91), 30), finish(strand([[0.36, 0.1, 1.36], [0.46, 0.1, 1.35]], [0.04, 0.055], { sides: 5, rings: 1, cut: true }), brass, 30));

  // The brass eye that holds the ink, open to every side.
  const ring = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * TAU; return [Math.sin(a) * 0.27, CORE[1] + Math.cos(a) * 0.27, 0.5 + Math.cos(a) * -0.07 - Math.abs(Math.sin(a)) * 0.03] as Vec3; });
  parts.push(finish(strand(ring, [0.036, 0.036], { sides: 4, rings: 14, cut: true }), brass, 40));
  return join(parts);
}

// ---------------------------------------------------------------- the grimoire and the sleeves

/** The open book in its own space, before it is tilted: `u` across (−1…1), `v` from its far edge (0) to its near one (1). */
const leafAt = (u: number, v: number, lift = 0): Vec3 => {
  const s = Math.abs(u);
  return [u * 0.68, 0.075 + 0.115 * Math.sin(Math.min(1, s * 1.25) * Math.PI * 0.62) * (1 - 0.35 * s) - 0.03 * (1 - s) ** 6 + lift - 0.05, (v - 0.5) * 0.8 + 0.12];
};
const tilted = (g: THREE.BufferGeometry): THREE.BufferGeometry => put(g, [0, 0, 0], [BOOK_TILT, 0, 0]);

function grimoirePieces(): { cover: THREE.BufferGeometry; pages: THREE.BufferGeometry } {
  const cover: THREE.BufferGeometry[] = [];
  const hideOf = surface({ base: 0x5a3324, mottle: 0x2a1610, mottleSize: 5, edge: 1.2, seed: 3 });
  for (const s of [-1, 1]) {
    cover.push(finish(put(block(0.76, 0.055, 0.92, { chamfer: 0.016, seed: 3 + s }), [0.4 * s, -0.06, 0.12], [0, 0, 0.05 * s]), hideOf));
    // The block of leaves: only its three outer sides show.
    const edge = (v: number, k: number): Vec3 => { const p = leafAt(s, v); return [p[0], k ? p[1] : -0.005, p[2]]; };
    cover.push(finish(grid(1, 1, (i, j) => edge(s > 0 ? 1 - j : j, 1 - i)), paper(5, 0xb8a67c)));
    for (const v of [0, 1]) cover.push(finish(grid(1, 4, (i, j) => { const u = (j / 4) * s, p = leafAt(u, v); return [p[0], i ? -0.02 : p[1], p[2]]; }, (_, j) => 0.75 + (j % 2) * 0.3, true), paper(6, 0xb8a67c)));
    // Brass corners and clasps.
    for (const z of [-1, 1]) cover.push(finish(put(block(0.17, 0.085, 0.17, { chamfer: 0.03 }), [0.71 * s, -0.062, 0.12 + 0.39 * z], [0, 0, 0.05 * s]), brass));
    cover.push(finish(put(block(0.13, 0.075, 0.16, { chamfer: 0.025 }), [0.79 * s, -0.05, 0.12], [0, 0, 0.05 * s]), brass));
  }
  cover.push(finish(strand([[0, -0.07, -0.35], [0, -0.08, 0.12], [0, -0.07, 0.59]], [0.06, 0.065, 0.06], { sides: 6, rings: 2, cut: true }), brass, 30));
  // A ribbon falls out of the spine.
  cover.push(finish(grid(4, 1, (i, j) => [0.02 + (j - 0.5) * 0.075 + Math.sin(i) * 0.03, [0.01, -0.02, -0.17, -0.37, -0.51][i], [0.5, 0.62, 0.65, 0.63, 0.67][i]], undefined, true), 0x5a6fc0));

  const lit: THREE.BufferGeometry[] = [];
  const sheen = paper(7, 0xcdbf98);
  lit.push(finish(grid(2, 12, (i, j) => leafAt((j / 12) * 2 - 1, i / 2), (_, j) => (j === 6 ? 0.3 : j === 5 || j === 7 ? 0.7 : 1)), sheen, 60));
  const hand = new Hand(12);
  const stroke = (u0: number, u1: number, v0: number, v1: number) => lit.push(finish(grid(1, 1, (i, j) => leafAt(j ? u1 : u0, i ? v1 : v0, 0.006)), 0x1a1830));
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) {
    const v = 0.14 + i * 0.108;
    // The left page holds the drawing of an eye within a ring; the right one only text.
    if (s < 0 && i > 1 && i < 5) continue;
    const a = 0.16, b = hand.range(0.42, 0.58), c = i === 6 ? 0.66 : hand.range(0.82, 0.9);
    for (const [x, y] of [[a, b], [b + 0.05, c]]) stroke(s > 0 ? x : -y, s > 0 ? y : -x, v, v + 0.042);
  }
  const ringAt = (a: number, r: number): Vec3 => leafAt(-0.52 + Math.cos(a) * r, 0.5 + Math.sin(a) * r * 0.8, 0.007);
  lit.push(finish(grid(1, 12, (i, j) => ringAt((j / 12) * TAU, i ? 0.24 : 0.2)), 0x1a1830), finish(grid(1, 6, (i, j) => ringAt((j / 6) * TAU, i ? 0.09 : 0.001)), 0x1a1830));
  return { cover: tilted(join(cover)), pages: tilted(join(lit)) };
}

function sleevePieces(s: number, color: number): THREE.BufferGeometry {
  const cloth = tone(color, 1.15, 0x2c3256, 0.4);
  const how = surface({ base: cloth, mottle: tone(cloth, 0.5), mottleSize: 3, seed: 14 });
  const out: THREE.BufferGeometry[] = [];
  // A bell sleeve with nothing in it: narrow at the shoulder, a wide mouth that hangs in a point.
  const path: Array<[Vec3, number, number, number]> = [
    // center, half-width, up, down
    [[-0.12 * s, 0.1, -0.12], 0.14, 0.12, 0.14], [[0.1 * s, 0.03, 0.02], 0.2, 0.17, 0.22], [[0.22 * s, -0.16, 0.2], 0.2, 0.17, 0.3], [[0.2 * s, -0.3, 0.42], 0.21, 0.17, 0.5], [[0.16 * s, -0.38, 0.58], 0.23, 0.18, 0.78],
  ];
  const cols = 12;
  const loops = path.map(([c, w, up, down], i) => Array.from({ length: cols }, (_, j) => {
    const a = ((j + 0.5) / cols) * TAU, k = 1 + (j % 2 ? 0.07 : -0.05) * (i / 2);
    const y = Math.cos(a);
    return [c[0] + Math.sin(a) * w * k * (y < 0 ? 1 + y * 0.35 : 1), c[1] + (y > 0 ? y * up : y * down) * k, c[2] - (i > 2 ? Math.max(0, -y) * 0.16 : 0)] as Vec3;
  }));
  const dark = new THREE.Color(0x0a0a14);
  const mouth = loops[4], deep = loops[3].map(([x, y, z]) => [x * 0.95, y + 0.03, z - 0.1] as Vec3);
  out.push(finish(loft([...loops, deep], (i, j) => (i === 5 ? dark : j % 2 ? 0.7 : 1.25)), how, 44));
  out.push(finish(strand([...mouth, mouth[0]], [0.028, 0.028], { sides: 4, rings: 16, cut: true }), brass, 40));
  // The hand floats out of the mouth and carries the book from below and beside it.
  for (const g of paperHand('reach', s > 0 ? 71 : 72, s > 0)) out.push(put(put(g, [0, 0, 0], [0.1, s * -0.9, 0], 1.25), [0.21 * s, -0.46, 0.68], [1.15, 0, 0.5 * s]));
  return join(out);
}

/** Facets of the ink that keeps him: a drop, cut like a crystal. */
function corePiece(): THREE.BufferGeometry {
  const cut = [[-0.2, 0], [-0.1, 0.13], [0.02, 0.17], [0.12, 0.1], [0.24, 0]];
  return finish(loft(cut.map(([y, r], i) => (r ? Array.from({ length: 7 }, (_, j) => { const a = ((j + (i % 2) * 0.5) / 7) * TAU; return [Math.sin(a) * r, y, Math.cos(a) * r] as Vec3; }) : [[0, y, 0]] as Vec3[]))),
    (_p, n, c) => { c.setScalar(0.18 + 0.6 * noise3(n.x * 4 + 9, n.y * 4 + 9, n.z * 4 + 9, 2) ** 1.4); }, 1);
}

function archivistPieces(color: number, accent: number): Pieces {
  const book = grimoirePieces();
  return { body: bodyPieces(color, accent), script: scriptPieces(), wheel: wheelPieces(), cover: book.cover, pages: book.pages, core: corePiece(), armL: sleevePieces(-1, color), armR: sleevePieces(1, color) };
}

/** Light that sits in writing: painted, seen from both sides and without an outline of its own. */
function script(accent: number, intensity: number): THREE.MeshStandardMaterial {
  const m = glowMat(accent, intensity);
  m.vertexColors = true;
  m.side = THREE.DoubleSide;
  return m;
}

/** The Archivist. Parts: halo (the wheel of hands), grimoire (its pages light as a read fills), core (the ink), armL, armR. */
export function archivist(color: number, accent: number): ModelRig {
  const g = sculpted(`archivist ${color} ${accent}`, () => archivistPieces(color, accent));
  const r = rig(4.0);
  const body = hide();
  const deep = tone(accent, 0.75, 0x2f78ff, 0.62);
  const glow = script(deep, 2.4), ink = script(deep, 2.5), pages = script(accent, 0.6);
  // Paper first, light second: at rest the pages are parchment with a breath of the accent in them.
  pages.color.set(0xffffff);
  pages.roughness = 0.9;
  pages.userData.grimoire = true;
  track(r, body, glow, pages, ink);
  r.glow.push(glow);
  const core = mesh(g.core, ink, ...CORE);
  r.body.add(mesh(g.body, body), mesh(g.script, glow), core);
  r.parts.core = core;
  hinge(r, 'halo', HALO, g.wheel, body);
  hinge(r, 'grimoire', BOOK, g.cover, body);
  r.parts.grimoire.add(mesh(g.pages, pages));
  for (const [side, s] of [['L', -1], ['R', 1]] as const) hinge(r, `arm${side}`, [SHOULDER[0] * s, SHOULDER[1], SHOULDER[2]], g[`arm${side}`], body);
  return r;
}
