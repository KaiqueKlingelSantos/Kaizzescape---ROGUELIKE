import * as THREE from 'three';
import { blob, block, Hand, join, leaves, limb, paint, plate, put, rock, surface, turned, type LimbOptions, type Vec3 } from '../sculpt';
import { masonry } from './masonry';

/**
 * The Forgotten Forest's building pieces (docs/visual-overhaul/BIOME_REDESIGN.md §4): a stone shrine-city the trees
 * grew around. Every function returns one painted geometry, origin at floor level. `fine` false builds the lighter
 * Low-preset version with the same silhouette.
 */
const STONE = 0x828b76;
const STONE_DARK = 0x59634f;
const MOSS = 0x4e6638;
const BARK = 0x6a553f;
const BARK_DARK = 0x3a2d22;
const DEEP = 0x0b120f;
const PALE = 0xd6cda6;
const IRON = 0x3a3d3c;

type Geo = THREE.BufferGeometry;

/** Paint value of a glowing piece: the surface shader reads channels above 2 as light (render/surfaceShader.ts). */
export function glowing(hex: number, strength: number): (p: THREE.Vector3, n: THREE.Vector3, out: THREE.Color) => void {
  const c = new THREE.Color(hex).multiplyScalar(strength);
  return (_p, _n, out) => { out.setRGB(c.r + 2, c.g + 2, c.b + 2); };
}
const TEAL = 0x59ffc0;
const AMBER = 0xffa64d;

export const stone = (g: Geo, seed: number, o: { moss?: number; tone?: number; foot?: number; crease?: number } = {}): Geo => {
  const t = o.tone ?? 1;
  const base = new THREE.Color(STONE).multiplyScalar(t).getHex();
  const mottle = new THREE.Color(STONE_DARK).multiplyScalar(t).getHex();
  return paint(g, surface({ base, mottle, moss: MOSS, mossCover: o.moss ?? 0.45, edge: 0.45, foot: 0x263027, footHeight: o.foot ?? 0, seed }), o.crease);
};
const bark = (g: Geo, seed: number, o: { moss?: number; foot?: number; pale?: number } = {}): Geo => paint(g, surface({
  base: new THREE.Color(BARK).lerp(new THREE.Color(0xa49272), o.pale ?? 0).getHex(), mottle: BARK_DARK, mottleSize: 3.4, moss: MOSS, mossCover: o.moss ?? 0.35, foot: 0x1c211a, footHeight: o.foot ?? 0, seed,
}), 50);
export const wood = (path: Vec3[], radii: number[], seed: number, o: LimbOptions & { moss?: number; foot?: number; pale?: number } = {}): Geo =>
  bark(limb(path, radii, { ridge: 0.13, ridges: 3, twist: 0.7, knots: 0.16, seed, ...o }), seed, o);
const dark = (g: Geo): Geo => paint(g, DEEP);

/** Stones stacked course on course, each a little off the last. `top` < 1 breaks the upper courses away. */
function column(x: number, z: number, h: number, w: number, seed: number, o: { capital?: boolean; lean?: number; y?: number } = {}): Geo[] {
  const hand = new Hand(seed);
  const out: Geo[] = [];
  const y0 = o.y ?? 0;
  let y = y0;
  out.push(put(stone(block(w * 1.35, 0.3, w * 1.35, { wear: 0.03, seed }), seed, { foot: 0.3 }), [x, y, z], [0, hand.off(0.06), 0]));
  y += 0.27;
  while (y < y0 + h) {
    const ch = Math.min(hand.range(0.42, 0.68), y0 + h - y + 0.1);
    const lean = (o.lean ?? 0) * (y - y0);
    out.push(put(stone(turned([[0, 0], [w * 0.5, 0.02], [w * 0.535, ch * 0.14], [w * 0.515, ch * 0.86], [w * 0.49, ch], [0, ch]], 8, { wobble: 0.07, seed: seed + out.length }), seed + out.length, { tone: hand.range(0.86, 1.08), moss: 0.3 }), [x + lean + hand.off(0.025), y, z + hand.off(0.025)], [0, hand.off(3), 0]));
    y += ch - 0.015;
  }
  if (o.capital) {
    const lean = (o.lean ?? 0) * h;
    out.push(put(stone(turned([[0, 0], [w * 0.5, 0], [w * 0.62, 0.1], [w * 0.78, 0.24], [0, 0.24]], 8, { wobble: 0.05, seed }), seed), [x + lean, y, z]));
    out.push(put(stone(block(w * 1.7, 0.2, w * 1.6, { wear: 0.04, seed: seed + 9 }), seed + 9, { moss: 0.7 }), [x + lean, y + 0.22, z], [0, hand.off(0.05), 0]));
  }
  return out;
}

/** Wedge stones along an arc between two springing points; `from`–`to` (0–1) leaves the rest fallen away. */
function arch(cx: number, y: number, z: number, r: number, seed: number, from = 0, to = 1): Geo[] {
  const out: Geo[] = [];
  const n = Math.max(7, Math.round(r * 6));
  const hand = new Hand(seed);
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    if (u < from || u > to) continue;
    const a = Math.PI * (1 - u);
    const b = block((Math.PI * r) / n * 1.05, 0.42, 0.52, { chamfer: 0.045, wear: 0.03, taper: -0.12, seed: seed + i });
    out.push(put(stone(b, seed + i, { tone: hand.range(0.86, 1.1), moss: 0.6 }), [cx + Math.cos(a) * r, y + Math.sin(a) * r, z + hand.off(0.03)], [0, 0, a - Math.PI / 2]));
  }
  return out;
}

/** An iron-caged lamp hanging at (x, y, z). */
export function lantern(x: number, y: number, z: number, s = 1): Geo[] {
  const out: Geo[] = [
    put(paint(turned([[0, 0], [0.1, 0.02], [0.13, 0.14], [0.09, 0.27], [0, 0.29]], 7, { wobble: 0.05 }), glowing(AMBER, 1.25)), [x, y, z], [0, 0, 0], s),
    put(paint(turned([[0, 0.28], [0.17, 0.27], [0.06, 0.4], [0, 0.46]], 6), IRON), [x, y, z], [0, 0, 0], s),
    put(paint(turned([[0, -0.05], [0.1, -0.03], [0.14, 0.03], [0, 0.03]], 6), IRON), [x, y, z], [0, 0, 0], s),
  ];
  for (let i = 0; i < 3; i++) out.push(put(paint(limb([[0.13, 0, 0], [0.17, 0.14, 0], [0.14, 0.29, 0]], [0.014, 0.014, 0.014], { sides: 4, rings: 2 }), IRON), [x, y, z], [0, (i / 3) * Math.PI * 2, 0], s));
  return out;
}

/** A stone bowl of fire on a short pedestal. */
function brazier(x: number, z: number, seed: number, y = 0): Geo[] {
  const out = [
    put(stone(turned([[0, 0], [0.34, 0], [0.36, 0.16], [0.17, 0.3], [0.15, 0.8], [0.3, 0.98], [0.46, 1.12], [0.47, 1.24], [0.36, 1.24], [0.3, 1.14], [0, 1.12]], 9, { wobble: 0.06, seed }), seed, { foot: 0.5 }), [x, y, z]),
  ];
  const hand = new Hand(seed);
  for (let i = 0; i < 4; i++) {
    const h = hand.range(0.3, 0.62);
    const fx = hand.off(0.13), fz = hand.off(0.13);
    out.push(put(paint(limb([[0, 0, 0], [hand.off(0.07), h * 0.45, hand.off(0.07)], [hand.off(0.1), h, hand.off(0.1)]], [0.13, 0.11, 0.005], { sides: 5, rings: 4 }), glowing(i === 0 ? 0xffb050 : 0xff6a22, 1.1)), [x + fx, y + 1.14, z + fz]));
  }
  return out;
}

/** A leaf crown in clumps: dark inside, lit on top. */
export function crown(at: Vec3, size: Vec3, clumps: number, count: number, leaf: number, seed: number, tint = { light: 0x6f9a45, dark: 0x17291c }): Geo[] {
  const hand = new Hand(seed);
  const out: Geo[] = [];
  for (let i = 0; i < clumps; i++) {
    const a = (i / clumps) * Math.PI * 2 + hand.off(0.5);
    const r = i === 0 ? 0 : hand.range(0.45, 0.75);
    const k = i === 0 ? 0.8 : hand.range(0.5, 0.68);
    out.push(put(leaves([size[0] * k, size[1] * k, size[2] * k], count, leaf, tint, { seed: seed + i }), [at[0] + Math.cos(a) * size[0] * r, at[1] + (i === 0 ? size[1] * 0.3 : hand.off(size[1] * 0.3)), at[2] + Math.sin(a) * size[2] * r]));
  }
  return out;
}

/** Shelf fungus and glowing caps. */
function cap(x: number, y: number, z: number, r: number, seed: number, glow = 0.9): Geo[] {
  return [
    put(paint(limb([[0, 0, 0], [r * 0.12, r * 0.8, 0], [0, r * 1.5, 0]], [r * 0.2, r * 0.15, r * 0.17], { sides: 5, rings: 3, seed }), PALE), [x, y, z]),
    put(paint(turned([[0, -0.1 * r], [r * 0.85, -r * 0.16], [r, 0], [r * 0.78, r * 0.36], [r * 0.36, r * 0.6], [0, r * 0.66]], 8, { wobble: 0.14, seed }), glowing(TEAL, glow)), [x, y + r * 1.42, z], [0.12, seed, 0.1]),
  ];
}

