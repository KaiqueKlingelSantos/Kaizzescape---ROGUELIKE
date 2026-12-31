import * as THREE from 'three';
import { block, blob, Hand, join, limb, noise3, paint, put, rock, surface, turned, type Paint, type Vec3 } from '../sculpt';
import { mul } from './catacombKit';
import { glowing } from './forestKit';
import { masonry } from './masonry';

/**
 * The Arcane Ruins' building pieces (docs/visual-overhaul/BIOME_REDESIGN.md §8): an academy whose walls are bookcases,
 * whose broken stones never finished falling, and whose obstacles are all crystal, because a beam bounces off them.
 * Every function returns one painted geometry, origin at floor level. `fine` false builds the lighter Low version.
 * The focal pieces are in ruinsLandmarks.ts.
 */
type Geo = THREE.BufferGeometry;

const MARBLE = 0x8d8f9c;
const MARBLE_DARK = 0x5c5f72;
const DUST = 0x9c9686;
const FOOT = 0x1f2136;
const BRASS = 0xb48c4c;
const BRASS_DARK = 0x5a4326;
const WALNUT = 0x5e4336;
const WALNUT_DARK = 0x2c1d1c;
const PAPER = 0xd2c6a4;
const PAPER_DARK = 0x9c8c6c;
export const INK = 0x0b0b18;
/** Bindings, faded: none may compete with a spell for the eye. */
export const BINDINGS = [0x6b3535, 0x4f5636, 0x7c6536, 0x39466a, 0x54405e, 0x7a7262] as const;
export const COOL = 0x8fa8ff;
export const LAMP = 0xffcf8a;

export const marble = (g: Geo, seed: number, o: { tone?: number; dust?: number; foot?: number; crease?: number } = {}): Geo => paint(g, surface({
  base: mul(MARBLE, o.tone ?? 1), mottle: mul(MARBLE_DARK, o.tone ?? 1), mottleSize: 1.7, moss: DUST, mossCover: o.dust ?? 0.2, edge: 0.4, foot: FOOT, footHeight: o.foot ?? 0, seed,
}), o.crease);
export const brass = (g: Geo, seed = 1, tone = 1, crease = 40): Geo => paint(g, surface({ base: mul(BRASS, tone), mottle: mul(BRASS_DARK, tone), mottleSize: 3.4, moss: 0x5f8478, mossCover: 0.14, edge: 0.7, seed }), crease);
/** What the walls are capped with: old bronze, the one warm line between the slate floor and the blue beyond. */
const cap = (g: Geo, seed: number, tone = 1): Geo => paint(g, surface({ base: mul(0x8a6c4c, tone), mottle: mul(0x4e3c2c, tone), mottleSize: 2.6, moss: 0x5f8478, mossCover: 0.16, edge: 0.6, seed }));
export const walnut = (g: Geo, seed: number, tone = 1): Geo => paint(g, surface({ base: mul(WALNUT, tone), mottle: mul(WALNUT_DARK, tone), mottleSize: 5, edge: 0.5, seed }));
export const paper = (g: Geo, seed = 1, tone = 1): Geo => paint(g, surface({ base: mul(PAPER, tone), mottle: mul(PAPER_DARK, tone), mottleSize: 4, seed }), 50);
export const cloth = (g: Geo, color: number, seed = 1): Geo => paint(g, surface({ base: color, mottle: mul(color, 0.45), mottleSize: 4, edge: 0.4, seed }), 60);
export const dark = (g: Geo): Geo => paint(g, INK);
export const lit = (g: Geo, color: number, strength: number): Geo => paint(g, glowing(color, strength));

// ---------------------------------------------------------------- the vocabulary of the academy

/** A plain box, base at y = 0: 12 triangles. */
export function box(w: number, h: number, d: number): Geo {
  const g = new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  return g;
}

/** Convex flat shape facing +z. */
export function flat(pts: ReadonlyArray<readonly [number, number]>): Geo {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap(([x, y]) => [x, y, 0]), 3));
  g.setIndex(Array.from({ length: pts.length - 2 }, (_, i) => [0, i + 1, i + 2]).flat());
  return g;
}

/** A ring facing +z: `w` across its band, `d` deep. */
export const hoop = (r: number, w: number, d: number, sides: number): Geo => turned([[r - w, -d / 2], [r, -d / 2], [r, d / 2], [r - w, d / 2], [r - w, -d / 2]], sides).rotateX(Math.PI / 2);

/** Part of a ring in the XY plane, from angle `a` to `b`, tapering at its broken ends. */
export function arcBar(r: number, a: number, b: number, thick: number, rings: number, sides = 5): Geo {
  const n = Math.max(3, Math.ceil(rings / 2));
  return limb(Array.from({ length: n + 1 }, (_, i): Vec3 => { const t = a + ((b - a) * i) / n; return [Math.cos(t) * r, Math.sin(t) * r, 0]; }), [thick * 0.7, thick, thick, thick, thick * 0.7], { sides, rings });
}

/** Crystal: night blue at the root, pale where it is thin. Facets turned to the sky are lighter. */
const crystalPaint = (h: number, tone: number): Paint => {
  const low = new THREE.Color(mul(0x6474c4, tone)), high = new THREE.Color(mul(0xd2dcff, tone));
  return (p, n, out) => { out.copy(low).lerp(high, Math.min(1, Math.max(0, (p.y / h) * 0.7 + n.y * 0.42 + n.x * 0.22 - n.z * 0.1 + (noise3(p.x * 6, p.y * 3, p.z * 6, 3) - 0.5) * 0.3))); };
};

