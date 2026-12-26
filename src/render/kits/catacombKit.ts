import * as THREE from 'three';
import { blob, block, Hand, join, limb, noise3, paint, put, rock, surface, turned, type Paint, type Vec3 } from '../sculpt';
import { glowing } from './forestKit';
import { masonry } from './masonry';

/**
 * The Abyssal Catacombs' building pieces (docs/visual-overhaul/BIOME_REDESIGN.md §6): pale limestone vaults where a
 * choir buried its dead standing, drowned in candle wax. Every function returns one painted geometry, origin at floor
 * level. `fine` false builds the lighter Low-preset version with the same silhouette.
 */
type Geo = THREE.BufferGeometry;

const STONE = 0x968b76;
const STONE_DARK = 0x635949;
const DUST = 0xb3a78c;
const FOOT = 0x2b2430;
const BONE = 0xd9cda8;
const BONE_DARK = 0x85744f;
const WAX = 0xe6d9ba;
const WAX_DARK = 0xa3916f;
const CLOTH = 0xa89d88;
const CLOTH_DARK = 0x453c3c;
const IRON = 0x35333c;
const BRONZE = 0x5c553c;
const VERDIGRIS = 0x5b8474;
const GOLD = 0xc49a4a;
const DEEP = 0x0b0810;
const VIOLET = 0xa684ff;
const FLAME = 0xd9c4ff;

export const mul = (hex: number, k: number): number => {
  const c = (n: number) => Math.min(255, Math.round(n * k));
  return (c(hex >> 16) << 16) | (c((hex >> 8) & 255) << 8) | c(hex & 255);
};
const dark = (g: Geo): Geo => paint(g, DEEP);
export const stone = (g: Geo, seed: number, o: { tone?: number; dust?: number; foot?: number; crease?: number } = {}): Geo => paint(g, surface({
  base: mul(STONE, o.tone ?? 1), mottle: mul(STONE_DARK, o.tone ?? 1), mottleSize: 2.6, moss: DUST, mossCover: o.dust ?? 0.3, edge: 0.4, foot: FOOT, footHeight: o.foot ?? 0, seed,
}), o.crease);
const bone = (g: Geo, seed: number, tone = 1): Geo => paint(g, surface({ base: mul(BONE, tone), mottle: mul(BONE_DARK, tone), mottleSize: 4.5, seed }), 60);
/** Poured wax: pale on top, thick and amber where it gathers. */
export const wax = (g: Geo, seed: number, foot = 0.12): Geo => paint(g, surface({ base: WAX, mottle: WAX_DARK, mottleSize: 5, foot: 0x8d7a5a, footHeight: foot, seed }), 70);
const metal = (g: Geo, seed: number, crease = 40): Geo => paint(g, surface({ base: BRONZE, mottle: 0x3a3428, mottleSize: 3, moss: VERDIGRIS, mossCover: 0.55, edge: 0.6, seed }), crease);
const iron = (g: Geo): Geo => paint(g, surface({ base: IRON, mottle: 0x211f26, edge: 0.6 }));
const gold = (g: Geo, seed = 1): Geo => paint(g, surface({ base: GOLD, mottle: 0x7a5526, mottleSize: 5, edge: 0.4, seed }));

// ---------------------------------------------------------------- the vocabulary of the crypt

/** Two dark triangles facing +z: a socket, a mouth, the back of a niche. */
export function hole(w: number, h: number, at: Vec3, rot: Vec3 = [0, 0, 0], arched = false): Geo {
  const pts = arched ? [[-0.5, 0], [0.5, 0], [0.5, 0.62], [0.28, 0.92], [0, 1], [-0.28, 0.92], [-0.5, 0.62]] : [[0, -0.5], [0.5, 0], [0, 0.5], [-0.5, 0]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap(([x, y]) => [x * w, y * h, 0]), 3));
  g.setIndex(Array.from({ length: pts.length - 2 }, (_, i) => [0, i + 1, i + 2]).flat());
  return put(dark(g), at, rot);
}

/** A skull of radius `r` looking toward +z. `fine` adds the jaw and rounds the crown. */
export function skull(at: Vec3, r: number, rot: Vec3, seed: number, fine = false): Geo {
  const crown = turned([[0, -0.52], [0.36, -0.44], [0.52, -0.1], [0.47, 0.24], [0.27, 0.44], [0, 0.46]].map(([a, b]) => [a * 2 * r, b * 2 * r] as const), fine ? 9 : 6, { wobble: 0.08, seed });
  // The turned axis is the head's length; the face is pressed flatter toward the teeth.
  crown.rotateX(Math.PI / 2);
  const parts = [bone(crown, seed)];
  for (const s of [-1, 1]) parts.push(hole(0.5 * r, 0.56 * r, [0.34 * r * s, 0.04 * r, 0.86 * r], [0.05, 0.3 * s, 0]));
  parts.push(hole(0.2 * r, 0.3 * r, [0, -0.3 * r, 0.95 * r]));
  if (fine) parts.push(put(bone(block(0.86 * r, 0.42 * r, 0.62 * r, { chamfer: 0.12 * r, taper: -0.15, seed }), seed + 1, 0.86), [0, -0.98 * r, 0.42 * r], [0.12, 0, 0]));
  return put(join(parts), at, rot);
}

/** A long bone along local x, knuckled at both ends. */
export const femur = (len: number, r: number, seed: number, fine = true): Geo =>
  bone(limb([[-len / 2, 0, 0], [-len * 0.32, 0, 0], [len * 0.32, r * 0.4, 0], [len / 2, 0, 0]], [r * 1.7, r * 0.8, r * 0.8, r * 1.7], { sides: fine ? 5 : 4, rings: fine ? 4 : 3, seed }), seed);

const flame = (x: number, y: number, z: number, r: number): Geo =>
  put(paint(turned([[0, 0], [r * 0.52, r * 0.7], [r * 0.34, r * 1.5], [0, r * 2.7]], 5), glowing(FLAME, 1.15)), [x, y, z]);

/** A votive candle that has run down over itself. `h` is its height; `fine` adds the run of wax at its foot. */
export function candle(x: number, y: number, z: number, r: number, h: number, seed: number, fine = true): Geo[] {
  const p: Array<readonly [number, number]> = fine
    ? [[0, 0], [r * 1.9, 0], [r * 1.25, r * 0.7], [r * 0.92, h * 0.45], [r * 0.86, h * 0.9], [r, h], [0, h - r * 0.35]]
    : [[0, 0], [r * 1.4, 0], [r * 0.95, h * 0.9], [0, h]];
  return [put(wax(turned(p, fine ? 7 : 5, { wobble: 0.2, seed }), seed), [x, y, z]), flame(x, y + h - r * 0.3, z, r * 0.95)];
}

/** Candles crowded on a ledge around (x, y, z); taller toward the middle. */
function vigil(x: number, y: number, z: number, w: number, d: number, n: number, seed: number, size = 1): Geo[] {
  const hand = new Hand(seed);
  const out: Geo[] = [];
  for (let i = 0; i < n; i++) {
    const u = ((i + 0.5) / n) * 2 - 1 + hand.off(0.5 / n);
    const h = (0.12 + 0.3 * (1 - Math.abs(u)) * hand.range(0.5, 1.2) + 0.05) * size;
    out.push(...candle(x + u * w * 0.5, y, z + hand.off(d * 0.5), hand.range(0.05, 0.075) * size, h, seed + i, i % 2 === 0));
  }
  return out;
}

/** Wax that ran over an edge at (x, y) and down a face: tongues of uneven length joined at the lip. */
export function run(x: number, y: number, z: number, w: number, len: number, n: number, seed: number): Geo[] {
  const hand = new Hand(seed);
  return Array.from({ length: n }, (_, i) => {
    const px = x + ((i + 0.5) / n - 0.5) * w + hand.off(0.03);
    const l = len * hand.range(0.35, 1);
    const r = (w / n) * hand.range(0.5, 0.72);
    return wax(limb([[px, y + 0.03, z - r * 1.4], [px, y, z], [px, y - l * 0.6, z + 0.02], [px + hand.off(0.03), y - l, z + 0.02]], [r, r, r * 0.62, r * 0.8], { sides: 5, rings: 5, seed: seed + i }), seed + i, 0);
  });
}

/** A hanging chain: links alternate their plane. */
export function chain(from: Vec3, to: Vec3, r = 0.05): Geo[] {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const n = Math.max(2, Math.round(a.distanceTo(b) / (r * 3.4)));
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return Array.from({ length: n }, (_, i) => {
    const g = new THREE.TorusGeometry(r, r * 0.34, 3, 6).scale(0.8, 1.55, 1).rotateY((i % 2) * (Math.PI / 2)).applyQuaternion(q);
    for (const k of ['uv', 'normal']) g.deleteAttribute(k);
    const c = a.clone().lerp(b, (i + 0.5) / n);
    return iron(g).translate(c.x, c.y, c.z);
  });
}