export const caps = (list: ReadonlyArray<readonly [number, number, number, number]>, seed: number): Geo[] => list.flatMap(([x, y, z, r], i) => cap(x, y, z, r, seed + i));

// ---------------------------------------------------------------- repeated pieces

/** Masonry the forest is taking back: moss on every ledge, a root where a course fell, ivy on the low walls. */
export const { wallHigh, wallLow, cliff } = masonry({
  // A band darker than the paving, so the floor's edge reads in grey too (ART-3).
  stone: 0x6d7662, mottle: 0x4b5443, crust: 0x39502b, crustAmount: 1, foot: 0x263027,
  cliff: { stone: 0x566052, mottle: 0x323b33, foot: 0x0e1613 },
  onBroken: () => [
    wood([[-0.5, 1.28, 0.1], [0.1, 1.36, 0.3], [0.42, 1.12, 0.52], [0.36, 0.55, 0.62], [0.5, -0.02, 0.66]], [0.1, 0.13, 0.12, 0.1, 0.07], 41, { sides: 6, rings: 8 }),
    wood([[0.42, 1.3, -0.5], [0.5, 1.05, -0.1], [0.6, 0.6, -0.2], [0.62, 0, 0.02]], [0.08, 0.09, 0.075, 0.05], 43, { sides: 5, rings: 6 }),
  ],
  onLow: () => [leaves([0.3, 0.1, 0.35], 14, 0.17, { light: 0x7ea04c, dark: 0x2c4425 }, { seed: 4, droop: 0.1 }).translate(-0.12, 0.44, 0.1)],
  onCliff: (depth) => [wood([[0.2, depth, 0.5], [0.3, depth * 0.6, 0.62], [0.12, depth * 0.25, 0.6], [0.25, -0.1, 0.72]], [0.08, 0.1, 0.08, 0.05], 13, { sides: 5, rings: 6, foot: depth })],
});

/** An old tree of the ring, about 3.4 m. The leaves start at `TREE_WIND_FROM`. */
export function tree(kind: 0 | 1, fine: boolean): Geo {
  const hand = new Hand(kind ? 71 : 53);
  const parts: Geo[] = [];
  const sides = fine ? 7 : 5;
  const lean = kind ? 0.42 : -0.3;
  parts.push(wood([[0, -0.2, 0], [lean * 0.4, 0.7, 0.1], [lean * -0.3, 1.5, -0.08], [lean, 2.4, 0.05]], [0.34, 0.24, 0.2, 0.13], 5 + kind, { sides, rings: fine ? 9 : 5, foot: 1.2 }));
  const roots = fine ? 5 : 3;
  for (let i = 0; i < roots; i++) {
    const a = (i / roots) * Math.PI * 2 + hand.off(0.4);
    const r = hand.range(0.55, 0.85);
    parts.push(wood([[Math.cos(a) * 0.12, 0.42, Math.sin(a) * 0.12], [Math.cos(a) * r * 0.55, 0.16, Math.sin(a) * r * 0.55], [Math.cos(a) * r, -0.12, Math.sin(a) * r]], [0.15, 0.11, 0.03], 20 + i, { sides: 5, rings: fine ? 4 : 2, foot: 0.7 }));
  }
  const tint = kind ? { light: 0x4c6b3c, dark: 0x0d1a13 } : { light: 0x3a6244, dark: 0x0a1814 };
  if (kind) {
    // Broad crown on forked limbs.
    for (const [x, y, z] of [[1.0, 2.75, 0.3], [-0.55, 2.9, -0.5]] as const) parts.push(wood([[lean * 0.2, 1.7, 0], [x * 0.55, 2.2, z * 0.5], [x, y, z]], [0.13, 0.1, 0.05], 30 + Math.round(x * 10), { sides: 5, rings: fine ? 5 : 3 }));
    parts.push(...crown([0.25, 3.0, 0], [1.35, 0.85, 1.3], fine ? 5 : 3, fine ? 42 : 20, fine ? 0.42 : 0.62, 61, tint));
  } else {
    // A weeping fir: skirts of drooping leaves, each set off the trunk's bend.
    const tiers = [[1.35, 1.05, 0.42], [2.05, 0.82, 0.4], [2.75, 0.56, 0.42], [3.3, 0.3, 0.42]] as const;
    tiers.forEach(([y, r, h], i) => {
      parts.push(leaves([r, h, r], fine ? 46 - i * 8 : 20 - i * 3, fine ? 0.46 : 0.62, tint, { seed: 80 + i, droop: 1.0 }).translate(lean * (y / 2.6) * (y / 2.6) + hand.off(0.08), y, hand.off(0.08)));
    });
  }
  return join(parts);
}

/** A mossy boulder with a smaller one against it (first obstacle, about 0.95 m wide). */
export function boulder(fine: boolean): Geo {
  const parts = [stone(rock(0.66, { seed: 12, cuts: 9, detail: fine ? 3 : 2, squash: 0.95 }), 12, { moss: 0.5, tone: 0.74, foot: 0.45, crease: 14 })];
  if (fine) {
    parts.push(put(stone(rock(0.32, { seed: 15, cuts: 8, detail: 2 }), 15, { moss: 0.4, foot: 0.3, tone: 0.68, crease: 14 }), [0.42, 0, 0.32]));
    parts.push(leaves([0.3, 0.08, 0.28], 14, 0.16, { light: 0x8aa84f, dark: 0x33502a }, { seed: 9, droop: 0.2 }).translate(-0.05, 0.86, 0));
  }
  return join(parts);
}

/** A torn stump, hollow and gripping the ground (second obstacle). */
export function stump(fine: boolean): Geo {
  const sides = fine ? 10 : 7;
  const parts = [
    bark(turned([[0, 0], [0.56, 0], [0.44, 0.25], [0.4, 0.55], [0.43, 0.86], [0.33, 0.95], [0.26, 0.6], [0, 0.52]], sides, { wobble: 0.16, seed: 6 }), 6, { foot: 0.5, moss: 0.5 }),
  ];
  for (let i = 0; i < (fine ? 5 : 3); i++) {
    const a = i * 1.35 + 0.3;
    parts.push(wood([[Math.cos(a) * 0.32, 0.34, Math.sin(a) * 0.32], [Math.cos(a) * 0.55, 0.12, Math.sin(a) * 0.55], [Math.cos(a) * 0.78, -0.03, Math.sin(a) * 0.78]], [0.13, 0.1, 0.03], 50 + i, { sides: 5, rings: fine ? 4 : 2, foot: 0.4 }));
  }
  // The torn rim: splinters left where the trunk broke off.
  for (const [a, h] of [[0.4, 0.5], [1.1, 0.32], [2.6, 0.26], [4.4, 0.4]] as const) {
    parts.push(put(bark(limb([[0, 0, 0], [0.02, h * 0.6, 0], [0.05, h, 0]], [0.1, 0.075, 0.01], { sides: 4, rings: 2 }), 7, { pale: 0.6, moss: 0 }), [Math.cos(a) * 0.36, 0.84, Math.sin(a) * 0.36], [0, -a, 0]));
  }
  if (fine) parts.push(...caps([[0.36, 0.5, 0.3, 0.085], [0.46, 0.36, 0.2, 0.06]], 5));
  return join(parts);
}

/** Grove pillar: a broken shrine column a trunk has swallowed (about 1.5 m). */
export function grovePillar(fine: boolean): Geo {
  const parts = column(0, 0, 1.05, 0.62, 19);
  const turns = fine ? 2 : 1;
  for (let i = 0; i < turns; i++) {
    const p: Vec3[] = [];
    for (let k = 0; k <= 5; k++) { const a = i * Math.PI + k * 0.85; p.push([Math.cos(a) * (0.62 - k * 0.055), k * 0.27 - 0.03, Math.sin(a) * (0.62 - k * 0.055)]); }
    parts.push(wood(p, [0.05, 0.13, 0.12, 0.11, 0.1, 0.06], 33 + i, { sides: 5, rings: fine ? 10 : 6, foot: 0.4 }));
  }
  parts.push(leaves([0.42, 0.18, 0.42], fine ? 26 : 12, 0.24, { light: 0x7fa348, dark: 0x263f22 }, { seed: 3, droop: 0.6 }).translate(0, 1.42, 0));
  return join(parts);
}

/** Ridge root: one length of a giant root along local x. Both ends match, so neighbors read as one root. */
export function ridgeRoot(fine: boolean): Geo {
  const strand = (y: number, z: number, r: number, wave: number, seed: number) => wood(
    [[-0.62, y, z], [-0.3, y + wave, z + wave * 0.7], [0.12, y + wave * 0.3, z - wave], [0.62, y, z]], [r, r * 1.08, r * 0.94, r], seed,
    { sides: fine ? 7 : 5, rings: fine ? 9 : 5, ridge: 0.2, ridges: 4, twist: 1, knots: 0.05, foot: 0.3, moss: 0.22 });
  const parts = [strand(0.22, -0.08, 0.25, 0.05, 22), strand(0.16, 0.2, 0.17, 0.06, 23)];
  if (fine) {
    parts.push(strand(0.46, -0.02, 0.09, -0.06, 24));
    parts.push(wood([[-0.1, 0.25, 0.25], [0.02, 0.12, 0.45], [0.2, -0.04, 0.6]], [0.09, 0.07, 0.02], 25, { sides: 5, rings: 4, foot: 0.2, moss: 0.1 }));
  }
  return join(parts);
}

