import * as THREE from 'three';
import { block, Hand, join, limb, noise3, paint, put, rock, surface, turned, type Paint, type Vec3 } from '../sculpt';
import { mul } from './catacombKit';
import { box, lit } from './ruinsKit';

/**
 * The Void Dimension's building pieces (docs/visual-overhaul/BIOME_REDESIGN.md §9): every built thing is split into
 * pieces that hang a hand's width apart. Every function returns one painted geometry, origin at floor level. `fine`
 * false builds the lighter Low version. The focal pieces are in voidLandmarks.ts.
 */
type Geo = THREE.BufferGeometry;

export const VIOLET = 0xb28cff;
/** Paint in the gaps of a wall: the light is somewhere behind it. */
const DEEP = 0x5a3aa8;
const OBSIDIAN = 0x453d66;
const OBSIDIAN_EDGE = 0xa9a0d8;
const ASH = 0x8783a4;
const ASH_DARK = 0x575377;
const FOOT = 0x5a3f9c;

// ---------------------------------------------------------------- the vocabulary of the Void

/**
 * Volcanic glass: every facet holds its own value, as if each mirrored a different sky, with pale chipped edges near
 * the tips. `h` is the height over which it pales.
 */
export const obsidian = (g: Geo, seed: number, o: { tone?: number; h?: number; crease?: number } = {}): Geo => {
  const { tone = 1, h = 1.6 } = o;
  const low = new THREE.Color(mul(OBSIDIAN, 0.62 * tone)), high = new THREE.Color(mul(OBSIDIAN, 1.3 * tone)), pale = new THREE.Color(mul(OBSIDIAN_EDGE, tone));
  const how: Paint = (p, n, out) => {
    const facet = noise3(n.x * 5 + 9, n.y * 5 + 4, n.z * 5 + 2, seed);
    out.copy(low).lerp(high, Math.min(1, Math.max(0, facet * 0.85 + n.y * 0.3)));
    // Shell-shaped ripples of a clean break.
    const ripple = Math.abs(Math.sin((p.y * 2.1 + p.x * 1.4 + p.z * 0.9 + seed) * 3.1));
    out.lerp(pale, Math.min(0.62, Math.max(0, facet - 0.6) * 1.1 + (ripple > 0.94 ? 0.14 : 0) + 0.2 * Math.max(0, p.y / h)));
  };
  return paint(g, how, o.crease ?? 10);
};

/** The pale stone of the platforms. */
export const ash = (g: Geo, seed: number, o: { tone?: number; foot?: number; crease?: number } = {}): Geo => paint(g, surface({
  base: mul(ASH, o.tone ?? 1), mottle: mul(ASH_DARK, o.tone ?? 1), mottleSize: 1.9, moss: 0xb2aecb, mossCover: 0.22, edge: 0.55, foot: FOOT, footHeight: o.foot ?? 0, seed,
}), o.crease);

/** A plain painted scrap of somewhere else, faded. */
export const scrap = (g: Geo, hex: number, seed = 1, crease = 30): Geo => paint(g, surface({ base: hex, mottle: mul(hex, 0.62), mottleSize: 3.6, edge: 0.4, seed }), crease);