/** A clustered pier: a core with four shafts bound by rings, on a stepped foot. */
export function pier(x: number, z: number, h: number, w: number, seed: number, o: { capital?: boolean; y?: number; shafts?: boolean; sides?: number } = {}): Geo[] {
  const y = o.y ?? 0;
  const { sides = 8 } = o;
  const out: Geo[] = [
    put(stone(block(w * 1.5, 0.24, w * 1.5, { chamfer: 0.05, wear: 0.03, seed }), seed, { foot: 0.3 }), [x, y, z]),
    put(stone(turned([[w * 0.66, 0], [w * 0.7, 0.08], [w * 0.52, 0.2], [w * 0.46, 0.3], [w * 0.44, h * 0.46], [w * 0.54, h * 0.48], [w * 0.54, h * 0.54], [w * 0.44, h * 0.56], [w * 0.42, h]], sides, { wobble: 0.05, seed }), seed + 1, { dust: 0.2 }), [x, y + 0.2, z]),
  ];
  if (o.shafts !== false) for (let i = 0; i < 4; i++) {
    const a = (i + 0.5) * (Math.PI / 2);
    out.push(put(stone(turned([[w * 0.16, 0], [w * 0.13, h - 0.05]], 5), seed + 2, { tone: 1.12, dust: 0 }), [x + Math.cos(a) * w * 0.5, y + 0.3, z + Math.sin(a) * w * 0.5]));
  }
  if (o.capital !== false) {
    out.push(put(stone(turned([[w * 0.44, 0], [w * 0.56, 0.05], [w * 0.52, 0.12], [w * 0.8, 0.34], [0, 0.34]], sides, { wobble: 0.04, seed }), seed + 3, { tone: 1.08 }), [x, y + h + 0.16, z]));
    out.push(put(stone(block(w * 1.75, 0.18, w * 1.75, { chamfer: 0.05, wear: 0.035, seed: seed + 4 }), seed + 4, { dust: 0.8, tone: 1.05 }), [x, y + h + 0.48, z]));
  }
  return out;
}

/** The stones of a pointed vault rib between x = ±r at height y; `from`–`to` (0–1) leaves the rest fallen. */
function vault(cx: number, y: number, z: number, r: number, seed: number, o: { from?: number; to?: number; depth?: number; thick?: number; rise?: number } = {}): Geo[] {
  const { from = 0, to = 1, depth = 0.5, thick = 0.36, rise = 1.25 } = o;
  const out: Geo[] = [];
  const n = Math.max(7, Math.round(r * 5.2));
  const at = (u: number): [number, number] => {
    const t = Math.abs(u * 2 - 1);
    const s = Math.sign(u - 0.5) || 1;
    // Two arcs meeting in a point.
    const a = Math.acos(Math.min(1, t * 0.86 + 0.14 * t * t));
    return [cx + s * r * (1 - (1 - Math.cos(a)) * 1.0), y + Math.sin(a) * r * rise];
  };
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    if (u < from || u > to) continue;
    const [x0, y0] = at(i / n), [x1, y1] = at((i + 1) / n);
    const len = Math.hypot(x1 - x0, y1 - y0);
    const g = block(len * 1.06, thick, depth, { chamfer: 0.045, wear: 0.02, seed: seed + i });
    out.push(put(stone(g, seed + i, { tone: 0.92 + ((i * 7) % 5) * 0.05, dust: 0.5 }), [(x0 + x1) / 2, (y0 + y1) / 2, z], [0, 0, Math.atan2(y1 - y0, x1 - x0)]));
  }
  return out;
}

/**
 * A draped figure from its hem up: rows of [height, half width, half depth, forward offset, fold depth]. The folds
 * run down the cloth, dark in their valleys.
 */
function shroud(rows: ReadonlyArray<readonly [number, number, number, number, number]>, folds: number, seed: number, tones: { light: number; dark: number } = { light: CLOTH, dark: CLOTH_DARK }): Geo {
  const sides = folds * 2;
  const g = turned(rows.map(([y]) => [1, y] as const), sides);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const hand = new Hand(seed);
  const wander = Array.from({ length: folds }, () => [hand.off(0.12), hand.range(0.6, 1.3)] as const);
  rows.forEach(([y, w, d, z, deep], i) => {
    for (let j = 0; j < sides; j++) {
      const [shift, k] = wander[j >> 1];
      const a = (j / sides) * Math.PI * 2 + shift * (1 - i / rows.length);
      const q = j % 2 ? 1 - deep * k : 1;
      pos.setXYZ(i * sides + j, Math.cos(a) * w * q, y + (i === 0 ? (j % 2 ? 0.05 : 0) : 0), z + Math.sin(a) * d * q);
    }
  });
  const light = new THREE.Color(tones.light), low = new THREE.Color(tones.dark);
  const at = (y: number) => { let i = 0; while (i < rows.length - 2 && rows[i + 1][0] < y) i++; const [A, B] = [rows[i], rows[i + 1]]; const t = Math.min(1, Math.max(0, (y - A[0]) / Math.max(1e-3, B[0] - A[0]))); return [A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t, A[3] + (B[3] - A[3]) * t, A[4] + (B[4] - A[4]) * t]; };
  const how: Paint = (p, n, out) => {
    const [w, d, z, deep] = at(p.y);
    const r = Math.hypot(p.x / Math.max(1e-3, w), (p.z - z) / Math.max(1e-3, d));
    const valley = deep > 0.01 ? Math.min(1, Math.max(0, (1 - r) / (deep * 1.1))) : 0;
    out.copy(light).lerp(low, 0.82 * valley + 0.18 * noise3(p.x * 3, p.y * 3, p.z * 3, seed));
    out.multiplyScalar(0.9 + 0.22 * Math.max(0, n.y));
  };
  return paint(g, how, 38);
}

/** A veiled head: smooth cloth falling over a brow and a chin, with nothing under it. */
function veil(at: Vec3, s: number, seed: number, tilt = 0.25): Geo {
  return put(shroud([[-0.72, 0.44, 0.36, 0.02, 0.3], [-0.38, 0.3, 0.3, 0.04, 0.18], [-0.1, 0.3, 0.34, 0.06, 0.08], [0.16, 0.31, 0.36, 0.03, 0.03], [0.36, 0.2, 0.24, -0.02, 0], [0.42, 0.001, 0.001, -0.03, 0]], 8, seed, { light: mul(CLOTH, 1.14), dark: CLOTH_DARK }), at, [tilt, 0, 0], s);
}

/** A bronze bell, mouth down, its rim at y = 0. `cracked` cuts a lit wound up one side. */
export function bell(at: Vec3, r: number, rot: Vec3, seed: number, cracked = false, sides = 14): Geo[] {
  const h = r * 1.75;
  const p: Geo[] = [
    metal(turned([[r * 0.86, 0.02 * r], [r, 0], [r * 1.02, r * 0.12], [r * 0.9, r * 0.24], [r * 0.93, r * 0.3], [r * 0.78, r * 0.52], [r * 0.66, r * 1.0], [r * 0.69, r * 1.06], [r * 0.6, r * 1.14], [r * 0.5, r * 1.46], [r * 0.26, r * 1.62], [0, r * 1.66]], sides, { wobble: 0.03, seed }), seed, 34),
    // The dark inside, seen under the rim.
    dark(turned([[0, r * 0.5], [r * 0.86, r * 0.02]], sides)),
    metal(limb([[-r * 0.16, r * 1.58, 0], [-r * 0.18, r * 1.86, 0], [0, h + r * 0.24, 0], [r * 0.18, r * 1.86, 0], [r * 0.16, r * 1.58, 0]], [r * 0.07, r * 0.07, r * 0.08, r * 0.07, r * 0.07], { sides: 5, rings: 8 }), seed + 1),
  ];
  if (cracked) {
    const at = (y: number, dx: number): Vec3 => { const q = r * (0.98 - 0.32 * Math.min(1, y / r)); return [dx * r, y, Math.sqrt(Math.max(0, q * q - (dx * r) ** 2)) + r * 0.015]; };
    p.push(paint(limb([at(0.02 * r, 0.3), at(0.32 * r, 0.16), at(0.55 * r, 0.3), at(0.9 * r, 0.12), at(1.2 * r, 0.2)], [r * 0.075, r * 0.06, r * 0.05, r * 0.035, r * 0.008], { sides: 4, rings: 8, flat: 0.5 }), glowing(VIOLET, 1.1)));
  }
  return p.map((g) => put(g, at, rot));
}