/** A cluster of glowing caps at a wall's foot. */
export function glowCaps(fine: boolean): Geo {
  return join(caps(fine ? [[0, 0, 0, 0.15], [0.2, 0, 0.1, 0.1], [-0.15, 0, 0.14, 0.075], [0.06, 0, -0.2, 0.065]] : [[0, 0, 0, 0.15], [0.2, 0, 0.1, 0.1]], 3));
}

/** A tuft of bent grass blades, painted dark at the root. */
export function tuft(fine: boolean, tones = { root: 0x26391f, tip: 0x688046 }): Geo {
  const hand = new Hand(7);
  const n = fine ? 7 : 4;
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const root = new THREE.Color(tones.root);
  const tip = new THREE.Color(tones.tip);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + hand.off(0.4);
    const h = hand.range(0.22, 0.42);
    const reach = hand.range(0.08, 0.2);
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    const w = 0.042;
    const b = [cx * 0.05, 0, cz * 0.05], m = [cx * (0.05 + reach * 0.35), h * 0.6, cz * (0.05 + reach * 0.35)], t = [cx * (0.05 + reach), h, cz * (0.05 + reach)];
    // Blades turn their flat side to the camera's yaw.
    const sx = 0.707 * w, sz = -0.707 * w;
    const tri = (p: number[][], c: THREE.Color[]) => p.forEach((v, k) => { pos.push(...v); nor.push(0, 1, 0); col.push(c[k].r, c[k].g, c[k].b); });
    const L = [b[0] - sx, 0, b[2] - sz], R = [b[0] + sx, 0, b[2] + sz], ML = [m[0] - sx * 0.8, m[1], m[2] - sz * 0.8], MR = [m[0] + sx * 0.8, m[1], m[2] + sz * 0.8];
    const mid = root.clone().lerp(tip, 0.55);
    tri([L, R, MR], [root, root, mid]);
    tri([L, MR, ML], [root, mid, mid]);
    tri([ML, MR, t], [mid, mid, tip]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.userData.sculpted = true;
  return g;
}

// ---------------------------------------------------------------- focal pieces (front +z, wall line at z = 0)

/** The worked ground under a piece that opens the wall. */
const footing = (halfWidth: number, depth: number, seed: number): Geo[] => [
  stone(block(halfWidth * 2, 0.6, depth, { chamfer: 0.06, wear: 0.05, seed }), seed, { moss: 0.35, tone: 0.8 }).translate(0, -0.5, -depth / 2 + 0.05),
];

/** Start: the sealed gate the run came through, its lintel broken and held up by roots. */
function gate(): Geo {
  const p: Geo[] = [...footing(2.6, 1.5, 100),
    ...column(-1.65, -0.35, 2.9, 0.78, 101, { capital: true, lean: -0.03 }),
    ...column(1.65, -0.35, 2.75, 0.78, 121, { capital: true, lean: 0.04 }),
    dark(block(2.7, 3.0, 0.3)).translate(0, 0, -0.85),
    ...arch(0, 2.35, -0.55, 1.18, 140, 0, 0.62),
    put(stone(block(1.7, 0.42, 0.75, { wear: 0.06, seed: 7 }), 7, { moss: 0.9 }), [-1.35, 3.62, -0.35], [0, 0, 0.05]),
    put(stone(block(1.35, 0.42, 0.7, { wear: 0.06, seed: 8 }), 8, { moss: 0.8 }), [0.95, 3.08, -0.3], [0.05, 0.1, -0.42]),
  ];
  // Threads still stretched across the opening.
  for (let i = 0; i < 6; i++) {
    const x = -0.95 + i * 0.38;
    p.push(paint(limb([[x, 0.05, -0.6], [x + (i % 2 ? 0.1 : -0.08), 1.3, -0.52], [x * 0.75, 2.75, -0.62]], [0.016, 0.022, 0.012], { sides: 4, rings: 5 }), glowing(i % 2 ? TEAL : 0xbfffe6, 0.95)));
  }
  p.push(wood([[-2.7, -0.1, 0.2], [-2.2, 1.3, 0.15], [-1.3, 2.6, 0.2], [-0.4, 3.9, -0.2], [0.9, 3.85, -0.1], [1.9, 2.7, 0.25], [2.3, 1.2, 0.2], [2.75, -0.1, 0.35]], [0.14, 0.2, 0.18, 0.2, 0.18, 0.17, 0.16, 0.09], 151, { sides: 7, rings: 26 }));
  p.push(wood([[-1.0, 3.9, -0.4], [-1.9, 3.3, 0.1], [-1.95, 2.0, 0.2], [-1.45, 0.9, 0.18], [-1.7, -0.05, 0.32]], [0.1, 0.13, 0.12, 0.1, 0.05], 152, { sides: 6, rings: 14 }));
  p.push(...crown([-0.4, 4.1, -0.5], [1.7, 0.45, 0.6], 4, 32, 0.34, 160));
  p.push(...lantern(-1.65, 1.95, 0.42, 1.2), ...lantern(1.65, 1.8, 0.45, 1.2));
  p.push(wood([[-1.65, 2.9, 0.0], [-1.65, 2.85, 0.35], [-1.65, 2.48, 0.42]], [0.05, 0.04, 0.02], 161, { sides: 4, rings: 4, moss: 0 }), wood([[1.65, 2.75, 0.0], [1.65, 2.7, 0.38], [1.65, 2.32, 0.45]], [0.05, 0.04, 0.02], 162, { sides: 4, rings: 4, moss: 0 }));
  return join(p);
}

/** Combat: a stone giant leans on the wall to look in, its fingers over the edge. */
function watcher(): Geo {
  const p: Geo[] = [
    // Shoulders and cowl.
    put(stone(rock(1.75, { seed: 201, cuts: 15, detail: 3, squash: 0.8 }), 201, { moss: 0.7 }), [0, -0.6, -1.5], [0, 0, 0], [1.35, 0.95, 0.75]),
    put(stone(blob([0.98, 1.18, 0.92], { detail: 3, lump: 0.1, seed: 202 }), 202, { moss: 0.65 }), [0, 2.35, -1.05], [0.28, 0, 0.09]),
    put(dark(blob([0.68, 0.84, 0.5], { detail: 2, lump: 0.05 })), [0.02, 2.22, -0.46], [0.28, 0, 0.09]),
  ];
  // Brow, nose and cheeks of a weathered mask inside the cowl.
  const mask = (g: Geo, at: Vec3, rot: Vec3) => p.push(put(stone(g, 210 + p.length, { moss: 0.1, tone: 1.12 }), at, rot));
  mask(plate(0.95, [0.16, 0.36, 0.45, 0.42, 0.2], 0.2, { bow: 0.24, curl: 0.12 }), [0.03, 1.55, -0.02], [-0.02, 0, 0.09]);
  mask(block(0.92, 0.2, 0.26, { wear: 0.03, seed: 3 }), [0, 2.42, -0.03], [0.32, 0, 0.09]);
  mask(limb([[0, 0, 0], [0, -0.3, 0.1], [0, -0.56, 0.09]], [0.07, 0.1, 0.13], { sides: 5, rings: 4, flat: 1.2 }), [0.0, 2.5, 0.02], [0, 0, 0.09]);
  for (const s of [-1, 1]) p.push(put(paint(blob([0.12, 0.05, 0.05], { detail: 1, lump: 0 }), glowing(TEAL, 1.5)), [0.01 + s * 0.22, 2.27 + s * 0.02, 0.06], [0, s * 0.2, 0.09 - s * 0.14]));
  // A crack across the cowl and a broken piece of it.
  p.push(put(stone(block(0.6, 0.5, 0.4, { wear: 0.07, seed: 23 }), 23, { moss: 0.9 }), [1.75, 1.4, -0.5], [0.2, 0.6, 0.5]));
  // Hands over the wall top.
  for (const s of [-1, 1]) {
    p.push(put(stone(blob([0.52, 0.27, 0.48], { detail: 2, lump: 0.12, seed: 220 + s }), 220 + s, { moss: 0.6 }), [1.72 * s, 1.62, -0.55]));
    for (let k = 0; k < 4; k++) {
      const x = 1.72 * s + (k - 1.5) * 0.26;
      const len = [0.85, 1.05, 1.0, 0.75][k];
      p.push(stone(limb([[x, 1.66, -0.5], [x, 1.76, -0.06], [x + 0.02 * s, 1.62, 0.17], [x, 1.62 - len * 0.55, 0.2]], [0.14, 0.15, 0.13, 0.085], { sides: 6, rings: 7, knots: 0.12, seed: 230 + k }), 230 + k, { moss: 0.45 }));
    }
  }
  p.push(wood([[-2.7, 1.3, -0.4], [-1.9, 2.3, -0.7], [-1.0, 3.3, -0.8], [0.1, 3.62, -0.75], [1.0, 3.1, -0.65], [1.3, 2.0, -0.35], [1.0, 1.2, 0.16], [1.05, -0.02, 0.3]], [0.07, 0.13, 0.16, 0.17, 0.15, 0.13, 0.1, 0.04], 240, { sides: 6, rings: 24 }));
  p.push(...crown([0.2, 3.75, -1.0], [1.3, 0.35, 0.8], 4, 30, 0.32, 245));
  p.push(...caps([[0.75, 1.5, 0.06, 0.13], [0.98, 1.48, 0.0, 0.09], [-0.75, 1.5, 0.08, 0.1]], 250));
  return join(p);
}

/** Combat: what is left of a colonnade. */
function arcade(): Geo {
  const p: Geo[] = [...footing(3.4, 1.3, 300),
    ...column(-2.9, -0.5, 2.15, 0.62, 301, { capital: true }),
    ...column(-0.95, -0.5, 2.15, 0.62, 321, { capital: true, lean: 0.02 }),
    ...column(1.0, -0.5, 2.15, 0.62, 341, { capital: true }),
    ...column(2.95, -0.5, 1.75, 0.62, 361, { lean: 0.09 }),
    ...arch(-1.92, 2.6, -0.5, 0.82, 380), ...arch(0.03, 2.6, -0.5, 0.82, 390, 0, 0.45), ...arch(0.03, 2.6, -0.5, 0.82, 391, 0.86, 1),
    put(stone(block(2.5, 0.28, 0.78, { wear: 0.05, seed: 41 }), 41, { moss: 0.95 }), [-2.0, 3.55, -0.5], [0, 0, 0.02]),
    // Fallen drums on the wall.
    put(stone(turned([[0, 0], [0.3, 0.02], [0.32, 0.3], [0.3, 0.58], [0, 0.6]], 8, { wobble: 0.06 }), 44, { moss: 0.6 }), [1.9, 1.75, -0.35], [Math.PI / 2, 0, 0.5]),
    put(stone(block(0.7, 0.4, 0.5, { wear: 0.06, seed: 45 }), 45, { moss: 0.8 }), [0.3, 1.5, -0.3], [0.1, 0.5, 0.12]),
  ];
  p.push(wood([[-3.3, 3.95, -0.8], [-2.9, 3.6, -0.1], [-2.95, 2.4, -0.1], [-2.5, 1.2, 0.1], [-2.75, -0.05, 0.3]], [0.09, 0.14, 0.13, 0.11, 0.04], 401, { sides: 6, rings: 16 }));
  p.push(wood([[-0.6, 3.8, -0.7], [0.4, 3.35, -0.2], [1.15, 2.6, -0.08], [0.85, 1.4, 0.05], [1.3, -0.05, 0.28]], [0.06, 0.11, 0.12, 0.1, 0.04], 402, { sides: 6, rings: 16 }));
  p.push(...crown([-2.1, 3.95, -0.6], [1.5, 0.4, 0.65], 4, 30, 0.32, 410));
  // Hanging moss.
  for (const [x, y, l] of [[-1.5, 3.5, 0.8], [-2.4, 3.5, 0.55], [-1.05, 3.45, 1.05]] as const) p.push(leaves([0.1, l * 0.5, 0.1], 16, 0.24, { light: 0x7f9a4a, dark: 0x24381f }, { seed: Math.round(l * 100), droop: 1.6 }).translate(x, y - l * 0.5, -0.12));
  p.push(...lantern(1.0, 1.55, 0.12, 1.1));
  p.push(...caps([[-2.25, 1.48, 0.02, 0.13], [-2.05, 1.48, -0.1, 0.09], [-1.5, 1.48, 0.05, 0.08]], 420));
  return join(p);
}

/** Combat and event: one of the first trees, its roots pouring over the wall. */
function elder(): Geo {
  const p: Geo[] = [
    wood([[0.1, -1.6, -1.6], [0, 0.6, -1.4], [-0.25, 2.0, -1.25], [0.35, 3.3, -1.5], [0.1, 4.4, -1.8]], [1.25, 0.98, 0.76, 0.6, 0.4], 501, { sides: 12, rings: 18, ridge: 0.17, ridges: 5, twist: 0.9, knots: 0.1 }),
    wood([[0.1, 3.0, -1.5], [1.1, 3.7, -1.3], [2.1, 4.1, -1.6], [2.7, 4.7, -1.8]], [0.4, 0.3, 0.2, 0.08], 502, { sides: 7, rings: 9 }),
    wood([[0, 3.3, -1.5], [-0.9, 4.1, -1.3], [-2.0, 4.3, -1.7]], [0.36, 0.26, 0.1], 503, { sides: 7, rings: 8 }),
  ];
  const roots: Array<[Vec3[], number[]]> = [
    [[[-0.5, 1.7, -0.9], [-1.1, 1.85, -0.3], [-1.35, 1.3, 0.18], [-1.7, 0.45, 0.3], [-2.3, -0.05, 0.6]], [0.3, 0.27, 0.24, 0.18, 0.05]],
    [[[0.1, 1.6, -0.7], [0.15, 1.85, -0.2], [0.3, 1.35, 0.22], [0.1, 0.5, 0.34], [0.4, -0.05, 0.75]], [0.3, 0.27, 0.25, 0.18, 0.05]],
    [[[0.7, 1.7, -0.9], [1.35, 1.8, -0.25], [1.6, 1.2, 0.2], [1.5, 0.5, 0.3], [2.1, -0.05, 0.6]], [0.28, 0.25, 0.22, 0.16, 0.05]],
    [[[-0.7, 1.4, -1.2], [-1.9, 1.75, -0.7], [-2.5, 1.7, -0.3], [-2.8, 0.9, 0.12], [-2.75, 0, 0.3]], [0.28, 0.22, 0.18, 0.13, 0.05]],
  ];
  roots.forEach(([path, r], i) => p.push(wood(path, r, 510 + i, { sides: 7, rings: 14, foot: 0.6 })));
  // The hollow in the trunk, with something alive in it.
  p.push(put(dark(blob([0.34, 0.52, 0.2], { detail: 2, lump: 0.15 })), [-0.12, 2.35, -0.55], [0.1, 0.05, 0.15]));
  p.push(put(paint(blob([0.13, 0.17, 0.09], { detail: 1, lump: 0.2 }), glowing(TEAL, 1.4)), [-0.1, 2.25, -0.4]));
  p.push(wood([[-0.5, 2.0, -0.62], [-0.52, 2.4, -0.48], [-0.2, 2.92, -0.5], [0.2, 2.7, -0.52], [0.24, 2.1, -0.6]], [0.09, 0.12, 0.12, 0.11, 0.07], 530, { sides: 6, rings: 10 }));
  for (const [x, y, z, r] of [[0.62, 2.0, -0.62, 0.24], [0.72, 2.45, -0.72, 0.18], [-0.85, 1.75, -0.65, 0.2]] as const) p.push(put(paint(turned([[0, -0.06], [r, -0.03], [r * 0.96, 0.05], [r * 0.4, 0.12], [0, 0.13]], 9, { wobble: 0.12 }), PALE), [x, y, z], [0.15, 0, 0]));
  p.push(...caps([[-1.0, 1.95, -0.12, 0.13], [-0.8, 1.9, -0.25, 0.09], [0.95, 1.85, -0.12, 0.12], [1.15, 1.8, 0, 0.08]], 540));
  p.push(...crown([0.1, 4.75, -1.9], [2.6, 0.9, 1.2], 7, 44, 0.46, 550));
  return join(p);
}

/** A leaning waystone with a lamp, for rooms with little wall to spare. */
function waystone(): Geo {
  const p: Geo[] = [
    ...footing(1.1, 1.1, 1201),
    put(stone(block(0.72, 2.25, 0.5, { chamfer: 0.1, wear: 0.07, taper: 0.2, seed: 1202 }), 1202, { moss: 0.5 }), [-0.32, 0, -0.5], [0.02, 0.1, 0.1]),
    put(stone(block(0.62, 0.5, 0.55, { chamfer: 0.08, wear: 0.06, seed: 1203 }), 1203, { moss: 0.7 }), [0.62, 0, -0.55], [0, 0.4, 0.05]),
    put(stone(block(0.45, 0.3, 0.4, { chamfer: 0.06, wear: 0.06, seed: 1204 }), 1204, { moss: 0.8 }), [0.55, 0.46, -0.6], [0, -0.2, 0.1]),
    wood([[-0.95, -0.04, 0.15], [-0.75, 0.8, -0.1], [-0.35, 1.5, -0.12], [0.0, 2.3, -0.35], [0.5, 2.4, -0.1], [0.68, 2.05, 0.05]], [0.05, 0.11, 0.1, 0.08, 0.05, 0.02], 1205, { sides: 6, rings: 14 }),
    ...lantern(0.68, 1.55, 0.05, 1.15),
    ...crown([-0.35, 2.3, -0.5], [0.5, 0.2, 0.35], 2, 18, 0.24, 1206),
  ];
  for (const [y, a, w] of [[1.0, 0.4, 0.3], [1.28, -0.4, 0.24], [1.55, 1.4, 0.2]] as const) p.push(put(paint(block(w, 0.045, 0.05), glowing(TEAL, 0.9)), [-0.32 - y * 0.1, y, -0.27], [0, 0.1, a]));
  return join(p);
}

/** Elite: a hunting stone under a stag's skull. */
function antlerStele(): Geo {
  const p: Geo[] = [...footing(2.2, 1.5, 600).map((g) => g.translate(0, 1.15, 0)),
    stone(block(2.6, 0.5, 1.3, { wear: 0.06, seed: 601 }), 601, { moss: 0.8, foot: 0.3 }).translate(0, 1.2, -0.75),
    put(stone(block(1.35, 2.35, 0.6, { chamfer: 0.12, wear: 0.06, taper: 0.22, seed: 602 }), 602, { moss: 0.4 }), [0, 1.45, -0.7], [-0.05, 0, 0.02]),
    put(stone(block(1.0, 0.24, 0.68, { chamfer: 0.06, wear: 0.05, seed: 603 }), 603, { moss: 0.7 }), [0.02, 3.72, -0.76], [0, 0, 0.05]),
  ];
  const bone = (g: Geo, seed: number) => paint(g, surface({ base: 0xcfc6a4, mottle: 0x8d8264, mottleSize: 4, moss: MOSS, mossCover: 0.15, seed }), 45);
  // Skull: brow, long muzzle, sockets.
  p.push(put(bone(blob([0.36, 0.3, 0.28], { detail: 2, lump: 0.08 }), 1), [0, 3.2, -0.3]));
  p.push(bone(limb([[0, 3.18, -0.18], [0, 2.86, 0.02], [0, 2.5, 0.04]], [0.25, 0.19, 0.12], { sides: 7, rings: 6, flat: 0.8 }), 2));
  for (const s of [-1, 1]) {
    p.push(put(dark(blob([0.09, 0.07, 0.06], { detail: 1, lump: 0 })), [0.18 * s, 3.14, -0.02], [0, 0.3 * s, 0.3 * s]));
    p.push(put(paint(blob([0.035, 0.035, 0.03], { detail: 0, lump: 0 }), glowing(AMBER, 1.6)), [0.18 * s, 3.13, 0.03]));
    const k = s > 0 ? 1 : 0.72;
    p.push(bone(limb([[0.2 * s, 3.4, -0.35], [0.75 * s, 3.62, -0.3], [1.15 * s, 4.05, -0.42], [1.2 * s * k, 4.65 * (k < 1 ? 0.95 : 1), -0.5]], [0.085, 0.08, 0.06, 0.015], { sides: 6, rings: 10, knots: 0.1 }), 4));
    for (const [x, y, dx, dy] of [[0.72, 3.62, 0.02, 0.62], [1.0, 3.85, 0.42, 0.42], [1.16, 4.15, -0.24, 0.42]] as const) if (s > 0 || dx > 0) p.push(bone(limb([[x * s, y, -0.33], [(x + dx * 0.4) * s, y + dy * 0.55, -0.25], [(x + dx) * s, y + dy, -0.3]], [0.055, 0.045, 0.01], { sides: 5, rings: 4 }), 5));
  }
  // Carved strokes, tribute cords and braziers.
  for (const [x, y, w, a] of [[-0.3, 2.15, 0.36, 0.5], [0.28, 2.15, 0.36, -0.5], [0, 1.95, 0.3, 1.57], [-0.24, 1.82, 0.26, -0.6], [0.24, 1.82, 0.26, 0.6]] as const) p.push(put(paint(block(w, 0.045, 0.05), glowing(AMBER, 0.75)), [x, y, -0.36], [-0.05, 0, a]));
  p.push(...brazier(-1.75, -0.45, 620, 1.35), ...brazier(1.75, -0.45, 630, 1.35));
  p.push(wood([[-1.3, 1.3, 0.05], [-0.8, 1.75, -0.15], [-0.62, 2.6, -0.32], [-0.75, 3.4, -0.5]], [0.05, 0.1, 0.09, 0.03], 640, { sides: 6, rings: 10 }));
  p.push(wood([[1.1, -0.03, 0.3], [0.95, 0.9, 0.12], [0.8, 1.7, -0.1], [0.55, 2.3, -0.35]], [0.05, 0.12, 0.1, 0.03], 641, { sides: 6, rings: 10 }));
  p.push(leaves([1.1, 0.16, 0.3], 34, 0.24, { light: 0x7fa048, dark: 0x263c20 }, { seed: 9, droop: 0.5 }).translate(0, 1.72, -0.2));
  return join(p).translate(0, -1.15, 0);
}

/** Treasure: a small canopied shrine, its lamp still burning. */
function reliquary(): Geo {
  const gold = (g: Geo) => paint(g, surface({ base: 0xc49a4a, mottle: 0x7d5a26, mottleSize: 5, edge: 0.4 }));
  const p: Geo[] = [...footing(2.2, 1.7, 700).map((g) => g.translate(0, 1.2, 0)),
    stone(block(4.0, 0.42, 1.5, { wear: 0.05, seed: 701 }), 701, { moss: 0.7 }).translate(0, 1.25, -0.8),
    stone(block(3.0, 0.3, 1.2, { wear: 0.05, seed: 702 }), 702, { moss: 0.4 }).translate(0, 1.62, -0.8),
    dark(block(2.2, 1.75, 0.3)).translate(0, 1.85, -1.25),
  ];
  for (const [x, z, s] of [[-1.2, -0.45, 1], [1.2, -0.45, 2], [-1.2, -1.2, 3], [1.2, -1.2, 4]] as const) p.push(...column(x, z, 1.35, 0.34, 710 + s * 11, { capital: true, y: 1.85 }));
  // Overlapping roof plates in three rising tiers.
  for (let t = 0; t < 3; t++) {
    const w = 1.62 - t * 0.48, y = 3.52 + t * 0.36;
    p.push(stone(block(w * 2, 0.2, 1.5 - t * 0.35, { chamfer: 0.07, wear: 0.04, taper: 0.16, seed: 760 + t }), 760 + t, { moss: 0.85, tone: 0.92 }).translate(0, y, -0.8));
    for (const s of [-1, 1]) p.push(put(stone(limb([[0, 0, 0], [0.22 * s, 0.04, 0.02], [0.36 * s, 0.24, 0.02]], [0.1, 0.09, 0.02], { sides: 5, rings: 4 }), 770, { moss: 0.2 }), [(w - 0.06) * s, y + 0.06, -0.2 - t * 0.17]));
  }
  p.push(gold(turned([[0, 0], [0.12, 0.02], [0.05, 0.12], [0.13, 0.26], [0.02, 0.5], [0, 0.5]], 8)).translate(0, 4.42, -0.8));
  // The relic: a caged ember between two hands of gold.
  p.push(gold(turned([[0, 0], [0.34, 0], [0.3, 0.1], [0.12, 0.2], [0.1, 0.42], [0.26, 0.56], [0, 0.56]], 9)).translate(0, 1.92, -0.62));
  p.push(paint(blob([0.2, 0.26, 0.2], { detail: 2, lump: 0.12 }), glowing(0xffb85c, 1.6)).translate(0, 2.76, -0.62));
  for (const s of [-1, 1]) p.push(gold(limb([[0.1 * s, 2.46, -0.62], [0.34 * s, 2.66, -0.6], [0.3 * s, 2.98, -0.6], [0.1 * s, 3.14, -0.6]], [0.05, 0.045, 0.035, 0.01], { sides: 5, rings: 8 })));
  // Candles along the step.
  const hand = new Hand(77);
  for (let i = 0; i < 8; i++) {
    const x = -1.55 + i * 0.44 + hand.off(0.08);
    if (Math.abs(x) < 0.4) continue;
    const h = hand.range(0.12, 0.3), z = -0.16 + hand.off(0.07);
    p.push(paint(turned([[0, 0], [0.065, 0], [0.05, h], [0, h]], 6, { wobble: 0.12, seed: i }), 0xcdbf97).translate(x, 1.66, z));
    p.push(paint(limb([[0, 0, 0], [0.008, 0.06, 0], [0, 0.13, 0]], [0.02, 0.026, 0.002], { sides: 4, rings: 2 }), glowing(0xffc070, 1.7)).translate(x, 1.68 + h, z));
  }
  p.push(wood([[2.1, -0.03, 0.35], [1.95, 0.9, 0.15], [1.75, 1.9, -0.15], [1.65, 3.2, -0.2], [1.0, 4.0, -0.3], [0.2, 4.2, -0.3]], [0.06, 0.15, 0.14, 0.12, 0.09, 0.03], 780, { sides: 6, rings: 18 }));
  p.push(...crown([1.2, 3.95, -0.6], [0.9, 0.3, 0.6], 3, 26, 0.28, 785));
  return join(p).translate(0, -1.2, 0);
}

/** Event: standing stones that hum. */
function menhirs(): Geo {
  const p: Geo[] = [...footing(2.6, 1.5, 800).map((g) => g.translate(0, 0.75, 0))];
  const list = [[-2.0, 2.1, 0.72, 0.1], [-0.85, 3.0, 0.86, -0.04], [0.85, 2.8, 0.82, 0.05], [2.0, 1.7, 0.66, -0.14]] as const;
  list.forEach(([x, h, w, lean], i) => {
    p.push(put(stone(block(w, h, w * 0.62, { chamfer: 0.12, wear: 0.09, taper: 0.28, seed: 801 + i }), 801 + i, { moss: 0.7 }), [x, 0.7, -0.6], [0.03, i * 0.13 - 0.2, lean]));
    // Strokes of one unfinished word.
    const hand = new Hand(830 + i);
    for (let k = 0; k < 4; k++) p.push(put(paint(block(hand.range(0.14, 0.32), 0.05, 0.05), glowing(TEAL, 1.05)), [x + hand.off(0.1) - lean * (k * 0.32 + 0.5), 1.75 + k * 0.3 * (h / 3), -0.6 + w * 0.31 - 0.045 * k * 0.1], [0, i * 0.13 - 0.2, k % 2 ? 1.2 : 0.35]));
  });
  p.push(put(stone(block(2.5, 0.42, 0.72, { chamfer: 0.09, wear: 0.07, seed: 840 }), 840, { moss: 0.95 }), [0.02, 3.55, -0.62], [0, 0.04, -0.06]));
  for (let i = 0; i < 3; i++) p.push(paint(limb([[-0.62, 1.7 + i * 0.5, -0.5], [0, 1.45 + i * 0.5, -0.34], [0.6, 1.75 + i * 0.5, -0.5]], [0.012, 0.018, 0.012], { sides: 4, rings: 6 }), glowing(0xbfffe6, 0.95)));
  p.push(wood([[-2.75, -0.02, 0.32], [-2.3, 0.9, 0.14], [-1.55, 1.6, 0.05], [-0.95, 2.6, -0.2], [-0.5, 3.75, -0.4]], [0.05, 0.14, 0.13, 0.1, 0.03], 850, { sides: 6, rings: 14 }));
  p.push(...crown([0, 3.95, -0.7], [1.2, 0.25, 0.5], 3, 26, 0.28, 855));
  p.push(...caps([[1.4, 1.5, -0.1, 0.13], [1.6, 1.5, -0.25, 0.09], [-1.4, 1.5, -0.12, 0.1]], 860));
  return join(p).translate(0, -0.75, 0);
}

/** Shop: a hollow tree someone lives in. */
function hollowTree(): Geo {
  const p: Geo[] = [
    wood([[0, -1.6, -1.6], [0, 1.2, -1.45], [0.15, 2.7, -1.5], [-0.2, 4.0, -1.7]], [1.7, 1.45, 1.05, 0.62], 901, { sides: 13, rings: 14, ridge: 0.12, ridges: 6, twist: 0.35, knots: 0.08 }),
    // The doorway: a lit room in the trunk framed by bark lips.
    put(paint(blob([0.72, 1.0, 0.24], { detail: 3, lump: 0.05 }), 0x1c0f08), [0, 2.05, -0.28]),
    put(paint(blob([0.5, 0.72, 0.12], { detail: 2, lump: 0.05 }), glowing(0xff9440, 0.5)), [0, 1.98, -0.12]),
    wood([[-0.85, 1.05, 0.02], [-0.86, 1.9, 0.08], [-0.5, 2.85, 0.02], [0.15, 3.1, -0.02], [0.72, 2.7, 0.02], [0.88, 1.8, 0.08], [0.8, 1.05, 0.02]], [0.2, 0.2, 0.18, 0.17, 0.18, 0.2, 0.2], 905, { sides: 7, rings: 20 }),
    // A counter made of one split log.
    put(bark(block(1.7, 0.16, 0.5, { chamfer: 0.05, wear: 0.03, seed: 9 }), 9, { pale: 0.5, moss: 0 }), [0, 1.52, 0.02]),
    wood([[0.6, 3.2, -1.3], [1.5, 3.6, -0.8], [2.2, 3.4, -0.35]], [0.32, 0.2, 0.07], 906, { sides: 6, rings: 9 }),
    wood([[-0.6, 3.1, -1.3], [-1.4, 3.7, -0.8], [-2.1, 3.7, -0.35]], [0.32, 0.2, 0.07], 907, { sides: 6, rings: 9 }),
  ];
  for (const [x, y, z, l] of [[1.6, 2.55, -0.35, 0.85], [2.15, 2.8, -0.3, 0.5], [-1.5, 2.6, -0.4, 0.95], [-2.0, 2.95, -0.3, 0.6]] as const) {
    p.push(paint(limb([[x, y + 0.42, z], [x, y + 0.42 + l * 0.6, z]], [0.012, 0.012], { sides: 4, rings: 1 }), IRON));
    p.push(...lantern(x, y, z, 1));
  }
  // Jars and a bundle on the counter.
  for (const [x, r, c] of [[-0.6, 0.12, 0x8a5a3a], [-0.35, 0.09, 0x58705a], [0.5, 0.14, 0x6a4a6a]] as const) p.push(paint(turned([[0, 0], [r * 0.7, 0], [r, r * 0.9], [r * 0.55, r * 1.7], [r * 0.7, r * 1.95], [0, r * 1.95]], 8, { wobble: 0.06 }), surface({ base: c, edge: 0.2 })).translate(x, 1.68, 0.08));
  // Woven awning.
  p.push(put(paint(plate(1.0, [1.25, 1.2, 1.05, 0.8], 0.05, { bow: 0.35, curl: 0.12, cols: 8 }), (q, _n, out) => { out.set(Math.floor((q.x + 4) / 0.36) % 2 ? 0x6d3f3a : 0xa8905c).multiplyScalar(0.75 + q.y * 0.3); }), [0, 2.75, 0.55], [-1.05, 0, 0]));
  for (const s of [-1, 1]) p.push(wood([[0.7 * s, 1.5, -0.6], [1.5 * s, 1.75, -0.2], [1.75 * s, 1.0, 0.18], [2.3 * s, -0.03, 0.4]], [0.32, 0.27, 0.2, 0.05], 915 + s, { sides: 7, rings: 12, foot: 0.6 }));
  p.push(...crown([-0.1, 4.45, -1.7], [2.3, 0.8, 1.1], 6, 42, 0.44, 920));
  p.push(...caps([[-1.15, 1.75, 0.0, 0.12], [1.2, 1.75, 0.0, 0.11]], 930));
  return join(p);
}

/** Secret: a spring under a stone hood. */
function springhead(): Geo {
  const p: Geo[] = [
    put(stone(rock(1.15, { seed: 1001, cuts: 13, detail: 3, squash: 0.95 }), 1001, { moss: 0.9 }), [0, 0.4, -0.95], [0, 0, 0], [1.3, 1, 0.8]),
    put(dark(blob([0.62, 0.6, 0.35], { detail: 2, lump: 0.1 })), [0, 1.62, -0.25]),
    put(stone(turned([[0, 0], [0.45, 0], [0.62, 0.26], [0.72, 0.46], [0.6, 0.48], [0.52, 0.38], [0, 0.36]], 11, { wobble: 0.08, seed: 6 }), 1002, { moss: 0.6 }), [0, 1.05, -0.02]),
    put(paint(turned([[0, 0], [0.55, 0.01], [0, 0.03]], 11), glowing(TEAL, 1.0)), [0, 1.45, -0.02]),
    paint(limb([[0, 2.0, -0.12], [0.01, 1.85, 0.0], [0, 1.46, 0.02]], [0.045, 0.05, 0.08], { sides: 5, rings: 5 }), glowing(0xbfffe6, 0.95)),
  ];
  p.push(wood([[-1.5, -0.03, 0.2], [-1.15, 1.1, -0.05], [-0.5, 2.1, -0.3], [0.4, 2.35, -0.35], [1.15, 1.6, -0.1], [1.45, 0, 0.2]], [0.05, 0.14, 0.15, 0.14, 0.12, 0.05], 1010, { sides: 6, rings: 18 }));
  p.push(...crown([0, 2.35, -0.9], [1.0, 0.3, 0.6], 4, 26, 0.28, 1015));
  p.push(...caps([[-0.8, 1.45, 0.05, 0.14], [-1.0, 1.42, -0.1, 0.1], [0.85, 1.45, 0.05, 0.12], [1.0, 1.42, -0.12, 0.08]], 1020));
  return join(p);
}

/** Boss: the tree that is the prison, a heart of sap behind its ribs. */
function heartTree(): Geo {
  const p: Geo[] = [];
  const big = (path: Vec3[], r: number[], seed: number, sides = 9, rings = 18) => p.push(wood(path, r, seed, { sides, rings, ridge: 0.16, ridges: 4, twist: 1.1, knots: 0.1 }));
  // Two trunks twist around each other and close over the heart.
  big([[-1.6, -1.6, -2.2], [-1.75, 0.9, -1.9], [-1.55, 2.6, -1.5], [-0.35, 4.6, -1.7], [0.8, 6.0, -2.2]], [1.15, 0.95, 0.72, 0.62, 0.36], 1101, 11, 22);
  big([[1.6, -1.6, -2.2], [1.8, 0.9, -1.9], [1.6, 2.6, -1.6], [0.5, 4.5, -2.1], [-1.0, 5.9, -2.3]], [1.15, 0.95, 0.75, 0.62, 0.34], 1102, 11, 22);
  p.push(put(dark(blob([1.35, 1.75, 0.6], { detail: 3, lump: 0.06 })), [0, 2.55, -2.0]));
  p.push(put(paint(blob([0.62, 0.8, 0.5], { detail: 3, lump: 0.22, grain: 2.4 }), glowing(0x74f03e, 0.7)), [0, 2.6, -1.5]));
  // Ribs across the opening.
  for (let i = 0; i < 5; i++) {
    const y = 1.55 + i * 0.52;
    const s = i % 2 ? 1 : -1;
    p.push(wood([[-1.35 * s, y - 0.2, -1.3], [-0.6 * s, y + 0.08, -0.78], [0.45 * s, y + 0.02, -0.72], [1.35 * s, y + 0.3, -1.25]], [0.13, 0.12, 0.1, 0.08], 1110 + i, { sides: 6, rings: 9 }));
  }
  // Roots along both walls, claws first.
  const root = (path: Vec3[], r: number[], seed: number) => p.push(wood(path, r, seed, { sides: 7, rings: 16, foot: 0.7 }));
  for (const s of [-1, 1]) {
    root([[1.5 * s, 1.3, -1.4], [2.4 * s, 1.95, -0.7], [3.4 * s, 1.85, -0.3], [4.2 * s, 1.2, 0.05], [4.5 * s, -0.05, 0.35]], [0.55, 0.42, 0.34, 0.24, 0.06], 1120 + s);
    root([[1.0 * s, 1.2, -1.1], [1.35 * s, 1.8, -0.35], [1.6 * s, 1.1, 0.2], [2.2 * s, 0.25, 0.4], [2.9 * s, -0.05, 0.8]], [0.45, 0.38, 0.3, 0.2, 0.05], 1130 + s);
    root([[0.4 * s, 1.1, -1.0], [0.55 * s, 1.75, -0.25], [0.6 * s, 0.9, 0.25], [0.4 * s, 0.2, 0.45], [0.8 * s, -0.05, 0.95]], [0.36, 0.3, 0.25, 0.16, 0.05], 1140 + s);
    // Bare branches like antlers.
    big([[0.6 * s, 5.2, -2.1], [1.9 * s, 5.9, -1.8], [3.0 * s, 6.0, -2.0], [3.7 * s, 6.7, -2.2]], [0.36, 0.26, 0.17, 0.04], 1150 + s, 6, 10);
    big([[1.9 * s, 5.9, -1.8], [2.3 * s, 6.5, -1.7], [2.2 * s, 7.0, -1.8]], [0.17, 0.11, 0.02], 1155 + s, 5, 6);
    p.push(...brazier(4.0 * s, -0.5, 1160 + s, 1.35));
    p.push(...crown([2.4 * s, 6.1, -2.3], [1.9, 0.6, 0.9], 4, 40, 0.44, 1170 + s, { light: 0x5d8a3c, dark: 0x112216 }));
  }
  p.push(...crown([0, 6.5, -2.6], [1.8, 0.7, 0.9], 4, 40, 0.46, 1180, { light: 0x5d8a3c, dark: 0x112216 }));
  // Wrapped shapes hanging from the branches: those it kept.
  for (const [x, y, l, k] of [[-2.7, 4.0, 1.7, 1], [2.9, 4.25, 1.5, 0.85], [-3.3, 4.7, 1.0, 0.7]] as const) {
    p.push(paint(limb([[x, y + 0.6 * k, -1.35], [x, y + l, -1.7]], [0.02, 0.02], { sides: 4, rings: 1 }), PALE));
    p.push(paint(limb([[x, y + 0.68 * k, -1.35], [x + 0.03, y + 0.35 * k, -1.33], [x, y - 0.2 * k, -1.35], [x, y - 0.62 * k, -1.35]], [0.05, 0.22 * k, 0.26 * k, 0.03], { sides: 8, rings: 9, ridge: 0.1, ridges: 5, twist: 1.6 }), surface({ base: 0xcfc4a0, mottle: 0x8a7f60, mottleSize: 5 })));
  }
  p.push(...caps([[-2.6, 2.1, -0.45, 0.17], [-2.3, 2.15, -0.6, 0.12], [2.7, 2.05, -0.4, 0.16], [3.0, 2.0, -0.35, 0.1], [0.95, 1.85, -0.3, 0.12]], 1190));
  return join(p);
}

export const FOREST_LANDMARKS = {
  'forest.gate': gate,
  'forest.watcher': watcher,
  'forest.arcade': arcade,
  'forest.elder': elder,
  'forest.waystone': waystone,
  'forest.antlerStele': antlerStele,
  'forest.reliquary': reliquary,
  'forest.menhirs': menhirs,
  'forest.hollowTree': hollowTree,
  'forest.springhead': springhead,
  'forest.heartTree': heartTree,
} as const;

// ---------------------------------------------------------------- moving pieces

/** Sealed door, one tile of briar: two gripping stems and a thorned arch. Runs along local x. */
export function doorBriar(fine: boolean): Geo {
  const p: Geo[] = [
    wood([[-0.5, -0.05, 0.12], [-0.32, 0.5, -0.1], [-0.42, 1.1, 0.1], [-0.05, 1.62, 0], [0.5, 1.5, 0.06]], [0.13, 0.12, 0.1, 0.09, 0.07], 71, { sides: fine ? 6 : 5, rings: fine ? 12 : 7 }),
    wood([[0.5, -0.05, -0.1], [0.3, 0.55, 0.1], [0.44, 1.15, -0.08], [0.08, 1.72, 0.04], [-0.5, 1.66, -0.04]], [0.13, 0.11, 0.1, 0.08, 0.06], 72, { sides: fine ? 6 : 5, rings: fine ? 12 : 7 }),
    wood([[-0.5, 0.3, -0.06], [0, 0.55, 0.08], [0.5, 0.36, -0.04]], [0.07, 0.085, 0.07], 73, { sides: 5, rings: 5 }),
  ];
  for (const [x, y, z, a, b] of [[-0.34, 0.7, 0.1, 0.9, 0.4], [0.4, 0.8, 0.05, -0.8, 0.5], [-0.1, 1.68, 0.1, 0.2, 0.9], [0.32, 1.62, -0.1, -0.5, -0.8], [0.05, 0.6, 0.12, 0.3, 1.1]] as const) {
    p.push(put(bark(limb([[0, 0, 0], [0.02, 0.13, 0], [0.07, 0.25, 0]], [0.045, 0.03, 0.004], { sides: 4, rings: 2 }), 5, { pale: 0.7, moss: 0 }), [x, y, z], [b, 0, a]));
  }
  return join(p);
}

/** The threads that seal the door, stretched between the stems of one tile. Position and normal only. */
export function doorThreads(fine: boolean): Geo {
  const p: Geo[] = [];
  const list: Array<[Vec3, Vec3]> = [[[-0.36, 0.15, 0], [0.4, 1.45, 0]], [[0.36, 0.2, 0], [-0.4, 1.4, 0]], [[-0.5, 0.85, 0.02], [0.5, 1.05, 0.02]], [[-0.5, 1.25, -0.02], [0.5, 0.62, -0.02]]];
  for (const [a, b] of list) {
    const mid: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.06, 0.05];
    p.push(limb([a, mid, b], [0.022, 0.03, 0.022], { sides: 4, rings: fine ? 6 : 3 }));
  }
  const g = join(p.map((x) => paint(x, 0xffffff)));
  g.deleteAttribute('color');
  return g;
}

