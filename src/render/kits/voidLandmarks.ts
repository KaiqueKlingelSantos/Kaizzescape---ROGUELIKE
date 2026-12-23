import * as THREE from 'three';
import { block, blob, Hand, join, limb, noise3, paint, put, rock, turned, type Paint, type Vec3 } from '../sculpt';
import { chain, mul } from './catacombKit';
import { arcBar, bay, BINDINGS, box, brass, cloth, flat, hoop, lamp, LAMP, letter, lit, tome, walnut } from './ruinsKit';
import { ash, blade, kernel, loose, obsidian, octant, OCTANTS, prismOf, scrap, tread, VIOLET } from './voidKit';

/**
 * Focal pieces of the Void Dimension (docs/visual-overhaul/BIOME_REDESIGN.md §9; sizes in data/surfaces.ts). Origin on
 * the wall line at floor level, facing the room (+z). Things that arrived whole and were taken apart here.
 */
type Geo = THREE.BufferGeometry;

/** The last of the floor under a piece that opens the wall: broken plates with light between them. */
function footing(halfWidth: number, depth: number, seed: number): Geo[] {
  const hand = new Hand(seed);
  const p: Geo[] = [paint(box(halfWidth * 1.94, 0.42, depth * 0.94), 0x4f35a0).translate(0, -0.52, -depth / 2 + 0.03)];
  const n = Math.max(2, Math.round(halfWidth * 1.1));
  for (let i = 0; i < n; i++) {
    const w = (halfWidth * 2) / n;
    p.push(ash(block(w - 0.07, 0.6, depth + hand.off(0.05), { chamfer: 0.05, wear: 0.025, seed: seed + i }), seed + i, { tone: 0.78 + hand.off(0.06) }).translate((i + 0.5) * w - halfWidth, -0.5 + hand.off(0.03), -depth / 2 + 0.05));
  }
  return p;
}

/** A sky that is not this one: dark above, a colored dawn at the foot. */
const sky = (high: number, low: number, y0: number, y1: number): Paint => {
  const a = new THREE.Color(low), b = new THREE.Color(high);
  return (p, _n, out) => { out.copy(a).lerp(b, Math.min(1, Math.max(0, (p.y - y0) / (y1 - y0))) ** 0.7); };
};
const star = (x: number, y: number, z: number, s: number, color = 0xf0e6ff): Geo => lit(flat([[-s, 0], [0, -s], [s, 0], [0, s]]), color, 0.9).translate(x, y, z);
/** A flat sheet of `cols` × `rows` cells facing +z, bottom at y = 0. */
function sheet(w: number, h: number, cols: number, rows: number, bend: (u: number, v: number) => Vec3): Geo {
  const pos: number[] = [], idx: number[] = [];
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) { const u = c / cols - 0.5, v = r / rows; const d = bend(u, v); pos.push(u * w + d[0], v * h + d[1], d[2]); }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = r * (cols + 1) + c, b = a + cols + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/** Start: the door they came through. Its house stayed behind; its night did not. */
function tornDoor(): Geo {
  const p: Geo[] = [...footing(2.6, 1.6, 2001),
    ...[0, 1, 2].map((i) => put(tread(2.3 - i * 0.28, 0.5, 2010 + i, 0.92 + i * 0.06), [0.04 * i, 0.02 + i * 0.2, 0.02 - i * 0.36], [0, 0.03 * i, 0])),
  ];
  // The other side: a torn sheet of night.
  p.push(paint(flat([[-1.0, 0.5], [1.12, 0.42], [1.05, 1.6], [1.3, 2.4], [0.86, 3.3], [0.2, 3.62], [-0.5, 3.42], [-1.08, 2.7], [-0.9, 1.7]]), sky(0x121a4a, 0x8a5a9c, 0.5, 2.6)).translate(0, 0, -1.12));
  p.push(paint(flat([[-1.0, 0.5], [1.12, 0.42], [1.09, 1.0], [0.62, 1.28], [0.2, 0.98], [-0.32, 1.42], [-0.94, 1.06]]), 0x1c2044).translate(0, 0, -1.1));
  p.push(lit(turned([[0.3, 0], [0, 0.01]], 14).rotateX(Math.PI / 2), 0xfff0d0, 0.75).translate(0.42, 2.62, -1.09), paint(turned([[0.28, 0], [0, 0.012]], 14).rotateX(Math.PI / 2), 0x18204e).translate(0.54, 2.7, -1.07));
  for (const [x, y, s] of [[-0.6, 2.5, 0.045], [-0.3, 3.05, 0.03], [0.08, 2.1, 0.035], [-0.72, 1.85, 0.03], [0.82, 1.95, 0.04], [0.0, 3.3, 0.025], [0.86, 2.9, 0.03]]) p.push(star(x, y, -1.08, s));
  // The frame, split down the middle. The right half went up a hand and turned.
  const post = (h: number, y: number, seed: number, w = 0.5) => ash(block(w, h, 0.62, { chamfer: 0.05, wear: 0.025, seed }), seed, { tone: 1.02 }).translate(0, y, 0);
  const half = (s: number): Geo[] => [
    ash(block(0.68, 0.3, 0.78, { chamfer: 0.06, wear: 0.02, seed: 2030 + s }), 2030, { tone: 0.88, foot: 0.25 }),
    post(1.0, 0.38, 2031 + s), post(0.86, 1.46, 2033 + s), post(0.6, 2.4, 2035 + s, 0.52),
    ash(block(1.28, 0.42, 0.7, { chamfer: 0.06, wear: 0.03, seed: 2037 + s }), 2037, { tone: 1.1 }).translate(-s * 0.4, 3.08, 0), ash(block(1.36, 0.16, 0.82, { chamfer: 0.045, wear: 0.02, seed: 2039 + s }), 2039, { tone: 1.18 }).translate(-s * 0.42, 3.56, 0),
  ];
  p.push(...half(-1).map((g) => put(g, [-1.42, 0, -0.78])), ...half(1).map((g) => put(g, [1.5, 0.26, -0.72], [0.03, -0.16, -0.07])));
  p.push(kernel(0.09, 0.8, 0.9).translate(0.05, 3.42, -0.7), ...letter(2, [-1.42, 2.78, -0.45], 0.26, [0, 0, 0], VIOLET, 0.9), ...letter(4, [1.55, 3.05, -0.34], 0.26, [0, -0.16, -0.07], VIOLET, 0.9));
  // One leaf of the door still hangs where its hinge was.
  const leaf = [walnut(block(0.92, 2.2, 0.1, { chamfer: 0.025, seed: 2050 }), 2050, 1.25), ...[0.35, 1.7].map((y) => brass(box(0.88, 0.1, 0.13), 2051, 1.1).translate(0, y, 0)), brass(hoop(0.09, 0.03, 0.04, 9), 2052, 1.5).translate(0.32, 1.05, 0.09)];
  p.push(...leaf.map((g) => put(g, [-1.0, 0.72, -0.2], [0.03, 0.95, 0.06])));
  p.push(put(ash(block(0.5, 0.62, 0.5, { chamfer: 0.05, wear: 0.02, seed: 2060 }), 2060, { tone: 0.9, foot: 0.25 }), [-2.2, 0, -0.3], [0, 0.2, 0]), ...lamp(-2.2, 0.64, -0.3, 1.35), put(blade(1.15, 0.24, 2061), [2.3, 0, -0.35], [0.1, 0, -0.16]), put(blade(0.7, 0.17, 2062), [2.05, 0, -0.1], [0.26, 0, 0.2]));
  p.push(...loose([[-0.7, 4.0, -0.7, 0.1], [0.5, 4.08, -0.6, 0.08], [2.2, 2.1, -0.4, 0.09], [2.3, 2.75, -0.6, 0.07], [-2.3, 1.95, -0.6, 0.08], [1.0, 0.75, 0.0, 0.07]], 2070, 1.15));
  return join(p);
}