/** The worked ground under a piece that opens the wall. */
const footing = (halfWidth: number, depth: number, seed: number): Geo[] => [
  stone(block(halfWidth * 2, 0.6, depth, { chamfer: 0.06, wear: 0.04, seed }), seed, { tone: 0.78, dust: 0.25 }).translate(0, -0.5, -depth / 2 + 0.05),
];

// ---------------------------------------------------------------- repeated pieces

const crypt = masonry({
  stone: STONE, mottle: STONE_DARK, crust: DUST, crustAmount: 0.8, foot: FOOT,
  cliff: { stone: 0x695f6b, mottle: 0x473f50, foot: 0x2a2434 },
  onLow: () => [put(stone(turned([[0.1, 0], [0.09, 0.09], [0, 0.11]], 5, { wobble: 0.3, seed: 9 }), 9, { tone: 0.8 }), [-0.3, 0, 0.52], [0, 0.5, 0])],
  onCliff: (depth) => [hole(0.5, 0.62, [0.05, depth * 0.36, 0.535], [0, 0, 0], true), skull([0.02, depth * 0.36 + 0.14, 0.5], 0.13, [0, 0.2, 0], 8)],
});
export const { wallLow, cliff } = crypt;

/** One burial niche cut in a face of the wall, its dead inside. */
function niche(rotY: number, y: number, seed: number, w = 0.6, h = 0.62): Geo[] {
  const p: Geo[] = [
    hole(w, h, [0, y, 0.53], [0, 0, 0], true),
    put(stone(block(w * 1.35, 0.09, 0.14, { chamfer: 0.025, wear: 0.012, seed }), seed, { tone: 1.1, dust: 0.7 }), [0, y - 0.08, 0.54]),
    skull([-0.12 + (seed % 3) * 0.1, y + 0.14, 0.51], 0.145, [0.05, (seed % 5) * 0.2 - 0.4, 0], seed),
  ];
  return p.map((g) => g.rotateY(rotY));
}

/**
 * A wall over one tile, 1.5 m high: coursed limestone under a coping slab. The second kind is a columbarium: niches
 * on the two faces the camera sees, so it is never turned (LevelKit.square).
 */
export function wallHigh(niches: boolean, fine: boolean): Geo {
  if (!fine) {
    const p = [crypt.wallHigh(false, false)];
    if (niches) p.push(...[0, Math.PI / 2].map((a) => hole(0.6, 0.62, [0, 0.55, 0.53], [0, 0, 0], true).rotateY(a)));
    return join(p);
  }
  if (!niches) return crypt.wallHigh(false, true);
  const p: Geo[] = [
    stone(block(1.04, 1.2, 1.04, { chamfer: 0.04, wear: 0.02, seed: 21 }), 21, { tone: 0.86, foot: 0.4 }).translate(0, -0.02, 0),
    stone(block(1.12, 0.2, 1.12, { chamfer: 0.05, wear: 0.03, seed: 22 }), 22, { tone: 1.02, dust: 0.75 }).translate(0, 1.16, 0),
    stone(block(1.0, 0.16, 1.0, { chamfer: 0.05, wear: 0.03, seed: 23 }), 23, { tone: 0.88, dust: 0.6 }).translate(0, 1.33, 0),
    ...niche(0, 0.42, 4), ...niche(Math.PI / 2, 0.42, 6),
  ];
  return join(p);
}

/** Around the rooms: a pier whose vault fell, four ribs still reaching for it; or a tower of burial niches. */
export function ring(kind: 0 | 1, fine: boolean): Geo {
  const hand = new Hand(kind ? 71 : 53);
  if (!kind) {
    const p = pier(0, 0, 2.35, 0.62, 41, { shafts: fine, sides: fine ? 7 : 6 }).map((g) => g.translate(0, -0.2, 0));
    // One arm of the vault still reaches out in wedge stones; the others broke near the capital.
    const arm = (a: number, stones: number, seed: number) => {
      for (let i = 0; i < stones; i++) {
        const t = 0.2 + i * 0.27;
        const g = block(0.52, 0.38 - i * 0.015, 0.44, { chamfer: 0.05, wear: fine ? 0.03 : 0, seed: seed + i });
        p.push(put(stone(g, seed + i, { tone: hand.range(0.86, 1.04), dust: 0.5 }), [1.9 - Math.cos(t) * 1.8, 2.42 + Math.sin(t) * 1.5, 0], [0, 0, Math.PI / 2 - t * 0.95]).rotateY(a));
      }
    };
    arm(0.4, fine ? 5 : 3, 50); arm(2.0, 1, 60); arm(3.5, fine ? 2 : 1, 65); arm(5.1, 1, 70);
    return join(p);
  }
  const p: Geo[] = [];
  let y = -0.1;
  const heights = fine ? [1.05, 0.95, 0.9, 0.55] : [1.5, 1.4, 0.55];
  heights.forEach((h, i) => {
    const w = 1.22 - i * 0.07;
    const [x, z] = [hand.off(0.05), hand.off(0.05)];
    p.push(put(stone(block(w, h, w, { chamfer: 0.05, wear: fine ? 0.03 : 0, seed: 60 + i }), 60 + i, { tone: hand.range(0.82, 1), dust: 0.4, foot: i ? 0 : 0.6 }), [x, y, z]));
    if (i < heights.length - 1) for (let s = 0; s < 4; s++) {
      const a = (s * Math.PI) / 2;
      const face = [hole(0.62, h * 0.66, [0, h * 0.16, w / 2 + 0.012], [0, 0, 0], true)];
      if (fine && (s + i) % 2 === 0) face.push(skull([hand.off(0.12), h * 0.16 + 0.16, w / 2 - 0.05], 0.16, [0, hand.off(0.4), 0], 70 + i * 4 + s));
      p.push(...face.map((g) => g.rotateY(a).translate(x, y, z)));
    }
    if (fine && i < heights.length - 1) p.push(put(stone(block(w * 1.1, 0.1, w * 1.1, { chamfer: 0.03, wear: 0.02, seed: 80 + i }), 80 + i, { tone: 1.05, dust: 0.8 }), [x, y + h - 0.05, z]));
    y += h;
  });
  if (fine) p.push(...run(0.1, y, 0.5, 0.6, 0.7, 3, 91));
  return join(p);
}

/** First obstacle: a fallen drum in a heap of bones. */
export function rubble(fine: boolean): Geo {
  const p: Geo[] = [
    put(stone(turned([[0, 0], [0.36, 0.02], [0.4, 0.1], [0.38, 0.62], [0.33, 0.7], [0, 0.7]], fine ? 10 : 7, { wobble: 0.06, seed: 11 }), 11, { dust: 0.35 }), [-0.42, 0.34, -0.12], [0, 0.35, -Math.PI / 2 + 0.06]),
    put(stone(rock(0.42, { seed: 12, cuts: 8, detail: fine ? 2 : 1, squash: 0.8 }), 12, { foot: 0.25, tone: 0.9 }), [0.3, 0, 0.3]),
  ];
  if (fine) {
    p.push(skull([0.08, 0.2, 0.52], 0.17, [0.1, -0.4, 0.1], 13), skull([-0.34, 0.16, 0.42], 0.15, [0, 0.5, -0.4], 14));
    p.push(put(femur(0.62, 0.045, 15, false), [0.36, 0.09, 0.62], [0, 0.5, 0.05]), put(femur(0.5, 0.04, 17, false), [-0.5, 0.06, 0.46], [0, -0.8, 0]));
  }
  return join(p);
}

/** Second obstacle: a sarcophagus, its lid carved as a shrouded sleeper and pushed off its seat. */
export function sarcophagus(fine: boolean): Geo {
  const p: Geo[] = [
    stone(block(0.78, 0.14, 1.12, { chamfer: 0.04, wear: 0.02, seed: 31 }), 31, { foot: 0.2, tone: 0.85 }),
    stone(block(0.66, 0.4, 0.98, { chamfer: 0.035, wear: 0.015, seed: 32 }), 32, { tone: 0.92 }).translate(0, 0.12, 0),
    dark(block(0.52, 0.02, 0.84, { chamfer: 0.005 })).translate(0, 0.515, 0),
    put(stone(block(0.76, 0.13, 1.08, { chamfer: 0.045, wear: 0.02, seed: 33 }), 33, { tone: 1.08, dust: 0.5 }), [0.1, 0.53, 0.02], [0, 0.13, 0.02]),
  ];
  // The sleeper: a long veiled form with crossed hands under the cloth.
  const body = limb([[0, 0, -0.44], [0, 0.03, -0.3], [0, 0.0, -0.18], [0, 0.05, 0.0], [0, 0.01, 0.22], [0, 0.05, 0.42]], [0.1, 0.15, 0.13, 0.21, 0.15, 0.09], { sides: fine ? 8 : 5, rings: fine ? 10 : 4, flat: 0.62, ridge: fine ? 0.1 : 0, ridges: 4 });
  p.push(put(stone(body, 34, { tone: 1.18, dust: 0, crease: 50 }), [0.1, 0.7, 0.02], [0, 0.13, 0.02]));
  if (fine) {
    for (const s of [-1, 1]) for (const z of [-0.26, 0.26]) p.push(put(hole(0.3, 0.26, [0, 0, 0], [0, 0, 0], true), [0.335 * s, 0.19, z], [0, (Math.PI / 2) * s, 0]));
    p.push(...candle(-0.3, 0.13, 0.48, 0.05, 0.16, 35), ...candle(-0.42, 0, 0.3, 0.045, 0.12, 36, false));
  }
  return join(p);
}