/** Thornbramble: near-black wine canes, thorns that redden to a lit point. Drawn by `brambleMaterial`. */
const CANE = { base: 0x84504a, mottle: 0x3a1c22, foot: 0x14090c };
const THORN_ROOT = new THREE.Color(0x3a1319);
const THORN_TIP = new THREE.Color(0xff8a6e);

/** One hooked thorn, `h` m long, growing along +y and curling toward +x. */
function thorn(h: number, fine: boolean): Geo {
  const g = limb([[0, -0.03, 0], [h * 0.02, h * 0.42, 0], [h * 0.16, h * 0.76, 0], [h * 0.42, h, 0]], [h * 0.15, h * 0.11, h * 0.06, 0.002], { sides: 4, rings: fine ? 3 : 2 });
  return paint(g, (p, _n, out) => { const k = Math.min(1, Math.max(0, p.y / h)); out.lerpColors(THORN_ROOT, THORN_TIP, k * k); });
}

/** A cane arching over the ground, with thorns that all hook the same way round it. */
function cane(path: Vec3[], r: number, thorns: number, seed: number, fine: boolean): Geo[] {
  const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const out = [paint(limb(path, path.map((_, i) => r * (i === 0 || i === path.length - 1 ? 0.75 : 1)), { sides: 5, rings: fine ? 8 : 4, ridge: 0.18, ridges: 3, twist: 1.6, knots: 0.2, seed }), surface({ ...CANE, mottleSize: 6, footHeight: 0.12, edge: 0.5, seed }), 50)];
  const along = new THREE.Vector3();
  const side = new THREE.Vector3();
  const m = new THREE.Matrix4();
  for (let i = 0; i < thorns; i++) {
    const t = (i + 0.7) / (thorns + 0.4);
    const at = curve.getPointAt(t);
    curve.getTangentAt(t, along);
    // Around the upper half of the cane: thorns that point into the ground would never be seen.
    const a = (((i * 0.618 + seed * 0.37) % 1) - 0.5) * 2.4;
    side.crossVectors(along, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(side, along).normalize().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a));
    m.makeBasis(along, up, new THREE.Vector3().crossVectors(along, up)).setPosition(at);
    out.push(thorn(0.2 + 0.1 * ((i * 0.41 + seed * 0.13) % 1), fine).applyMatrix4(m));
  }
  return out;
}

