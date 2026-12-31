import * as THREE from 'three';
import { block, blob, Hand, join, limb, noise3, paint, plate, put, rock, surface, turned, type Paint, type Vec3 } from '../sculpt';
import { chain, hole, mul, skull } from './catacombKit';
import { glowing } from './forestKit';
import { masonry } from './masonry';

/**
 * The Crimson Citadel's building pieces (docs/visual-overhaul/BIOME_REDESIGN.md §7): battlements of rose-grey granite,
 * black iron with worn edges, heavy crimson cloth, and armor that stands guard with nobody in it. Every function
 * returns one painted geometry, origin at floor level. `fine` false builds the lighter Low-preset version.
 */
type Geo = THREE.BufferGeometry;

const GRANITE = 0x8a7a7a;
const GRANITE_DARK = 0x5b4d52;
const ASH = 0xa89c98;
const FOOT = 0x261d24;
const IRON = 0x686472;
const IRON_DARK = 0x36333f;
const STEEL = 0xa7a3ae;
const OAK = 0x74523a;
const OAK_DARK = 0x3a271c;
const CLOTH = 0xa62034;
const CLOTH_DARK = 0x3a0b16;
const GOLD = 0xc2944f;
const CLOT = 0x471019;
const BLOOD = 0xff2a3c;
const WARD = 0x8fb4ff;
const EMBER = 0xff8a48;

export const stone = (g: Geo, seed: number, o: { tone?: number; ash?: number; foot?: number; crease?: number } = {}): Geo => paint(g, surface({
  base: mul(GRANITE, o.tone ?? 1), mottle: mul(GRANITE_DARK, o.tone ?? 1), mottleSize: 2.4, moss: ASH, mossCover: o.ash ?? 0.2, edge: 0.5, foot: FOOT, footHeight: o.foot ?? 0, seed,
}), o.crease);
export const iron = (g: Geo, seed = 1, tone = 1, crease = 32): Geo => paint(g, surface({ base: mul(IRON, tone), mottle: IRON_DARK, mottleSize: 3, moss: 0x6b4038, mossCover: 0.18, edge: 0.95, seed }), crease);
const steel = (g: Geo, seed = 1): Geo => paint(g, surface({ base: STEEL, mottle: 0x5d5a66, mottleSize: 4, edge: 0.5, seed }));
export const oak = (g: Geo, seed: number, tone = 1): Geo => paint(g, surface({ base: mul(OAK, tone), mottle: mul(OAK_DARK, tone), mottleSize: 5, edge: 0.45, seed }));
const gold = (g: Geo, seed = 1): Geo => paint(g, surface({ base: GOLD, mottle: 0x6d4a28, mottleSize: 5, edge: 0.5, seed }));
const clot = (g: Geo, seed: number): Geo => paint(g, surface({ base: CLOT, mottle: 0x1d070c, mottleSize: 4, edge: 0.35, seed }), 60);
const dark = (g: Geo): Geo => paint(g, 0x0c080c);
const tmp = new THREE.Color();
const lit = (g: Geo, color: number, strength: number): Geo => paint(g, glowing(color, strength));
/** Light that varies over the piece: `k` (0–1) at a point moves from `low` to `high`. */
const litFrom = (g: Geo, low: number, high: number, strength: number, k: (p: THREE.Vector3) => number): Geo => {
  const a = glowing(low, strength), b = glowing(high, strength);
  const c = new THREE.Color();
  return paint(g, (p, n, out) => { a(p, n, out); b(p, n, c); out.lerp(c, Math.min(1, Math.max(0, k(p)))); }, 80);
};

// ---------------------------------------------------------------- the vocabulary of the fortress

/** A plain box, base at y = 0: 12 triangles, for bars, teeth and slats too small for a chamfer. */
function box(w: number, h: number, d: number): Geo {
  const g = new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  return g;
}

/** Convex flat shape facing +z. */
function flat(pts: ReadonlyArray<readonly [number, number]>): Geo {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap(([x, y]) => [x, y, 0]), 3));
  g.setIndex(Array.from({ length: pts.length - 2 }, (_, i) => [0, i + 1, i + 2]).flat());
  return g;
}

/** The Regents' mark: a drop under three spikes, `s` tall, centered. */
function mark(at: Vec3, s: number, rot: Vec3 = [0, 0, 0], color = GOLD): Geo[] {
  const shapes = [
    flat([[0, -0.5], [0.17, -0.36], [0.2, -0.2], [0.13, -0.02], [0, 0.2], [-0.13, -0.02], [-0.2, -0.2], [-0.17, -0.36]]),
    flat([[-0.07, 0.29], [0.07, 0.29], [0, 0.62]]), flat([[0.13, 0.24], [0.25, 0.14], [0.36, 0.46]]), flat([[-0.25, 0.14], [-0.13, 0.24], [-0.36, 0.46]]),
  ];
  return shapes.map((g) => put(paint(g, color), at, rot, s));
}

/**
 * Heavy cloth hung from y = 0: `folds` run down it and deepen toward the hem. `cut`: how the hem ends.
 * The valleys are dark, so it reads as cloth in any light.
 */
function cloth(w: number, h: number, seed: number, o: { folds?: number; deep?: number; cut?: 'tail' | 'point' | 'torn' | 'plain'; cols?: number; rows?: number; tone?: number } = {}): Geo {
  const { folds = 3, deep = 0.07, cut = 'tail', cols = 9, rows = 6, tone = 1 } = o;
  const hand = new Hand(seed);
  const shift = hand.range(0, 6);
  const torn = Array.from({ length: cols + 1 }, () => hand.range(0.62, 1));
  const phase = (u: number, v: number) => u * folds * Math.PI * 2 + shift + v * 0.9;
  const pos: number[] = [];
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
    const u = c / cols - 0.5, a = Math.abs(u) * 2;
    const end = cut === 'tail' ? 0.8 + 0.2 * a : cut === 'point' ? 1 - 0.22 * a : cut === 'torn' ? torn[c] : 1;
    const v = (r / rows) * end;
    pos.push(u * w * (1 - 0.05 * Math.sin(v * Math.PI)), -v * h, deep * (0.25 + 0.75 * v) * Math.sin(phase(u, v)));
  }
  const at = (r: number, c: number) => r * (cols + 1) + c;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(Array.from({ length: rows * cols }, (_, i) => { const r = Math.floor(i / cols), c = i % cols; return [at(r, c), at(r + 1, c), at(r + 1, c + 1), at(r, c), at(r + 1, c + 1), at(r, c + 1)]; }).flat());
  const light = new THREE.Color(mul(CLOTH, tone)), low = new THREE.Color(mul(CLOTH_DARK, tone));
  return paint(g, (p, _n, out) => {
    const v = -p.y / h, u = p.x / w;
    const ridge = 0.5 + 0.5 * Math.sin(phase(u, v));
    out.copy(low).lerp(light, 0.16 + 0.78 * ridge * (1 - 0.35 * v) + 0.12 * (noise3(p.x * 3, p.y * 3, 0, seed) - 0.5));
    // A gold thread along the sides.
    if (cols > 6 && Math.abs(u) > 0.44) out.lerp(new THREE.Color(GOLD), 0.42);
  }, 70);
}

/** A banner on its bar, top at (x, y, z), facing +z. */
function banner(x: number, y: number, z: number, w: number, h: number, seed: number, o: { cut?: 'tail' | 'point' | 'torn'; sign?: boolean; tone?: number; cols?: number; rows?: number } = {}): Geo[] {
  return [
    iron(put(limb([[-w * 0.62, 0, 0], [w * 0.62, 0, 0]], [0.035, 0.035], { sides: 5, rings: 1 }), [x, y, z])),
    ...[-1, 1].map((s) => gold(turned([[0, -0.07], [0.065, 0], [0, 0.09]], 5)).translate(x + s * w * 0.64, y, z)),
    put(cloth(w, h, seed, o), [x, y - 0.02, z + 0.03]),
    ...(o.sign === false ? [] : mark([x, y - h * 0.4, z + 0.12], w * 0.62)),
  ];
}

const flame = (x: number, y: number, z: number, r: number, color = EMBER): Geo[] => [
  put(lit(turned([[0, 0], [r * 0.62, r * 0.5], [r * 0.45, r * 1.3], [0, r * 2.5]], 6, { wobble: 0.15, seed: 3 }), color, 1.0), [x, y, z]),
  put(lit(turned([[0, 0], [r * 0.34, r * 0.4], [0, r * 1.5]], 5), color, 0.8), [x + r * 0.5, y - r * 0.05, z + r * 0.2]),
];

/** An iron basket of fire. `tall`: height of the bowl. */
export function brazier(x: number, y: number, z: number, tall: number, r: number, color = EMBER, fine = true): Geo[] {
  const out: Geo[] = [
    iron(turned([[r * 0.35, tall - r * 0.5], [r * 0.8, tall - r * 0.25], [r, tall + r * 0.25], [r * 0.82, tall + r * 0.25], [r * 0.6, tall - r * 0.05], [0, tall - r * 0.05]], fine ? 7 : 5), 5).translate(x, y, z),
    ...flame(x, y + tall, z, r * 0.72, color).slice(0, fine ? 2 : 1),
  ];
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5; out.push(iron(limb([[x + Math.cos(a) * r * 1.05, y, z + Math.sin(a) * r * 1.05], [x + Math.cos(a) * r * 0.3, y + tall * 0.55, z + Math.sin(a) * r * 0.3], [x + Math.cos(a) * r * 0.75, y + tall, z + Math.sin(a) * r * 0.75]], [0.035, 0.03, 0.03], { sides: fine ? 4 : 3, rings: fine ? 3 : 2 }))); }
  if (fine) for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; out.push(iron(turned([[0.032, 0], [0, r * 0.62]], 4)).translate(x + Math.cos(a) * r * 0.92, y + tall + r * 0.22, z + Math.sin(a) * r * 0.92)); }
  return out;
}

/** A torch on a bracket in the wall behind it. */
const torch = (x: number, y: number, z: number, s = 1): Geo[] => [
  iron(limb([[x, y - 0.32 * s, z - 0.22 * s], [x, y - 0.12 * s, z], [x, y + 0.05 * s, z]], [0.035 * s, 0.04 * s, 0.055 * s], { sides: 4, rings: 3 })),
  iron(turned([[0.05, 0], [0.15, 0.1], [0.17, 0.2], [0, 0.16]].map(([a, b]) => [a * s, b * s] as const), 6)).translate(x, y, z),
  ...flame(x, y + 0.14 * s, z, 0.13 * s),
];