/** One cut crystal standing at the origin, `h` tall. `light` puts a lit seam up two of its edges. */
export function crystal(h: number, r: number, sides: number, o: { light?: number; tone?: number; seed?: number } = {}): Geo[] {
  const top = 0.56 + 0.1 * noise3(h * 7, r * 9, 1, o.seed ?? 1);
  const out = [paint(turned([[r * 0.78, 0], [r, h * 0.3], [r * 0.86, h * top], [0, h]], sides), crystalPaint(h, o.tone ?? 1), 12)];
  // The seams sit just outside two edges that face the camera.
  if (o.light) for (let i = 0; i < 2; i++) {
    const a = ((i + (sides > 5 ? 0.2 : 0)) / sides) * Math.PI * 2;
    const e = Math.round((a / (Math.PI * 2)) * sides) / sides * Math.PI * 2;
    const at = (q: number, y: number, s: number): [number, number, number] => [Math.cos(e + s) * q, y, Math.sin(e + s) * q];
    const g = new THREE.BufferGeometry();
    const w = 0.09;
    g.setAttribute('position', new THREE.Float32BufferAttribute([...at(r * 1.012, h * 0.3, -w), ...at(r * 1.012, h * 0.3, w), ...at(r * 0.915, h * top, 0)], 3));
    g.setIndex([0, 2, 1]);
    out.push(lit(g, COOL, o.light));
  }
  return out;
}

/** Books on a shelf from x0 to x1, spines toward +z at `z`, standing on `y`. Two faces each: what a shelf shows. */
export function books(x0: number, x1: number, y: number, z: number, h: number, n: number, seed: number, o: { gaps?: number; tone?: number } = {}): Geo[] {
  const hand = new Hand(seed);
  const out: Geo[] = [];
  const widths = Array.from({ length: n }, () => hand.range(0.7, 1.35));
  const unit = (x1 - x0) / widths.reduce((a, b) => a + b, 0);
  let x = x0;
  for (let i = 0; i < n; i++) {
    const w = widths[i] * unit;
    const bh = h * hand.range(0.66, 0.97), jut = hand.range(-0.035, 0.02), lean = hand.range(0, 1) < 0.16 ? hand.off(0.16) : 0;
    const color = mul(BINDINGS[Math.floor(hand.range(0, BINDINGS.length - 0.01))], (o.tone ?? 1) * hand.range(0.75, 1.15));
    x += w;
    if (hand.range(0, 1) < (o.gaps ?? 0.06)) continue;
    const a = x - w + 0.004, b = x - 0.004, f = z + jut, back = f - 0.16;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([a, y, f, b, y, f, b + lean * bh, y + bh, f, a + lean * bh, y + bh, f, b + lean * bh, y + bh, back, a + lean * bh, y + bh, back], 3));
    g.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4, 3, 4, 5]);
    const base = new THREE.Color(color), pages = new THREE.Color(PAPER_DARK).multiplyScalar(0.8), gilt = new THREE.Color(BRASS);
    out.push(paint(g, (_p, nn, c) => { c.copy(nn.y > 0.5 ? pages : base); if (nn.y < 0.5 && i % 4 === 1) c.lerp(gilt, 0.28); }));
  }
  return out;
}

/** A closed book lying flat, `w` × `d`, spine toward -x. */
export const tome = (at: Vec3, w: number, d: number, h: number, turn: number, color: number, tilt: Vec3 = [0, 0, 0]): Geo[] => [
  cloth(block(w, h, d, { chamfer: h * 0.18 }), color, 3), paper(box(w * 0.93, h * 0.62, d * 1.012), 4, 0.9).translate(w * 0.045, h * 0.19, 0),
].map((g) => put(g.rotateY(turn), at, tilt));

/** An open book, spine along local z, pages up; `s` is a page's width. `glow`: light in its writing. */
export function openBook(at: Vec3, s: number, rot: Vec3, o: { glow?: number; color?: number; lines?: number; tone?: number } = {}): Geo[] {
  const { color = BINDINGS[0], lines = 3, tone = 1 } = o;
  const p: Geo[] = [cloth(block(s * 2.12, s * 0.07, s * 1.46, { chamfer: s * 0.02 }), color, 2)];
  const curve: Array<[number, number]> = [[0, 0.07], [0.12, 0.2], [0.5, 0.23], [1, 0.08]];
  for (const k of [-1, 1]) {
    const pos: number[] = [], idx: number[] = [];
    for (const [x, y] of curve) for (const z of [-0.7, 0.7]) pos.push(x * s * k, y * s, z * s);
    for (let i = 0; i < 3; i++) { const a = i * 2; if (k > 0) idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); else idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    p.push(paper(g, 5, tone));
    for (let i = 0; i < lines; i++) {
      const l = put(new THREE.PlaneGeometry(s * (0.62 - (i % 2) * 0.14), s * 0.055), [k * s * 0.54, s * 0.232, s * (0.42 - i * (0.84 / Math.max(1, lines - 1)))], [-Math.PI / 2, 0, 0]);
      l.deleteAttribute('uv'); l.deleteAttribute('normal');
      l.rotateZ(-0.27 * k).translate(0, s * 0.145, 0);
      p.push(o.glow ? lit(l, COOL, o.glow) : paint(l, 0x4e4238));
    }
  }
  return p.map((g) => put(g, at, rot));
}