/** Thornbramble, one tile, origin at its center: two canes cross it from edge to edge, so tiles knit into a thicket. */
export function bramble(fine: boolean): Geo {
  return join([
    ...cane([[-0.54, -0.04, -0.3], [-0.3, 0.2, -0.24], [0.02, 0.31, -0.02], [0.3, 0.2, 0.2], [0.54, -0.04, 0.26]], 0.075, fine ? 6 : 3, 3, fine),
    ...cane([[0.26, -0.04, -0.54], [0.2, 0.13, -0.26], [-0.06, 0.2, 0.1], [-0.26, 0.11, 0.34], [-0.28, -0.04, 0.54]], 0.058, fine ? 5 : 2, 8, fine),
    put(thorn(0.56, fine), [0.3, 0, -0.24], [0.1, 0.7, -0.16]),
    put(thorn(0.46, fine), [-0.32, 0, 0.12], [-0.12, 3.6, -0.1]),
    ...(fine ? [put(thorn(0.36, fine), [0.12, 0, 0.36], [0.2, 5.2, 0.1])] : []),
  ]);
}

/** A burst of bramble filling a disc of 0.7 m (Thornveil's trail): the outer thorns lean out and draw its border. */
export function bramblePatch(): Geo {
  const parts: Geo[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + (i % 2) * 0.12;
    parts.push(put(thorn(0.3 + ((i * 37) % 5) * 0.035, true), [Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42], [0, -a, -0.35]));
  }
  for (const [x, z, h, a] of [[0.1, 0.06, 0.6, 0.4], [-0.18, -0.1, 0.5, 2.6], [0.04, -0.24, 0.42, 4.4], [-0.06, 0.24, 0.46, 5.6]] as const) parts.push(put(thorn(h, true), [x, 0, z], [0, a, -0.08]));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const at = (r: number, y: number, turn: number): Vec3 => [Math.cos(a + turn) * r, y, Math.sin(a + turn) * r];
    parts.push(...cane([at(0.55, -0.04, 0), at(0.38, 0.14, 0.5), at(0.36, 0.16, 1.1), at(0.55, -0.04, 1.7)], 0.05, 3, 20 + i, true));
  }
  return join(parts);
}