/** A tall wooden shaft with a leaf of steel. */
export function pike(at: Vec3, h: number, rot: Vec3, seed = 1): Geo[] {
  return [
    oak(limb([[0, 0, 0], [0, h * 0.8, 0]], [0.032, 0.028], { sides: 4, rings: 1 }), seed),
    steel(plate(h * 0.2, [0.045, 0.1, 0.06, 0.005], 0.035, { cols: 2 }), seed).translate(0, h * 0.79, 0),
    iron(turned([[0.05, 0], [0.05, 0.08]], 5)).translate(0, h * 0.77, 0),
  ].map((g) => put(g, at, rot));
}

/** A sword, point down at the origin, `h` tall to the pommel. */
function greatsword(at: Vec3, h: number, rot: Vec3 = [0, 0, 0], lined = false): Geo[] {
  const b = h * 0.74;
  const out = [
    steel(plate(b, [0.008, h * 0.026, h * 0.032, h * 0.034, h * 0.036], h * 0.022, { cols: 2 }), 3),
    iron(block(h * 0.27, h * 0.032, h * 0.05, { chamfer: h * 0.008 }), 4).translate(0, b, 0),
    oak(turned([[h * 0.016, 0], [h * 0.02, h * 0.1], [h * 0.016, h * 0.19]], 6), 5, 0.6).translate(0, b + h * 0.03, 0),
    gold(turned([[0, 0], [h * 0.03, h * 0.022], [0, h * 0.05]], 6), 6).translate(0, h * 0.95, 0),
  ];
  if (lined) out.push(lit(flat([[-h * 0.005, h * 0.12], [h * 0.005, h * 0.12], [h * 0.006, b], [-h * 0.006, b]]), BLOOD, 0.85).translate(0, 0, h * 0.0125));
  return out.map((g) => put(g, at, rot));
}

/** A shield, its point at the origin, facing +z. */
export const shield = (at: Vec3, h: number, rot: Vec3, seed: number, tone = 1): Geo[] => [
  iron(plate(h, [0.03, 0.27, 0.38, 0.42, 0.4].map((v) => v * h), h * 0.09, { bow: h * 0.1 }), seed),
  paint(plate(h * 0.84, [0.03, 0.24, 0.35, 0.38, 0.36].map((v) => v * h * 0.86), h * 0.07, { bow: h * 0.09 }), surface({ base: mul(CLOTH, 0.8 * tone), mottle: CLOTH_DARK, mottleSize: 6, edge: 0.4, seed })).translate(0, h * 0.09, h * 0.05),
  gold(box(h * 0.055, h * 0.72, h * 0.03), seed).translate(0, h * 0.14, h * 0.16),
  gold(turned([[h * 0.1, 0], [h * 0.07, h * 0.05], [0, h * 0.09]], 6), seed).rotateX(Math.PI / 2).translate(0, h * 0.58, h * 0.16),
].map((g) => put(g, at, rot));

/** A closed helm of radius `r`, looking toward +z; `eyes` lights its slit. */
function helm(at: Vec3, r: number, rot: Vec3, seed: number, eyes = false): Geo[] {
  const shell = turned([[0.7, -1.05], [0.98, -0.85], [1.04, -0.2], [0.98, 0.42], [0.62, 0.92], [0, 1.12]].map(([a, b]) => [a * r, b * r] as const), 8, { wobble: 0.02, seed });
  const slit = flat([[-0.62 * r, 0.0], [0, -0.09 * r], [0.62 * r, 0.0], [0.62 * r, 0.17 * r], [0, 0.12 * r], [-0.62 * r, 0.17 * r]]);
  return [
    iron(shell.rotateY(Math.PI / 8), seed, 1.1, 24),
    iron(block(0.17 * r, 1.75 * r, 0.24 * r, { chamfer: 0.05 * r }), seed, 1.3).translate(0, -0.82 * r, 0.98 * r),
    (eyes ? lit(slit, BLOOD, 1.0) : dark(slit)).translate(0, 0.08 * r, 1.035 * r),
    iron(plate(1.1 * r, [0.09, 0.2, 0.17, 0.02].map((v) => v * r), 0.1 * r, { cols: 1 }), seed, 1.2).rotateY(Math.PI / 2).translate(0, 0.7 * r, -0.1 * r),
  ].map((g) => put(g, at, rot));
}

/** Merlons from x0 to x1 on a ledge at height y. */
function merlons(x0: number, x1: number, y: number, z: number, n: number, seed: number, o: { w?: number; h?: number; d?: number } = {}): Geo[] {
  const { w = 0.36, h = 0.4, d = 0.5 } = o;
  return Array.from({ length: n }, (_, i) => stone(block(w, h, d, { chamfer: 0.045, wear: 0.025, taper: 0.06, seed: seed + i }), seed + i, { tone: 0.92 + ((i * 3) % 4) * 0.06, ash: 0.5 }).translate(n === 1 ? (x0 + x1) / 2 : x0 + ((x1 - x0) * i) / (n - 1), y, z));
}

/** Rows of dressed blocks filling w × h, face at z. Joints break from row to row. */
function courses(cx: number, y: number, z: number, w: number, h: number, d: number, rows: number, per: number, seed: number, foot = 0.5): Geo[] {
  const hand = new Hand(seed);
  const out: Geo[] = [];
  const rh = h / rows;
  for (let r = 0; r < rows; r++) {
    const cuts = [0, ...Array.from({ length: per - 1 }, (_, i) => (i + 1 + (r % 2 ? 0.28 : -0.12) + hand.off(0.1)) / per), 1];
    for (let i = 0; i < per; i++) {
      const bw = (cuts[i + 1] - cuts[i]) * w;
      const k = seed + r * 9 + i;
      out.push(stone(block(bw * 1.015, rh * 1.02, d + hand.off(0.06), { chamfer: 0.04, wear: 0.02, seed: k }), k, { tone: hand.range(0.74, 1), ash: r === rows - 1 ? 0.5 : 0.12, foot: r ? 0 : foot }).translate(cx - w / 2 + (cuts[i] + cuts[i + 1]) * 0.5 * w, y + r * rh, z - d / 2));
    }
  }
  return out;
}

/** A square tower: battered foot, dressed courses, a corbelled head and four merlons. Front face at z + w/2. */
function keep(x: number, z: number, w: number, h: number, seed: number, o: { fine?: boolean; rows?: number; crown?: boolean; y?: number } = {}): Geo[] {
  const { fine = true, rows = 4, crown = true, y = 0 } = o;
  const hand = new Hand(seed);
  const wear = fine ? 0.03 : 0;
  const out: Geo[] = [stone(block(w * 1.22, h * 0.2, w * 1.22, { chamfer: 0.05, wear, taper: 0.12, seed }), seed, { tone: 0.84, foot: 0.6 })];
  for (let i = 0; i < rows; i++) {
    const rh = (h * 0.8) / rows;
    out.push(stone(block(w * (1 + hand.off(0.025)), rh * 1.03, w * (1 + hand.off(0.025)), { chamfer: 0.05, wear, seed: seed + i + 1 }), seed + i + 1, { tone: hand.range(0.8, 1.02), ash: 0.15 }).translate(0, h * 0.18 + i * rh, 0));
  }
  if (crown) {
    out.push(stone(block(w * 1.3, 0.2, w * 1.3, { chamfer: 0.06, wear, taper: -0.1, seed: seed + 11 }), seed + 11, { tone: 1.06, ash: 0.5 }).translate(0, h - 0.04, 0));
    for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) out.push(stone(block(w * 0.4, 0.34, w * 0.4, { chamfer: 0.04, wear, seed: seed + 12 + a }), seed + 12 + a, { ash: 0.6 }).translate(a * w * 0.44, h + 0.14, b * w * 0.44));
  }
  return out.map((g) => g.translate(x, y, z));
}

/** The wedge stones of a round arch, spring line at y. */
function arch(cx: number, y: number, z: number, r: number, seed: number, o: { depth?: number; thick?: number; rise?: number; n?: number; to?: number } = {}): Geo[] {
  const { depth = 0.6, thick = 0.36, rise = 1, to = 1 } = o;
  const n = o.n ?? Math.max(7, Math.round(r * 5));
  const out: Geo[] = [];
  for (let i = 0; i < n * to; i++) {
    const a = ((i + 0.5) / n) * Math.PI;
    const key = i === (n - 1) / 2;
    out.push(put(stone(block(((Math.PI * r) / n) * 1.12, thick * (key ? 1.35 : 1), depth * (key ? 1.12 : 1), { chamfer: 0.04, wear: 0.015, taper: -0.12, seed: seed + i }), seed + i, { tone: key ? 1.12 : 0.86 + ((i * 5) % 4) * 0.06 }), [cx + Math.cos(a) * r, y + Math.sin(a) * r * rise, z], [0, 0, a - Math.PI / 2]));
  }
  return out;
}

/** Iron bars crossed over an opening, spiked at the foot. */
function grate(cx: number, y: number, z: number, w: number, h: number, bars: number, rows: number, arched = 0): Geo[] {
  const out: Geo[] = [];
  for (let i = 0; i < bars; i++) {
    const u = (i / (bars - 1)) * 2 - 1;
    const top = h + arched * Math.sqrt(Math.max(0, 1 - u * u));
    out.push(iron(turned([[0, 0], [0.055, 0.16], [0.045, 0.2], [0.045, top]], 4), i, 1.15).translate(cx + (u * w) / 2, y, z));
  }
  for (let r = 0; r < rows; r++) out.push(iron(box(w + 0.1, 0.08, 0.07), r, 1.05).translate(cx, y + 0.42 + (r * (h - 0.45)) / Math.max(1, rows - 1), z + 0.03));
  return out;
}

/** A toothed iron wheel facing +z. */
function gear(at: Vec3, r: number, teeth: number, turn: number, seed: number, d = 0.2): Geo[] {
  const p: Geo[] = [
    iron(turned([[r * 0.7, -d / 2], [r * 0.9, -d / 2], [r * 0.9, d / 2], [r * 0.7, d / 2], [r * 0.7, -d / 2]], 20), seed, 1.05).rotateX(Math.PI / 2),
    iron(turned([[0, -d * 0.8], [r * 0.2, -d * 0.8], [r * 0.2, d * 0.7], [r * 0.1, d], [0, d]], 8), seed + 1, 1.2).rotateX(Math.PI / 2),
  ];
  for (let i = 0; i < teeth; i++) { const a = turn + (i / teeth) * Math.PI * 2; p.push(iron(put(box(r * 0.17, r * 0.2, d * 0.9), [Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86, 0], [0, 0, a - Math.PI / 2]), seed + i, 1.1)); }
  for (let i = 0; i < 5; i++) { const a = turn + (i / 5) * Math.PI * 2; p.push(iron(put(box(r * 0.13, r * 0.58, d * 0.5), [Math.cos(a) * r * 0.16, Math.sin(a) * r * 0.16, 0], [0, 0, a - Math.PI / 2]), seed + i)); }
  return p.map((g) => put(g, at));
}