/** A loose page, both sides, curled; `s` tall. 8 triangles (16 with `lines`). */
export function page(at: Vec3, s: number, rot: Vec3, seed: number, lines = false): Geo[] {
  const curl = 0.16 * (seed % 2 ? 1 : -1) * s;
  const rows: Array<[number, number]> = [[-0.5 * s, 0], [0, curl], [0.5 * s, curl * 0.2]];
  const pos = rows.flatMap(([y, z]) => [-0.36 * s, y, z, 0.36 * s, y, z]);
  const front = [0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...pos, ...pos], 3));
  g.setIndex([...front, ...[0, 3, 1, 0, 2, 3, 2, 5, 3, 2, 4, 5].map((i) => i + 6)]);
  const out = [paper(g, seed, 1.05)];
  if (lines) for (const y of [-0.24, 0.22]) out.push(paint(flat([[-0.24 * s, y * s - 0.02 * s], [0.24 * s, y * s - 0.02 * s], [0.24 * s, y * s + 0.03 * s], [-0.24 * s, y * s + 0.03 * s]]), 0x53483c).translate(0, 0, curl * 0.6 + 0.012 * s));
  return out.map((q) => put(q, at, rot));
}

/** The academy's letters: strokes from [x, y] to [x, y] in a unit square. */
const LETTERS: ReadonlyArray<ReadonlyArray<readonly [number, number, number, number]>> = [
  [[0, -0.5, 0, 0.5], [0, 0.5, 0.34, 0.12], [-0.3, -0.12, 0.3, -0.12]],
  [[-0.3, -0.5, 0, 0.5], [0, 0.5, 0.3, -0.5], [-0.38, 0.05, 0.38, 0.05]],
  [[-0.28, 0.5, 0.28, 0.5], [0, 0.5, 0, -0.1], [0, -0.1, -0.3, -0.5], [0, -0.1, 0.3, -0.5]],
  [[-0.3, 0.4, 0.3, 0], [0.3, 0, -0.3, -0.4], [-0.3, 0.4, -0.3, -0.4]],
  [[-0.3, 0.5, -0.3, -0.3], [-0.3, -0.3, 0.3, -0.3], [0.3, -0.3, 0.3, 0.2], [0, -0.3, 0, -0.55]],
];

/** One lit letter facing +z, `s` tall. 2 triangles a stroke. */
export function letter(which: number, at: Vec3, s: number, rot: Vec3 = [0, 0, 0], color = COOL, strength = 0.95): Geo[] {
  return LETTERS[which % LETTERS.length].map(([x0, y0, x1, y1]) => {
    const l = Math.hypot(x1 - x0, y1 - y0), nx = (-(y1 - y0) / l) * 0.075, ny = ((x1 - x0) / l) * 0.075;
    return put(lit(flat([[x0 - nx, y0 - ny], [x1 - nx, y1 - ny], [x1 + nx, y1 + ny], [x0 + nx, y0 + ny]]), color, strength), at, rot, s);
  });
}

/** A reading lamp: brass foot, glass and a warm flame that needs no oil. */
export const lamp = (x: number, y: number, z: number, s = 1, color = LAMP): Geo[] => [
  brass(turned([[0.13, 0], [0.12, 0.04], [0.03, 0.08], [0.03, 0.2], [0.1, 0.24], [0.11, 0.28]], 7), 2),
  lit(turned([[0.075, 0.27], [0.12, 0.36], [0.09, 0.48], [0.03, 0.54]], 7), color, 1.05),
  brass(turned([[0.09, 0.5], [0.07, 0.56], [0, 0.62]], 6), 3),
].map((g) => put(g, [x, y, z], [0, 0, 0], s));

/** A fluted column drum, `h` tall. */
export const drum = (h: number, r: number, seed: number, fine: boolean, tone = 1): Geo => marble(limb([[0, 0, 0], [0, h, 0]], [r * 1.02, r * 0.96], { sides: fine ? 16 : 8, rings: 1, ridge: fine ? 0.06 : 0, ridges: 8, seed }), seed, { tone, crease: 24, dust: 0.3 });

/** A bookcase of one bay, open toward +z: marble frame, walnut boards, `rows` of books. Base at y = 0, face at z = 0. */
export function bay(w: number, h: number, rows: number, seed: number, o: { depth?: number; gaps?: number; per?: number; wood?: boolean; tone?: number } = {}): Geo[] {
  const { depth = 0.45, gaps = 0.08, per = Math.round(w * 6), tone = 1 } = o;
  const frame = (g: Geo, k: number, t = 1) => (o.wood ? walnut(g, seed + k, 1.1 * t * tone) : marble(g, seed + k, { tone: 0.92 * t * tone }));
  const p: Geo[] = [
    dark(box(w, h, 0.06)).translate(0, 0, -depth),
    ...[-1, 1].map((s) => frame(box(0.12, h, depth), s).translate(s * (w / 2 - 0.05), 0, -depth / 2 + 0.02)),
    frame(block(w * 1.08, 0.16, depth + 0.16, { chamfer: 0.04, wear: 0.01, seed }), 3, 1.1).translate(0, h, -depth / 2 + 0.03),
  ];
  const rh = h / rows;
  for (let r = 0; r < rows; r++) {
    p.push(walnut(box(w - 0.14, 0.05, depth - 0.06), seed + r, 1.1).translate(0, r * rh, -depth / 2));
    p.push(...books(-w / 2 + 0.12, w / 2 - 0.12, r * rh + 0.05, -0.1, rh - 0.09, per, seed + r * 7, { gaps, tone }));
  }
  return p;
}

// ---------------------------------------------------------------- repeated pieces