/** Combat: one flight climbs, its twin hangs. Both arrive at the same landing. */
function invertedStair(): Geo {
  const p: Geo[] = [...footing(2.8, 2.0, 2101)];
  for (let i = 0; i < 7; i++) p.push(put(tread(0.6, 1.0, 2110 + i, 0.84 + i * 0.045), [-2.25 + i * 0.53, 0.04 + i * 0.3, -0.62], [0.02 * (i % 3 - 1), 0.04 * (i % 2 ? 1 : -1), 0.025 * (i % 3 - 1)]));
  // The hanging flight: treads down, posts down, its own lamp burning toward the floor.
  for (let i = 0; i < 7; i++) p.push(put(tread(0.6, 0.9, 2120 + i, 0.72 + i * 0.03), [-2.2 + i * 0.53, 4.14 - i * 0.27, -1.42], [Math.PI, 0.04 * (i % 2 ? 1 : -1), 0.03 * (i % 3 - 1)]));
  // The landing both of them reach, with the door that opens from either side.
  p.push(ash(block(1.35, 0.24, 1.7, { chamfer: 0.05, wear: 0.03, seed: 2130 }), 2130, { tone: 1.08 }).translate(2.0, 2.1, -0.95));
  p.push(put(ash(rock(0.62, { cuts: 9, detail: 1, squash: 0.9, seed: 2131 }), 2131, { tone: 0.8 }), [2.0, 2.06, -0.95], [Math.PI, 0, 0]), kernel(0.12, 0.7, 0.85).translate(2.0, 0.92, -0.9));
  p.push(...[-0.42, 0.42].map((x) => ash(block(0.16, 1.15, 0.24, { chamfer: 0.035, wear: 0.01, seed: 2133 }), 2133, { tone: 1.05 }).translate(2.0 + x, 2.38, -1.35)), put(ash(block(1.14, 0.2, 0.3, { chamfer: 0.04, seed: 2134 }), 2134, { tone: 1.14 }), [2.02, 3.62, -1.35], [0, 0.04, 0.05]), paint(flat([[-0.33, 0], [0.33, 0], [0.33, 1.14], [-0.33, 1.14]]), sky(0x2a1660, 0xa070ff, 0, 1.1)).translate(2.0, 2.36, -1.42), star(2.08, 3.1, -1.4, 0.04), star(1.86, 2.85, -1.4, 0.03));
  // Balusters on the climbing side; the same count, hanging.
  for (let i = 0; i < 4; i++) p.push(brass(limb([[-1.98 + i * 1.06, 0.3 + i * 0.6, -0.16], [-1.98 + i * 1.06, 1.05 + i * 0.6, -0.16]], [0.045, 0.035], { sides: 5, rings: 2 }), 2140, 1.1));
  p.push(brass(limb([[-2.05, 1.06, -0.16], [-0.4, 1.96, -0.16]], [0.05, 0.045], { sides: 5, rings: 2 }), 2141, 1.2), brass(limb([[-0.1, 2.18, -0.14], [1.3, 2.95, -0.16]], [0.045, 0.05], { sides: 5, rings: 2 }), 2142, 1.2));
  for (let i = 0; i < 3; i++) p.push(brass(limb([[-1.4 + i * 1.06, 3.72 - i * 0.54, -1.0], [-1.4 + i * 1.06, 3.1 - i * 0.54, -1.0]], [0.04, 0.035], { sides: 5, rings: 1 }), 2143, 1.0));
  p.push(...lamp(0, 0, 0, 1.2).map((g) => put(g, [-0.35, 3.0, -1.3], [Math.PI, 0, 0])), ...lamp(2.38, 2.34, -0.42, 1.15), ...tome([1.7, 2.35, -0.35], 0.4, 0.3, 0.1, 0.5, BINDINGS[3]));
  p.push(put(blade(1.25, 0.3, 2150, { sides: 6 }), [0.7, 0, -1.4], [-0.05, 0, 0.1]), put(blade(0.8, 0.2, 2151), [1.15, 0, -1.2], [0.1, 0, -0.25]), ...loose([[0.4, 1.0, -0.3, 0.1], [-1.5, 2.4, -0.9, 0.09], [1.2, 3.6, -1.2, 0.1], [-2.5, 1.5, -1.0, 0.07], [0.9, 0.6, -0.2, 0.07]], 2160, 1.1));
  return join(p);
}

/** Combat: an arch that let go of its own stones and kept the light it was holding. */
function splitArch(): Geo {
  const p: Geo[] = [...footing(2.8, 1.5, 2201)];
  const cy = 1.85, r = 1.7, n = 11;
  const hand = new Hand(2202);
  for (const s of [-1, 1]) {
    p.push(ash(block(1.15, 0.36, 1.15, { chamfer: 0.07, wear: 0.03, seed: 2203 + s }), 2203, { tone: 0.86, foot: 0.3 }).translate(1.95 * s, 0, -0.75));
    [[0.46, 0.56, 0.86], [1.12, 0.52, 0.82]].forEach(([y, h, w], i) => p.push(put(ash(block(w, h, w, { chamfer: 0.06, wear: 0.03, seed: 2210 + i + s * 3 }), 2210 + i, { tone: 0.95 + i * 0.07 }), [1.95 * s + hand.off(0.05), y, -0.75], [hand.off(0.03), hand.off(0.14), hand.off(0.05)])));
    p.push(kernel(0.16, 1.1, 0.85).translate(1.95 * s, 1.08, -0.75));
  }
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI;
    const crown = Math.sin(a) ** 2;
    const q = r + 0.12 + crown * (0.42 + hand.range(0, 0.14));
    const tilt = hand.off(0.1) + (i === 6 ? -0.22 : 0);
    p.push(put(ash(block(((Math.PI * r) / n) * 0.98, 0.56, 0.86, { chamfer: 0.05, wear: 0.025, taper: -0.16, seed: 2220 + i }), 2220 + i, { tone: 0.95 + ((i * 5) % 4) * 0.06 }), [Math.cos(a) * q * 1.06, cy + Math.sin(a) * q, -0.75 + hand.off(0.08)], [hand.off(0.1), hand.off(0.14), a - Math.PI / 2 + tilt]));
  }
  // The curve it had: a thread of light, where the stones used to meet.
  p.push(lit(arcBar(r * 1.02, 0.12, Math.PI - 0.12, 0.045, 26, 4), VIOLET, 1.05).translate(0, cy, -0.75));
  for (let i = 0; i < 9; i++) { const x = -1.3 + i * 0.325, top = cy + Math.sqrt(Math.max(0, r * r - x * x)); p.push(lit(limb([[x, top, -0.75], [x + hand.off(0.05), top - hand.range(0.7, 1.7), -0.75 + hand.off(0.08)]], [0.012, 0.005], { sides: 3, rings: 1 }), VIOLET, 0.8)); }
  // What stands under it: a font of dark glass.
  p.push(ash(turned([[0.72, 0], [0.72, 0.16], [0.6, 0.22], [0, 0.23]], 9), 2240, { tone: 0.9, foot: 0.15 }).translate(0, 0, -0.75), put(blade(1.0, 0.24, 2241, { sides: 6 }), [0, 0.2, -0.78], [0, 0, 0.03]), put(blade(0.62, 0.15, 2242), [0.24, 0.2, -0.62], [0.12, 0, -0.3]), put(blade(0.5, 0.13, 2243), [-0.24, 0.2, -0.6], [0.16, 0, 0.36]));
  p.push(put(ash(block(0.7, 0.42, 0.6, { chamfer: 0.06, wear: 0.05, seed: 2250 }), 2250, { tone: 0.9 }), [1.0, 0, -0.1], [0, 0.5, 0.04]), ...loose([[-0.9, 0.62, -0.2, 0.1], [0.75, 1.0, -0.5, 0.08], [-1.2, 4.1, -0.7, 0.1], [1.5, 3.9, -0.7, 0.09], [-2.5, 2.4, -0.6, 0.09], [2.6, 2.5, -0.5, 0.07]], 2260, 1.12));
  return join(p);
}