/** Blood that has run down a face from (x, y): dark ropes, the freshest still lit. */
function bleed(x: number, y: number, z: number, w: number, len: number, n: number, seed: number, litShare = 0.4): Geo[] {
  const hand = new Hand(seed);
  return Array.from({ length: n }, (_, i) => {
    const px = x + ((i + 0.5) / n - 0.5) * w + hand.off(0.04);
    const l = len * hand.range(0.4, 1);
    const g = limb([[px, y, z - 0.03], [px + hand.off(0.03), y - l * 0.6, z], [px, y - l, z]], [0.045, 0.026, 0.045], { sides: 4, rings: 3, flat: 0.6 });
    return i / n < litShare ? lit(g, BLOOD, 0.6) : clot(g, seed + i);
  });
}

/** The worked ground under a piece that opens the wall. */
const footing = (halfWidth: number, depth: number, seed: number): Geo[] => [
  stone(block(halfWidth * 2, 0.6, depth, { chamfer: 0.06, wear: 0.03, seed }), seed, { tone: 0.8 }).translate(0, -0.5, -depth / 2 + 0.05),
];

/** One of the sworn: a suit of armor twice a man's size, empty but for the light in its seams. Faces +z. */
function sworn(at: Vec3, s: number, seed: number, kneel: boolean): Geo[] {
  const hip = kneel ? 0.95 : 1.5;
  const lean = kneel ? 0.16 : 0;
  const p: Geo[] = [];
  const leg = (side: number, path: Vec3[], knee: Vec3) => {
    p.push(iron(limb(path, [0.25, 0.23, 0.17, 0.2, 0.15], { sides: 7, rings: 7, seed: seed + side }), seed + 1));
    p.push(iron(put(turned([[0.24, 0], [0.22, 0.1], [0.1, 0.2], [0, 0.24]], 7), knee, [Math.PI / 2 - 0.3, 0, 0]), seed, 1.25));
    const foot = path[path.length - 1];
    p.push(iron(block(0.3, 0.2, 0.56, { chamfer: 0.06, taper: 0.2, seed }), seed + 2, 1.05).translate(foot[0], Math.max(0, foot[1] - 0.12), foot[2] + 0.1));
  };
  if (kneel) {
    leg(-1, [[-0.28, hip, -0.1], [-0.4, 1.02, 0.3], [-0.42, 0.98, 0.55], [-0.4, 0.5, 0.52], [-0.4, 0.12, 0.5]], [-0.42, 0.98, 0.62]);
    leg(1, [[0.28, hip, -0.1], [0.38, 0.5, 0.2], [0.4, 0.2, 0.38], [0.4, 0.15, -0.1], [0.4, 0.14, -0.55]], [0.4, 0.2, 0.42]);
  } else for (const k of [-1, 1]) leg(k, [[0.26 * k, hip, 0], [0.3 * k, 1.05, 0.05], [0.32 * k, 0.8, 0.07], [0.32 * k, 0.4, 0], [0.33 * k, 0.12, 0]], [0.32 * k, 0.8, 0.13]);
  const torso: Geo[] = [
    // Skirt of plates, waist, breast.
    iron(turned([[0.56, -0.38], [0.52, -0.1], [0.38, 0.12], [0.4, 0.24]], 10, { wobble: 0.05, seed }), seed + 3, 0.95).scale(1, 1, 0.78),
    iron(turned([[0.38, 0.2], [0.44, 0.42], [0.6, 0.78], [0.6, 1.0], [0.42, 1.18], [0, 1.22]], 10, { wobble: 0.02, seed }), seed + 4, 1.08, 28).scale(1, 1, 0.72),
    paint(plate(0.92, [0.06, 0.17, 0.2, 0.2], 0.03, { bow: 0.04 }), surface({ base: CLOTH, mottle: CLOTH_DARK, mottleSize: 4 })).translate(0, -0.62, 0.47),
    ...mark([0, 0.74, 0.475], 0.42, [-0.12, 0, 0]),
    // The seam: what moves it shows at the waist and the throat.
    lit(turned([[0.395, 0.17], [0.4, 0.215]], 10), BLOOD, 0.75).scale(1.03, 1, 0.8),
    ...helm([0, 1.5, 0.1], 0.27, [0.14, 0, 0], seed + 5, true),
  ];
  for (const k of [-1, 1]) {
    torso.push(iron(put(turned([[0.36, -0.16], [0.37, 0.02], [0.27, 0.2], [0, 0.29]], 8), [0.66 * k, 1.02, 0], [0, 0, -0.4 * k]), seed + 6, 1.2), iron(put(turned([[0.08, 0], [0.05, 0.2], [0, 0.42]], 5), [0.78 * k, 1.2, 0], [0, 0, -0.55 * k]), seed, 1.3));
    // Both hands on the pommel of a sword that stands in front of it.
    torso.push(iron(limb([[0.66 * k, 0.95, 0.02], [0.74 * k, 0.55, 0.25], [0.6 * k, 0.42, 0.5], [0.12 * k, 0.46, 0.72]], [0.19, 0.17, 0.165, 0.12], { sides: 6, rings: 6 }), seed + 7), iron(blob([0.14, 0.12, 0.13], { detail: 0, lump: 0 }), seed + 8, 1.2).translate(0.08 * k, 0.47, 0.74));
  }
  p.push(...torso.map((g) => put(g, [0, hip, -0.08], [lean, 0, 0])));
  // The sword reaches from the hands to the ground.
  const grip = hip + 0.46 - lean * 0.3;
  p.push(...greatsword([0, 0, 0.72 + lean * 0.4], grip * 1.06, [0, 0, 0], true));
  p.push(put(cloth(1.15, hip + 0.6, seed + 9, { cut: 'torn', cols: 8, rows: 4, deep: 0.1, tone: 0.8 }), [0, hip + 0.95, -0.5], [-0.12, 0, 0]));
  return p.map((g) => put(g, at, [0, 0, 0], s));
}

// ---------------------------------------------------------------- repeated pieces

const wall = masonry({
  stone: GRANITE, mottle: GRANITE_DARK, crust: 0xb8aca6, crustAmount: 0.6, foot: FOOT,
  cliff: { stone: 0x6b5a60, mottle: 0x46383f, foot: 0x2c2028 },
  onLow: () => [stone(box(0.4, 0.09, 0.8), 9, { tone: 1.04, ash: 0.5 }).translate(-0.2, 0.43, 0)],
  // A drain cut in the fortress's foot, and what has been running out of it.
  onCliff: (depth) => [hole(0.42, 0.48, [0.08, depth * 0.52, 0.52], [0, 0, 0], true), iron(box(0.05, 0.4, 0.03)).translate(0.0, depth * 0.52, 0.53), iron(box(0.05, 0.4, 0.03)).translate(0.16, depth * 0.52, 0.53),
    clot(limb([[0.08, depth * 0.55, 0.5], [0.08, depth * 0.5, 0.58], [0.06, depth * 0.1, 0.62]], [0.09, 0.08, 0.05], { sides: 4, rings: 3 }), 7)],
});
export const { wallLow, cliff } = wall;

/** An arrow slit with its dressed frame on a face turned by `a`; `z` is the face. */
const slit = (a: number, y: number, z: number, fine: boolean): Geo[] => [
  dark(box(0.1, 0.62, 0.02)).translate(0, y, z), dark(box(0.3, 0.09, 0.02)).translate(0, y + 0.27, z),
  ...(fine ? [stone(block(0.46, 0.1, 0.1, { chamfer: 0.02 }), 14, { tone: 1.14, ash: 0.6 }).translate(0, y - 0.12, z - 0.02)] : []),
].map((g) => g.rotateY(a));

/**
 * A battlement over one tile: 1.5 m of dressed granite and a merlon, so a line of tiles reads as a fortress wall. The
 * second kind carries a buttress and an arrow slit on the two faces the camera sees (never turned: LevelKit.square).
 */
export function wallHigh(buttress: boolean, fine: boolean): Geo {
  const wear = fine ? 0.02 : 0;
  const top = stone(block(0.62, 0.38, 0.62, { chamfer: 0.05, wear, taper: 0.1, seed: 27 }), 27, { tone: 1.05, ash: 0.65 }).translate(0, 1.42, 0);
  const ledge = stone(block(1.1, 0.16, 1.1, { chamfer: 0.04, wear, seed: 26 }), 26, { tone: 1.0, ash: 0.55 }).translate(0, 1.28, 0);
  if (!buttress) {
    const p = [
      stone(block(1.08, 0.44, 1.08, { chamfer: 0.05, wear, taper: 0.05, seed: 21 }), 21, { tone: 0.76, foot: 0.4 }).translate(0, -0.02, 0),
      stone(block(0.56, 0.46, 1.02, { chamfer: 0.035, wear, seed: 22 }), 22, { tone: 0.9 }).translate(-0.23, 0.41, 0), stone(block(0.48, 0.46, 1.03, { chamfer: 0.035, wear, seed: 23 }), 23, { tone: 0.8 }).translate(0.27, 0.41, 0),
      ...(fine ? [stone(block(1.02, 0.43, 0.42, { chamfer: 0.035, wear, seed: 24 }), 24, { tone: 0.85 }).translate(0, 0.86, -0.3), stone(block(1.03, 0.43, 0.6, { chamfer: 0.035, wear, seed: 25 }), 25, { tone: 0.95 }).translate(0, 0.86, 0.22)] : [stone(block(1.02, 0.43, 1.02, { chamfer: 0.035 }), 24, { tone: 0.88 }).translate(0, 0.86, 0)]),
      ledge, top,
    ];
    return join(p);
  }
  const p = [
    stone(block(1.02, 1.3, 1.02, { chamfer: 0.04, wear, seed: 31 }), 31, { tone: 0.82, foot: 0.45 }),
    // Sloping feet on both faces.
    stone(block(0.3, 1.12, 0.36, { chamfer: 0.04, wear, taper: 0.3, seed: 32 }), 32, { tone: 0.98, foot: 0.3 }).translate(-0.3, 0, 0.46),
    stone(block(0.36, 1.12, 0.3, { chamfer: 0.04, wear, taper: 0.3, seed: 33 }), 33, { tone: 0.98, foot: 0.3 }).translate(0.46, 0, 0.3),
    ...slit(0, 0.42, 0.53, fine).map((g) => g.translate(0.16, 0, 0)), ...slit(Math.PI / 2, 0.42, 0.53, fine).map((g) => g.translate(0, 0, -0.16)),
    ledge, top,
  ];
  return join(p);
}