const wall = masonry({
  stone: MARBLE, mottle: MARBLE_DARK, crust: DUST, crustAmount: 0.4, foot: FOOT,
  cliff: { stone: 0x5d6480, mottle: 0x3c4160, foot: 0x20233c },
  // Crystal works its way out of the hill under the academy.
  onCliff: (depth) => ([[0.3, 0.36, 0.52, 0.5, 0.11, 0.5, -0.35], [0.12, 0.3, 0.52, 0.34, 0.08, 0.85, 0.2], [0.5, 0.6, 0.3, 0.42, 0.1, 0.2, -0.9]] as const).flatMap(([x, y, z, h, r, rx, rz]) => crystal(h, r, 4, { tone: 0.8 }).map((g) => put(g, [x, depth * y, z], [rx, 0, rz]))),
});
export const { cliff } = wall;

/**
 * One bay of the library: a marble frame with two shelves of books on each face the camera sees (never turned:
 * LevelKit.square). The spilled kind has lost its cornice, which still hovers where it broke away.
 */
export function wallHigh(spilled: boolean, fine: boolean): Geo {
  const wear = fine ? 0.02 : 0;
  const p: Geo[] = [
    marble(block(1.06, 0.24, 1.06, { chamfer: 0.04, wear: 0, seed: 21 }), 21, { tone: 0.78, foot: 0.24 }),
    dark(box(0.78, 1.08, 0.78)).translate(0, 0.2, 0),
  ];
  for (const [x, z] of [[-0.44, 0.44], [0.44, 0.44], [0.44, -0.44]]) p.push(marble(box(0.15, 1.08, 0.15), 22, { tone: 0.95 }).translate(x, 0.22, z));
  for (const turn of [0, Math.PI / 2]) {
    const face: Geo[] = [walnut(box(0.76, 0.05, 0.12), 23, 1.15).translate(0, 0.7, 0.42)];
    const per = fine ? 6 : 4;
    face.push(...books(-0.36, 0.36, 0.24, 0.45, 0.45, per, 31 + turn * 3 + (spilled ? 9 : 0), { gaps: spilled ? 0.4 : 0.05 }), ...books(-0.36, 0.36, 0.75, 0.45, 0.48, per, 37 + turn * 3 + (spilled ? 5 : 0), { gaps: spilled ? 0.3 : 0.08 }));
    p.push(...face.map((g) => g.rotateY(turn)));
  }
  if (!spilled) {
    p.push(cap(block(1.14, 0.16, 1.14, { chamfer: 0.045, wear, seed: 26 }), 26).translate(0, 1.28, 0));
    if (fine) p.push(cap(block(0.8, 0.05, 0.8, { chamfer: 0.012, wear: 0, seed: 27 }), 27, 0.8).translate(0, 1.435, 0));
    return join(p);
  }
  p.push(put(cap(block(0.62, 0.17, 1.12, { chamfer: 0.045, wear: wear * 2, seed: 28 }), 28), [-0.25, 1.27, 0], [0, 0, 0.03]));
  if (fine) p.push(put(cap(block(0.5, 0.17, 0.7, { chamfer: 0.045, wear: 0.05, seed: 29 }), 29, 1.05), [0.34, 1.52, 0.1], [0.14, 0.2, -0.22]), ...page([0.3, 1.34, 0.42], 0.26, [-1.2, 0.4, 0.3], 1), ...tome([-0.28, 1.45, 0.24], 0.34, 0.26, 0.09, 0.5, BINDINGS[2]));
  return join(p);
}

/** The camera-side wall: a balustrade, low enough never to hide the fight. */
export function wallLow(fine: boolean): Geo {
  const p: Geo[] = [
    marble(fine ? block(1.04, 0.16, 1.04, { chamfer: 0.035, seed: 41 }) : box(1.04, 0.16, 1.04), 41, { tone: 0.76, foot: 0.2 }),
    cap(fine ? block(1.02, 0.12, 1.02, { chamfer: 0.035, wear: 0.012, seed: 42 }) : box(1.02, 0.12, 1.02), 42).translate(0, 0.36, 0),
    dark(box(0.72, 0.22, 0.72)).translate(0, 0.15, 0),
  ];
  if (fine) for (const [x, z] of [[-0.3, 0.4], [0.2, 0.4]]) p.push(marble(box(0.16, 0.22, 0.16), 43).translate(x, 0.15, z));
  return join(p);
}