/** Combat and event: somebody's bedroom, seen from the outside. The lamp is on. */
function outsideRoom(): Geo {
  const wall = 0x8c6a5c;
  const room: Geo[] = [
    walnut(block(2.6, 0.16, 2.0, { chamfer: 0.03, wear: 0.01, seed: 2301 }), 2301, 1.3),
    ...[-0.98, -0.33, 0.33, 0.98].map((x) => walnut(box(0.02, 0.012, 1.94), 2302, 0.6).translate(x, 0.155, 0)),
    // Two walls; the corner of the far one tore off.
    scrap(prismOf([[-1.3, 0], [1.3, 0], [1.3, 1.45], [0.86, 1.62], [0.62, 1.98], [-1.3, 1.98]], 0.12), wall, 2303, 14).translate(0, 0.16, -0.88),
    scrap(prismOf([[-0.5, 0], [0.94, 0], [0.94, 1.98], [0.62, 1.9], [0.44, 1.2], [0.12, 0.86], [-0.06, 0.34], [-0.46, 0.2]], 0.12), mul(wall, 0.86), 2304, 14).rotateY(Math.PI / 2).translate(-1.3, 0.16, 0),
    walnut(box(2.6, 0.13, 0.05), 2305, 1.1).translate(0, 0.16, -0.86), walnut(box(0.05, 0.13, 1.86), 2305, 1.1).translate(-1.16, 0.16, 0),
    // The window, and the evening it still has.
    walnut(box(0.78, 0.92, 0.07), 2306, 1.35).translate(0.12, 0.8, -0.86), lit(flat([[-0.31, -0.38], [0.31, -0.38], [0.31, 0.38], [-0.31, 0.38]]), 0xffa860, 0.62).translate(0.12, 1.26, -0.82), walnut(box(0.05, 0.8, 0.04), 2306, 1.3).translate(0.12, 0.86, -0.8), walnut(box(0.66, 0.05, 0.04), 2306, 1.3).translate(0.12, 1.24, -0.8),
    // The bed, unmade.
    walnut(block(1.0, 0.24, 1.5, { chamfer: 0.03, seed: 2310 }), 2310, 1.05).translate(-0.68, 0.16, -0.08), scrap(block(0.92, 0.16, 1.4, { chamfer: 0.05, wear: 0.01, seed: 2311 }), 0xd8d0c0, 2311).translate(-0.68, 0.38, -0.08), cloth(block(0.98, 0.14, 0.86, { chamfer: 0.06, wear: 0.03, seed: 2312 }), 0x4d6a8c, 2312).translate(-0.66, 0.48, 0.22), put(scrap(block(0.56, 0.16, 0.3, { chamfer: 0.06, wear: 0.02, seed: 2313 }), 0xe6dfd0, 2313), [-0.68, 0.53, -0.58], [0.2, 0.1, 0]), walnut(block(1.04, 0.7, 0.09, { chamfer: 0.03, seed: 2314 }), 2314, 1.25).translate(-0.68, 0.16, -0.8),
    // The table by it.
    walnut(turned([[0.2, 0], [0.06, 0.06], [0.06, 0.44], [0.3, 0.48], [0.3, 0.55]], 9), 2315, 1.3).translate(0.14, 0.16, -0.5), ...lamp(0.14, 0.71, -0.5, 1.15), ...tome([0.3, 0.71, -0.36], 0.22, 0.16, 0.05, 0.4, BINDINGS[1]),
    cloth(turned([[0.55, 0], [0.55, 0.03], [0, 0.035]], 14), 0x8a3f4c, 2316).translate(0.55, 0.16, 0.38), cloth(turned([[0.36, 0.03], [0.36, 0.045], [0, 0.05]], 12), 0xc09a5c, 2317).translate(0.55, 0.16, 0.38),
    ...bay(0.62, 1.32, 3, 2320, { wood: true, depth: 0.3, per: 5, gaps: 0.15 }).map((g) => g.translate(0.92, 0.16, -0.56)),
    // Slippers.
    ...[0, 0.13].map((z) => put(cloth(blob([0.09, 0.04, 0.05], { detail: 0, lump: 0 }), 0x9a4452, 2330), [0.0, 0.2, 0.42 + z], [0, 0.2, 0])),
  ];
  const at: Vec3 = [0.1, 1.18, -0.85], tilt: Vec3 = [0.1, 0.1, -0.13];
  const p: Geo[] = [...footing(2.3, 2.0, 2340), ...room.map((g) => put(g, at, tilt, 1.06))];
  // It came with a piece of its street.
  p.push(...([[0, 0.62, 0.95, 0], [-0.85, 0.42, 0.7, 1], [0.8, 0.45, 0.8, 2]] as const).map(([x, r, h, i]) => put(ash(turned([[0.02, -h], [r * 0.4, -h * 0.75], [r * 0.86, -h * 0.4], [r, 0], [0, 0.01]], 7, { wobble: 0.25, seed: 2350 + i }), 2350 + i, { tone: 0.74, crease: 16 }), [0.1 + x, 1.16 + x * -0.12, -0.85], [0, i, 0])));
  p.push(kernel(0.12, 0.5, 0.8).translate(0.05, 0.12, -0.8), put(scrap(prismOf([[-0.22, 0], [0.3, 0.06], [0.24, 0.42], [-0.1, 0.36]], 0.12), wall, 2360, 14), [1.55, 2.85, -1.4], [0.2, 0.3, -0.5]), put(scrap(prismOf([[-0.2, 0], [0.2, 0.05], [0.1, 0.3]], 0.12), wall, 2361, 14), [1.1, 3.4, -1.5], [0.1, -0.3, 0.6]), put(scrap(prismOf([[-0.16, 0], [0.2, 0.0], [0.1, 0.36], [-0.12, 0.3]], 0.12), mul(wall, 0.86), 2362, 14), [-1.6, 2.9, -0.35], [0.1, 1.2, 0.4]), put(walnut(block(0.5, 0.06, 0.2, { chamfer: 0.015 }), 2363, 1.2), [1.55, 1.05, -0.2], [0.4, 0.5, 0.3]));
  p.push(put(blade(1.0, 0.24, 2370, { sides: 6 }), [-1.9, 0, -0.5], [0.05, 0, 0.12]), put(blade(0.62, 0.17, 2371), [-1.62, 0, -0.2], [0.2, 0, -0.2]), put(blade(0.8, 0.2, 2372), [1.95, 0, -0.6], [0.05, 0, -0.18]), ...loose([[-1.5, 3.7, -1.1, 0.09], [0.3, 3.95, -1.2, 0.08], [1.9, 2.0, -0.5, 0.08], [0.9, 0.5, -0.1, 0.08]], 2380, 1.1));
  return join(p);
}