/** Around the rooms: a square keep with its banner, or a round watchtower whose slate roof has started to fall. */
export function ring(kind: 0 | 1, fine: boolean): Geo {
  if (!kind) {
    const p = keep(0, 0, 0.98, 3.2, 41, { fine, rows: fine ? 4 : 2 }).map((g) => g.translate(0, -0.1, 0));
    for (const a of fine ? [0, Math.PI / 2, Math.PI, -Math.PI / 2] : [0, Math.PI / 2]) p.push(dark(box(0.12, 0.5, 0.02)).translate(0, 1.3, 0.51).rotateY(a));
    if (fine) for (const a of [0, Math.PI]) p.push(put(cloth(0.58, 1.5, 43 + a, { cols: 5, rows: 3, tone: 0.95, deep: 0.05 }), [0, 0, 0]).translate(0, 2.92, 0.6).rotateY(a));
    return join(p);
  }
  // Open to the sky: a round tower whose roof burned, its beams still leaning on the wall.
  const n = fine ? 7 : 5;
  const p: Geo[] = [
    stone(turned([[0.92, 0], [0.8, 0.35], [0.66, 0.55], [0.63, 1.3], [0.69, 1.35], [0.69, 1.47], [0.62, 1.53], [0.6, 2.35], [0.88, 2.7], [0.88, 3.0], [0.62, 3.0], [0.6, 2.62]], fine ? 10 : 7, { wobble: 0.03, seed: 51 }), 51, { foot: 0.6, crease: 26, ash: 0.35 }).translate(0, -0.1, 0),
    oak(turned([[0.64, 2.66], [0, 2.68]], fine ? 10 : 7), 57, 0.5),
  ];
  for (let i = 0; i < n; i++) {
    if (i === 2) continue;
    p.push(stone(block(0.42, i === 4 ? 0.2 : 0.42, 0.3, { chamfer: 0.04, wear: fine ? 0.03 : 0, seed: 52 + i }), 52 + i, { ash: 0.6, tone: 1.02 }).translate(0, 2.86, 0.74).rotateY((i / n) * Math.PI * 2));
  }
  if (fine) {
    for (const a of [0.4, 2.6, 4.6]) p.push(dark(box(0.12, 0.46, 0.03)).translate(0, 1.62, 0.6).rotateY(a));
    for (const [a, h] of [[0.9, 3.7], [2.2, 3.3], [3.4, 3.9]]) p.push(oak(limb([[0, 2.6, 0.55], [0.05, h, -0.1]], [0.06, 0.035], { sides: 4, rings: 1 }), 60, 0.55).rotateY(a));
  }
  return join(p);
}

/** First obstacle: a fallen merlon with what its defenders dropped. */
export function rubble(fine: boolean): Geo {
  const p: Geo[] = [
    put(stone(block(0.78, 0.6, 0.66, { chamfer: 0.07, wear: fine ? 0.05 : 0, seed: 61 }), 61, { foot: 0.2, ash: 0.4 }), [-0.22, -0.03, -0.12], [0.08, 0.5, 0.1]),
    put(stone(rock(0.36, { seed: 62, cuts: 8, detail: fine ? 2 : 1, squash: 0.8 }), 62, { foot: 0.2, tone: 0.9 }), [0.42, 0, 0.2]),
  ];
  if (fine) p.push(...shield([0.1, -0.02, 0.5], 0.62, [-0.42, 0.35, 0.22], 63), ...helm([-0.42, 0.17, 0.46], 0.17, [0.3, -0.5, 0.5], 64), ...pike([-0.62, 0.02, 0.62], 1.3, [0.12, 0.3, -1.32], 65));
  return join(p);
}

/** Second obstacle: siege stores, an iron-bound chest under stacked stone shot. */
export function stores(fine: boolean): Geo {
  const p: Geo[] = [
    oak(block(1.02, 0.56, 0.82, { chamfer: 0.03, wear: fine ? 0.01 : 0, seed: 71 }), 71),
    oak(block(1.08, 0.1, 0.88, { chamfer: 0.025, seed: 72 }), 72, 1.18).translate(0, 0.55, 0),
  ];
  for (const x of fine ? [-0.36, 0.36] : [0]) p.push(iron(box(0.13, 0.68, 0.94), 73, 1.1).translate(x, 0, 0));
  if (fine) p.push(iron(block(0.24, 0.24, 0.08, { chamfer: 0.03 }), 74, 1.3).translate(0, 0.36, 0.43), iron(box(1.1, 0.07, 0.9), 75, 1.0).translate(0, 0.02, 0));
  const ball = (x: number, y: number, z: number, r: number, k: number) => stone(blob([r, r, r], { detail: fine ? 1 : 0, lump: 0.05, seed: k }), k, { tone: 1.05, crease: 50 }).translate(x, y, z);
  p.push(ball(-0.24, 0.82, -0.08, 0.2, 76), ball(0.2, 0.82, -0.12, 0.2, 77));
  if (fine) p.push(ball(-0.02, 0.8, 0.22, 0.18, 78));
  return join(p);
}

/** A stub of bastion: a squat granite post with an iron collar and a ring to chain things to. */
export function post(fine: boolean): Geo {
  const wear = fine ? 0.025 : 0;
  const p: Geo[] = [
    stone(block(1.0, 0.3, 1.0, { chamfer: 0.06, wear, taper: 0.1, seed: 81 }), 81, { tone: 0.84, foot: 0.3 }),
    stone(block(0.74, 0.5, 0.74, { chamfer: 0.1, wear, seed: 82 }), 82, { tone: 0.96 }).translate(0, 0.27, 0),
    stone(block(0.72, 0.5, 0.72, { chamfer: 0.1, wear, seed: 83 }), 83, { tone: 0.88 }).translate(0, 0.76, 0),
    stone(block(0.96, 0.18, 0.96, { chamfer: 0.05, wear, taper: -0.06, seed: 84 }), 84, { tone: 1.08, ash: 0.5 }).translate(0, 1.22, 0),
  ];
  if (fine) {
    p.push(iron(block(0.82, 0.13, 0.82, { chamfer: 0.03 }), 85, 1.15).translate(0, 0.7, 0));
    for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) p.push(stone(block(0.32, 0.24, 0.32, { chamfer: 0.035, wear, seed: 86 + a }), 86 + a, { ash: 0.6 }).translate(a * 0.3, 1.38, b * 0.3));
    for (const a of [0, Math.PI / 2]) { const t = new THREE.TorusGeometry(0.12, 0.026, 3, 7); t.deleteAttribute('uv'); t.deleteAttribute('normal'); p.push(iron(t, 88, 1.3).translate(0, 0.62, 0.44).rotateY(a)); }
  } else p.push(stone(block(0.5, 0.24, 0.5, { chamfer: 0.05 }), 86, { ash: 0.6 }).translate(0, 1.38, 0));
  return join(p);
}

/** A breastwork along local x: one crenel and one merlon per tile, so neighbors read as one parapet. */
export function parapet(fine: boolean): Geo {
  const wear = fine ? 0.015 : 0;
  const p: Geo[] = [
    stone(block(1.02, 0.2, 0.8, { chamfer: 0.035, wear: 0, taper: 0.04, seed: 91 }), 91, { tone: 0.8, foot: 0.2 }),
    stone(block(0.54, 0.44, 0.6, { chamfer: 0.03, wear, seed: 92 }), 92, { tone: 0.92 }).translate(-0.24, 0.18, 0),
    stone(block(0.5, 0.44, 0.6, { chamfer: 0.03, wear, seed: 93 }), 93, { tone: 0.84 }).translate(0.26, 0.18, 0),
    stone(block(1.03, 0.12, 0.74, { chamfer: 0.03, wear, seed: 94 }), 94, { tone: 1.08, ash: 0.5 }).translate(0, 0.6, 0),
    stone(block(0.52, 0.34, 0.52, { chamfer: 0.045, wear: wear * 2, taper: 0.08, seed: 95 }), 95, { tone: 1.02, ash: 0.6 }).translate(0, 0.7, 0),
  ];
  if (fine) for (const a of [0, Math.PI]) {
    p.push(...[iron(plate(0.46, [0.012, 0.13, 0.18, 0.18], 0.04, { cols: 1 }), 96, 1.2), paint(plate(0.38, [0.01, 0.1, 0.14, 0.14], 0.03, { cols: 1 }), surface({ base: 0x7c1a2a, mottle: CLOTH_DARK, mottleSize: 6 })).translate(0, 0.045, 0.02), gold(turned([[0.045, 0], [0, 0.04]], 5), 97).rotateX(Math.PI / 2).translate(0, 0.27, 0.035)]
      .map((g) => g.translate(0, 0.11, 0.33).rotateY(a)));
  }
  return join(p);
}

/** Ward-fire: a small iron basket whose blue flame keeps the watch awake. */
export function wardFire(fine: boolean): Geo {
  return join(brazier(0, 0, 0, 0.5, 0.17, WARD, fine));
}

/** A spent crossbow bolt on the floor. */
export function bolt(fine: boolean): Geo {
  return join([
    paint(limb([[-0.16, 0.025, 0], [0.14, 0.03, 0]], [0.018, 0.016], { sides: fine ? 4 : 3, rings: 1 }), 0x6d5140),
    paint(turned([[0.034, 0], [0, 0.11]], 3), STEEL).rotateZ(-Math.PI / 2).translate(0.13, 0.03, 0),
  ]);
}

/** Sealed door, one tile: a portcullis with its teeth in the floor. Runs along local x. */
export function portcullis(fine: boolean): Geo {
  const p: Geo[] = [];
  const n = fine ? 5 : 3;
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * 1.0;
    p.push(iron(turned([[0.05, 0], [0.05, 1.42], [0.085, 1.46], [0, 1.78]], fine ? 5 : 4), 101 + i, 1.25).translate(x, 0, 0));
    if (fine) for (const y of [0.34, 1.02]) p.push(iron(turned([[0.055, 0], [0, 0.05]], 5), 102, 1.6).rotateX(Math.PI / 2).translate(x, y + 0.05, 0.075));
  }
  for (const y of fine ? [0.34, 1.02] : [0.7]) p.push(iron(block(1.04, 0.12, 0.13, { chamfer: 0.02, wear: 0 }), 110, 1.1).translate(0, y, 0));
  return join(p);
}