/** Around the rooms: a tower of shelves with its ladder, or a broken column whose upper drum never fell. */
export function ring(kind: 0 | 1, fine: boolean): Geo {
  if (!kind) {
    const p: Geo[] = [
      marble(block(1.16, 0.3, 1.16, { chamfer: 0.06, wear: fine ? 0.03 : 0, seed: 51 }), 51, { tone: 0.82, foot: 0.4 }),
      walnut(box(0.86, 2.75, 0.86), 52, 0.5).translate(0, 0.28, 0),
      marble(block(1.12, 0.2, 1.12, { chamfer: 0.06, wear: fine ? 0.02 : 0, seed: 53 }), 53, { tone: 0.85, dust: 0.3 }).translate(0, 3.0, 0),
    ];
    for (const turn of fine ? [0, Math.PI / 2, Math.PI, -Math.PI / 2] : [0, Math.PI / 2, Math.PI]) {
      const face: Geo[] = [];
      for (let r = 0; r < (fine ? 4 : 2); r++) {
        const h = fine ? 0.68 : 1.36;
        face.push(...books(-0.38, 0.38, 0.3 + r * h, 0.48, h - 0.1, fine ? 4 : 3, 60 + r * 5 + turn * 7, { gaps: 0.14, tone: 0.95 }));
        if (fine) face.push(walnut(box(0.88, 0.06, 0.1), 54, 1.2).translate(0, 0.24 + r * h, 0.47));
      }
      p.push(...face.map((g) => g.rotateY(turn)));
    }
    for (const [x, z] of [[-0.45, 0.45], [0.45, 0.45], [0.45, -0.45], [-0.45, -0.45]]) p.push(marble(box(0.13, 2.75, 0.13), 55, { tone: 0.94 }).translate(x, 0.28, z));
    if (fine) p.push(...[[-0.2, 0.0], [0.24, 0.12]].map(([x, z], i) => tome([x, 3.19 + i * 0.0, z], 0.44, 0.32, 0.12, i * 0.7, BINDINGS[i * 3])).flat());
    return join(p);
  }
  const p: Geo[] = [
    marble(block(1.3, 0.28, 1.3, { chamfer: 0.06, wear: fine ? 0.03 : 0, seed: 71 }), 71, { tone: 0.84, foot: 0.4 }),
    marble(turned([[0.62, 0.26], [0.66, 0.34], [0.55, 0.46]], fine ? 12 : 8), 72),
    drum(0.95, 0.5, 73, fine, 0.95).translate(0, 0.42, 0), drum(0.7, 0.49, 74, fine, 1.05).translate(0, 1.36, 0),
    // What broke away hangs where it broke.
    put(drum(0.78, 0.47, 75, fine, 1.0), [0.1, 2.42, 0.04], [0.1, 0.4, -0.13]),
  ];
  if (fine) p.push(
    put(marble(block(1.0, 0.24, 1.0, { chamfer: 0.09, wear: 0.06, seed: 76 }), 76, { tone: 0.88, dust: 0.3 }), [0.2, 3.38, 0.1], [0.26, 0.6, -0.2]),
    ...([[0.5, 2.24, 0.3, 0.12], [-0.45, 2.3, 0.2, 0.09], [0.1, 2.2, -0.5, 0.1]] as const).map(([x, y, z, r], i) => marble(rock(r, { cuts: 6, detail: 0, seed: 77 + i }), 77 + i, { tone: 1.1 }).translate(x, y, z)),
    ...crystal(0.5, 0.11, 5, { light: 0.6 }).map((g) => put(g, [0.12, 1.96, 0.1], [0.3, 0, -0.2])), ...crystal(0.34, 0.08, 5).map((g) => put(g, [-0.18, 1.98, 0.14], [0.35, 0, 0.45])),
  );
  return join(p);
}

/** First obstacle: a cluster that split the floor open and lifted its slabs. */
export function cluster(fine: boolean): Geo {
  const p: Geo[] = [
    marble(rock(0.52, { seed: 81, cuts: 9, detail: fine ? 1 : 0, squash: 0.42 }), 81, { tone: 0.8, foot: 0.12 }),
    ...crystal(1.32, 0.23, 6, { light: 0.55, seed: 2 }).map((g) => put(g, [-0.04, 0.08, -0.05], [-0.06, 0.4, 0.06])),
    ...crystal(0.88, 0.17, 5, { light: fine ? 0.45 : 0, seed: 3 }).map((g) => put(g, [0.24, 0.06, 0.08], [0.2, 0.2, -0.38])),
    ...crystal(0.72, 0.15, 5, { seed: 4 }).map((g) => put(g, [-0.28, 0.05, 0.14], [0.26, 0, 0.45])),
  ];
  if (fine) p.push(...crystal(0.5, 0.11, 5).map((g) => put(g, [0.06, 0.06, 0.32], [0.65, 0, -0.1])), ...crystal(0.44, 0.1, 5).map((g) => put(g, [0.34, 0.05, -0.24], [-0.4, 0, -0.55])),
    put(marble(block(0.44, 0.09, 0.36, { chamfer: 0.025, seed: 82 }), 82, { tone: 1.05 }), [0.36, 0.04, 0.34], [0.3, 0.5, -0.25]));
  return join(p);
}

/** Second obstacle: a prism the scholars cut, seated in brass. */
export function prism(fine: boolean): Geo {
  const p: Geo[] = [
    marble(block(0.9, 0.2, 0.9, { chamfer: 0.06, wear: fine ? 0.02 : 0, seed: 91 }), 91, { tone: 0.84, foot: 0.18 }),
    brass(turned([[0.4, 0.18], [0.42, 0.26], [0.3, 0.32], [0.3, 0.4]], fine ? 9 : 6), 92),
    ...crystal(1.42, 0.29, 6, { light: 0.6, seed: 5 }).map((g) => g.translate(0, 0.28, 0)),
  ];
  if (fine) {
    // Four claws hold its foot; two shards the cutters left.
    for (let i = 0; i < 4; i++) p.push(brass(limb([[0.4, 0.22, 0], [0.43, 0.42, 0], [0.33, 0.6, 0]], [0.05, 0.04, 0.012], { sides: 4, rings: 3 }), 94, 1.15).rotateY(i * Math.PI / 2 + Math.PI / 4));
    p.push(...crystal(0.34, 0.09, 5).map((g) => put(g, [0.38, 0.12, 0.3], [0.5, 0, -0.35])), ...crystal(0.26, 0.07, 5).map((g) => put(g, [-0.36, 0.12, 0.34], [0.55, 0, 0.5])));
  }
  return join(p);
}