/** Small piece: a ball in eight parts around the light that was in it. */
function splitSphere(): Geo {
  const p: Geo[] = [...footing(1.1, 1.1, 2401),
    ash(block(1.35, 0.24, 0.95, { chamfer: 0.05, wear: 0.02, seed: 2402 }), 2402, { tone: 0.88, foot: 0.2 }).translate(0, 0, -0.5), put(ash(block(0.62, 0.42, 0.56, { chamfer: 0.05, wear: 0.02, seed: 2403 }), 2403, { tone: 1.0 }), [0, 0.3, -0.5], [0, 0.06, 0.02]), put(ash(block(0.78, 0.13, 0.7, { chamfer: 0.035, wear: 0.02, seed: 2404 }), 2404, { tone: 1.1 }), [0.02, 0.79, -0.5], [0.03, -0.08, -0.04]),
    kernel(0.2, 0.74, 1.1).translate(0, 1.56, -0.5),
  ];
  OCTANTS.forEach((s, i) => { const k = 0.13 + (i % 3) * 0.035; p.push(put(obsidian(octant(0.46, s, 0.3), 2410 + i, { tone: 1.1, h: 3 }), [s[0] * k, 1.56 + s[1] * k, -0.5 + s[2] * k], [s[0] * 0.08, s[2] * 0.1, s[1] * s[0] * 0.09])); });
  p.push(put(brass(arcBar(0.8, 0.5, 3.4, 0.032, 16, 4), 2420, 1.2), [0, 1.56, -0.5], [0.5, 0.3, 0.2]), put(brass(arcBar(0.8, 3.75, 6.3, 0.032, 14, 4), 2421, 1.2), [0.03, 1.52, -0.5], [0.5, 0.3, 0.2]));
  p.push(...letter(1, [-0.02, 0.5, -0.2], 0.24, [0, 0.06, 0], VIOLET, 0.95), put(blade(0.6, 0.15, 2430), [-0.82, 0, -0.3], [0.12, 0, 0.2]), put(blade(0.42, 0.11, 2431), [0.84, 0, -0.22], [0.2, 0, -0.25]), ...loose([[0.62, 2.2, -0.5, 0.05], [-0.66, 1.0, -0.3, 0.05]], 2440, 1.2));
  return join(p);
}

/** Elite: a tower clock, still telling six different times. */
function brokenHour(): Geo {
  const cy = 2.4, r = 1.6;
  const p: Geo[] = [...footing(2.7, 1.8, 2501),
    ash(block(3.3, 0.36, 1.25, { chamfer: 0.06, wear: 0.03, seed: 2502 }), 2502, { tone: 0.86, foot: 0.28 }).translate(0, 0, -0.85), put(ash(block(1.5, 0.3, 1.0, { chamfer: 0.05, wear: 0.03, seed: 2503 }), 2503, { tone: 0.96 }), [-0.55, 0.42, -0.9], [0, 0.05, 0.03]), put(ash(block(0.95, 0.26, 0.95, { chamfer: 0.05, wear: 0.03, seed: 2504 }), 2504, { tone: 1.0 }), [0.78, 0.44, -0.9], [0, -0.08, -0.06]),
    kernel(0.2, 0.6, 1.0).rotateX(Math.PI / 2).translate(0, cy, -0.95),
  ];
  const cuts = [0.25, 1.35, 2.3, 3.45, 4.5, 5.35, 0.25 + Math.PI * 2];
  for (let i = 0; i < 6; i++) {
    const a = cuts[i], b = cuts[i + 1], m = (a + b) / 2, n = Math.ceil((b - a) / 0.26);
    const arc = (q: number) => Array.from({ length: n + 1 }, (_, k): [number, number] => { const t = a + ((b - a) * k) / n; return [Math.cos(t) * q, Math.sin(t) * q]; });
    const wedge: Geo[] = [
      ash(prismOf([[Math.cos(m) * 0.34, Math.sin(m) * 0.34], ...arc(r)], 0.24), 2510 + i, { tone: 1.42, crease: 20 }),
      brass(put(arcBar(r * 0.985, a + 0.02, b - 0.02, 0.085, n * 2, 5), [0, 0, 0.0]), 2520 + i, 1.05),
      brass(arcBar(r * 0.62, a + 0.08, b - 0.08, 0.025, n * 2, 4), 2526, 1.3).translate(0, 0, 0.02),
    ];
    for (let h = 0; h < 12; h++) {
      const t = (h / 12) * Math.PI * 2 + 0.06;
      const w = t < a ? t + Math.PI * 2 : t;
      if (w > a + 0.08 && w < b - 0.08) wedge.push(put(h % 3 ? paint(box(0.07, 0.24, 0.03), 0x2c2150) : lit(box(0.1, 0.32, 0.035), VIOLET, 0.95), [Math.cos(w) * 1.16, Math.sin(w) * 1.16, 0.01], [0, 0, w - Math.PI / 2]));
    }
    const push = 0.12 + ((i * 7) % 5) * 0.05;
    p.push(...wedge.map((g) => put(g, [Math.cos(m) * push, cy + Math.sin(m) * push, -0.62 + ((i * 3) % 4) * 0.07 - Math.sin(m) * 0.42], [Math.sin(m) * -0.07 - 0.26, Math.cos(m) * 0.1, ((i % 3) - 1) * 0.05])));
  }
  // Three hands, none of them on its pin.
  for (const [a, l, z, x, y] of [[1.9, 1.2, -0.34, 0.05, 0.08], [-0.45, 0.82, -0.28, 0.12, -0.06], [3.7, 1.0, -0.2, -0.1, -0.1]]) p.push(put(brass(prismOf([[-0.05, -0.18], [0.05, -0.18], [0.08, l * 0.62], [0, l], [-0.08, l * 0.62]], 0.05), 2530, 0.75), [x, cy + y, z + 0.1], [-0.26 * Math.sin(a), 0.06, a - Math.PI / 2]));
  // The works, scattered in good order.
  const gear = (q: number, teeth: number, seed: number): Geo[] => [brass(hoop(q, q * 0.3, 0.09, teeth), seed), brass(hoop(q * 0.26, q * 0.16, 0.13, 8), seed, 1.2), ...[0, 1].map((k) => brass(box(q * 1.7, 0.06, 0.05).translate(0, -0.03, 0).rotateZ(k * 1.57), seed, 0.9)), ...Array.from({ length: teeth }, (_, k) => put(brass(box(q * 0.2, q * 0.17, 0.08), seed, 1.15), [Math.cos((k / teeth) * 6.283) * q, Math.sin((k / teeth) * 6.283) * q, 0], [0, 0, (k / teeth) * 6.283 - Math.PI / 2]))];
  p.push(...gear(0.5, 11, 2540).map((g) => put(g, [2.02, 1.32, -0.55], [0.1, -0.25, 0.1])), ...gear(0.32, 9, 2541).map((g) => put(g, [2.2, 2.3, -0.75], [-0.1, -0.3, 0.3])), ...gear(0.4, 10, 2542).map((g) => put(g, [-2.12, 1.9, -0.8], [0.1, 0.35, 0])));
  p.push(...lamp(-2.2, 0, -0.1, 1.4), put(blade(0.85, 0.21, 2550), [1.95, 0, -0.3], [0.1, 0, -0.14]), put(blade(0.55, 0.15, 2551), [2.25, 0, -0.15], [0.2, 0, -0.35]), ...loose([[1.4, 4.0, -0.7, 0.09], [-1.6, 3.8, -0.7, 0.1], [-2.3, 2.9, -0.6, 0.06], [0.3, 0.9, -0.1, 0.07]], 2560, 1.15));
  return join(p);
}