/** A column of the nave, short enough to see over, with a season of wax on its capital. */
export function column(fine: boolean): Geo {
  const p = pier(0, 0, 0.92, 0.5, 19, { shafts: false, sides: fine ? 7 : 6 });
  if (fine) p.push(...run(0.08, 1.56, 0.42, 0.5, 0.65, 2, 23), ...candle(0.12, 1.55, 0.14, 0.07, 0.2, 24, false), ...candle(-0.1, 1.55, 0.05, 0.055, 0.12, 25, false));
  return join(p);
}

/** A low tomb wall along local x, niches on both faces. Both ends match, so neighbors read as one wall. */
export function tombWall(fine: boolean): Geo {
  const p: Geo[] = [
    stone(block(1.02, 0.16, 0.74, { chamfer: 0.03, seed: 41 }), 41, { foot: 0.2, tone: 0.82 }),
    stone(block(1.01, 0.56, 0.6, { chamfer: 0.025, seed: 42 }), 42, { tone: 0.92 }).translate(0, 0.14, 0),
    stone(block(1.03, 0.13, 0.76, { chamfer: 0.04, wear: fine ? 0.015 : 0, seed: 43 }), 43, { tone: 1.1, dust: 0.8 }).translate(0, 0.68, 0),
  ];
  for (const a of [0, Math.PI]) {
    const face: Geo[] = [hole(0.62, 0.4, [0, 0.22, 0.312], [0, 0, 0], true)];
    if (fine) face.push(skull([a ? -0.14 : 0.12, 0.33, 0.27], 0.115, [0, a ? 0.3 : -0.25, 0], a ? 45 : 44), put(femur(0.34, 0.03, 46), [a ? 0.12 : -0.13, 0.25, 0.3], [0, 0.2, 0]));
    p.push(...face.map((g) => g.rotateY(a)));
  }
  if (fine) p.push(...candle(0.24, 0.8, 0.08, 0.05, 0.14, 47, false), ...candle(0.36, 0.8, -0.04, 0.04, 0.09, 48, false));
  return join(p);
}

/** Candles left at a wall's foot, in the wax of older ones. */
export function votives(fine: boolean): Geo {
  if (!fine) return join([...candle(0, 0, 0, 0.075, 0.3, 1, false), ...candle(0.18, 0, 0.07, 0.06, 0.18, 2, false)]);
  return join([
    wax(turned([[0.3, 0], [0.24, 0.035], [0, 0.045]], 9, { wobble: 0.3, seed: 9 }), 9),
    ...candle(0, 0.02, 0, 0.075, 0.34, 1), ...candle(0.19, 0.01, 0.07, 0.06, 0.2, 2), ...candle(-0.13, 0.01, 0.15, 0.05, 0.14, 3, false), ...candle(0.06, 0.01, -0.18, 0.055, 0.24, 4, false),
  ]);
}

/** One small bone lying on the floor. */
export function bones(fine: boolean): Geo {
  return bone(limb([[-0.15, 0.03, 0], [0.01, 0.035, 0.01], [0.15, 0.03, -0.01]], [0.042, 0.02, 0.042], { sides: fine ? 4 : 3, rings: 2 }), 3, 0.9);
}

/** Sealed door, one tile: ribs closed from both sides like a cage. Runs along local x. */
export function ribGate(fine: boolean): Geo {
  const p: Geo[] = [];
  const pairs = fine ? 5 : 3;
  for (let i = 0; i < pairs; i++) {
    const x = -0.4 + (i / (pairs - 1)) * 0.8;
    const s = i % 2 ? 1 : -1;
    const lean = (i - (pairs - 1) / 2) * 0.06;
    p.push(bone(limb([[x - lean, -0.05, 0.2 * s], [x - lean * 0.4, 0.55, 0.27 * s], [x + lean, 1.15, 0.16 * s], [x + lean * 1.6, 1.62, -0.1 * s]], [0.085, 0.075, 0.062, 0.012], { sides: 5, rings: fine ? 7 : 4, flat: 0.7, seed: 50 + i }), 50 + i));
  }
  for (const [y, z] of fine ? [[0.36, 0.0], [0.98, 0.02]] : [[0.6, 0]]) {
    p.push(bone(limb([[-0.52, y, z], [-0.2, y + 0.05, z + 0.04], [0.2, y + 0.05, z - 0.04], [0.52, y, z]], [0.07, 0.06, 0.06, 0.07], { sides: 5, rings: 5, knots: 0.3, seed: 60 }), 60, 0.82));
  }
  return join(p);
}

/** A slab of wax the Twins raise from the floor, 1.2 m tall. */
export function waxWall(): Geo {
  const p: Geo[] = [wax(turned([[0.62, -0.02], [0.52, 0.12], [0.44, 0.4], [0.46, 0.72], [0.38, 1.0], [0.24, 1.16], [0, 1.2]], 9, { wobble: 0.28, seed: 71 }), 71, 0.4)];
  const hand = new Hand(72);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + hand.off(0.3);
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const l = hand.range(0.35, 0.8);
    p.push(wax(limb([[c * 0.2, 1.1, s * 0.2], [c * 0.42, 0.98, s * 0.42], [c * 0.5, 0.98 - l * 0.6, s * 0.5], [c * 0.52, 0.98 - l, s * 0.52]], [0.09, 0.1, 0.07, 0.085], { sides: 5, rings: 5, seed: i }), 73 + i, 0));
  }
  return join(p);
}

// ---------------------------------------------------------------- focal pieces (front +z, wall line at z = 0)

/** Start: the stair the run came down, sealed by a fallen slab between two kneeling mourners. */
function stair(): Geo {
  const p: Geo[] = [...footing(2.6, 1.6, 100),
    ...pier(-1.55, -0.5, 2.1, 0.66, 101), ...pier(1.55, -0.5, 2.1, 0.66, 111),
    dark(block(2.6, 3.4, 0.2)).translate(0, 0, -1.35),
    ...vault(0, 2.62, -0.5, 1.5, 120, { depth: 0.66, thick: 0.42, rise: 0.95 }),
    ...vault(0, 2.5, -0.95, 1.2, 140, { depth: 0.3, thick: 0.26, rise: 0.95 }),
  ];
  for (let i = 0; i < 6; i++) p.push(stone(block(2.2, 0.32, 0.4, { chamfer: 0.04, wear: 0.03, seed: 150 + i }), 150 + i, { tone: 0.9 - i * 0.1, dust: 0.6 - i * 0.06 }).translate(0, i * 0.3, -0.15 - i * 0.22));
  p.push(put(stone(block(1.75, 2.5, 0.34, { chamfer: 0.07, wear: 0.05, seed: 160 }), 160, { tone: 1.02, dust: 0.5 }), [0.12, 0.62, 0.02], [-0.5, 0.05, 0.2]));
  // Strokes of a warning cut in the slab.
  for (const [x, y, w, a] of [[-0.1, 1.9, 0.62, 0.2], [0.02, 1.55, 0.4, 0.2], [-0.06, 1.72, 0.36, 1.77]] as const) p.push(put(paint(block(w, 0.05, 0.05), glowing(VIOLET, 0.75)), [x, y, -0.26 - (y - 1.55) * 0.55 + 0.02], [-0.5, 0.05, a]));
  for (const s of [-1, 1]) {
    p.push(put(shroud([[0, 0.5, 0.46, 0, 0.22], [0.3, 0.46, 0.44, 0.02, 0.2], [0.62, 0.36, 0.34, -0.04, 0.16], [0.92, 0.36, 0.3, 0.02, 0.1], [1.12, 0.2, 0.2, 0.1, 0.04], [1.18, 0.02, 0.02, 0.12, 0]], 9, 170 + s), [2.3 * s, 0, 0.18], [0, -0.35 * s, 0]));
    p.push(veil([2.3 * s - 0.05 * s, 1.38, 0.34], 0.62, 175 + s, 0.55));
    p.push(...vigil(2.2 * s, 0, 0.66, 0.7, 0.16, 3, 180 + s));
  }
  p.push(...run(-1.55, 3.3, -0.02, 0.8, 1.0, 4, 190), ...vigil(1.55, 3.28, -0.4, 0.7, 0.4, 4, 195));
  return join(p);
}