/**
 * A root gate, one tile along x: two roots wrung round each other from the floor, bound by three that run on into the
 * next tile like fingers round a sleeve. Sap glows where they press together, so it never reads as a wall.
 */
export function gateRoots(fine: boolean): Geo {
  const p: Geo[] = [];
  const [sides, rings] = fine ? [7, 11] : [5, 6];
  for (let i = 0; i < 2; i++) {
    const path: Vec3[] = [];
    for (let k = 0; k <= 5; k++) { const a = i * Math.PI + k * 0.95; path.push([Math.cos(a) * (0.25 - k * 0.012), k * 0.37 - 0.05, Math.sin(a) * (0.17 - k * 0.012)]); }
    p.push(wood(path, [0.25, 0.22, 0.2, 0.18, 0.14, 0.05], 95 + i, { sides, rings, foot: 0.25, moss: 0.3, pale: 0.35 }));
  }
  const bands = [[0.4, 0.27, 0.13], [0.88, -0.24, 0.12], [1.36, 0.25, 0.115]] as const;
  bands.forEach(([y, z, r], i) => p.push(wood([[-0.5, y, 0], [-0.24, y + 0.07, z], [0.08, y - 0.03, z * 1.1], [0.32, y + 0.05, z * 0.4], [0.5, y, 0]], [r * 0.85, r, r * 1.05, r, r * 0.85], 98 + i, { sides: fine ? 6 : 5, rings: fine ? 9 : 5, moss: 0.2, pale: 0.6 })));
  // Sap: beads where the fingers close, and a run down the front.
  const sap = glowing(TEAL, 1);
  for (const [x, y, z, r] of [[-0.2, 0.56, 0.36, 0.06], [0.24, 0.3, 0.36, 0.05], [0.3, 1.02, 0.17, 0.062], [-0.14, 1.52, 0.29, 0.06], [0.22, 1.56, 0.22, 0.06], [-0.32, 1.04, 0.15, 0.05]] as const) p.push(paint(blob([r, r * 1.3, r], { detail: fine ? 1 : 0, lump: 0.2, seed: 7 }).translate(x, y, z), sap));
  p.push(paint(limb([[-0.14, 1.5, 0.34], [-0.1, 1.22, 0.36], [-0.14, 0.92, 0.27], [-0.2, 0.6, 0.4], [-0.17, 0.3, 0.36], [-0.22, 0.05, 0.36]], [0.014, 0.028, 0.022, 0.032, 0.024, 0.008], { sides: 4, rings: fine ? 12 : 6 }), sap));
  return join(p);
}