/** A crystal grown into a pillar, taller than a mage. */
export function pillar(fine: boolean): Geo {
  const p: Geo[] = [
    marble(block(1.0, 0.22, 1.0, { chamfer: 0.06, wear: fine ? 0.02 : 0, seed: 101 }), 101, { tone: 0.84, foot: 0.2 }),
    ...crystal(1.72, 0.36, 7, { light: 0.6, seed: 6 }).map((g) => put(g, [0, 0.14, 0], [0, 0.3, 0.02])),
    ...crystal(1.0, 0.18, 5, { seed: 7 }).map((g) => put(g, [0.27, 0.14, 0.12], [0.1, 0, -0.2])),
  ];
  if (fine) p.push(...crystal(0.8, 0.15, 5, { light: 0.45, seed: 8 }).map((g) => put(g, [-0.18, 0.14, 0.27], [0.24, 0, 0.14])), ...crystal(0.62, 0.13, 5).map((g) => put(g, [-0.26, 0.14, -0.14], [-0.1, 0, 0.3])), ...crystal(0.5, 0.12, 5).map((g) => put(g, [0.18, 0.14, -0.28], [-0.25, 0, -0.1])),
    brass(turned([[0.44, 0.2], [0.47, 0.26], [0.42, 0.32]], 12), 102));
  return join(p);
}

/** A curb along local x that crystal has split from end to end, so tiles read as one ridge. */
export function ridge(fine: boolean): Geo {
  const p: Geo[] = [marble(block(1.03, 0.3, 0.72, { chamfer: 0.05, wear: fine ? 0.015 : 0, seed: 111 }), 111, { tone: 0.84, foot: 0.24 })];
  const teeth: Array<[number, number, number, number, number]> = [[-0.38, 0.04, 0.6, 0.15, 0.2], [-0.12, -0.06, 0.8, 0.18, 0.05], [0.16, 0.05, 0.64, 0.16, -0.12], [0.4, -0.02, 0.72, 0.15, -0.18]];
  if (fine) teeth.push([-0.24, 0.2, 0.4, 0.1, 0.3], [0.3, 0.22, 0.36, 0.1, -0.3], [0.02, -0.22, 0.42, 0.11, 0.0]);
  teeth.forEach(([x, z, h, r, lean], i) => p.push(...crystal(h, r, 5, { light: i === 1 || i === 3 ? 0.5 : 0, seed: 112 + i }).map((g) => put(g, [x, 0.22, z], [z * 1.4, 0, lean]))));
  return join(p);
}

/**
 * A standing bookcase along local x, both faces full, that crystal has grown through: what a beam bounces off. One
 * piece per tile; neighbors read as one shelf. Low enough that whoever walks behind it still shows.
 */
export function shelf(fine: boolean): Geo {
  const wear = fine ? 0.012 : 0;
  const p: Geo[] = [
    walnut(box(1.02, 0.12, 0.7), 121, 1.1), walnut(box(1.0, 0.94, 0.3), 122, 0.5).translate(0, 0.1, 0),
    walnut(block(1.03, 0.11, 0.72, { chamfer: 0.03, wear, seed: 123 }), 123, 1.15).translate(0, 1.0, 0),
    ...crystal(0.62, 0.16, 5, { light: 0.5, seed: 124 }).map((g) => put(g, [-0.2, 0.98, 0.02], [0.05, 0, 0.16])),
    ...crystal(0.4, 0.12, 5, { seed: 125 }).map((g) => put(g, [0.06, 0.98, -0.06], [-0.1, 0, -0.24])),
  ];
  for (const turn of [0, Math.PI]) {
    p.push(...[
      ...[-0.47, 0.47].map((x) => walnut(box(0.08, 0.92, 0.3), 126, 1.5).translate(x, 0.1, 0.17)),
      walnut(box(0.9, 0.05, 0.18), 127, 1.5).translate(0, 0.53, 0.2),
      ...books(-0.42, 0.42, 0.13, 0.31, 0.38, fine ? 7 : 4, 128 + turn, { gaps: 0.1, tone: 0.95 }), ...books(-0.42, 0.42, 0.59, 0.31, 0.38, fine ? 7 : 4, 134 + turn, { gaps: 0.16, tone: 0.95 }),
    ].map((g) => g.rotateY(turn)));
  }
  if (fine) p.push(...tome([0.3, 1.11, 0.1], 0.26, 0.34, 0.07, 0.5, BINDINGS[2]), ...tome([0.31, 1.18, 0.09], 0.24, 0.3, 0.06, 0.1, BINDINGS[0]), ...crystal(0.28, 0.08, 5).map((g) => put(g, [-0.42, 0.98, 0.2], [0.5, 0, 0.4])));
  return join(p);
}

/** Small lights along the walls: crystals still warm from being written on. */
export function sprouts(fine: boolean): Geo {
  const one = (x: number, z: number, h: number, r: number, rx: number, rz: number, s: number) => [
    put(paint(turned([[r * 0.7, 0], [r, h * 0.3], [r * 0.85, h * 0.7], [0, h]], fine ? 5 : 4), (p, n, out) => { glowing(COOL, 0.28 + 0.5 * (p.y / h) + 0.12 * n.x)(p, n, out); }, 12), [x, 0, z], [rx, s, rz]),
  ];
  const p = [...one(0, 0, 0.36, 0.075, 0, 0.08, 0), ...one(0.1, 0.05, 0.24, 0.055, 0.2, -0.4, 1), ...one(-0.09, 0.06, 0.2, 0.05, 0.3, 0.45, 2)];
  if (fine) p.push(...one(0.02, 0.12, 0.13, 0.04, 0.7, 0, 3), marble(rock(0.15, { cuts: 7, detail: 0, squash: 0.35, seed: 120 }), 120, { tone: 0.8 }));
  return join(p);
}