/** Combat: the wall where the choir stacked its dead, a wheel of long bones around one great skull. */
function ossuary(): Geo {
  const p: Geo[] = [...footing(2.9, 1.4, 200),
    ...pier(-2.45, -0.42, 2.0, 0.6, 201, { shafts: false }), ...pier(2.45, -0.42, 2.0, 0.6, 211, { shafts: false }),
    dark(block(4.4, 3.2, 0.2)).translate(0, 0, -0.75),
    ...vault(0, 2.5, -0.42, 2.45, 220, { depth: 0.6, thick: 0.42, rise: 0.62 }),
    stone(block(4.5, 0.34, 0.9, { chamfer: 0.06, wear: 0.03, seed: 230 }), 230, { dust: 0.7, foot: 0.2 }).translate(0, 0, -0.35),
  ];
  const hand = new Hand(240);
  // Courses of skulls and of thighbone ends, broken by the wheel in the middle.
  let y = 0.5;
  for (let row = 0; row < 5; row++) {
    const n = 9 - (row > 3 ? 4 : 0);
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 0.46 + (row % 2) * 0.12 - 0.06;
      if (Math.hypot(x, y - 1.75) < 0.98) continue;
      p.push(skull([x + hand.off(0.03), y + hand.off(0.03), -0.52 + hand.off(0.05)], hand.range(0.2, 0.235), [hand.off(0.15), hand.off(0.3), hand.off(0.2)], 250 + row * 12 + i));
    }
    y += 0.4;
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.1;
    const r = i % 2 ? 0.8 : 0.86;
    p.push(put(femur(0.72, 0.062, 300 + i, false), [Math.cos(a) * (r - 0.18), 1.75 + Math.sin(a) * (r - 0.18), -0.4], [0, 0, a]));
  }
  p.push(skull([0, 1.76, -0.34], 0.4, [0.05, 0, 0], 320, true));
  for (const s of [-1, 1]) p.push(put(paint(blob([0.07, 0.07, 0.04], { detail: 0, lump: 0 }), glowing(VIOLET, 1.5)), [0.14 * s, 1.78, 0.02]));
  p.push(...vigil(-1.2, 0.34, -0.02, 1.5, 0.16, 5, 330), ...vigil(1.35, 0.34, -0.02, 1.2, 0.16, 3, 340), ...run(-1.2, 0.34, 0.1, 1.2, 0.36, 2, 350));
  return join(p);
}

/** Combat and event: a mourner as tall as the vault, faceless under her veil, a flame in her hands. */
function mourner(): Geo {
  const tones = { light: mul(STONE, 1.22), dark: 0x3d3540 };
  const p: Geo[] = [
    ...footing(1.9, 1.7, 400),
    stone(block(3.2, 0.5, 1.7, { chamfer: 0.08, wear: 0.05, seed: 401 }), 401, { dust: 0.6, foot: 0.3 }).translate(0, 0, -0.85),
    stone(block(2.6, 0.42, 1.4, { chamfer: 0.07, wear: 0.05, seed: 402 }), 402, { dust: 0.6 }).translate(0, 0.48, -0.85),
    // Seated: the lap comes forward, the torso leans over it.
    shroud([[0.86, 1.22, 0.78, -0.72, 0.17], [1.2, 1.16, 0.76, -0.66, 0.16], [1.62, 1.04, 0.7, -0.62, 0.13], [1.86, 0.84, 0.56, -0.78, 0.1], [2.3, 0.78, 0.48, -0.88, 0.09], [2.85, 0.86, 0.46, -0.84, 0.07], [3.12, 0.62, 0.38, -0.76, 0.04], [3.26, 0.2, 0.2, -0.7, 0]], 13, 410, tones),
    put(shroud([[-1.0, 0.72, 0.5, -0.06, 0.26], [-0.55, 0.52, 0.44, 0.0, 0.2], [-0.15, 0.4, 0.42, 0.06, 0.1], [0.2, 0.41, 0.45, 0.05, 0.04], [0.48, 0.3, 0.34, 0, 0.02], [0.62, 0.001, 0.001, -0.02, 0]], 10, 411, { light: mul(STONE, 1.32), dark: 0x3d3540 }), [0.03, 3.62, -0.56], [0.34, 0, 0.08]),
  ];
  // Long sleeves meeting over the lap, a bowl of light between the hands.
  for (const s of [-1, 1]) {
    p.push(paint(limb([[0.82 * s, 2.85, -0.8], [0.98 * s, 2.35, -0.45], [0.7 * s, 1.98, -0.05], [0.22 * s, 1.98, 0.08]], [0.26, 0.29, 0.27, 0.15], { sides: 8, rings: 9, ridge: 0.1, ridges: 4, twist: 0.6, seed: 420 }), surface({ base: tones.light, mottle: STONE_DARK, edge: 0.1, seed: 421 }), 50));
    p.push(paint(limb([[0.24 * s, 1.98, 0.06], [0.14 * s, 1.96, 0.2], [0.03 * s, 2.02, 0.22]], [0.1, 0.095, 0.03], { sides: 6, rings: 3 }), mul(STONE, 1.3)));
    p.push(...vigil(1.5 * s, 0.5, -0.12, 0.7, 0.3, 4, 430 + s), ...vigil(1.9 * s, 0, 0.2, 0.5, 0.2, 2, 440 + s));
  }
  p.push(stone(turned([[0, 1.9], [0.16, 1.92], [0.32, 2.1], [0.36, 2.2], [0, 2.14]], 10), 450, { tone: 0.9 }).translate(0, 0, 0.2));
  p.push(...candle(0, 2.12, 0.2, 0.13, 0.16, 451), ...run(0.02, 2.16, 0.52, 0.4, 0.7, 4, 452), ...run(-0.5, 0.9, -0.1, 0.8, 0.45, 5, 453));
  return join(p);
}

/** Combat: a cracked bell in a broken frame, hung in chains so it would stop answering. */
function chainedBell(): Geo {
  const p: Geo[] = [...footing(2.7, 1.5, 500),
    ...pier(-2.05, -0.5, 2.7, 0.66, 501), ...pier(2.05, -0.5, 1.75, 0.66, 511, { capital: false }),
    put(stone(rock(0.42, { seed: 515, cuts: 9 }), 515), [2.05, 1.86, -0.5]),
    ...vault(0, 3.05, -0.5, 2.0, 520, { to: 0.62, depth: 0.6, thick: 0.42, rise: 0.62 }),
    ...bell([0, 1.05, -0.35], 0.98, [0.06, -0.25, -0.1], 540, true),
    // What the bell called: heaps at its foot.
    skull([-0.95, 0.2, 0.2], 0.2, [0, 0.5, 0.2], 550, true), skull([-1.3, 0.18, 0.02], 0.18, [0, 0.2, -0.3], 551),
    put(metal(limb([[0, 0, 0], [0.5, 0.05, 0], [1.05, 0.12, 0]], [0.06, 0.07, 0.19], { sides: 7, rings: 6 }), 552), [0.65, 0.16, 0.28], [0, -0.35, 0]),
  ];
  p.push(...chain([0, 2.95, -0.4], [-0.1, 4.05, -0.5], 0.09), ...chain([-0.75, 1.75, 0.1], [-1.95, 2.9, -0.2], 0.075), ...chain([0.75, 1.65, 0.1], [1.95, 1.9, -0.1], 0.075), ...chain([-0.85, 1.35, 0.35], [-1.95, 0.1, 0.35], 0.075), ...chain([0.9, 1.3, 0.3], [1.85, 0.1, 0.35], 0.075));
  p.push(...vigil(-2.0, 3.42, -0.45, 0.8, 0.4, 4, 560), ...run(-2.05, 3.44, 0.0, 0.8, 0.9, 4, 561), ...vigil(1.55, 0, 0.42, 0.8, 0.2, 4, 562));
  return join(p);
}