/** Treasure: an obsidian egg that opened, once, for nobody. */
function partedVault(): Geo {
  const cy = 1.72;
  const p: Geo[] = [...footing(2.2, 1.8, 2601),
    ...[[1.7, 0.18, 0, 0.84], [1.25, 0.18, 0.2, 0.94], [0.86, 0.16, 0.4, 1.04]].map(([w, h, y, tone], i) => put(ash(block(w * 1.5, h, w * 0.9, { chamfer: 0.045, wear: 0.02, seed: 2602 + i }), 2602 + i, { tone, foot: i ? 0 : 0.15 }), [0, y, -0.82], [0, i * 0.05, 0])),
    put(lit(turned([[0, -0.44], [0.25, 0], [0, 0.44]], 6), LAMP, 1.05), [0, cy, -0.82], [0, 0.3, 0.08]),
  ];
  OCTANTS.forEach((s, i) => {
    const up = s[1] > 0;
    const k = up ? 0.42 : 0.14;
    p.push(put(obsidian(octant(0.82, s, 0.66), 2610 + i, { tone: 1.05, h: 3 }), [s[0] * k, cy + (up ? 0.3 : -0.1), -0.82 + s[2] * k * 0.7], up ? [s[2] * 0.5, 0, -s[0] * 0.55] : [0, 0, 0]));
    // Its lining is gold.
    p.push(put(brass(octant(0.655, s, 0.6), 2620 + i, 1.25), [s[0] * k, cy + (up ? 0.3 : -0.1), -0.82 + s[2] * k * 0.7], up ? [s[2] * 0.5, 0, -s[0] * 0.55] : [0, 0, 0]));
  });
  for (const [q, tilt] of [[0.42, [1.2, 0, 0.3]], [0.54, [0.5, 0.5, 0]]] as const) p.push(put(brass(hoop(q, 0.03, 0.03, 18), 2630, 1.4), [0, cy, -0.82], tilt as Vec3));
  // Coins that rolled out, and coins that rolled up.
  const hand = new Hand(2640);
  for (let i = 0; i < 26; i++) {
    const a = hand.range(-0.4, 3.5), q = hand.range(0.7, 1.7), air = i > 17;
    p.push(put(brass(turned([[0.085, 0], [0.085, 0.028], [0, 0.03]], 8), 2641, 1.45), [Math.cos(a) * q * (air ? 0.8 : 1), air ? hand.range(1.0, 3.0) : 0.02 + (q < 1.25 ? 0.18 : 0), -0.7 + Math.sin(a) * q * 0.42], air ? [hand.off(1.4), 0, hand.off(1.4)] : [hand.off(0.15), 0, hand.off(0.15)]));
  }
  for (const s of [-1, 1]) p.push(put(ash(block(0.46, 0.8, 0.46, { chamfer: 0.05, wear: 0.02, seed: 2650 }), 2650, { tone: 0.92, foot: 0.3 }), [1.78 * s, 0, -0.55], [0, 0.12 * s, 0]), put(ash(block(0.54, 0.12, 0.54, { chamfer: 0.035, seed: 2651 }), 2651, { tone: 1.1 }), [1.78 * s, 0.87, -0.55], [0.03, 0, 0.04 * s]), put(blade(0.7 + 0.2 * s, 0.17, 2652 + s, { loose: true }), [1.78 * s, 1.15, -0.55], [0, 0, 0.06]), kernel(0.05, 0.3, 0.9).translate(1.78 * s, 1.1, -0.42));
  p.push(...loose([[-1.1, 3.15, -0.8, 0.09], [1.2, 3.0, -0.8, 0.08], [0.1, 3.3, -0.8, 0.07]], 2660, 1.15));
  return join(p);
}

/** Event: a mirror whose pieces remember different skies. */
function mirror(): Geo {
  const cy = 2.2, z = -0.75;
  const p: Geo[] = [];
  // The mirror leans back, so its skies face the room and the one above.
  const lean = (g: Geo) => put(g.translate(0, -0.72, -z), [0, 0.72, z + 0.18], [-0.3, 0, 0], 1.12);
  const base: Geo[] = [...footing(2.3, 1.5, 2701),
    ash(block(2.6, 0.26, 1.1, { chamfer: 0.05, wear: 0.03, seed: 2702 }), 2702, { tone: 0.88, foot: 0.2 }).translate(0, 0, z), put(ash(block(1.7, 0.2, 0.8, { chamfer: 0.045, wear: 0.02, seed: 2703 }), 2703, { tone: 1.0 }), [0, 0.32, z], [0, 0.03, 0.01]),
  ];
  // The frame, in five lengths, each a little out of true.
  const hand = new Hand(2710);
  for (const [a, b] of [[-1.2, -0.1], [0.05, 1.2], [1.35, 2.35], [2.5, 3.45], [3.6, 4.3]]) {
    const m = (a + b) / 2, q = 0.08 + hand.range(0, 0.1);
    const at: Vec3 = [Math.cos(m) * q, cy + Math.sin(m) * q, z], rot: Vec3 = [hand.off(0.06), hand.off(0.1), hand.off(0.05)];
    const oval = (g: Geo) => g.scale(0.82, 1.16, 1);
    p.push(put(oval(brass(arcBar(1.42, a, b, 0.11, 14, 6), 2711, 1.05)), at, rot), put(oval(brass(arcBar(1.27, a + 0.03, b - 0.03, 0.035, 12, 4), 2712, 1.4)), at, rot));
    p.push(put(oval(lit(turned([[0, -0.09], [0.06, 0], [0, 0.09]], 5), VIOLET, 0.95).translate(Math.cos(m) * 1.56, Math.sin(m) * 1.56, 0)), at, rot));
  }
  // Nine panes, nine places.
  const skies: Array<[number, number]> = [[0x2a5a4c, 0x9ac46a], [0x3a2c70, 0xb49aff], [0x7a2a3c, 0xffa070], [0x243a86, 0xa8d0ff], [0x59306e, 0xff9ac0], [0x1c2050, 0x6a78d0], [0x6a4a2a, 0xffd890], [0x1e4a5c, 0x80d8c8], [0x40245c, 0xc07cff]];
  const panes: Array<Array<[number, number]>> = [
    [[-0.2, -1.35], [0.42, -1.2], [0.2, -0.5], [-0.3, -0.62]], [[0.48, -1.12], [0.86, -0.62], [0.72, -0.2], [0.27, -0.46]], [[-0.36, -0.6], [-0.26, -1.26], [-0.74, -0.86], [-0.92, -0.32]],
    [[-0.24, -0.52], [0.2, -0.42], [0.34, 0.22], [-0.18, 0.36]], [[0.28, -0.4], [0.74, -0.12], [0.96, 0.34], [0.42, 0.24]], [[-0.3, -0.5], [-0.24, 0.34], [-0.9, 0.42], [-0.96, -0.22]],
    [[-0.18, 0.44], [0.36, 0.32], [0.5, 0.96], [0.1, 1.36]], [[0.44, 0.34], [0.95, 0.44], [0.8, 0.9], [0.58, 1.04]], [[-0.86, 0.52], [-0.24, 0.45], [0.0, 1.36], [-0.52, 1.12]],
  ];
  panes.forEach((pts, i) => {
    const cx = pts.reduce((s, q) => s + q[0], 0) / 4, c = pts.reduce((s, q) => s + q[1], 0) / 4;
    const area = pts.reduce((s, q, k) => { const n = pts[(k + 1) % 4]; return s + q[0] * n[1] - n[0] * q[1]; }, 0);
    const ring = area > 0 ? pts : [...pts].reverse();
    const out = 1.07, at: Vec3 = [cx * out, cy + c * out, z + 0.06 + hand.off(0.07)], rot: Vec3 = [hand.off(0.12), hand.off(0.14), hand.off(0.05)];
    const local = ring.map(([x, y]): [number, number] => [x - cx, y - c]);
    const [hi, lo] = skies[i];
    const bright: Paint = (() => { const s = sky(hi, lo, -0.35, 0.3); return (q, n, o) => { s(q, n, o); o.multiplyScalar(1.5); o.setRGB(Math.min(1, o.r), Math.min(1, o.g), Math.min(1, o.b)); }; })();
    p.push(put(obsidian(prismOf(local, 0.06), 2720 + i, { tone: 1.2 }), at, rot), put(paint(flat(local.map(([x, y]) => [x * 0.92, y * 0.92] as const)), bright).translate(0, 0, 0.012), at, rot), put(star(0.04, 0.1, 0.02, 0.035), at, rot));
  });
  p.forEach(lean);
  p.push(...base);
  for (const s of [-1, 1]) p.push(put(blade(1.3 - s * 0.25, 0.27, 2740 + s, { sides: 6 }), [1.85 * s, 0, -0.8], [0.03, 0, -0.1 * s]), put(blade(0.6, 0.16, 2743 + s), [1.55 * s, 0, -0.4], [0.2, 0, 0.18 * s]));
  // Slivers on the step.
  for (let i = 0; i < 5; i++) p.push(put(paint(flat([[-0.1, 0], [0.12, 0.02], [0.02, 0.17]]), skies[i][1]), [-0.7 + i * 0.34, 0.275, z + 0.42 + (i % 2) * 0.06], [-1.45, 0, i]));
  p.push(...loose([[-1.5, 3.3, z, 0.08], [1.45, 3.5, z, 0.09], [0.2, 4.05, z, 0.06]], 2750, 1.15));
  return join(p);
}