/** Blood raised from the floor and clotted into a pillar: Lady Hemora's maze, one tile. */
export function clotBlock(): Geo {
  // Fills its tile, so neighbours run together into one wall; the crest and the runs hide the seam.
  const wet: Paint = (p, n, out) => {
    out.set(0x4a0a16).lerp(tmp.set(0x781323), Math.min(1, Math.max(0, n.y * 0.7 + (p.y - 0.7) * 0.5))).lerp(tmp.set(0x2c0710), 0.75 * noise3(p.x * 3, p.y * 2, p.z * 3, 121) * (1 - Math.max(0, n.y)));
  };
  const hand = new Hand(122);
  const p: Geo[] = [paint(block(1.02, 0.86, 1.02, { chamfer: 0.1, wear: 0.05, seed: 121 }), wet)];
  // It rose in one wave and set: a crest of hooked tongues along the top, all bent the same way.
  for (const [x, z, h, r] of [[-0.3, -0.26, 0.34, 0.2], [0.12, -0.34, 0.5, 0.21], [0.34, 0.06, 0.32, 0.18], [-0.12, 0.2, 0.44, 0.22], [0.28, 0.36, 0.26, 0.15], [-0.38, 0.32, 0.22, 0.14]]) {
    p.push(paint(limb([[x, 0.72, z], [x + 0.02, 0.8 + h * 0.5, z + 0.02], [x + 0.12, 0.68 + h, z + 0.1], [x + 0.24, 0.64 + h, z + 0.2]], [r, r * 0.72, r * 0.4, 0.012], { sides: 5, rings: 4, seed: Math.round(h * 90) }), wet, 50));
  }
  // Runs down the two faces the camera sees, and the light still moving inside them.
  for (const turn of [0, Math.PI / 2]) {
    for (const x of [-0.36, -0.06, 0.27]) {
      const l = hand.range(0.4, 0.78);
      p.push(paint(limb([[x, 0.84, 0.42], [x, 0.76, 0.52], [x + 0.02, 0.84 - l * 0.7, 0.52], [x + 0.02, 0.84 - l, 0.52]], [0.09, 0.085, 0.045, 0.075], { sides: 4, rings: 4, seed: 7 }), wet, 60).rotateY(turn));
    }
    const vein = flat([[-0.24, 0.12], [-0.19, 0.1], [-0.12, 0.42], [-0.17, 0.56], [-0.13, 0.7], [-0.19, 0.72], [-0.23, 0.54], [-0.18, 0.42]]);
    p.push(litFrom(vein, 0x7a0818, 0xff3040, 0.6, (v) => 1 - Math.abs(v.y - 0.45) * 1.8).translate(0, 0, 0.535).rotateY(turn));
    p.push(litFrom(flat([[0.4, 0.2], [0.44, 0.2], [0.42, 0.44], [0.46, 0.64], [0.42, 0.64], [0.385, 0.44]]), 0x7a0818, 0xff3040, 0.55, (v) => 1 - Math.abs(v.y - 0.45) * 2).translate(0, 0, 0.535).rotateY(turn));
  }
  return join(p);
}

// ---------------------------------------------------------------- focal pieces (front +z, wall line at z = 0)

/** Start: the gatehouse. Its portcullis came down behind the hero. */
function gatehouse(): Geo {
  const p: Geo[] = [...footing(2.8, 1.6, 200),
    ...keep(-1.85, -0.62, 1.12, 3.15, 201, { rows: 4 }), ...keep(1.85, -0.62, 1.12, 3.15, 221, { rows: 4 }),
    dark(block(2.7, 3.2, 0.2)).translate(0, 0, -1.2),
    ...arch(0, 1.75, -0.5, 1.12, 240, { depth: 0.75, thick: 0.4, n: 9 }),
    ...[-1, 1].map((s) => stone(block(0.36, 1.8, 0.74, { chamfer: 0.05, wear: 0.02, seed: 250 + s }), 250 + s, { tone: 0.9, foot: 0.5 }).translate(1.12 * s, 0, -0.5)),
    stone(block(2.7, 0.52, 0.72, { chamfer: 0.05, wear: 0.02, seed: 255 }), 255, { tone: 0.94 }).translate(0, 3.0, -0.6),
    ...merlons(-0.85, 0.85, 3.5, -0.6, 3, 256),
    ...grate(0, 0, -0.42, 1.7, 1.75, 7, 4, 0.95),
    // The Regents' shield on the keystone.
    ...shield([0, 2.75, -0.08], 0.95, [-0.06, 0, 0], 260),
    ...torch(-1.02, 1.75, 0.12, 1.25), ...torch(1.02, 1.75, 0.12, 1.25),
  ];
  for (const s of [-1, 1]) p.push(...banner(1.85 * s, 2.95, 0.02, 0.82, 1.95, 265 + s), ...chain([0.62 * s, 2.9, -0.1], [1.3 * s, 2.6, 0.02], 0.05));
  p.push(...helm([-0.75, 0.16, 0.35], 0.2, [0.2, 0.5, 0.35], 270), ...pike([0.2, 0.05, 0.42], 1.7, [0.05, 0.2, -1.5], 271));
  return join(p);
}

/** Combat: a stretch of the inner wall between buttresses, under three long banners. */
function bannerWall(): Geo {
  const p: Geo[] = [...footing(2.95, 1.2, 300),
    ...courses(0, 0, -0.35, 5.5, 3.0, 0.6, 4, 4, 301),
    stone(block(5.75, 0.2, 0.86, { chamfer: 0.05, wear: 0.03, seed: 340 }), 340, { tone: 1.06, ash: 0.5 }).translate(0, 2.98, -0.6),
    ...merlons(-2.5, 2.5, 3.16, -0.6, 6, 341, { w: 0.46, h: 0.48 }),
    ...banner(0, 2.95, -0.1, 1.3, 2.55, 350, { cols: 13, rows: 7 }),
    ...banner(-1.85, 2.75, -0.1, 0.92, 1.95, 351, { cut: 'torn', cols: 10 }), ...banner(1.85, 2.75, -0.1, 0.92, 2.1, 352, { cut: 'point' }),
  ];
  for (const s of [-1, 1]) {
    p.push(stone(block(0.52, 2.5, 0.8, { chamfer: 0.06, wear: 0.03, taper: 0.22, seed: 360 + s }), 360 + s, { foot: 0.5 }).translate(0.98 * s, 0, -0.2), stone(block(0.62, 0.5, 0.95, { chamfer: 0.06, wear: 0.03, seed: 362 + s }), 362 + s, { tone: 0.86, foot: 0.4 }).translate(0.98 * s, 0, -0.12));
    p.push(...torch(0.98 * s, 1.72, 0.32, 1.25), ...shield([2.45 * s, 0.02, 0.1], 0.8, [-0.22, -0.2 * s, 0.1 * s], 365 + s));
  }
  p.push(...shield([-1.65, 0.0, 0.28], 0.72, [-0.35, 0.25, -0.18], 370, 0.8), ...pike([1.55, 0, 0.2], 2.0, [-0.18, 0, 0.1], 371), ...pike([1.75, 0, 0.18], 1.9, [-0.18, 0, -0.07], 372));
  return join(p);
}

/** Combat: a siege bow on its platform, still drawn, still aimed at whoever comes in. */
function siegeBow(): Geo {
  const p: Geo[] = [...footing(2.7, 2.0, 400),
    stone(block(4.2, 0.5, 1.9, { chamfer: 0.07, wear: 0.04, seed: 401 }), 401, { foot: 0.3 }).translate(0, 0, -0.95),
    ...courses(0, 0.4, -1.45, 4.6, 1.7, 0.5, 2, 4, 402, 0), ...merlons(-1.95, 1.95, 2.08, -1.7, 4, 420, { w: 0.6, h: 0.5 }),
  ];
  const w: Geo[] = [
    // Stock, slide and the two wheels of the winch.
    oak(block(0.4, 0.32, 2.5, { chamfer: 0.05, wear: 0.015, seed: 430 }), 430, 1.05).translate(0, 0, 0),
    oak(block(0.24, 0.14, 2.6, { chamfer: 0.03, seed: 431 }), 431, 1.3).translate(0, 0.3, 0.05),
    iron(block(0.52, 0.42, 0.22, { chamfer: 0.04 }), 432, 1.2).translate(0, -0.04, 0.92), iron(block(0.48, 0.38, 0.16, { chamfer: 0.04 }), 433, 1.1).translate(0, -0.02, -0.7),
    // The bolt: longer than a man.
    oak(limb([[0, 0.5, -0.7], [0, 0.5, 1.45]], [0.05, 0.05], { sides: 5, rings: 1 }), 434, 1.5), steel(plate(0.62, [0.07, 0.17, 0.09, 0.005], 0.07, { cols: 2 }), 435).rotateX(Math.PI / 2).translate(0, 0.5, 1.4),
  ];
  for (const s of [-1, 1]) {
    w.push(iron(limb([[0.12 * s, 0.22, 1.02], [0.75 * s, 0.25, 1.12], [1.35 * s, 0.27, 0.9], [1.78 * s, 0.28, 0.45]], [0.17, 0.15, 0.11, 0.05], { sides: 6, rings: 9, flat: 0.75 }), 440, 1.15), gold(turned([[0.09, 0], [0.1, 0.06], [0, 0.16]], 6), 441).rotateZ(-1.2 * s).translate(1.76 * s, 0.28, 0.46));
    w.push(paint(limb([[1.76 * s, 0.28, 0.45], [0.05 * s, 0.42, -0.6]], [0.022, 0.022], { sides: 3, rings: 1 }), 0xc9bba0));
    w.push(...gear([0.34 * s, 0.12, -1.0], 0.34, 8, 0.2, 445, 0.1).map((g) => g.translate(-0.34 * s, -0.12, 1).rotateY(Math.PI / 2).translate(0.34 * s, 0.12, -1)));
  }
  p.push(...w.map((g) => put(g, [0, 1.38, -0.78], [0.1, 0, 0], 0.86)));
  // Trestle.
  for (const s of [-1, 1]) p.push(oak(limb([[0.12 * s, 1.42, -0.5], [0.72 * s, 0.45, -0.1]], [0.1, 0.12], { sides: 5, rings: 1 }), 450), oak(limb([[0.12 * s, 1.42, -0.9], [0.6 * s, 0.45, -1.3]], [0.1, 0.12], { sides: 5, rings: 1 }), 451));
  p.push(oak(block(1.7, 0.16, 0.2, { chamfer: 0.03, seed: 452 }), 452).translate(0, 0.62, -0.18));
  // A sheaf of spare bolts, a heap of shot, a fire to light them by.
  for (let i = 0; i < 4; i++) p.push(...pike([-1.95 + i * 0.2, 0.4, -0.35 - (i % 2) * 0.14], 1.75 - (i % 3) * 0.14, [-0.2, 0, 0.08 - i * 0.06], 460 + i));
  for (const [x, y, z] of [[1.55, 0.7, -0.3], [1.95, 0.7, -0.42], [1.74, 0.7, -0.72], [1.75, 1.03, -0.46], [1.35, 0.2, 0.3]] as const) p.push(stone(blob([0.23, 0.22, 0.23], { detail: 1, lump: 0.05, seed: 470 }), 470, { tone: 1.06, crease: 50 }).translate(x, y, z));
  p.push(...brazier(-1.25, 0, 0.42, 0.62, 0.24));
  return join(p);
}