/** A single niche with its candle, for rooms with little wall to spare. */
function candleNiche(): Geo {
  const p: Geo[] = [...footing(1.1, 1.1, 600),
    stone(block(1.7, 2.0, 0.8, { chamfer: 0.08, wear: 0.05, taper: 0.08, seed: 601 }), 601, { foot: 0.5, dust: 0.5 }).translate(0, 0, -0.5),
    stone(block(1.9, 0.24, 1.0, { chamfer: 0.06, wear: 0.04, seed: 602 }), 602, { tone: 1.1, dust: 0.8 }).translate(0, 1.96, -0.5),
    ...vault(0, 1.02, -0.06, 0.56, 610, { depth: 0.24, thick: 0.18, rise: 1.0 }),
    hole(0.98, 1.1, [0, 0.62, -0.085], [0, 0, 0], true),
    stone(block(1.3, 0.14, 0.42, { chamfer: 0.035, wear: 0.02, seed: 620 }), 620, { tone: 1.1 }).translate(0, 0.56, 0),
    skull([-0.2, 0.9, 0.0], 0.2, [0, 0.25, 0], 621, true),
    ...vigil(0.2, 0.7, 0.04, 0.44, 0.12, 3, 622), ...run(0.15, 0.7, 0.2, 0.8, 0.5, 5, 623), ...vigil(0, 2.2, -0.4, 1.1, 0.4, 5, 624, 1.2), ...run(-0.35, 2.2, -0.02, 0.7, 0.6, 4, 625),
  ];
  return join(p);
}

/** One seated chorister: robe, ribs under the shoulders, a bowed skull. */
function chorister(x: number, y: number, z: number, s: number, seed: number, turn: number, lean = 0.2): Geo[] {
  const p: Geo[] = [
    shroud([[0, 0.34, 0.36, 0.1, 0.24], [0.34, 0.33, 0.36, 0.08, 0.2], [0.52, 0.28, 0.26, -0.04, 0.14], [0.86, 0.32, 0.2, -0.08, 0.1], [1.02, 0.2, 0.15, -0.04, 0.04], [1.06, 0.02, 0.02, -0.04, 0]], 7, seed, { light: 0x6e5f63, dark: 0x241d28 }),
    skull([0, 1.2, 0.06], 0.185, [lean, 0, (seed % 3) * 0.12 - 0.12], seed),
  ];
  for (const k of [-1, 1]) p.push(bone(limb([[0.28 * k, 0.92, -0.04], [0.33 * k, 0.62, 0.14], [0.12 * k, 0.5, 0.38]], [0.05, 0.045, 0.04], { sides: 5, rings: 4 }), seed + k));
  return p.map((g) => put(g, [x, y, z], [0, turn, 0], s));
}

/** Elite: the stalls of the choir. The middle seat is higher, and empty. */
function choirStalls(): Geo {
  const p: Geo[] = [...footing(3.0, 1.7, 700),
    stone(block(5.6, 0.4, 1.5, { chamfer: 0.07, wear: 0.04, seed: 701 }), 701, { dust: 0.6, foot: 0.3 }).translate(0, 0, -0.75),
    // The empty seat.
    stone(block(1.5, 0.5, 1.2, { chamfer: 0.06, wear: 0.03, seed: 702 }), 702, { dust: 0.5 }).translate(0, 0.38, -0.7),
    stone(block(1.25, 2.5, 0.34, { chamfer: 0.07, wear: 0.03, taper: 0.1, seed: 703 }), 703, { tone: 1.04 }).translate(0, 0.85, -1.15),
    dark(block(0.82, 1.7, 0.08)).translate(0, 1.4, -0.97),
    ...vault(0, 3.2, -1.1, 0.62, 710, { depth: 0.4, thick: 0.24, rise: 1.1 }),
  ];
  for (const s of [-1, 1]) {
    p.push(stone(block(0.2, 0.85, 0.95, { chamfer: 0.05, wear: 0.02, seed: 720 + s }), 720, { tone: 1.05 }).translate(0.66 * s, 0.85, -0.65));
    [1.38, 2.32].forEach((x, i) => {
      const back = 1.85 - i * 0.22;
      p.push(stone(block(0.86, back, 0.28, { chamfer: 0.06, wear: 0.03, taper: 0.12, seed: 730 + i }), 730 + i, { tone: 0.95 }).translate(x * s, 0.38, -1.1));
      p.push(stone(block(0.8, 0.36, 0.66, { chamfer: 0.04, wear: 0.02, seed: 740 + i }), 740 + i, { tone: 0.9 }).translate(x * s, 0.38, -0.75));
      p.push(...chorister(x * s, 0.7, -0.68, 1, 750 + i * 2 + (s > 0 ? 1 : 0), -0.22 * s * (i + 1), i ? 0.45 : 0.15));
    });
    p.push(...vigil(1.85 * s, 0.4, -0.12, 1.7, 0.14, 5, 760 + s), ...run(1.6 * s, 0.4, -0.0, 1.0, 0.36, 3, 770 + s));
  }
  // What sat in the middle left a mask and its candles.
  p.push(...vigil(0, 0.88, -0.35, 0.8, 0.3, 5, 780, 1.25), ...run(0, 0.88, -0.1, 0.9, 0.5, 3, 781));
  // Its mask still hangs where the head was: a pale face with lit eyes.
  p.push(put(wax(blob([0.2, 0.29, 0.1], { detail: 2, lump: 0.05, seed: 790 }), 790, 0), [0, 2.4, -0.9], [0.2, 0, 0]));
  for (const s of [-1, 1]) p.push(put(paint(block(0.09, 0.05, 0.04), glowing(VIOLET, 1.4)), [0.08 * s, 2.44, -0.8], [0.2, 0, -0.25 * s]));
  return join(p);
}

/** Treasure: a gilded reliquary tomb, its lid shifted and something bright inside. */
function reliquaryTomb(): Geo {
  const p: Geo[] = [...footing(2.2, 1.8, 800),
    stone(block(4.0, 0.34, 1.7, { chamfer: 0.07, wear: 0.04, seed: 801 }), 801, { dust: 0.6, foot: 0.2 }).translate(0, 0, -0.85),
    stone(block(3.0, 0.3, 1.3, { chamfer: 0.06, wear: 0.03, seed: 802 }), 802, { dust: 0.5 }).translate(0, 0.32, -0.8),
    ...pier(-1.7, -0.85, 1.75, 0.42, 810, { y: 0.3, sides: 7 }), ...pier(1.7, -0.85, 1.75, 0.42, 820, { y: 0.3, sides: 7 }),
    dark(block(3.0, 2.4, 0.16)).translate(0, 0.6, -1.4),
    ...vault(0, 2.55, -0.9, 1.7, 830, { depth: 0.55, thick: 0.34, rise: 0.78 }),
    // Chest of stone with gilded ribs, open on the camera's side.
    stone(block(2.1, 0.72, 0.86, { chamfer: 0.05, wear: 0.02, seed: 840 }), 840, { tone: 1.12 }).translate(0, 0.6, -0.62),
    put(paint(block(1.8, 0.04, 0.6), glowing(0xffd08a, 0.95)), [0, 1.31, -0.6]),
    put(stone(block(2.2, 0.2, 0.96, { chamfer: 0.06, wear: 0.02, seed: 841 }), 841, { tone: 1.18, dust: 0.4 }), [-0.1, 1.5, -1.0], [-0.62, 0.03, 0.03]),
  ];
  for (const x of [-0.92, -0.46, 0, 0.46, 0.92]) p.push(gold(limb([[x, 0.62, -0.16], [x, 0.95, -0.14], [x, 1.3, -0.17]], [0.055, 0.04, 0.06], { sides: 5, rings: 4 }), 850));
  p.push(gold(block(2.2, 0.08, 0.08), 851).translate(0, 0.62, -0.17), gold(block(2.2, 0.08, 0.08), 852).translate(0, 1.26, -0.17));
  for (let i = 0; i < 4; i++) p.push(skull([-0.69 + i * 0.46, 0.94, -0.21], 0.15, [0, 0, 0], 855 + i));
  // A sun of gilded bones over it.
  for (let i = 0; i < 11; i++) { const a = (i / 10) * Math.PI; p.push(put(gold(limb([[0, 0, 0], [0.24, 0, 0], [0.5, 0, 0]], [0.035, 0.03, 0.006], { sides: 4, rings: 2 }), 860), [Math.cos(a) * 0.4, 2.62 + Math.sin(a) * 0.4, -1.1], [0, 0, a])); }
  p.push(skull([0, 2.72, -1.08], 0.27, [0.1, 0, 0], 870, true));
  for (const s of [-1, 1]) p.push(...vigil(1.55 * s, 0.34, -0.12, 0.8, 0.2, 4, 880 + s, 1.15), ...run(1.5 * s, 0.34, 0.0, 0.7, 0.3, 3, 890 + s));
  return join(p);
}