/** Shop: a raft of other people's floors, and the only sail that finds a wind here. */
function raft(): Geo {
  const p: Geo[] = [...footing(2.5, 1.8, 2801)];
  const hand = new Hand(2802);
  // Two beams, nine planks that do not match.
  for (const z of [-1.35, -0.3]) p.push(walnut(limb([[-2.35, 0.42, z], [0, 0.36, z], [2.35, 0.44, z]], [0.13, 0.15, 0.13], { sides: 7, rings: 4 }), 2803, 0.9));
  for (let i = 0; i < 9; i++) p.push(put(scrap(block(0.48, 0.1, 1.62 + hand.off(0.14), { chamfer: 0.025, wear: 0.015, seed: 2810 + i }), [0x7a5a44, 0x6b4a3a, 0x8a7a68, 0x5c5048][i % 4], 2810 + i), [-2.02 + i * 0.505, 0.54 + hand.off(0.012), -0.82 + hand.off(0.05)], [0, hand.off(0.03), 0]));
  p.push(...[-1.5, 0.1, 1.6].map((x) => kernel(0.12, 0.42, 0.85).translate(x, 0.16, -0.7)));
  // Mast and patched sail.
  p.push(walnut(limb([[-0.9, 0.6, -1.35], [-0.86, 2.3, -1.35], [-0.8, 3.95, -1.35]], [0.1, 0.085, 0.05], { sides: 7, rings: 4 }), 2830, 1.1), walnut(limb([[-1.95, 3.55, -1.2], [1.5, 3.72, -1.2]], [0.05, 0.05], { sides: 5, rings: 1 }), 2831, 1.2));
  const sail = sheet(3.1, 1.85, 10, 6, (u, v) => [0, -0.12 * Math.abs(Math.sin(u * 9)) * (1 - v), 0.42 * Math.sin(Math.min(1, v * 1.1) * Math.PI) * Math.cos(u * 2.4)]);
  const patches = [0xb8a88c, 0x9c6a5a, 0xb8a88c, 0x6a7a94, 0xa89a80, 0x8c7a4c].map((h) => new THREE.Color(h));
  const patched = paint(sail, 0xffffff, 70), at = patched.getAttribute('position'), dyes = patched.getAttribute('color');
  for (let i = 0; i < at.count; i++) {
    // Six vertices a cell, two cells by two a patch.
    const cell = Math.floor(i / 6), k = Math.floor((cell % 10) / 2), r = Math.floor(cell / 20);
    const c = patches[(k * 5 + r * 3 + (r % 2)) % 6], light = 0.8 + 0.34 * noise3(at.getX(i) * 4, at.getY(i) * 4, 0, 3);
    dyes.setXYZ(i, c.r * light, c.g * light, c.b * light);
  }
  p.push(patched.translate(-0.22, 1.78, -1.28));
  // The counter: a door on two crates.
  const crate = (x: number, y: number, z: number, s: number, turn: number, seed: number) => [walnut(block(s, s * 0.86, s, { chamfer: 0.02, seed }), seed, 1.05), ...[0.04, 0.62].map((h) => walnut(box(s * 1.05, s * 0.14, s * 1.05), seed + 1, 1.45).translate(0, s * h, 0))].map((g) => put(g, [x, y, z], [0, turn, 0]));
  p.push(...crate(0.55, 0.64, -0.42, 0.56, 0.05, 2840), ...crate(1.75, 0.64, -0.42, 0.56, -0.08, 2842), put(walnut(block(1.95, 0.09, 0.78, { chamfer: 0.02, seed: 2845 }), 2845, 1.5), [1.15, 1.14, -0.42], [0, 0.02, 0]), ...[0.62, 1.68].map((x) => walnut(box(0.6, 0.02, 0.5), 2846, 1.1).translate(x, 1.225, -0.42)));
  // Goods: a jar of sky, a bell, books, a spool.
  p.push(ash(turned([[0.12, 0], [0.16, 0.12], [0.12, 0.28], [0.08, 0.32]], 9), 2850, { tone: 1.1 }).translate(0.55, 1.24, -0.3), lit(blob([0.07, 0.07, 0.07], { detail: 1, lump: 0 }), VIOLET, 0.95).translate(0.55, 1.6, -0.3), ...tome([1.05, 1.24, -0.42], 0.36, 0.28, 0.1, 0.3, BINDINGS[0]), ...tome([1.06, 1.34, -0.42], 0.32, 0.25, 0.09, -0.2, BINDINGS[3]), brass(turned([[0.13, 0], [0.12, 0.04], [0.08, 0.14], [0.03, 0.18], [0, 0.22]], 9), 2851, 1.3).translate(1.45, 1.24, -0.3), brass(turned([[0.12, 0], [0.12, 0.03], [0.04, 0.05], [0.04, 0.22], [0.12, 0.24], [0.12, 0.27]], 9), 2852).translate(1.85, 1.24, -0.42), cloth(turned([[0.09, 0.05], [0.1, 0.13], [0.09, 0.21]], 9), 0x9a4a6a, 2853).translate(1.85, 1.24, -0.42));
  p.push(...crate(-1.95, 0.64, -1.1, 0.62, 0.3, 2860), ...crate(-1.9, 1.18, -1.12, 0.46, -0.2, 2862), walnut(turned([[0.22, 0], [0.28, 0.2], [0.28, 0.42], [0.22, 0.62], [0, 0.62]], 10), 2864, 1.25).translate(-1.4, 0.64, -0.5), ...[0.13, 0.48].map((y) => brass(hoop(0.275, 0.03, 0.05, 10), 2865).rotateX(Math.PI / 2).translate(-1.4, 0.64 + y, -0.5)));
  // Lanterns on a line that is tied to nothing.
  p.push(brass(limb([[-0.8, 3.3, -1.3], [0.7, 2.62, -0.35], [2.42, 2.95, -0.2]], [0.012, 0.012, 0.012], { sides: 3, rings: 7 }), 2870, 1.2));
  p.push(...lamp(0.42, 2.06, -0.55, 0.95), ...lamp(1.55, 2.02, -0.3, 1.0), ...lamp(-2.05, 1.66, -1.05, 1.05), ...chain([0.42, 2.66, -0.55], [0.42, 2.72, -0.52], 0.025), put(blade(0.7, 0.18, 2880), [2.35, 0, -0.1], [0.12, 0, -0.2]), ...loose([[-2.35, 0.2, 0.0, 0.1], [2.3, 1.6, -1.1, 0.08], [-2.2, 2.7, -1.2, 0.07]], 2881, 1.1));
  return join(p);
}