/** Combat and event: one of the sworn, kneeling on its sword since the last order it was given. */
function colossus(): Geo {
  const p: Geo[] = [...footing(1.95, 1.8, 500),
    stone(block(3.2, 0.36, 1.8, { chamfer: 0.07, wear: 0.04, seed: 501 }), 501, { foot: 0.3 }).translate(0, 0, -0.85),
    stone(block(2.6, 0.3, 1.5, { chamfer: 0.07, wear: 0.04, seed: 502 }), 502, { tone: 1.05 }).translate(0, 0.34, -0.85),
    ...sworn([0, 0.62, -0.95], 1.28, 510, true),
    ...brazier(-1.55, 0.3, -0.15, 0.55, 0.2), ...brazier(1.55, 0.3, -0.15, 0.55, 0.2),
    ...bleed(0, 0.62, -0.05, 1.1, 0.4, 5, 530, 0.6),
    paint(plate(0.5, [0.55, 0.6, 0.5], 0.04, { cols: 2 }), surface({ base: 0x4a454f, mottle: 0x2a262e, edge: 0.7 })).translate(0, 0.02, 0.06),
  ];
  return join(p);
}

/** A watch post for rooms with little wall to spare: an arrow slit, a shield over crossed pikes, a torch. */
function watchPost(): Geo {
  return join([...footing(1.15, 1.1, 600),
    ...keep(0, -0.62, 1.35, 2.0, 601, { rows: 3, crown: false }),
    stone(block(1.75, 0.2, 1.4, { chamfer: 0.05, wear: 0.03, seed: 610 }), 610, { tone: 1.08, ash: 0.5 }).translate(0, 1.96, -0.62),
    ...merlons(-0.6, 0.6, 2.14, -0.3, 2, 611, { w: 0.42, h: 0.42 }),
    ...pike([-0.62, 0.35, 0.16], 2.0, [-0.04, 0, -0.5], 620), ...pike([0.62, 0.35, 0.2], 2.0, [-0.04, 0, 0.5], 621),
    ...shield([0, 0.62, 0.2], 0.92, [-0.05, 0, 0], 622),
    ...torch(0.78, 1.35, 0.28, 1.2),
  ]);
}

/** Elite: the winch that raises the gate. The Executioner has been feeding it. */
function winch(): Geo {
  const p: Geo[] = [...footing(3.0, 1.6, 700),
    ...courses(0, 0, -1.05, 5.2, 3.0, 0.5, 4, 3, 701), ...merlons(-2.2, 2.2, 3.0, -1.3, 4, 730, { w: 0.6, h: 0.45 }),
    stone(block(5.4, 0.34, 1.35, { chamfer: 0.06, wear: 0.03, seed: 735 }), 735, { foot: 0.25 }).translate(0, 0, -0.7),
  ];
  // Frame of iron-bound timber.
  for (const x of [-2.15, 0.62, 2.3]) p.push(oak(block(0.3, 3.0, 0.32, { chamfer: 0.04, wear: 0.02, seed: 740 }), 740).translate(x, 0.3, -0.62), iron(box(0.36, 0.12, 0.38), 741, 1.2).translate(x, 1.0, -0.62), iron(box(0.36, 0.12, 0.38), 742, 1.2).translate(x, 2.6, -0.62));
  p.push(oak(block(4.9, 0.32, 0.36, { chamfer: 0.05, wear: 0.02, seed: 743 }), 743, 1.1).translate(0.08, 3.22, -0.62));
  p.push(...gear([-0.78, 1.72, -0.3], 1.22, 16, 0, 750, 0.24), ...gear([1.42, 1.28, -0.3], 0.92, 12, 0.13, 780, 0.24));
  // The drum, its chain, and the stone that hangs from it.
  p.push(iron(turned([[0, -0.4], [0.3, -0.4], [0.3, -0.34], [0.2, -0.3], [0.2, 0.3], [0.3, 0.34], [0.3, 0.4], [0, 0.4]], 9), 800).rotateX(Math.PI / 2).translate(-0.78, 1.72, -0.6));
  p.push(...chain([2.3, 3.2, -0.25], [2.3, 1.75, -0.2], 0.085), ...chain([-2.15, 3.2, -0.25], [-2.15, 0.9, -0.2], 0.085));
  p.push(stone(block(0.7, 0.75, 0.6, { chamfer: 0.08, wear: 0.03, seed: 805 }), 805, { tone: 1.1 }).translate(2.32, 0.95, -0.18), iron(box(0.76, 0.12, 0.66), 806, 1.2).translate(2.32, 1.22, -0.18));
  // A lever as long as a pike, and what the teeth caught.
  p.push(iron(limb([[1.42, 1.28, -0.05], [0.7, 2.35, 0.1]], [0.07, 0.05], { sides: 5, rings: 1 }), 810, 1.3), ...bleed(-0.2, 1.35, -0.12, 0.5, 0.9, 3, 811, 0.7), put(cloth(0.55, 0.95, 812, { cut: 'torn', cols: 5, rows: 3 }), [0.33, 1.6, -0.12]));
  p.push(...torch(-2.15, 1.95, -0.2, 1.3), ...torch(0.62, 2.35, -0.2, 1.1), ...helm([-1.6, 0.54, -0.1], 0.2, [0.1, 0.4, 0.4], 815));
  return join(p);
}

/** Treasure: the Regents' own arms, in a vault nobody has robbed yet. */
function armory(): Geo {
  const p: Geo[] = [...footing(2.25, 1.8, 900),
    ...keep(-1.75, -0.8, 0.78, 2.5, 901, { rows: 3 }), ...keep(1.75, -0.8, 0.78, 2.5, 911, { rows: 3 }),
    paint(block(3.0, 3.2, 0.2), surface({ base: 0x4a3330, mottle: 0x241618 })).translate(0, 0, -1.45),
    ...arch(0, 1.95, -0.75, 1.32, 920, { depth: 0.6, thick: 0.36, n: 11 }),
    stone(block(3.2, 0.3, 1.5, { chamfer: 0.06, wear: 0.03, seed: 930 }), 930, { tone: 1.05, foot: 0.2 }).translate(0, 0, -0.75), stone(block(1.5, 0.36, 0.9, { chamfer: 0.05, wear: 0.02, seed: 931 }), 931, { tone: 1.12 }).translate(0, 0.28, -0.85),
    // Gilded armor on its stand.
    gold(turned([[0.28, 0], [0.24, 0.16], [0.34, 0.5], [0.4, 0.78], [0.26, 0.95], [0, 1.0]], 9, { wobble: 0.02 }), 940).scale(1, 1, 0.75).translate(0, 0.86, -0.85),
    ...helm([0, 2.12, -0.8], 0.24, [0.08, 0, 0], 941).map((g, i) => (i === 0 || i === 3 ? gold(g, 941) : g)),
    ...[-1, 1].map((s) => gold(put(turned([[0.24, -0.1], [0.22, 0.06], [0, 0.2]], 7), [0.42 * s, 1.66, -0.85], [0, 0, -0.45 * s]), 942)),
    ...mark([0, 1.45, -0.54], 0.32, [0, 0, 0], 0x7a1424),
    put(cloth(1.3, 1.5, 943, { cut: 'plain', cols: 8, rows: 4, tone: 0.95 }), [0, 1.8, -1.12]),
  ];
  for (const s of [-1, 1]) {
    p.push(...greatsword([0.72 * s, 0.3, -0.95], 1.9, [0, 0, -0.12 * s]).map((g, i) => (i ? g : gold(g, 950))), ...shield([1.08 * s, 0.32, -0.45], 0.85, [-0.2, -0.3 * s, 0.05 * s], 951));
    // The doors, thrown open against the towers.
    p.push(put(iron(block(0.95, 2.3, 0.12, { chamfer: 0.03, seed: 952 }), 952), [1.72 * s, 0.05, -0.08], [0, 0.55 * s, 0]), put(iron(box(1.0, 0.13, 0.17), 953, 1.4), [1.72 * s, 0.6, -0.08], [0, 0.55 * s, 0]), put(iron(box(1.0, 0.13, 0.17), 954, 1.4), [1.72 * s, 1.7, -0.08], [0, 0.55 * s, 0]));
  }
  // Two chests, one open and shining.
  p.push(oak(block(0.78, 0.4, 0.5, { chamfer: 0.04, seed: 960 }), 960, 0.9).translate(-0.62, 0.02, 0.22), gold(box(0.82, 0.08, 0.54), 961).translate(-0.62, 0.3, 0.22), lit(box(0.62, 0.06, 0.36), 0xffc46a, 0.95).translate(-0.62, 0.4, 0.22), put(oak(block(0.8, 0.12, 0.5, { chamfer: 0.04, seed: 962 }), 962), [-0.62, 0.44, -0.04], [-1.15, 0, 0]));
  p.push(oak(block(0.7, 0.42, 0.46, { chamfer: 0.05, seed: 963 }), 963, 0.9).translate(0.6, 0.02, 0.25), gold(box(0.12, 0.46, 0.5), 964).translate(0.42, 0.02, 0.25), gold(box(0.12, 0.46, 0.5), 965).translate(0.78, 0.02, 0.25));
  p.push(...torch(-1.75, 1.7, -0.22, 1.1), ...torch(1.75, 1.7, -0.22, 1.1));
  return join(p);
}