/** Event: an altar that has drowned in its own candles. */
function waxAltar(): Geo {
  const hand = new Hand(900);
  const p: Geo[] = [...footing(2.4, 1.6, 900),
    stone(block(3.0, 0.95, 1.0, { chamfer: 0.07, wear: 0.03, seed: 901 }), 901, { foot: 0.4 }).translate(0, 0, -0.75),
    stone(block(3.4, 0.2, 1.3, { chamfer: 0.06, wear: 0.03, seed: 902 }), 902, { tone: 1.1 }).translate(0, 0.92, -0.72),
    // The mound: years of tapers, poured one over another.
    wax(turned([[1.55, 0], [1.3, 0.22], [0.98, 0.5], [0.72, 0.95], [0.5, 1.5], [0.34, 1.95], [0, 2.02]], 14, { wobble: 0.26, seed: 903 }).scale(1, 1, 0.42), 903, 0.3).translate(0.05, 1.08, -0.8),
    // Something was praying in it: two arms and a brow still show.
    skull([0.02, 2.72, -0.42], 0.28, [0.5, 0, 0.1], 904, true),
  ];
  for (const s of [-1, 1]) {
    p.push(bone(limb([[0.4 * s, 2.35, -0.62], [0.62 * s, 2.0, -0.2], [0.2 * s, 2.02, 0.02], [0.05 * s, 2.24, 0.02]], [0.09, 0.075, 0.06, 0.03], { sides: 6, rings: 8 }), 905 + s, 1));
    p.push(...run(0.42 * s, 2.5, -0.4, 0.4, 0.75, 3, 910 + s));
  }
  for (let i = 0; i < 17; i++) {
    const u = (i / 16) * 2 - 1;
    const top = 1.1 + 1.55 * Math.max(0, 1 - Math.abs(u) * 1.25) ** 1.3;
    if (Math.abs(u) < 0.1) continue;
    p.push(...candle(u * 1.5 + hand.off(0.05), top - 0.06, -0.5 + hand.off(0.14), hand.range(0.05, 0.09), hand.range(0.16, 0.42), 920 + i, i % 3 === 0));
  }
  p.push(...run(0, 1.12, -0.06, 3.1, 0.95, 13, 940), ...vigil(-1.95, 0, 0.18, 0.7, 0.3, 4, 941, 1.2), ...vigil(1.95, 0, 0.2, 0.7, 0.3, 4, 942, 1.2));
  // Two tall stands lift their flames over the mound.
  for (const s of [-1, 1]) {
    p.push(iron(turned([[0.26, 0], [0.24, 0.06], [0.05, 0.14], [0.04, 1.9], [0.08, 1.96], [0.2, 2.06], [0, 2.06]], 7)).translate(2.05 * s, 0, -0.45), ...candle(2.05 * s, 2.05, -0.45, 0.11, 0.3, 945 + s));
  }
  return join(p);
}

/** Shop: a chandler's alcove, tapers drying in rows over the vat. */
function chandlery(): Geo {
  const p: Geo[] = [...footing(2.4, 1.7, 1000),
    ...pier(-2.0, -0.6, 1.9, 0.52, 1001, { shafts: false }), ...pier(2.0, -0.6, 1.9, 0.52, 1011, { shafts: false }),
    paint(block(3.6, 2.9, 0.2), surface({ base: 0x3a2f36, mottle: 0x1d1620 })).translate(0, 0, -1.35),
    ...vault(0, 2.35, -0.6, 2.0, 1020, { depth: 0.6, thick: 0.4, rise: 0.6 }),
    // The counter, a coffin lid on two skull-carved blocks.
    put(paint(block(2.5, 0.16, 0.62, { chamfer: 0.05, wear: 0.02, seed: 5 }), surface({ base: 0x7a5f44, mottle: 0x46331f, mottleSize: 5, edge: 0.4 })), [-0.35, 0.86, 0.02]),
    stone(block(0.42, 0.88, 0.5, { chamfer: 0.05, wear: 0.02, seed: 1030 }), 1030, { foot: 0.3 }).translate(-1.3, 0, 0), stone(block(0.42, 0.88, 0.5, { chamfer: 0.05, wear: 0.02, seed: 1031 }), 1031, { foot: 0.3 }).translate(0.6, 0, 0),
    // The vat, still warm.
    metal(turned([[0, 0.3], [0.3, 0.32], [0.46, 0.55], [0.44, 0.9], [0.52, 0.98], [0.44, 0.98], [0.4, 0.88], [0, 0.88]], 11), 1040).translate(1.45, 0, -0.1),
    put(paint(turned([[0.41, 0], [0, 0.02]], 11), glowing(0xffc98a, 0.7)), [1.45, 0.9, -0.1]),
    put(paint(blob([0.3, 0.12, 0.3], { detail: 1, lump: 0.3 }), glowing(0xff9a4c, 0.8)), [1.45, 0.1, -0.1]),
  ];
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.4; p.push(iron(limb([[1.45 + Math.cos(a) * 0.4, 0, -0.1 + Math.sin(a) * 0.4], [1.45 + Math.cos(a) * 0.34, 0.45, -0.1 + Math.sin(a) * 0.34]], [0.04, 0.04], { sides: 4, rings: 1 }))); }
  // Tapers hung by their wicks from two rods.
  const hand = new Hand(1050);
  for (const [y, z, n] of [[2.35, -0.95, 9], [2.0, -0.45, 8]] as const) {
    p.push(iron(limb([[-1.65, y + 0.06, z], [0, y, z], [1.65, y + 0.06, z]], [0.03, 0.03, 0.03], { sides: 4, rings: 3 })));
    for (let i = 0; i < n; i++) {
      const x = -1.4 + (i / (n - 1)) * 2.8 + hand.off(0.05), l = hand.range(0.4, 0.75);
      p.push(wax(turned([[0, -l], [0.055, -l * 0.94], [0.045, -l * 0.3], [0.012, 0], [0, 0.02]], 5, { wobble: 0.15, seed: i }), 1060 + i, 0).translate(x, y - 0.02, z));
    }
  }
  p.push(...vigil(-0.4, 1.02, 0.0, 1.7, 0.3, 6, 1070, 1.15), skull([-1.35, 1.2, 0.02], 0.19, [0, 0.4, 0], 1071, true), ...candle(-1.35, 1.34, 0.0, 0.07, 0.16, 1072), ...run(-0.6, 1.02, 0.32, 1.2, 0.5, 6, 1073));
  p.push(...vigil(-2.0, 2.6, -0.5, 0.7, 0.4, 4, 1080), ...vigil(2.0, 2.6, -0.5, 0.7, 0.4, 4, 1081));
  return join(p);
}

/** Secret: a well curbed with skulls; what the choir sang to is still down there. */
function boneWell(): Geo {
  const p: Geo[] = [
    stone(rock(1.2, { seed: 1101, cuts: 13, detail: 3, squash: 0.95 }), 1101, { dust: 0.7, crease: 18 }).scale(1.25, 1.15, 0.7).translate(0, 0.2, -1.05),
    ...vault(0, 1.15, -0.28, 0.95, 1110, { depth: 0.4, thick: 0.3, rise: 1.05 }),
    hole(1.7, 1.9, [0, 0.4, -0.3], [0, 0, 0], true),
    stone(turned([[0.98, 0], [1.02, 0.1], [0.86, 0.2], [0.86, 0.62], [0.62, 0.62], [0.6, 0.3]], 14, { wobble: 0.05, seed: 1120 }), 1120, { foot: 0.3 }).translate(0, 0, -0.1),
    put(paint(turned([[0.64, 0], [0.3, 0.03], [0, 0.02]], 12), glowing(VIOLET, 0.95)), [0, 0.42, -0.1]),
  ];
  for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2; p.push(skull([Math.cos(a) * 0.74, 0.78, -0.1 + Math.sin(a) * 0.74], 0.19, [0.1, Math.PI / 2 - a, 0], 1130 + i)); }
  p.push(...chain([0, 0.6, -0.1], [0.02, 2.15, -0.2], 0.06), ...vigil(-1.4, 0.0, 0.2, 0.7, 0.3, 4, 1150), ...vigil(1.4, 0, 0.2, 0.7, 0.3, 4, 1151), ...vigil(0, 2.4, -0.3, 0.8, 0.2, 3, 1152));
  return join(p);
}