/** Secret: a chair, and its echo. One thread between them. */
function twoChairs(): Geo {
  const chair = (tone: number, seat: number): Geo[] => [
    ...[[-0.3, 0.28], [0.3, 0.28], [-0.3, -0.28], [0.3, -0.28]].map(([x, z]) => walnut(limb([[x * 1.12, 0, z * 1.12], [x, 0.56, z]], [0.045, 0.06], { sides: 5, rings: 1 }), 2901, tone)),
    walnut(block(0.76, 0.1, 0.72, { chamfer: 0.025, seed: 2902 }), 2902, tone * 1.1).translate(0, 0.54, 0), cloth(block(0.62, 0.1, 0.58, { chamfer: 0.045, seed: 2903 }), seat, 2903).translate(0, 0.63, 0),
    ...[-0.31, 0.31].map((x) => walnut(limb([[x, 0.6, -0.31], [x * 1.05, 1.2, -0.36], [x * 0.95, 1.66, -0.44]], [0.055, 0.05, 0.045], { sides: 5, rings: 4 }), 2904, tone)),
    ...[0.95, 1.22, 1.5].map((y, i) => walnut(block(0.62, 0.13, 0.05, { chamfer: 0.02 }), 2905, tone * 1.15).translate(0, y, -0.35 - i * 0.035)),
  ];
  const p: Geo[] = [...footing(1.8, 1.6, 2910),
    ash(turned([[1.25, 0], [1.25, 0.14], [1.12, 0.2], [0, 0.21]], 12, { wobble: 0.03, seed: 2911 }), 2911, { tone: 0.9, foot: 0.14, crease: 24 }).translate(0, 0, -0.75),
    ...chair(1.15, 0x7a3a50).map((g) => put(g, [0, 0.2, -0.78], [0, 0.28, 0], 1.02)),
    // The echo: same grain, other light, wrong way up.
    ash(turned([[0.98, 0], [0.98, 0.12], [0.86, 0.17], [0, 0.18]], 11, { wobble: 0.05, seed: 2912 }), 2912, { tone: 1.02, crease: 24 }).rotateX(Math.PI).translate(0, 4.02, -0.8),
    ...chair(1, 0x000000).map((g) => put(paint(g, sky(0xd8c8ff, 0x7a58c8, 0, 1.6)), [0, 3.86, -0.82], [Math.PI, 0.28, 0], 0.98)),
  ];
  // The thread goes from seat to seat and winds once around nobody.
  p.push(lit(limb(Array.from({ length: 13 }, (_, i): Vec3 => { const t = i / 12, q = 0.24 * Math.sin(t * Math.PI); return [Math.cos(t * 13) * q, 0.98 + t * 2.1, -0.76 + Math.sin(t * 13) * q]; }), Array(13).fill(0.02), { sides: 4, rings: 40 }), VIOLET, 1.1));
  p.push(brass(turned([[0.13, 0], [0.13, 0.03], [0.04, 0.05], [0.04, 0.2], [0.13, 0.22], [0.13, 0.25]], 9), 2920, 1.2).translate(0.78, 0.21, -0.35), lit(turned([[0.09, 0.05], [0.11, 0.12], [0.09, 0.2]], 9), VIOLET, 0.8).translate(0.78, 0.21, -0.35));
  for (const s of [-1, 1]) p.push(put(blade(1.5 - 0.3 * s, 0.28, 2930 + s, { sides: 6 }), [1.42 * s, 0, -1.05], [0, 0, 0.05 * s]), put(blade(0.9, 0.2, 2933 + s, { loose: true }), [1.38 * s, 2.7 - 0.4 * s, -1.0], [Math.PI, 0, 0.1 * s]));
  p.push(...loose([[-0.85, 1.9, -0.6, 0.07], [0.9, 2.5, -0.5, 0.06], [0.7, 1.4, -0.4, 0.05]], 2940, 1.2));
  return join(p);
}