/** A page on the floor, its corner lifted. */
export function leaf(fine: boolean): Geo {
  const cols = fine ? 2 : 1;
  const sheet = (w: number, h: number, lift: number, seed: number) => {
    const pos: number[] = [], idx: number[] = [];
    for (let r = 0; r <= 2; r++) for (let c = 0; c <= cols; c++) { const u = c / cols - 0.5, v = r / 2 - 0.5; pos.push(u * w, 0.012 + lift * Math.max(0, u + v) ** 1.5, v * h); }
    for (let r = 0; r < 2; r++) for (let c = 0; c < cols; c++) { const a = r * (cols + 1) + c, b = a + cols + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    return paper(g, seed, 0.72);
  };
  const p = [sheet(0.2, 0.28, 0.09, 1)];
  if (fine) p.push(put(sheet(0.18, 0.25, 0.05, 2), [0.15, 0.004, 0.1], [0, 0.9, 0]), ...[-0.06, 0.0, 0.06].map((z) => put(paint(flat([[-0.06, 0], [0.05, 0], [0.05, 0.016], [-0.06, 0.016]]), 0x574d44), [-0.02, 0.018, z], [-Math.PI / 2, 0, 0])));
  return join(p);
}

/** Sealed door, one tile: a brass dial locked across the way. Runs along local x. */
export function dial(fine: boolean): Geo {
  const p: Geo[] = [
    brass(box(1.04, 0.1, 0.16), 131, 0.9), brass(box(1.04, 0.09, 0.13), 132).translate(0, 1.5, 0),
    brass(put(hoop(0.45, 0.06, 0.1, fine ? 18 : 10), [0, 0.8, 0]), 133, 1.15), brass(turned([[0.12, -0.08], [0.12, 0.08], [0, 0.1]], fine ? 8 : 6).rotateX(Math.PI / 2).translate(0, 0.8, 0), 134, 1.3),
  ];
  for (const x of [-0.5, 0.5]) p.push(brass(box(0.07, 1.42, 0.09), 135).translate(x * 0.97, 0.08, 0));
  const spokes = fine ? 8 : 4;
  for (let i = 0; i < spokes; i++) { const a = (i / spokes) * Math.PI * 2 + 0.2; p.push(brass(put(box(0.035, 0.32, 0.04), [Math.cos(a) * 0.09, 0.8 + Math.sin(a) * 0.09, 0], [0, 0, a - Math.PI / 2]), 136)); }
  if (fine) {
    p.push(put(brass(hoop(0.27, 0.035, 0.05, 14), 137, 1.25), [0, 0.8, 0.02], [0.35, 0.3, 0]));
    for (const x of [-0.36, -0.12, 0.12, 0.36]) p.push(brass(turned([[0.032, 0], [0.032, 0.13], [0, 0.26]], 4), 138, 1.2).translate(x, 1.56, 0));
  }
  return join(p);
}

/** A shelf the Archivist calls up out of the floor, one tile: the room's own bookcases, in dark walnut. */
export function risenShelf(): Geo {
  const p: Geo[] = [walnut(box(1.0, 0.14, 1.0), 141, 1.1), walnut(box(0.8, 1.2, 0.8), 142, 0.5).translate(0, 0.12, 0), walnut(block(1.02, 0.14, 1.02, { chamfer: 0.04, wear: 0.01, seed: 143 }), 143, 1.05).translate(0, 1.36, 0)];
  for (const [x, z] of [[-0.44, 0.44], [0.44, 0.44], [0.44, -0.44], [-0.44, -0.44]]) p.push(walnut(box(0.12, 1.24, 0.12), 144, 1.5).translate(x, 0.13, z));
  for (const turn of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    p.push(...[walnut(box(0.78, 0.05, 0.12), 145, 1.5).translate(0, 0.72, 0.42), ...books(-0.37, 0.37, 0.15, 0.46, 0.53, 6, 146 + turn * 3, { gaps: 0.08, tone: 0.95 }), ...books(-0.37, 0.37, 0.78, 0.46, 0.54, 6, 151 + turn * 3, { gaps: 0.12, tone: 0.95 })].map((g) => g.rotateY(turn)));
  }
  return join(p);
}

// ---------------------------------------------------------------- the rest of the academy (render/boundaryView.ts)

const far = (g: Geo, seed: number, tone = 1, crease = 26): Geo => paint(g, surface({ base: mul(0x666e8c, tone), mottle: mul(0x464c6c, tone), mottleSize: 1.2, moss: 0x828296, mossCover: 0.3, foot: 0x353a58, footHeight: 1.2, edge: 0.35, seed }), crease);
const farDrum = (h: number, r: number, seed: number, fine: boolean, tone = 1) => far(limb([[0, 0, 0], [0, h, 0]], [r * 1.02, r * 0.95], { sides: fine ? 14 : 7, rings: 1, ridge: fine ? 0.06 : 0, ridges: 7, seed }), seed, tone, 24);

/** By boundary kind (data/boundary.ts). Each stays inside its kind's planned extent. */
export const RUINS_BOUNDARY: Record<string, (fine: boolean) => Geo> = {
  'arc.column': (fine) => {
    const wear = fine ? 0.05 : 0;
    const p = [
      far(block(1.6, 0.4, 1.6, { chamfer: 0.08, wear, seed: 401 }), 401, 0.9),
      farDrum(1.15, 0.72, 402, fine).translate(0, 0.36, 0), farDrum(0.95, 0.7, 403, fine, 1.08).translate(0, 1.48, 0),
      put(farDrum(0.9, 0.67, 404, fine, 0.98), [0.1, 2.72, 0], [0.08, 0.4, -0.1]),
    ];
    if (fine) p.push(far(turned([[0.6, 3.56], [0.42, 3.6], [0, 3.58]], 10, { wobble: 0.2, seed: 405 }), 405, 0.8).rotateZ(-0.1).translate(-0.28, 0.02, 0), put(far(block(1.25, 0.3, 1.25, { chamfer: 0.12, wear: 0.09, seed: 408 }), 408, 1.0), [0.32, 3.92, 0.1], [0.3, 0.5, -0.26]), far(rock(0.18, { cuts: 6, detail: 0, seed: 406 }), 406, 1.2).translate(0.5, 2.5, 0.3), far(rock(0.13, { cuts: 6, detail: 0, seed: 407 }), 407, 1.2).translate(-0.5, 2.56, 0.35));
    return join(p);
  },
  'arc.arch': (fine) => {
    const wear = fine ? 0.03 : 0;
    const p: Geo[] = [];
    for (const s of [-1, 1]) p.push(far(block(1.0, 0.3, 1.0, { chamfer: 0.06, wear, seed: 411 + s }), 411, 0.9).translate(1.1 * s, 0, 0), farDrum(1.9, 0.42, 413 + s, fine).translate(1.1 * s, 0.26, 0), far(block(0.98, 0.22, 0.98, { chamfer: 0.06, wear, seed: 415 + s }), 415, 1.12).translate(1.1 * s, 2.12, 0));
    // The voussoirs above the gap lost their neighbors and stayed.
    const n = fine ? 9 : 5;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI, loose = fine && (i === 5 || i === 6);
      if (fine && i === 7) continue;
      const r = 1.1 + (loose ? 0.16 : 0);
      p.push(put(far(block((Math.PI * 1.1 / n) * 1.1, 0.5, 0.75, { chamfer: 0.05, wear, taper: -0.1, seed: 420 + i }), 420 + i, 0.95 + (i % 3) * 0.08), [Math.cos(a) * r, 2.34 + Math.sin(a) * r, 0], [0, loose ? 0.25 : 0, a - Math.PI / 2 + (loose ? 0.15 : 0)]));
    }
    return join(p);
  },
  'arc.statue': (fine) => {
    const p = [
      far(block(1.5, 0.55, 1.5, { chamfer: 0.08, wear: fine ? 0.04 : 0, seed: 431 }), 431, 0.9),
      far(limb([[0, 0.5, 0], [0, 1.4, 0.02], [0, 2.35, 0], [0, 2.85, 0]], [0.78, 0.6, 0.56, 0.22], { sides: fine ? 14 : 7, rings: fine ? 5 : 3, ridge: fine ? 0.1 : 0, ridges: 7, seed: 432 }), 432, 1.05, 40),
    ];
    if (fine) {
      for (const s of [-1, 1]) p.push(far(limb([[0.5 * s, 2.5, 0], [0.66 * s, 2.0, 0.24], [0.2 * s, 1.85, 0.62]], [0.2, 0.22, 0.13], { sides: 7, rings: 5 }), 433, 1.0, 40));
      p.push(put(far(block(0.86, 0.1, 0.6, { chamfer: 0.03 }), 434, 1.2), [0, 1.86, 0.62], [0.5, 0, 0]));
      p.push(put(far(blob([0.3, 0.38, 0.32], { detail: 1, lump: 0.08, seed: 435 }), 435, 1.12, 50), [0.06, 3.3, 0.04], [0.2, 0.3, 0.12]));
    } else p.push(far(blob([0.3, 0.38, 0.32], { detail: 0, lump: 0 }), 435, 1.12, 50).translate(0, 3.25, 0));
    return join(p);
  },
  'arc.blocks': (fine) => {
    const wear = fine ? 0.05 : 0;
    const p = [
      put(far(block(1.0, 0.56, 0.8, { chamfer: 0.08, wear, seed: 441 }), 441, 1.05), [0, 0, 0], [0, 0.2, 0.05]),
      put(far(block(0.78, 0.46, 0.68, { chamfer: 0.07, wear, seed: 442 }), 442, 1.15), [0.12, 0.54, 0.02], [0.03, -0.4, 0]),
    ];
    if (fine) p.push(put(far(block(0.52, 0.36, 0.5, { chamfer: 0.06, wear, seed: 443 }), 443, 1.25), [-0.08, 1.16, 0], [0.2, 0.5, 0.16]), put(farDrum(0.5, 0.26, 444, true, 1.1), [-0.62, 0.22, 0.42], [Math.PI / 2, 0, 0.5]));
    return join(p);
  },
  'arc.ivy': (fine) => {
    const green = (g: Geo, s: number, t = 1) => paint(g, surface({ base: mul(0x46685c, t), mottle: mul(0x24403e, t), mottleSize: 3.5, moss: 0x6f9078, mossCover: 0.4, foot: 0x20303a, footHeight: 0.25, seed: s }), 30);
    const p = [green(blob([1.05, 0.46, 0.9], { detail: fine ? 2 : 1, lump: 0.35, grain: 2.6, seed: 451 }), 451).translate(0, 0.2, 0)];
    if (fine) p.push(put(far(block(0.55, 0.95, 0.5, { chamfer: 0.08, wear: 0.06, seed: 452 }), 452, 1.15), [0.15, 0, -0.1], [0.08, 0.4, 0.14]), green(blob([0.5, 0.3, 0.45], { detail: 1, lump: 0.4, grain: 3, seed: 453 }), 453, 1.15).translate(0.5, 0.26, 0.4), green(blob([0.32, 0.22, 0.3], { detail: 1, lump: 0.4, grain: 3, seed: 454 }), 454, 1.2).translate(0.12, 0.92, 0.0));
    return join(p);
  },
};