/** Boss: the frame of the great bell. The bell is gone, and what carries it now stands in the room. */
function bellFrame(): Geo {
  const p: Geo[] = [
    ...footing(4.3, 2.6, 1200),
    stone(block(5.0, 0.4, 2.4, { chamfer: 0.08, wear: 0.05, seed: 1201 }), 1201, { dust: 0.6, foot: 0.3 }).translate(0, 0, -1.3),
    ...pier(-1.9, -1.2, 3.7, 0.95, 1210, { y: 0.3, sides: 10 }), ...pier(1.9, -1.2, 3.7, 0.95, 1220, { y: 0.3, sides: 10 }),
    dark(block(3.0, 4.7, 0.2)).translate(0, 0.3, -2.3),
    ...vault(0, 4.75, -1.2, 1.9, 1230, { depth: 0.9, thick: 0.5, rise: 0.95 }),
    // The beam it hung from, snapped, its chains torn.
    put(paint(limb([[-2.0, 0, 0], [-0.8, 0.06, 0.02], [0.35, -0.1, 0]], [0.24, 0.23, 0.15], { sides: 6, rings: 6, knots: 0.2 }), surface({ base: 0x6b5238, mottle: 0x3a2a1a, edge: 0.3 })), [0.2, 4.35, -1.1]),
    ...chain([-0.35, 4.25, -0.95], [-0.42, 2.7, -0.85], 0.12), ...chain([0.35, 4.2, -0.95], [0.3, 3.35, -0.9], 0.12),
    // A piece of the bell where it struck.
    ...bell([0.35, 0.42, -0.35], 0.62, [0.5, 0.5, -0.9], 1240, true, 12),
  ];
  // The choir walls: three rows of hooded singers, faces turned to the room.
  for (const s of [-1, 1]) {
    for (let r = 0; r < 3; r++) {
      const y = r * 0.78, z = -0.62 - r * 0.42, w = 1.9;
      const cx = 3.75 * s;
      p.push(stone(block(w, 0.8 + y, 0.62, { chamfer: 0.05, wear: 0.03, seed: 1250 + r }), 1250 + r, { tone: 0.95 - r * 0.06, dust: 0.6, foot: r ? 0 : 0.4 }).translate(cx, 0, z));
      for (let i = 0; i < 3; i++) {
        const x = cx + (i - 1) * 0.6 + (r % 2) * 0.12;
        p.push(put(shroud([[0, 0.25, 0.2, 0, 0.2], [0.34, 0.23, 0.18, 0, 0.14], [0.52, 0.16, 0.16, 0.03, 0.06], [0.72, 0.15, 0.17, 0.05, 0.02], [0.84, 0.01, 0.01, 0.0, 0]], 6, 1260 + r * 3 + i, { light: mul(CLOTH, 1.05 - r * 0.1), dark: CLOTH_DARK }), [x, 0.78 + y, z + 0.02], [0.08, -0.2 * s, 0]));
        p.push(hole(0.17, 0.24, [x - 0.02 * s, 0.78 + y + 0.63, z + 0.22], [0.1, -0.2 * s, 0]));
      }
    }
    p.push(...vigil(3.7 * s, 0, 0.1, 1.7, 0.3, 6, 1280 + s, 1.3), ...vigil(1.9 * s, 4.7, -1.1, 1.0, 0.6, 4, 1290 + s, 1.3), ...run(1.9 * s, 4.75, -0.35, 1.1, 1.5, 5, 1300 + s), ...vigil(1.0 * s, 0.4, -0.3, 0.7, 0.3, 4, 1310 + s, 1.3));
  }
  p.push(skull([-0.62, 0.62, -0.25], 0.24, [0, 0.4, 0.2], 1320, true), skull([-1.0, 0.58, -0.5], 0.2, [0, 0.1, -0.2], 1321));
  return join(p);
}

export const CATACOMB_LANDMARKS = {
  'cata.stair': stair,
  'cata.ossuary': ossuary,
  'cata.mourner': mourner,
  'cata.chainedBell': chainedBell,
  'cata.candleNiche': candleNiche,
  'cata.choirStalls': choirStalls,
  'cata.reliquaryTomb': reliquaryTomb,
  'cata.waxAltar': waxAltar,
  'cata.chandlery': chandlery,
  'cata.boneWell': boneWell,
  'cata.bellFrame': bellFrame,
} as const;

// ---------------------------------------------------------------- the cavern beyond (render/boundaryView.ts)

const CAVE = { base: 0x5f5666, mottle: 0x443d4e, moss: 0x7d7280, foot: 0x362f42 };
const cave = (g: Geo, seed: number, tone = 1): Geo => paint(g, surface({ base: mul(CAVE.base, tone), mottle: mul(CAVE.mottle, tone), mottleSize: 1.4, moss: CAVE.moss, mossCover: 0.45, foot: CAVE.foot, footHeight: 1.1, edge: 0.3, seed }), 16);

/** The flooded cavern around the rooms, by boundary kind (data/boundary.ts). Each stays inside its kind's planned extent. */
export const CATACOMB_BOUNDARY: Record<string, (fine: boolean) => Geo> = {
  'cata.rockwall': (fine) => {
    // A house of the dead cut from the cavern wall: rough rock behind, a worked front with a gable and a dark door.
    const w = fine ? 0.09 : 0;
    const p = [
      cave(block(2.3, 2.5, 1.5, { chamfer: 0.24, wear: w * 1.6, taper: 0.14, seed: 301 }), 301).translate(-0.05, -0.1, -0.28),
      cave(block(1.5, 1.9, 1.15, { chamfer: 0.24, wear: w * 1.6, taper: 0.3, seed: 302 }), 302, 1.1).translate(-0.32, 2.2, -0.35),
      cave(block(0.95, 1.5, 0.95, { chamfer: 0.2, wear: w, taper: 0.4, seed: 303 }), 303, 1.05).translate(0.72, 1.6, -0.3),
      ...(fine ? [stone(block(1.5, 0.2, 0.42, { chamfer: 0.05, wear: w * 0.4, seed: 304 }), 304, { tone: 0.46, dust: 0 }).translate(0.05, 1.62, 0.52),
      put(stone(block(0.95, 0.17, 0.4, { chamfer: 0.04, seed: 305 }), 305, { tone: 0.5, dust: 0 }), [-0.3, 1.92, 0.52], [0, 0, 0.42]),
      put(stone(block(0.95, 0.17, 0.4, { chamfer: 0.04, seed: 306 }), 306, { tone: 0.5, dust: 0 }), [0.42, 1.92, 0.52], [0, 0, -0.42])] : []),
      hole(0.66, 1.25, [0.05, 0.12, 0.6], [0, 0, 0], true),
    ];
    if (fine) for (const s of [-1, 1]) p.push(stone(block(0.24, 1.7, 0.3, { chamfer: 0.04, wear: w * 0.3, seed: 307 + s }), 307, { tone: 0.48, dust: 0, foot: 0.8 }).translate(0.05 + 0.55 * s, 0, 0.52));
    return join(p);
  },
  'cata.stalagmite': (fine) => join([
    cave(limb([[0, -0.1, 0], [0.05, 1.0, 0.02], [-0.04, 2.3, 0], [0.02, 3.75, 0.02]], [0.58, 0.4, 0.22, 0.02], { sides: fine ? 8 : 5, rings: fine ? 8 : 4, ridge: 0.14, ridges: 4, twist: 0.3, knots: 0.2, seed: 311 }), 311),
    cave(limb([[0.58, -0.1, 0.3], [0.62, 0.8, 0.3], [0.56, 2.0, 0.26]], [0.33, 0.19, 0.015], { sides: fine ? 7 : 4, rings: fine ? 6 : 3, ridge: 0.14, ridges: 3, knots: 0.2, seed: 312 }), 312, 1.12),
    cave(limb([[-0.5, -0.1, -0.25], [-0.52, 0.6, -0.25], [-0.46, 1.4, -0.22]], [0.26, 0.15, 0.015], { sides: 5, rings: fine ? 5 : 3, knots: 0.2, seed: 313 }), 313, 0.95),
  ]),
  'cata.scree': (fine) => {
    const p = [
      cave(rock(0.5, { seed: 321, cuts: 9, detail: fine ? 2 : 1, squash: 0.62 }), 321, 1.15),
      cave(rock(0.32, { seed: 322, cuts: 8, detail: 1, squash: 0.7 }), 322, 1.25).translate(0.58, 0, 0.24),
      put(femur(0.62, 0.05, 323, fine), [0.15, 0.5, 0.2], [0, 0.6, 0.2]),
    ];
    if (fine) p.push(skull([-0.42, 0.2, 0.32], 0.17, [0, -0.3, 0.2], 324), put(femur(0.5, 0.045, 325), [-0.2, 0.1, -0.45], [0, -0.7, 0]));
    return join(p);
  },
  'cata.fissure': (fine) => join([
    dark(limb([[-1.05, 0.02, 0], [-0.3, 0.03, 0.1], [0.35, 0.03, -0.08], [1.05, 0.02, 0.02]], [0.03, 0.2, 0.17, 0.02], { sides: 4, rings: 5, flat: 0.25 })),
    cave(rock(0.3, { seed: 331, cuts: 8, detail: fine ? 1 : 0, squash: 0.7 }), 331, 1.1).translate(-0.8, 0, 0.3),
    cave(rock(0.26, { seed: 332, cuts: 8, detail: fine ? 1 : 0, squash: 0.7 }), 332, 1.2).translate(0.8, 0, -0.26),
  ]),
};