/** Boss: the world's tapestry. Four places are woven into it; the Unraveler started at the hem. */
function worldTapestry(): Geo {
  const p: Geo[] = [...footing(4.5, 2.6, 3001)];
  const hand = new Hand(3002);
  // The loom: two posts in broken lengths and a beam in three.
  for (const s of [-1, 1]) {
    p.push(ash(block(1.35, 0.5, 1.5, { chamfer: 0.08, wear: 0.03, seed: 3003 + s }), 3003, { tone: 0.86, foot: 0.35 }).translate(3.72 * s, 0, -1.55));
    let y = 0.6;
    [1.35, 1.2, 1.15, 0.95].forEach((h, i) => { p.push(put(obsidian(block(0.74 - i * 0.04, h, 0.74 - i * 0.04, { chamfer: 0.1, wear: 0.03, seed: 3010 + i + s * 5 }), 3010 + i, { tone: 1.05 + i * 0.07, h: 4 }), [3.72 * s + hand.off(0.05), y, -1.55], [hand.off(0.03), hand.off(0.16), hand.off(0.03)])); y += h + 0.1; });
    p.push(kernel(0.2, 4.8, 0.85).translate(3.72 * s, 3.0, -1.55), put(blade(1.0, 0.3, 3020 + s, { sides: 6 }), [3.72 * s, y - 0.02, -1.55], [0, 0, -0.06 * s]));
    p.push(...lamp(3.3 * s, 0, -0.1, 1.7), put(blade(1.05, 0.26, 3022 + s, { sides: 6 }), [4.15 * s, 0, -0.55], [0.08, 0, -0.12 * s]), put(blade(0.62, 0.17, 3025 + s), [3.8 * s, 0, -0.3], [0.2, 0, 0.12 * s]));
  }
  for (const [x, w, y, r] of [[-2.35, 2.2, 5.3, 0.03], [0.05, 2.3, 5.42, -0.02], [2.4, 2.1, 5.26, -0.05]]) p.push(put(walnut(limb([[-w / 2, 0, 0], [w / 2, 0, 0]], [0.2, 0.2], { sides: 9, rings: 1 }), 3030, 1.2), [x, y, -1.35], [0, 0, r]), ...[-0.42, 0.42].map((k) => put(brass(hoop(0.23, 0.05, 0.12, 10), 3031, 1.2).rotateY(Math.PI / 2), [x + k * w, y + k * w * r, -1.35])));
  // The cloth: a picture in square stitches, four lands wide, eaten from below.
  const W = 6.3, H = 4.1, C = 36, R = 22, y0 = 1.05;
  const eaten = (c: number) => Math.floor(3.4 + 4.2 * noise3(c * 0.24, 1, 1, 7) + (c % 2 ? 1 : 0) + 3.5 * Math.exp(-(((c - 19) / 3.2) ** 2)));
  const bow = (u: number, v: number): Vec3 => [0, 0.12 * Math.cos(u * 3.1) - 0.12, 0.26 * Math.sin(u * 12) * (1 - v) * 0.6 + 0.34 * (1 - v) ** 2];
  const g = sheet(W, H, C, R, bow);
  g.setIndex(Array.from(g.index!.array).filter((_, i) => { const cell = Math.floor(i / 6); return Math.floor(cell / C) >= eaten(cell % C); }));
  const ink = (c: number, r: number): number => {
    const land = Math.min(3, Math.floor(c / 9)), x = c % 9, v = r;
    if (r >= R - 1) return 0xc09a5c;
    if (x === 8 && land < 3) return 0x8c6a3c;
    const sun = Math.hypot(x - 5.5, v - 17.5) < 1.7;
    if (land === 0) { const tree = (Math.abs(x - 2) <= Math.max(0, (17 - v) / 3) && v > 9) || (x === 2 && v > 6) || (Math.abs(x - 6) <= Math.max(0, (14 - v) / 3) && v > 8); return v < 8 ? 0x4a5c34 : tree ? 0x2f5a3a : sun ? 0xe0d08a : v > 14 ? 0x5a8a78 : 0x7ea070; }
    if (land === 1) { const bell = Math.abs(x - 4) <= [3, 3, 2, 2, 1][Math.max(0, Math.min(4, v - 10))] && v >= 10 && v < 15; return v < 7 ? 0x3c5a58 : bell ? 0xb0905a : (x === 4 && v >= 15) ? 0x6a5a48 : (x + v) % 7 === 0 ? 0xc8b8ff : v > 15 ? 0x3e3458 : 0x5c4e7a; }
    if (land === 2) { const tower = (x >= 2 && x <= 5 && v < 16) || ((x === 2 || x === 4 || x === 5) && v === 16); const flag = x >= 4 && x <= 6 && v >= 17 && v <= 18; return flag ? 0xd05050 : tower ? (x === 4 && v === 12 ? 0xffc070 : 0x5c4a54) : v < 7 ? 0x4a3038 : v > 15 ? 0x7a3044 : 0xa8504c; }
    const dome = Math.hypot(x - 4, (v - 9) * 0.9) < 3.7 && v >= 9, col = v < 9 && v > 5 && x % 2 === 0; return v <= 5 ? 0x5a6080 : dome ? 0xc8a45c : col ? 0xc8ccd8 : (x * 3 + v * 5) % 11 === 0 ? 0xe8ecff : v > 14 ? 0x34447e : 0x5670ac;
  };
  const dye = new THREE.Color();
  // Paint per stitch: three vertices of a triangle share their cell.
  const picture = paint(g, 0x808080, 180), pos = picture.getAttribute('position'), col = picture.getAttribute('color');
  for (let i = 0; i < pos.count; i += 3) {
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3, u = cx / W, v0 = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const c = Math.min(C - 1, Math.max(0, Math.floor((u + 0.5) * C))), r = Math.min(R - 1, Math.max(0, Math.floor(((v0 - bow(u, 1)[1]) / H) * R)));
    dye.set(ink(c, r)).multiplyScalar(0.92 + 0.3 * (((c * 7 + r * 13) % 5) / 5) * ((c + r) % 2 ? 1 : 0.8));
    for (let k = 0; k < 3; k++) col.setXYZ(i + k, Math.min(1, dye.r), Math.min(1, dye.g), Math.min(1, dye.b));
  }
  p.push(picture.translate(0, y0, -1.3));
  // The threads it has already become.
  for (let c = 0; c < C; c++) {
    const u = (c + 0.5) / C - 0.5, x = u * W, b = bow(u, eaten(c) / R), top = y0 + (eaten(c) / R) * H + b[1], z = -1.3 + b[2];
    const near = Math.abs(x) < 1.6 ? 0.75 : 1;
    const drop = hand.range(0.5, 1) * top * near;
    const lightOne = c % 3 === 0;
    const path: Vec3[] = [[x, top + 0.03, z], [x + hand.off(0.06), top - drop * 0.5, z + 0.08], [x * 0.94 + hand.off(0.12), Math.max(0.04, top - drop), z + hand.range(0.1, 0.36)]];
    p.push(lightOne ? lit(limb(path, [0.018, 0.016, 0.01], { sides: 3, rings: 3 }), VIOLET, 0.95) : paint(limb(path, [0.022, 0.02, 0.012], { sides: 3, rings: 3 }), [0x8aa070, 0x9a86c0, 0xc06a60, 0x90a4d8][Math.floor(c / 9)]));
  }
  // Where the threads go: a great spool in two halves, and the needles it is wound with.
  p.push(ash(turned([[1.75, 0], [1.75, 0.2], [1.58, 0.28], [0, 0.29]], 18), 3060, { tone: 0.9, foot: 0.2, crease: 26 }).translate(0, 0, -0.85));
  p.push(...[0.3, 1.34].map((y, i) => put(walnut(turned([[0.66, 0], [0.66, 0.1], [0.4, 0.16], [0, 0.17]], 14), 3061, 1.35), [0, y + (i ? 0.16 : 0), -0.75], [i ? Math.PI : 0, 0, i ? 0.07 : 0])), cloth(limb([[0, 0.44, -0.75], [0, 0.82, -0.75]], [0.47, 0.44], { sides: 14, rings: 5, ridge: 0.05, ridges: 1, twist: 1 }), 0x7a5aa8, 3062), put(cloth(limb([[0, 0, 0], [0, 0.36, 0]], [0.44, 0.47], { sides: 14, rings: 4 }), 0x7a5aa8, 3063), [0.03, 0.94, -0.75], [0, 0, 0.07]), lit(turned([[0.36, 0.84], [0.48, 0.88], [0.36, 0.92]], 14), VIOLET, 1.0).translate(0, 0, -0.75));
  const needle = (at: Vec3, l: number, rot: Vec3, seed: number) => [ash(turned([[0, 0], [0.05, l * 0.3], [0.07, l * 0.8], [0.04, l * 0.84]], 6), seed, { tone: 1.35 }), ash(put(hoop(0.12, 0.045, 0.06, 8), [0, l * 0.92, 0], [0, 0, 0], [0.75, 1.5, 1]), seed, { tone: 1.35 })].map((q) => put(q, at, rot));
  p.push(...needle([-1.35, 0.24, -0.55], 2.0, [0.08, 0.4, 0.3], 3070), ...needle([1.42, 0.24, -0.6], 2.3, [0.04, -0.3, -0.24], 3071), ...needle([1.95, 0.0, -0.3], 1.5, [0.3, 0.2, -0.5], 3072));
  p.push(...loose([[-1.2, 6.0, -1.3, 0.12], [1.25, 6.1, -1.3, 0.1], [0.2, 6.25, -1.3, 0.08], [-2.6, 6.0, -1.4, 0.09], [2.6, 5.9, -1.4, 0.1]], 3080, 1.15));
  return join(p);
}

export const VOID_LANDMARKS = {
  'void.tornDoor': tornDoor,
  'void.invertedStair': invertedStair,
  'void.splitArch': splitArch,
  'void.outsideRoom': outsideRoom,
  'void.splitSphere': splitSphere,
  'void.brokenHour': brokenHour,
  'void.partedVault': partedVault,
  'void.mirror': mirror,
  'void.raft': raft,
  'void.twoChairs': twoChairs,
  'void.worldTapestry': worldTapestry,
} as const;