/** Event: the altar where the bargain is renewed. Five iron talons hold up the basin's light. */
function bloodAltar(): Geo {
  const p: Geo[] = [...footing(2.45, 1.7, 1000),
    stone(block(4.2, 0.28, 1.7, { chamfer: 0.06, wear: 0.03, seed: 1001 }), 1001, { foot: 0.25 }).translate(0, 0, -0.85), stone(block(3.2, 0.28, 1.35, { chamfer: 0.06, wear: 0.03, seed: 1002 }), 1002, { tone: 1.05 }).translate(0, 0.27, -0.8),
    stone(block(1.7, 0.75, 0.8, { chamfer: 0.07, wear: 0.02, taper: -0.1, seed: 1003 }), 1003, { tone: 0.9 }).translate(0, 0.52, -0.62), stone(block(2.3, 0.22, 1.1, { chamfer: 0.06, wear: 0.03, seed: 1004 }), 1004, { tone: 1.15 }).translate(0, 1.24, -0.62),
    // The basin and what fills it.
    iron(turned([[0.3, 0], [0.62, 0.12], [0.74, 0.36], [0.6, 0.36], [0.5, 0.24], [0, 0.22]], 12), 1005, 1.15).scale(1.15, 1, 0.68).translate(0, 1.44, -0.62),
    litFrom(turned([[0.62, 0], [0.5, 0.015], [0.34, 0.03], [0.16, 0.05], [0, 0.06]], 14, { wobble: 0.12, seed: 4 }), 0x4a0410, 0xff4a40, 0.62, (p) => 0.15 + 0.85 * noise3(p.x * 4.5, 0, p.z * 4.5, 7) * (1 - Math.hypot(p.x, p.z) * 0.9)).scale(1.15, 1, 0.68).translate(0, 1.72, -0.62),
    ...bleed(0, 1.72, -0.06, 0.8, 0.95, 5, 1010, 0.6), ...bleed(0, 1.4, 0.0, 2.0, 0.7, 7, 1011, 0),
    // It runs down the steps to the room's edge.
    lit(flat([[-0.09, 0], [0.09, 0], [0.07, 0.55], [-0.07, 0.55]]), BLOOD, 0.55).rotateX(-Math.PI / 2).translate(0, 0.565, 0.02), lit(flat([[-0.11, 0], [0.11, 0], [0.09, 0.3], [-0.09, 0.3]]), BLOOD, 0.55).rotateX(-Math.PI / 2).translate(0, 0.29, 0.06),
    lit(box(0.18, 0.27, 0.02), BLOOD, 0.45).translate(0, 0.0, 0.05),
  ];
  // Talons.
  [-2, -1, 0, 1, 2].forEach((k) => {
    const x = k * 0.62, top = 3.5 - Math.abs(k) * 0.42;
    p.push(iron(limb([[x * 1.25, 0.5, -1.15], [x * 1.7, 1.6, -1.4], [x * 1.5, top * 0.8, -1.15], [x * 0.7, top + 0.2, -0.6]], [0.28, 0.25, 0.17, 0.01], { sides: 6, rings: 10, ridge: 0.1, ridges: 3, seed: 1020 + k }), 1020 + k, 1.2));
    p.push(gold(turned([[0.29, 0], [0.32, 0.1], [0.27, 0.18]], 7), 1030).translate(x * 1.62, 1.25, -1.36));
  });
  for (const s of [-1, 1]) p.push(...brazier(1.85 * s, 0.2, -0.3, 0.75, 0.24), ...greatsword([1.05 * s, 0.28, -0.05], 1.35, [0.14, 0, 0.12 * s]));
  p.push(skull([-0.95, 1.6, -0.35], 0.15, [0, 0.3, 0], 1040, true), skull([0.92, 1.6, -0.3], 0.14, [0, -0.4, 0.1], 1041));
  return join(p);
}

/** Shop: the quartermaster's window. The garrison no longer draws rations, but somebody keeps the ledger. */
function quartermaster(): Geo {
  const p: Geo[] = [...footing(2.45, 1.7, 1100),
    ...keep(-2.0, -0.7, 0.74, 2.6, 1101, { rows: 3 }), ...keep(2.0, -0.7, 0.74, 2.6, 1111, { rows: 3 }),
    paint(block(3.4, 3.0, 0.2), surface({ base: 0x4c3a36, mottle: 0x221618 })).translate(0, 0, -1.4),
    stone(block(3.5, 0.5, 0.7, { chamfer: 0.05, wear: 0.03, seed: 1120 }), 1120, { ash: 0.4 }).translate(0, 2.7, -0.8), ...merlons(-1.1, 1.1, 3.2, -0.8, 3, 1121, { w: 0.5 }),
    // Counter.
    oak(block(3.0, 0.14, 0.72, { chamfer: 0.04, wear: 0.015, seed: 1130 }), 1130, 1.25).translate(0, 0.88, -0.02), oak(block(2.8, 0.88, 0.5, { chamfer: 0.03, seed: 1131 }), 1131, 0.85).translate(0, 0, -0.05),
    ...[-1.0, 0, 1.0].map((x) => iron(box(0.12, 0.9, 0.56), 1132, 1.2).translate(x, 0, -0.05)),
  ];
  // The awning: striped cloth on two spears.
  for (let i = 0; i < 7; i++) {
    const g = plate(1.15, [0.24, 0.24, 0.24, 0.24, 0.1], 0.03, { cols: 1, bow: 0.02 });
    p.push(put(paint(g, surface({ base: i % 2 ? 0xc9b594 : CLOTH, mottle: i % 2 ? 0x7f6a52 : CLOTH_DARK, mottleSize: 3 })), [-1.44 + i * 0.48, 2.72, -0.62], [1.95, 0, 0]));
  }
  for (const s of [-1, 1]) p.push(...pike([1.62 * s, 0, 0.36], 2.55, [0, 0, 0], 1140));
  // Arms on the back wall and on the counter.
  for (let i = 0; i < 4; i++) p.push(...greatsword([-1.05 + i * 0.5, 0.95, -1.22], 1.3, [0, 0, 0.04 * (i % 2 ? 1 : -1)]));
  p.push(...shield([1.15, 1.15, -1.2], 0.9, [0, 0, 0], 1150), ...helm([-1.05, 1.24, 0.02], 0.2, [0, 0.35, 0], 1151), ...helm([-0.55, 1.2, 0.05], 0.17, [0, -0.2, 0], 1152));
  p.push(paint(block(0.5, 0.08, 0.36, { chamfer: 0.015 }), 0xd0c09c).translate(0.2, 1.02, 0.05), gold(turned([[0.12, 0], [0.12, 0.05], [0, 0.05]], 7), 1153).translate(0.68, 1.02, 0.12), gold(turned([[0.09, 0], [0.09, 0.1], [0, 0.1]], 7), 1154).translate(0.85, 1.02, 0.0));
  p.push(oak(block(0.66, 0.5, 0.56, { chamfer: 0.04, seed: 1160 }), 1160).translate(-1.85, 0, 0.32), oak(turned([[0.24, 0], [0.3, 0.3], [0.24, 0.62], [0, 0.62]], 9), 1161, 1.1).translate(1.9, 0, 0.34), iron(turned([[0.29, 0.14], [0.305, 0.2]], 9), 1162, 1.2).translate(1.9, 0, 0.34), iron(turned([[0.305, 0.42], [0.285, 0.48]], 9), 1163, 1.2).translate(1.9, 0, 0.34));
  p.push(...torch(-2.0, 1.75, -0.16, 1.15), ...torch(2.0, 1.75, -0.16, 1.15), ...chain([0.35, 2.7, -0.3], [0.35, 2.3, -0.3], 0.04), lit(turned([[0, 0], [0.12, 0.08], [0.12, 0.26], [0, 0.34]], 6), 0xffb060, 1.0).translate(0.35, 1.96, -0.3));
  return join(p);
}

/** Secret: a cell nobody was meant to find. Its prisoner kept count, and the count still shines. */
function oubliette(): Geo {
  const p: Geo[] = [
    stone(rock(1.25, { seed: 1201, cuts: 13, detail: 3, squash: 0.95 }), 1201, { crease: 18, foot: 0.5 }).scale(1.25, 1.12, 0.7).translate(0, 0.15, -1.1),
    ...arch(0, 1.15, -0.25, 1.0, 1210, { depth: 0.5, thick: 0.36, n: 9 }), ...[-1, 1].map((s) => stone(block(0.36, 1.2, 0.5, { chamfer: 0.05, wear: 0.03, seed: 1220 + s }), 1220, { foot: 0.4 }).translate(1.0 * s, 0, -0.25)),
    hole(1.66, 2.0, [0, 0.02, -0.42], [0, 0, 0], true),
    stone(block(2.5, 0.2, 0.75, { chamfer: 0.05, wear: 0.03, seed: 1230 }), 1230, { tone: 1.05 }).translate(0, 0, -0.1),
  ];
  // Bars bent apart, from inside.
  for (const [x, b] of [[-0.62, -0.04], [-0.3, -0.24], [0.3, 0.26], [0.62, 0.05]]) p.push(iron(limb([[x, 0.15, -0.2], [x + b, 0.95, -0.12], [x, 1.95, -0.2]], [0.05, 0.05, 0.05], { sides: 5, rings: 5 }), 1240, 1.3));
  // Tally marks.
  for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) p.push(put(lit(box(0.035, 0.2, 0.02), WARD, 1.0), [-0.6 + i * 0.13 + (i > 2 ? 0.42 : 0), 0.62 + r * 0.34, -0.4], [0, 0, i % 3 === 2 ? 0.9 : 0.05]));
  p.push(skull([0.12, 0.5, -0.12], 0.2, [0.15, -0.2, 0.15], 1250, true), ...chain([0.95, 1.05, 0.05], [0.4, 0.3, 0.2], 0.055), ...chain([-0.95, 1.05, 0.05], [-0.55, 0.26, 0.24], 0.055));
  p.push(...brazier(-1.45, 0, 0.12, 0.5, 0.18, WARD), ...brazier(1.45, 0, 0.12, 0.5, 0.18, WARD));
  return join(p);
}