/** Thornveil's Rootwall, one tile: three strands wrung together, 1.6 m tall. */
export function rootWall(): Geo {
  const p: Geo[] = [];
  for (let i = 0; i < 3; i++) {
    const path: Vec3[] = [];
    for (let k = 0; k <= 5; k++) { const a = (i / 3) * Math.PI * 2 + k * 0.62; const r = 0.4 - k * 0.045; path.push([Math.cos(a) * r, k * 0.32 - 0.04, Math.sin(a) * r]); }
    p.push(wood(path, [0.22, 0.2, 0.19, 0.17, 0.13, 0.04], 90 + i, { sides: 6, rings: 9, foot: 0.4, moss: 0.2 }));
  }
  for (const [y, a] of [[0.5, 0.9], [0.9, 3.1], [1.2, 5.0], [0.7, 4.2]] as const) p.push(put(bark(limb([[0, 0, 0], [0.13, 0.04, 0], [0.25, 0.14, 0]], [0.05, 0.035, 0.004], { sides: 4, rings: 2 }), 3, { pale: 0.7, moss: 0 }), [Math.cos(a) * 0.36, y, Math.sin(a) * 0.36], [0, -a, 0]));
  return join(p);
}

// ---------------------------------------------------------------- the wood beyond (render/boundaryView.ts)