/** An obsidian blade, `h` tall, its widest point low, its tip off center. `loose`: pointed below too, for one that hangs. */
export function blade(h: number, r: number, seed: number, o: { sides?: number; loose?: boolean; thin?: number; tone?: number } = {}): Geo {
  const { sides = 5, loose = false, thin = 1, tone = 1 } = o;
  const hand = new Hand(seed);
  const pos: number[] = [], idx: number[] = [];
  const spokes = Array.from({ length: sides }, (_, i) => ((i + hand.off(0.22)) / sides) * Math.PI * 2);
  const ring = (y: number, q: number, jag: number) => spokes.forEach((a) => { const k = q * r * hand.range(0.82, 1.1); pos.push(Math.cos(a) * k, (y + hand.off(jag)) * h, Math.sin(a) * k * thin); });
  ring(loose ? 0.24 : 0, loose ? 0.86 : 0.8, loose ? 0.05 : 0);
  ring(loose ? 0.45 : 0.3, 1, 0.05);
  ring(0.72, 0.66, 0.1);
  const tip = pos.length / 3;
  pos.push(hand.off(0.35) * r, h, hand.off(0.3) * r * thin, hand.off(0.2) * r, 0, hand.off(0.2) * r * thin);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    for (const b of [0, sides]) idx.push(b + i, b + sides + i, b + j, b + j, b + sides + i, b + sides + j);
    idx.push(sides * 2 + i, tip, sides * 2 + j);
    if (loose) idx.push(j, tip + 1, i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return obsidian(g, seed, { h: h * 1.4, tone });
}

/** A convex outline (counterclockwise, facing +z) given depth `d` behind it. */
export function prismOf(pts: ReadonlyArray<readonly [number, number]>, d: number): Geo {
  const n = pts.length;
  const pos = [...pts.flatMap(([x, y]) => [x, y, 0]), ...pts.flatMap(([x, y]) => [x, y, -d])];
  const idx: number[] = [];
  for (let i = 1; i < n - 1; i++) idx.push(0, i, i + 1, n, n + i + 1, n + i);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(i, n + i, j, j, n + i, n + j); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/** One eighth of a ball of radius `r`, in the octant of `s` (signs), hollow from `inner` in: 18 or 36 triangles. */
export function octant(r: number, s: Vec3, inner = 0): Geo {
  const N = 3;
  const pos: number[] = [], idx: number[] = [];
  const flip = s[0] * s[1] * s[2] < 0;
  const tri = (a: number, b: number, c: number) => (flip ? idx.push(a, c, b) : idx.push(a, b, c));
  const shell = (q: number): number[][] => Array.from({ length: N + 1 }, (_, i) => Array.from({ length: N + 1 - i }, (_, j) => {
    const v = new THREE.Vector3(N - i - j, i, j).normalize().multiplyScalar(q);
    pos.push(v.x * s[0], v.y * s[1], v.z * s[2]);
    return pos.length / 3 - 1;
  }));
  const face = (m: number[][], out: boolean) => {
    for (let i = 0; i < N; i++) for (let j = 0; j < N - i; j++) {
      if (out) tri(m[i][j], m[i + 1][j], m[i][j + 1]); else tri(m[i][j], m[i][j + 1], m[i + 1][j]);
      if (j < N - i - 1) { if (out) tri(m[i + 1][j], m[i + 1][j + 1], m[i][j + 1]); else tri(m[i + 1][j], m[i][j + 1], m[i + 1][j + 1]); }
    }
  };
  const top = shell(r);
  face(top, true);
  const rims = (m: number[][]) => [Array.from({ length: N + 1 }, (_, i) => m[i][0]), Array.from({ length: N + 1 }, (_, i) => m[N - i][i]), Array.from({ length: N + 1 }, (_, i) => m[0][N - i])];
  if (inner > 0) {
    const low = shell(inner);
    face(low, false);
    const [a, b] = [rims(top), rims(low)];
    for (let e = 0; e < 3; e++) for (let i = 0; i < N; i++) { tri(a[e][i], b[e][i], a[e][i + 1]); tri(a[e][i + 1], b[e][i], b[e][i + 1]); }
  } else {
    pos.push(0, 0, 0);
    const c = pos.length / 3 - 1;
    for (const e of rims(top)) for (let i = 0; i < N; i++) tri(e[i], c, e[i + 1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}
export const OCTANTS: readonly Vec3[] = [[1, 1, 1], [-1, 1, 1], [-1, 1, -1], [1, 1, -1], [1, -1, 1], [-1, -1, 1], [-1, -1, -1], [1, -1, -1]];

/** Small stones that forgot to fall: [x, y, z, radius]. */
export const loose = (list: ReadonlyArray<readonly [number, number, number, number]>, seed: number, tone = 1): Geo[] => list.map(([x, y, z, r], i) => (i % 2
  ? put(blade(r * 3.4, r, seed + i, { sides: 4, loose: true, tone }), [x, y, z], [0.4 + i, i, 0.7 * (i % 3) - 0.6])
  : ash(rock(r, { cuts: 6, detail: 0, seed: seed + i }), seed + i, { tone }).translate(x, y, z)));

/** The light inside something split: a long eight-sided spindle. */
export const kernel = (r: number, h: number, strength = 1, color = VIOLET): Geo => lit(turned([[0, -h / 2], [r, 0], [0, h / 2]], 6), color, strength);

/** A tread of a stair that has nothing under it. */
export const tread = (w: number, d: number, seed: number, tone = 1): Geo => ash(block(w, 0.17, d, { chamfer: 0.04, wear: 0.02, seed }), seed, { tone });

// ---------------------------------------------------------------- repeated pieces

/** Three courses of obsidian around a violet dark; none touches the next. Broken: the top stone has floated off. */
export function wallHigh(broken: boolean, fine: boolean): Geo {
  const hand = new Hand(broken ? 71 : 57);
  const p: Geo[] = [paint(box(0.8, 1.2, 0.8), DEEP)];
  const rows: Array<[number, number]> = broken ? [[0, 0.46], [0.56, 0.4]] : [[0, 0.46], [0.56, 0.4], [1.06, 0.4]];
  rows.forEach(([y, h], i) => {
    const cut = fine ? hand.range(0.38, 0.62) : 0;
    const top = i === 2 || (broken && i === 1);
    for (const [from, to] of cut ? [[0, cut], [cut, 1]] : [[0, 1]]) {
      const w = to - from;
      const seed = 60 + i * 5 + (from ? 2 : 0) + (broken ? 30 : 0);
      // The crown is uneven: no two stones stopped at the same height.
      const tall = i === 2 && fine ? h + (from ? 0.2 : -0.08) : h;
      const g = obsidian(block(w - (cut ? 0.05 : 0) + 0.02, tall, 1.0 + hand.off(0.05), { chamfer: 0.06, taper: i === 2 ? (from ? 0.42 : 0.2) : top ? 0.1 : 0, wear: fine ? 0.022 : 0, seed }), seed, { tone: (top ? 1.12 : 0.82) + hand.off(0.1), h: 3 });
      const mid = (from + to) / 2 - 0.5;
      p.push(i % 2 ? g.rotateY(Math.PI / 2).translate(0, y, mid) : g.translate(mid, y, 0));
    }
  });
  if (broken) {
    p.push(put(obsidian(block(0.6, 0.34, 0.66, { chamfer: 0.07, wear: 0.05, seed: 98 }), 98, { tone: 1.2, h: 3 }), [-0.12, 1.22, -0.08], [0.16, 0.5, 0.2]));
    if (fine) p.push(put(blade(0.4, 0.09, 99, { sides: 4, loose: true }), [0.34, 1.12, 0.26], [0.3, 0, -0.5]), put(blade(0.3, 0.07, 100, { sides: 4, loose: true }), [0.28, 1.3, -0.3], [-0.4, 0, -0.3]));
  }
  return join(p);
}

/** The camera-side wall: a broken curb in two pieces. */
export function wallLow(fine: boolean): Geo {
  const wear = fine ? 0.03 : 0;
  const p = [
    obsidian(block(0.56, 0.4, 1.0, { chamfer: 0.05, wear, seed: 121 }), 121, { h: 1.4 }).translate(-0.24, 0, 0),
    obsidian(block(0.4, 0.3, 0.98, { chamfer: 0.05, wear, seed: 122 }), 122, { h: 1.4, tone: 0.9 }).translate(0.29, 0, 0),
  ];
  if (fine) p.push(put(blade(0.3, 0.09, 123, { sides: 4 }), [0.3, 0.24, 0.2], [0.2, 0, -0.35]));
  return join(p);
}

/** The underside of an island: a lip of pale stone, then points that hang in the light and end in the air. */
export function cliff(depth: number, fine: boolean): Geo {
  const under = (g: Geo, seed: number, reach: number): Geo => {
    const top = new THREE.Color(0x5a5480), mid = new THREE.Color(0x3a315e), low = new THREE.Color(0x8a5cf0);
    return paint(g, (p, n, out) => {
      const k = Math.min(1, -p.y / reach);
      out.copy(top).lerp(mid, Math.min(1, k * 1.6)).lerp(low, Math.max(0, k - 0.55) * 1.5).multiplyScalar(0.78 + 0.5 * noise3(n.x * 4, n.y * 4 + 5, n.z * 4, seed));
    }, 14);
  };
  const p: Geo[] = [under(block(1.03, depth * 0.3, 1.03, { chamfer: 0.08, wear: fine ? 0.05 : 0, seed: 131 }).translate(0, -depth * 0.3 - 0.03, 0), 131, depth)];
  const spikes: Array<[number, number, number, number, number]> = [[0.08, 0.14, 0.52, 0.86, 1]];
  if (fine) spikes.push([-0.28, 0.28, 0.3, 0.62, 2], [0.32, -0.22, 0.34, 0.7, 3]);
  for (const [x, z, r, len, s] of spikes) {
    const hand = new Hand(140 + s);
    const sides = 5, y0 = -depth * 0.26, tip = -depth * len;
    const pos: number[] = [], idx: number[] = [];
    for (const [t, q] of [[0, 1], [0.45, 0.72]]) for (let i = 0; i < sides; i++) { const a = ((i + hand.off(0.2)) / sides) * Math.PI * 2; pos.push(x + Math.cos(a) * r * q, y0 + (tip - y0) * (t + hand.off(t ? 0.07 : 0)), z + Math.sin(a) * r * q); }
    pos.push(x + hand.off(0.12), tip, z + hand.off(0.12));
    for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; idx.push(i, j, sides + i, j, sides + j, sides + i, sides + i, sides + j, sides * 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    p.push(under(g, 140 + s, depth));
  }
  return join(p);
}

/** Around the rooms: a standing shard in three pieces, or steps that climb around nothing. */
export function ring(kind: 0 | 1, fine: boolean): Geo {
  if (!kind) {
    const p = [
      put(blade(1.55, 0.62, 151, { sides: 6, tone: 0.95 }), [0, 0, 0], [0.04, 0, 0.05]),
      put(blade(1.5, 0.5, 152, { sides: 6, loose: true, tone: 1.08 }), [0.06, 1.5, 0], [0.05, 0.7, -0.1]),
      kernel(0.1, 0.5, 0.75).translate(0.05, 1.54, 0.02),
    ];
    if (fine) p.push(put(blade(0.85, 0.27, 153, { loose: true, tone: 1.2 }), [-0.12, 2.9, 0.05], [-0.1, 0.3, 0.2]), put(blade(1.0, 0.24, 154, { tone: 0.9 }), [0.6, 0, 0.3], [0.1, 0, -0.28]), put(blade(0.7, 0.2, 155, { tone: 0.9 }), [-0.55, 0, 0.38], [0.22, 0, 0.3]), put(blade(0.5, 0.13, 156, { sides: 4, loose: true }), [0.62, 1.6, 0.2], [0.4, 0, -0.6]), ...loose([[-0.62, 1.75, 0.2, 0.09], [0.55, 2.7, 0.1, 0.06]], 157));
    return join(p);
  }
  const p: Geo[] = [put(ash(rock(0.72, { cuts: 9, detail: fine ? 1 : 0, squash: 0.5, seed: 161 }), 161, { tone: 0.72, foot: 0.5 }), [0, 0, 0])];
  const n = fine ? 12 : 7;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), a = 0.6 + t * 5.4;
    p.push(put(tread(0.8, 0.36, 162 + i, 0.78 + t * 0.35), [Math.cos(a) * 0.6, 0.45 + t * 2.6, Math.sin(a) * 0.6], [0.05 * Math.sin(i * 2.1), -a, 0.06 * Math.cos(i * 1.7)]));
  }
  // At the top, the door it was for.
  if (fine) p.push(...[-0.24, 0.24].map((x, i) => put(ash(block(0.12, 0.72 - i * 0.2, 0.14, { chamfer: 0.025, seed: 176 }), 176, { tone: 1.05 }), [0.52 + x, 3.22 + i * 0.05, -0.32], [0, 0.4, i * 0.12])), put(ash(block(0.66, 0.12, 0.18, { chamfer: 0.025, seed: 177 }), 177, { tone: 1.1 }), [0.5, 4.0, -0.34], [0, 0.4, -0.08]));
  return join(p);
}

/** First obstacle: a fan of blades that came up through the floor. */
export function blades(fine: boolean): Geo {
  const p = [
    put(blade(1.42, 0.29, 181, { sides: 6, tone: 0.95 }), [0.02, 0, -0.08], [-0.04, 0.3, 0.05]),
    put(blade(1.0, 0.22, 182, { tone: 1.05 }), [0.26, 0, 0.06], [0.12, 0, -0.34]),
    put(blade(0.84, 0.2, 183, { tone: 1.05 }), [-0.28, 0, 0.1], [0.16, 0, 0.42]),
    // Light where they broke through.
    lit(turned([[0.44, 0.012], [0, 0.02]], 7, { wobble: 0.3, seed: 184 }), VIOLET, 0.4),
  ];
  if (fine) p.push(put(blade(0.56, 0.15, 185), [0.04, 0, 0.34], [0.5, 0, -0.05]), put(blade(0.5, 0.12, 186), [0.38, 0, -0.24], [-0.3, 0, -0.5]), put(blade(0.32, 0.08, 187, { sides: 4, loose: true }), [-0.12, 1.2, 0.2], [0.3, 0, 0.4]), put(ash(block(0.4, 0.09, 0.32, { chamfer: 0.025, seed: 188 }), 188), [-0.38, 0.05, 0.38], [0.3, 0.5, 0.25]), put(ash(block(0.34, 0.08, 0.3, { chamfer: 0.025, seed: 189 }), 189), [0.4, 0.05, 0.36], [0.28, -0.4, -0.3]));
  return join(p);
}

/** Second obstacle: a cube in eight pieces around a small light. */
export function splitCube(fine: boolean): Geo {
  const p: Geo[] = [kernel(0.17, 0.5, 0.95).translate(0, 0.66, 0)];
  const hand = new Hand(191);
  OCTANTS.forEach(([x, y, z], i) => {
    const s = 0.45, gap = y > 0 ? 0.285 : 0.265;
    p.push(put(obsidian(block(s, s, s, { chamfer: 0.045, wear: fine ? 0.018 : 0, seed: 192 + i }), 192 + i, { tone: 0.95 + (i % 3) * 0.12, h: 2 }), [x * gap, (y > 0 ? 0.7 : 0.13) + (y > 0 ? hand.range(0, 0.07) : 0), z * gap], y > 0 ? [hand.off(0.08), hand.off(0.12), hand.off(0.08)] : [0, 0, 0]));
  });
  p.push(ash(block(1.0, 0.1, 1.0, { chamfer: 0.03, wear: fine ? 0.015 : 0, seed: 200 }), 200, { tone: 0.85 }));
  return join(p);
}

/** A pillar in four drums, light between the middle ones. */
export function pillar(fine: boolean): Geo {
  const drum = (y: number, h: number, w: number, turn: number, seed: number, tone: number) => put(obsidian(block(w, h, w, { chamfer: 0.11, wear: fine ? 0.02 : 0, seed }), seed, { tone, h: 2.6 }), [0, y, 0], [0, turn, 0]);
  const p = [
    ash(block(1.0, 0.16, 1.0, { chamfer: 0.04, wear: fine ? 0.015 : 0, seed: 211 }), 211, { tone: 0.85, foot: 0.1 }),
    drum(0.2, 0.44, 0.76, 0, 212, 0.92), drum(0.72, 0.4, 0.7, 0.12, 213, 1.02), drum(1.24, 0.38, 0.72, -0.14, 214, 1.14),
    kernel(0.2, 0.9, 0.9).translate(0, 1.18, 0),
  ];
  if (fine) p.push(put(blade(0.5, 0.22, 215, { sides: 5 }), [0.03, 1.68, 0], [0.05, 0, -0.06]), put(blade(0.4, 0.1, 216, { sides: 4, loose: true }), [0.44, 1.0, 0.3], [0.2, 0, -0.3]), put(blade(0.34, 0.09, 217, { sides: 4, loose: true }), [-0.42, 1.36, 0.28], [0.3, 0, 0.3]));
  return join(p);
}

/** A low parapet along local x, in stones that hang over their own footing. */
export function parapet(fine: boolean): Geo {
  const wear = fine ? 0.018 : 0;
  const p = [
    obsidian(block(1.02, 0.28, 0.68, { chamfer: 0.05, wear, seed: 221 }), 221, { tone: 0.88, h: 2 }),
    paint(box(0.86, 0.1, 0.42), DEEP).translate(0, 0.27, 0),
    put(ash(block(0.46, 0.34, 0.62, { chamfer: 0.045, wear, seed: 222 }), 222, { tone: 0.95 }), [-0.26, 0.37, 0], [0.02, 0.05, 0.03]),
    put(ash(block(0.42, 0.28, 0.6, { chamfer: 0.045, wear, seed: 223 }), 223, { tone: 1.02 }), [0.25, 0.4, 0], [-0.03, -0.06, -0.05]),
  ];
  if (fine) p.push(put(ash(block(0.34, 0.14, 0.4, { chamfer: 0.035, wear, seed: 224 }), 224, { tone: 1.1 }), [-0.2, 0.8, 0.03], [0.1, 0.4, -0.12]), put(blade(0.3, 0.07, 225, { sides: 4, loose: true }), [0.3, 0.76, 0.1], [0.3, 0, -0.6]));
  return join(p);
}

/** Small lights along the walls: a shard hanging over the crack it came out of. */
export function cracks(fine: boolean): Geo {
  const p = [
    lit(turned([[0, 0], [0.075, 0.16], [0, 0.42]], fine ? 5 : 4), VIOLET, 0.85).translate(0, 0.16, 0),
    lit(turned([[0.2, 0.012], [0, 0.018]], fine ? 7 : 5, { wobble: 0.35, seed: 231 }), VIOLET, 0.5),
    put(lit(turned([[0, 0], [0.045, 0.09], [0, 0.24]], 4), VIOLET, 0.7), [0.15, 0.1, 0.05], [0.2, 0, -0.35]),
  ];
  if (fine) p.push(put(lit(turned([[0, 0], [0.035, 0.07], [0, 0.18]], 4), VIOLET, 0.65), [-0.13, 0.22, 0.08], [0.3, 0, 0.45]), ...[0, 1, 2].map((i) => put(ash(rock(0.1, { cuts: 6, detail: 0, squash: 0.5, seed: 232 + i }), 232 + i, { tone: 0.8 }), [Math.cos(i * 2.2) * 0.25, 0, Math.sin(i * 2.2) * 0.22])));
  return join(p);
}

/** Splinters of the floor, lying flat. */
export function splinters(fine: boolean): Geo {
  const one = (w: number, h: number, at: Vec3, turn: number, tilt: number, seed: number) => put(ash(prismOf([[-w, -h * 0.6], [w * 0.7, -h], [w, h * 0.3], [-w * 0.2, h]].slice(0, fine ? 4 : 3) as Array<[number, number]>, 0.03), seed, { tone: 0.82 }), at, [-Math.PI / 2 + tilt, 0, turn]);
  const p = [one(0.11, 0.13, [0, 0.03, 0], 0.3, 0.06, 241)];
  if (fine) p.push(one(0.07, 0.09, [0.2, 0.05, 0.12], 1.9, 0.22, 242));
  return join(p);
}

/** Sealed door, one tile: blades from the floor and from nowhere, closed like teeth. Runs along local x. */
export function teeth(fine: boolean): Geo {
  const p: Geo[] = [obsidian(block(1.03, 0.14, 0.4, { chamfer: 0.04, seed: 251 }), 251, { h: 2 }), obsidian(block(1.03, 0.14, 0.32, { chamfer: 0.04, seed: 252 }), 252, { tone: 1.1, h: 2 }).translate(0, 1.5, 0)];
  const n = fine ? 5 : 3;
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * 1.0;
    p.push(put(blade(1.12 + 0.12 * ((i * 3) % 4) / 3, 0.115, 253 + i, { sides: 4, tone: 1.0 }), [x, 0.1, 0.06], [0, 0.4, 0]));
    if (i < n - 1) p.push(put(blade(1.12, 0.11, 263 + i, { sides: 4, tone: 1.2 }), [x + 0.5 / n, 1.52, -0.05], [Math.PI, 0.3, 0]));
  }
  return join(p);
}

// ---------------------------------------------------------------- the rest of nothing (render/boundaryView.ts)

const far = (g: Geo, seed: number, tone = 1, lift = 2): Geo => {
  const low = new THREE.Color(mul(0x7a56d8, tone)), body = new THREE.Color(mul(0x4a4270, tone)), top = new THREE.Color(mul(0x75709c, tone));
  return paint(g, (p, n, out) => { out.copy(body).lerp(n.y > 0 ? top : low, Math.min(1, Math.abs(n.y) * 0.9)).lerp(low, Math.max(0, -p.y / lift) * 0.5).multiplyScalar(0.78 + 0.46 * noise3(n.x * 4 + p.x, n.y * 4 + p.y * 0.7, n.z * 4 + p.z, seed)); }, 16);
};
/** Rock that hangs: wide on top, drawn out below. */
function hanging(r: number, depth: number, seed: number, fine: boolean): Geo {
  const g = turned([[0.02, -depth], [r * 0.4, -depth * 0.66], [r * 0.72, -depth * 0.32], [r, -0.08], [r * 0.92, 0.12], [0, 0.14]], fine ? 9 : 6, { wobble: fine ? 0.3 : 0.2, seed });
  return far(g, seed, 0.95, depth);
}
/** A bare tree. */
const bare = (s: number, seed: number, fine: boolean): Geo[] => {
  const bark = (path: Vec3[], radii: number[], k: number) => far(limb(path, radii, { sides: 5, rings: path.length * 2 - 1, seed: seed + k }), seed + k, 1.35, 9);
  const p = [bark([[0, 0, 0], [0.08, 0.6, 0.03], [-0.06, 1.2, 0], [0.05, 1.75, 0.04]].map(([x, y, z]): Vec3 => [x * s, y * s, z * s]), [0.15 * s, 0.1 * s, 0.07 * s, 0.012 * s], 0)];
  const boughs: number[][][] = [[[0.05, 0.7, 0], [0.45, 1.0, 0.15], [0.62, 1.4, 0.3]], [[0, 0.95, 0], [-0.42, 1.2, 0.2], [-0.72, 1.32, 0.28]]];
  if (fine) boughs.push([[-0.02, 1.2, 0], [0.2, 1.45, -0.3], [0.38, 1.72, -0.42]], [[-0.42, 1.2, 0.2], [-0.5, 1.5, 0.1], [-0.42, 1.75, 0.0]], [[0.45, 1.0, 0.15], [0.75, 1.1, 0.0], [0.98, 1.3, -0.1]]);
  boughs.forEach((b, i) => p.push(bark(b.map(([x, y, z]): Vec3 => [x * s, y * s, z * s]), [0.06 * s, 0.04 * s, 0.008 * s], i + 1)));
  return p;
};

/** By boundary kind (data/boundary.ts). */
export const VOID_BOUNDARY: Record<string, (fine: boolean) => Geo> = {
  // An island of somewhere. A tree grows on it; another grows down from it.
  'void.island': (fine) => {
    const crust = (g: Geo, s: number): Geo => paint(g, surface({ base: 0x5d5688, mottle: 0x3b3264, mottleSize: 2.4, moss: 0x8f88bc, mossCover: 0.5, foot: 0x6a48c8, footHeight: 0.28, edge: 0.4, seed: s }), 16);
    const p = [hanging(1.3, 1.9, 401, fine), crust(rock(1.5, { cuts: 13, detail: fine ? 2 : 1, squash: 0.34, seed: 403 }), 403).translate(0, -0.42, 0), ...bare(0.95, 402, fine).map((g) => put(g, [0.45, 0.06, -0.2], [0.06, 0.5, -0.1])), put(far(block(0.7, 0.55, 0.6, { chamfer: 0.07, wear: 0.05, seed: 410 }), 410, 1.2), [-0.62, 0.08, 0.35], [0, 0.5, 0.08])];
    if (fine) p.push(...bare(0.85, 411, false).map((g) => put(g, [-0.5, -0.85, 0.5], [Math.PI, 0.4, 0.15])), far(rock(0.24, { cuts: 6, detail: 0, seed: 420 }), 420, 1.2).translate(-0.5, 0.95, 0.4), far(rock(0.15, { cuts: 6, detail: 0, seed: 421 }), 421, 1.2).translate(0.95, -0.7, 0.8), put(far(block(0.55, 0.12, 0.3, { chamfer: 0.03, seed: 422 }), 422, 1.3), [0.3, 0.12, 0.85], [0, 0.3, 0]), put(far(block(0.55, 0.12, 0.3, { chamfer: 0.03, seed: 423 }), 423, 1.4), [0.4, 0.3, 0.62], [0, 0.36, 0]));
    return join(p).translate(0, 0.25, 0);
  },
  // A tower that broke twice and kept its height.
  'void.monolith': (fine) => {
    const part = (h: number, r: number, seed: number, tone: number, hang: boolean) => far(blade(h, r, seed, { sides: fine ? 6 : 5, loose: hang }), seed, tone, 6);
    const p = [part(1.7, 0.56, 431, 0.95, false), put(part(1.7, 0.48, 432, 1.08, true), [0.08, 1.62, 0], [0.04, 0.6, -0.08]), paint(turned([[0, -0.32], [0.1, 0], [0, 0.32]], 5), 0xc9a6ff).translate(0.03, 1.66, 0.04)];
    if (fine) p.push(put(part(1.1, 0.3, 433, 1.2, true), [-0.05, 3.2, 0.02], [-0.06, 0.2, 0.14]), put(part(1.3, 0.24, 434, 1.0, false), [0.52, 0, 0.2], [0.08, 0, -0.2]), put(part(0.6, 0.15, 435, 1.1, true), [-0.55, 1.5, 0.2], [0.2, 0, 0.3]));
    return join(p);
  },
  'void.debris': (fine) => {
    const p = [put(far(rock(0.44, { cuts: 9, detail: 1, squash: 1.1, seed: 441 }), 441, 1.05), [0, 0.2, 0], [0.1, 0, 0.12]), put(far(block(0.42, 0.2, 0.36, { chamfer: 0.05, wear: 0.03, seed: 442 }), 442, 1.25), [0.62, 0.95, 0.2], [0.3, 0.4, -0.3])];
    if (fine) p.push(far(rock(0.17, { cuts: 6, detail: 0, seed: 443 }), 443, 1.1).translate(-0.55, 0.6, -0.35), put(far(blade(0.6, 0.12, 444, { sides: 4, loose: true }), 444, 1.2), [-0.45, 0.8, 0.35], [0.4, 0, 0.7]), far(rock(0.1, { cuts: 6, detail: 0, seed: 445 }), 445, 1.3).translate(0.3, 1.3, -0.1));
    return join(p);
  },
};