/** Boss: the Regents' seat. The window behind it is the only thing in the Citadel that was ever lit for beauty. */
function regentSeat(): Geo {
  const p: Geo[] = [...footing(4.5, 2.6, 1300),
    ...courses(0, 0, -1.9, 4.4, 3.1, 0.5, 3, 3, 1301),
    ...keep(-2.45, -1.75, 0.95, 4.6, 1320, { rows: 4 }), ...keep(2.45, -1.75, 0.95, 4.6, 1330, { rows: 4 }),
    // Three steps up to the seat.
    ...[0, 1, 2].map((i) => stone(block(4.4 - i * 0.9, 0.3, 2.3 - i * 0.5, { chamfer: 0.06, wear: 0.03, seed: 1340 + i }), 1340 + i, { tone: 0.92 + i * 0.08, foot: i ? 0 : 0.25 }).translate(0, i * 0.28, -1.15 - i * 0.12)),
    paint(plate(2.0, [0.42, 0.42, 0.42, 0.42], 0.03, { cols: 1 }), surface({ base: CLOTH, mottle: CLOTH_DARK, mottleSize: 3 })).rotateX(-1.2).translate(0, 0.12, 0.0),
    iron(block(1.3, 0.55, 0.9, { chamfer: 0.06, seed: 1350 }), 1350).translate(0, 0.85, -1.35), paint(block(1.0, 0.12, 0.8, { chamfer: 0.04 }), surface({ base: CLOTH, mottle: CLOTH_DARK, mottleSize: 5 })).translate(0, 1.38, -1.3),
  ];
  // The back of the seat: iron drops into a point, like a blade stood on its hilt.
  p.push(iron(plate(2.3, [0.55, 0.62, 0.66, 0.5, 0.02], 0.2, { cols: 2 }), 1351, 1.05).translate(0, 1.3, -1.75), paint(plate(1.35, [0.36, 0.42, 0.44, 0.3], 0.1, { cols: 2 }), surface({ base: CLOTH, mottle: CLOTH_DARK, mottleSize: 5 })).translate(0, 1.45, -1.63), ...mark([0, 2.25, -1.52], 0.7));
  for (const s of [-1, 1]) p.push(iron(block(0.2, 0.62, 0.85, { chamfer: 0.05, seed: 1352 }), 1352, 1.2).translate(0.68 * s, 1.35, -1.3), gold(turned([[0, 0], [0.13, 0.08], [0.09, 0.2], [0, 0.24]], 7), 1353).translate(0.68 * s, 1.95, -0.98));
  // The window: stone ring, iron tracery, panes of old blood.
  const wy = 4.5, wr = 1.32;
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + 0.1; p.push(put(stone(block(0.62, 0.36, 0.5, { chamfer: 0.045, wear: 0.015, taper: -0.1, seed: 1360 + i }), 1360 + i, { tone: 0.88 + (i % 3) * 0.08 }), [Math.cos(a) * wr, wy + Math.sin(a) * wr, -1.95], [0, 0, a - Math.PI / 2])); }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, b = ((i + 1) / 10) * Math.PI * 2, m = (a + b) / 2;
    const at = (r: number, t: number): [number, number] => [Math.cos(t) * r, Math.sin(t) * r];
    // Each pane is leaded in two: a pale heart, an old dark rim.
    const mid = 0.86;
    p.push(litFrom(flat([at(0.42, a + 0.1), at(mid, a + 0.06), at(mid, b - 0.06), at(0.42, b - 0.1)]), 0xb81428, 0xff7a4a, 0.72, (v) => (mid - Math.hypot(v.x, v.y)) * 2.1).translate(0, wy, -1.98));
    p.push(litFrom(flat([at(mid + 0.05, a + 0.05), at(1.24, a + 0.045), at(1.27, m), at(1.24, b - 0.045), at(mid + 0.05, b - 0.05)]), 0x4a0818, i % 2 ? 0xc01c34 : 0xf0383a, 0.66, (v) => 1.6 - Math.hypot(v.x, v.y)).translate(0, wy, -1.98));
    p.push(put(iron(box(0.09, 0.9, 0.08), 1380, 1.2), [Math.cos(a) * 0.38, wy + Math.sin(a) * 0.38, -1.95], [0, 0, a - Math.PI / 2]));
  }
  p.push(lit(flat(Array.from({ length: 8 }, (_, i) => [Math.cos((i / 8) * Math.PI * 2) * 0.3, Math.sin((i / 8) * Math.PI * 2) * 0.3] as const)), 0xffb060, 0.8).translate(0, wy, -1.96), iron(turned([[0.3, -0.05], [0.42, -0.05], [0.42, 0.06], [0.3, 0.06], [0.3, -0.05]], 10), 1381, 1.3).rotateX(Math.PI / 2).translate(0, wy, -1.93));
  p.push(...merlons(-0.75, 0.75, 6.0, -1.95, 2, 1385, { w: 0.4 }), iron(turned([[0.12, 0], [0.08, 0.3], [0, 1.0]], 5), 1386, 1.3).translate(0, 5.95, -1.95));
  for (const s of [-1, 1]) {
    p.push(...banner(2.45 * s, 4.4, -1.14, 0.82, 2.9, 1390 + s, { rows: 6, cols: 7 }));
    p.push(stone(block(1.7, 0.45, 1.5, { chamfer: 0.07, wear: 0.04, seed: 1395 }), 1395, { foot: 0.3 }).translate(3.85 * s, 0, -0.95), ...sworn([3.85 * s, 0.43, -1.1], 1.22, 1400 + s * 10, false));
    p.push(...brazier(2.55 * s, 0, 0.1, 0.8, 0.28), ...brazier(1.45 * s, 0.55, -0.65, 0.65, 0.2));
  }
  return join(p);
}

export const CITADEL_LANDMARKS = {
  'cit.gatehouse': gatehouse,
  'cit.bannerWall': bannerWall,
  'cit.siegeBow': siegeBow,
  'cit.colossus': colossus,
  'cit.watchPost': watchPost,
  'cit.winch': winch,
  'cit.armory': armory,
  'cit.bloodAltar': bloodAltar,
  'cit.quartermaster': quartermaster,
  'cit.oubliette': oubliette,
  'cit.regentSeat': regentSeat,
} as const;

// ---------------------------------------------------------------- the outer wards (render/boundaryView.ts)

const far = (g: Geo, seed: number, tone = 1): Geo => paint(g, surface({ base: mul(0x465066, tone), mottle: mul(0x30384a, tone), mottleSize: 1.3, moss: 0x566075, mossCover: 0.3, foot: 0x293040, footHeight: 1.2, edge: 0.4, seed }), 20);

/** The rest of the fortress, by boundary kind (data/boundary.ts). Each stays inside its kind's planned extent. */
export const CITADEL_BOUNDARY: Record<string, (fine: boolean) => Geo> = {
  'cit.rampart': (fine) => {
    const wear = fine ? 0.05 : 0;
    const p = [
      far(block(3.3, 0.8, 1.2, { chamfer: 0.08, wear, taper: 0.06, seed: 401 }), 401, 0.85), far(block(3.15, 1.75, 1.0, { chamfer: 0.07, wear, seed: 402 }), 402).translate(0, 0.76, 0),
      far(block(3.3, 0.2, 1.14, { chamfer: 0.06, wear: wear * 0.6, seed: 403 }), 403, 1.15).translate(0, 2.44, 0),
      ...[-1.3, -0.45, 0.42, 1.28].map((x, i) => far(block(0.52, i === 2 ? 0.24 : 0.5, 0.95, { chamfer: 0.06, wear, seed: 404 + i }), 404 + i, 1.1).translate(x, 2.6, 0)),
    ];
    if (fine) p.push(...[-0.75, 0.75].map((x, i) => far(block(0.4, 2.1, 0.5, { chamfer: 0.06, wear: 0.03, taper: 0.3, seed: 410 + i }), 410 + i, 1.05).translate(x, 0, 0.48)), hole(0.7, 1.2, [0, 0.02, 0.62], [0, 0, 0], true), put(cloth(0.55, 1.5, 415, { cols: 4, rows: 3, cut: 'torn', tone: 0.7 }), [1.25, 2.3, 0.62]));
    return join(p);
  },
  'cit.tower': (fine) => {
    const n = fine ? 10 : 7;
    const p = [
      far(turned([[1.72, 0], [1.6, 0.6], [1.42, 0.9], [1.36, 2.3], [1.44, 2.36], [1.44, 2.56], [1.34, 2.62], [1.32, 3.7], [1.76, 4.25], [1.76, 4.75], [1.34, 4.75], [1.32, 4.2]], n, { wobble: 0.03, seed: 421 }), 421),
      far(turned([[1.38, 4.3], [0, 4.34]], n), 440, 0.62),
    ];
    const m = fine ? 9 : 6;
    for (let i = 0; i < m; i++) if (i !== 3) p.push(far(block(0.66, i % 4 === 1 ? 0.3 : 0.62, 0.42, { chamfer: 0.06, wear: fine ? 0.05 : 0, seed: 422 + i }), 422 + i, 1.12).translate(0, 4.7, 1.55).rotateY((i / m) * Math.PI * 2));
    if (fine) {
      for (let i = 0; i < 4; i++) p.push(hole(0.34, 0.8, [0, 2.85, 1.35], [0, 0, 0], true).rotateY((i / 4) * Math.PI * 2 + 0.3));
      p.push(put(cloth(0.8, 2.0, 430, { cols: 4, rows: 3, tone: 0.85 }), [0, 4.2, 1.82], [0.08, 0, 0]).rotateY(0.5));
      // The colors still fly.
      p.push(iron(turned([[0.06, 4.3], [0.04, 6.0], [0, 6.2]], 4), 431), put(cloth(0.62, 1.7, 432, { cols: 4, rows: 4, cut: 'point', deep: 0.14, tone: 0.95 }), [0.0, 5.7, 0], [0.25, 0.9, 1.25]));
    }
    return join(p);
  },
  'cit.rubble': (fine) => {
    const wear = fine ? 0.06 : 0;
    const p = [
      put(far(block(0.85, 0.5, 0.7, { chamfer: 0.08, wear, seed: 431 }), 431, 1.15), [0, 0, 0], [0, 0.3, 0.12]), put(far(block(0.6, 0.42, 0.55, { chamfer: 0.07, wear, seed: 432 }), 432, 1.25), [0.62, 0, 0.32], [0.2, -0.5, 0]),
      far(rock(0.46, { seed: 433, cuts: 9, detail: fine ? 1 : 0, squash: 0.55 }), 433, 1.1).translate(-0.45, 0, -0.2),
    ];
    if (fine) p.push(...pike([-0.5, 0.1, 0.3], 1.1, [0.3, 0, -0.9], 434));
    return join(p);
  },
  'cit.stair': (fine) => join([
    ...[0, 1, 2].map((i) => far(block(i === 2 ? 0.95 : 1.5, 0.32 + i * 0.3, 0.52, { chamfer: 0.06, wear: fine ? 0.04 : 0, seed: 441 + i }), 441 + i, 1.1 + i * 0.05).translate(i === 2 ? -0.28 : 0, 0, -i * 0.5)),
    far(rock(0.26, { seed: 445, cuts: 8, detail: fine ? 1 : 0, squash: 0.7 }), 445, 1.2).translate(0.7, 0, 0.45),
  ]),
};