const FAR_LEAF = { light: 0x33543c, dark: 0x0c1a16 };
const FAR_BROAD = { light: 0x3d5a36, dark: 0x0e1b14 };

/** The wild wood around the rooms, by boundary kind (data/boundary.ts). Each stays inside its kind's planned extent. */
export const FOREST_BOUNDARY: Record<string, (fine: boolean) => Geo> = {
  'forest.pine': (fine) => join([
    wood([[0, -0.1, 0], [0.12, 1.4, 0.05], [-0.08, 3.0, 0], [0.05, 4.5, 0]], [0.3, 0.2, 0.14, 0.04], 201, { sides: 5, rings: 5, foot: 1 }),
    ...([[1.7, 0.98, 0.5], [2.6, 0.78, 0.48], [3.45, 0.56, 0.45], [4.2, 0.32, 0.4]] as const).map(([y, r, h], i) =>
      leaves([r * 0.78, h, r * 0.78], (fine ? 30 : 14) - i * (fine ? 5 : 2), fine ? 0.5 : 0.72, FAR_LEAF, { seed: 210 + i, droop: 1.1 }).translate(i % 2 ? 0.08 : -0.06, y, 0)),
  ]),
  'forest.broadcrown': (fine) => join([
    wood([[0, -0.1, 0], [-0.2, 0.9, 0.05], [0.15, 1.9, 0], [0.4, 2.8, 0.1]], [0.38, 0.27, 0.22, 0.1], 221, { sides: 6, rings: 5, foot: 1 }),
    wood([[0, 1.4, 0], [-0.5, 2.2, -0.2], [-0.7, 2.9, -0.35]], [0.18, 0.12, 0.05], 222, { sides: 5, rings: 3 }),
    ...crown([0.05, 2.85, 0], [1.02, 0.62, 1.0], fine ? 4 : 3, fine ? 34 : 14, fine ? 0.42 : 0.66, 223, FAR_BROAD),
  ]),
  'forest.snag': (fine) => join([
    wood([[0, -0.1, 0], [0.1, 1.2, 0], [-0.08, 2.4, 0.05], [0.06, 3.25, 0]], [0.24, 0.17, 0.12, 0.02], 231, { sides: 6, rings: fine ? 8 : 4, pale: 0.35, moss: 0.1, foot: 1 }),
    wood([[0, 1.8, 0], [0.4, 2.2, 0.1], [0.62, 2.8, 0.05]], [0.09, 0.06, 0.01], 232, { sides: 4, rings: 4, pale: 0.35, moss: 0 }),
    wood([[0, 2.2, 0], [-0.3, 2.55, 0], [-0.4, 3.0, -0.1]], [0.07, 0.045, 0.01], 233, { sides: 4, rings: 4, pale: 0.35, moss: 0 }),
  ]),
  'forest.boulder': (fine) => join([
    stone(rock(0.6, { seed: 241, cuts: 9, detail: fine ? 2 : 1, squash: 0.8 }), 241, { moss: 0.6, foot: 0.5, tone: 0.72, crease: 16 }),
    stone(rock(0.33, { seed: 242, cuts: 8, detail: 1 }), 242, { moss: 0.4, foot: 0.3, tone: 0.72, crease: 16 }).translate(0.58, 0, 0.3),
  ]),
  'forest.bush': (fine) => join(crown([0, 0.34, 0], [0.62, 0.42, 0.6], 3, fine ? 22 : 10, fine ? 0.3 : 0.44, 251, FAR_LEAF)),
  'forest.log': (fine) => join([
    wood([[-1.2, 0.24, 0.05], [-0.3, 0.28, -0.05], [0.5, 0.22, 0.03], [1.15, 0.2, 0]], [0.2, 0.25, 0.24, 0.2], 261, { sides: fine ? 8 : 6, rings: fine ? 8 : 4, moss: 0.65, foot: 0.3 }),
    leaves([0.45, 0.07, 0.2], fine ? 14 : 6, 0.17, FAR_BROAD, { seed: 262, droop: 0.3 }).translate(0.2, 0.46, 0),
  ]),
};
