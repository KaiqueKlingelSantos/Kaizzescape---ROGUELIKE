import * as THREE from 'three';
import { SHRINES, type ShrineForm, type ShrineLook } from '../data/shrines';
import { buildProp, magicMat, paintedMat, piece, polar, smooth, tone, warp } from './interactables';
import { candle, chain, skull, stone as tomb } from './kits/catacombKit';
import { iron, oak, shield, stone as wall } from './kits/citadelKit';
import { brass, marble, openBook, tome, walnut } from './kits/ruinsKit';
import { ash, blade, obsidian } from './kits/voidKit';
import { mesh, rig, track, type ModelRig } from './models';
import { blob, block, join, limb, put, sculpted, turned, type Pieces, type Vec3 } from './sculpt';

/**
 * Five places that take the same price (docs/world-interaction/BIOME_INTERACTIONS.md §2). Each does something with what
 * it was given: `poseShrine` puts a rig where `k` says, from 0 (unpaid) to 1 (paid, and changed for good).
 * What burns red is the hero's own blood in every world, so the price reads the same everywhere.
 */
type Geo = THREE.BufferGeometry;
const BLOOD = 0xff2a55;
const look = (form: ShrineForm): ShrineLook => Object.values(SHRINES).find((s) => s.form === form)!;
/** `k` stretched over the part of the answer between `from` and `to`. */
const span = (k: number, from: number, to: number) => smooth((k - from) / (to - from));

/** A biome kit's piece in an interactable's material: what the kit paints above 2 is light (render/surfaceShader.ts). */
export function kit(g: Geo): Geo {
  g.deleteAttribute('uv');
  const c = g.getAttribute('color') as THREE.BufferAttribute, glow = new Float32Array(c.count);
  for (let i = 0; i < c.count; i++) if (c.getX(i) >= 2) { glow[i] = 1; c.setXYZ(i, c.getX(i) - 2, c.getY(i) - 2, c.getZ(i) - 2); }
  // A trace of its own color on the side turned from the key light, as the other interactables have.
  else glow[i] = 0.1;
  g.setAttribute('aGlow', new THREE.BufferAttribute(glow, 1));
  return g;
}
export const kits = (list: Geo[]): Geo[] => list.map(kit);
export const slab = (w: number, h: number, d: number, seed: number, chamfer = 0.035): Geo => block(w, h, d, { chamfer, wear: chamfer * 0.5, seed });

/** The offering: a drop that burns like a flame, smaller than the Forest's. */
const drop = (s: number): Geo => piece(turned([[0, -0.2], [0.09, -0.15], [0.13, -0.05], [0.1, 0.06], [0.04, 0.18], [0, 0.3]], 7, { wobble: 0.08, seed: 3 }), (p, _n, out) => out.setScalar(0.3 + 0.7 * smooth(0.6 - p.y * 3)), 1, 30).scale(s, s, s);
/** A pool, its top at y = 0. */
const pool = (r: number): Geo => piece(turned([[r, -0.02], [r * 0.95, 0], [0, 0.012]], 14), (p, _n, out) => out.setScalar(0.16 + 0.4 * smooth((Math.hypot(p.x, p.z) / r - 0.5) * 2)), 1, 60);

// ---------------------------------------------------------------- the Forest: the roots bloom

/** Where the roots of the old shrine end, and where they bend. */
const BUDS: ReadonlyArray<{ a: number; at: readonly Vec3[] }> = [
  { a: 1.55, at: [[0.33, 1.1, -0.12], [0.55, 0.72, 0.1], [0.6, 0.3, 0.06]] },
  { a: 3.55, at: [[0.27, 1.22, 0.12], [0.56, 0.8, -0.1], [0.56, 0.42, 0.06]] },
  { a: 5.6, at: [[0.53, 0.86, 0.02], [0.52, 0.5, 0.1], [0.64, 0.24, -0.08]] },
];
function flowers(k: number): Geo {
  const { a, at } = BUDS[k];
  return join(at.flatMap(([x, y, z], i) => {
    const s = 1.25 - i * 0.18, w: Vec3 = [Math.sin(a) * x + Math.cos(a) * z, y, Math.cos(a) * x - Math.sin(a) * z], face: Vec3 = [0.55, a + i * 0.7, 0];
    const petal = (n: number, r: number, tilt: number, hue: number) => Array.from({ length: n }, (_, j) => put(put(piece(blob([0.05, 0.014, 0.085], { detail: 0, lump: 0.05, seed: j }).translate(0, 0, r), (p, _n, out) => out.set(hue).lerp(tone(0xffd8c8), smooth((p.z - r) * 9)), 0.45, 50), [0, 0, 0], [-tilt, (j / n) * Math.PI * 2, 0]), w, face, s));
    return [...petal(5, 0.08, 0.35, 0xc01f3f), ...petal(4, 0.05, 0.95, 0xe04a5c), piece(blob([0.03, 0.03, 0.03], { detail: 0, seed: 1 }), 0xffd98a, 1).translate(...w)];
  }));
}

// ---------------------------------------------------------------- the Catacombs: three skulls hold a dry font

const HEADS = [-1.05, 0, 1.05], HEAD_R = 0.23, HEAD_Y = 0.52, HEAD_OUT = 0.44;
/** They look up at whoever comes. */
const HEAD_TILT = -0.3;
const fontPieces = (): Pieces => ({
  painted: join(kits([
    tomb(turned([[0, 0], [0.66, 0], [0.68, 0.1], [0.56, 0.16], [0.54, 0.24], [0, 0.24]], 9, { wobble: 0.05, seed: 2 }), 2, { tone: 0.95, foot: 0.12 }),
    tomb(put(slab(0.46, 0.66, 0.42, 3), [0, 0.2, -0.12]), 3),
    ...HEADS.map((a, i) => skull(polar(a, HEAD_OUT, HEAD_Y), HEAD_R, [HEAD_TILT, a, 0], 5 + i, true)),
    tomb(turned([[0.2, 0.74], [0.32, 0.8], [0.42, 0.9], [0.44, 1.0], [0.37, 1.01], [0.31, 0.93], [0, 0.89]], 12, { wobble: 0.05, seed: 4 }).translate(0, 0, -0.1), 4, { tone: 1.12, dust: 0.2 }),
    ...candle(-0.5, 0.16, -0.3, 0.05, 0.24, 7), ...candle(0.48, 0.16, -0.34, 0.045, 0.15, 8),
  ])),
  pool: pool(0.33),
  // Two eyes to a skull, seated in its sockets.
  ...Object.fromEntries(HEADS.map((a, i) => [`eye${i}`, join([-1, 1].map((s) => put(piece(blob([0.04, 0.044, 0.024], { detail: 1, lump: 0 }), 0xffffff, 1, 70).translate(0.34 * HEAD_R * s, 0.04 * HEAD_R, 0.95 * HEAD_R), polar(a, HEAD_OUT, HEAD_Y), [HEAD_TILT, a, 0])))])),
  float: drop(1),
});

// ---------------------------------------------------------------- the Citadel: an empty pan against the house's weight

const PIVOT = 1.34, ARM = 0.56, HANG = 0.46, TILT = 0.3;
const scalePieces = (): Pieces => ({
  painted: join(kits([
    wall(put(slab(0.86, 0.16, 0.62, 2), [0, 0, 0]), 2), wall(put(slab(0.5, 0.12, 0.4, 3), [0, 0.15, 0]), 3, { tone: 1.1 }),
    oak(put(block(0.15, 1.06, 0.15, { chamfer: 0.025, wear: 0.015, taper: 0.12, seed: 4 }), [0, 0.26, 0]), 4, 1.4),
    iron(put(slab(0.2, 0.07, 0.2, 5, 0.012), [0, 0.42, 0]), 5, 1.2), iron(put(slab(0.18, 0.07, 0.18, 6, 0.012), [0, 1.14, 0]), 6, 1.2),
    iron(turned([[0, 0], [0.09, 0], [0.07, 0.08], [0.11, 0.13], [0.03, 0.2], [0, 0.34]], 6).translate(0, 1.34, 0), 7, 1.3),
    ...shield([0, 0.66, 0.09], 0.4, [0, 0, 0], 8, 1.2),
  ])),
  beam: join(kits([
    iron(limb([[-ARM - 0.05, 0.03, 0], [-ARM * 0.5, 0.05, 0], [0, 0, 0], [ARM * 0.5, 0.05, 0], [ARM + 0.05, 0.03, 0]], [0.026, 0.04, 0.055, 0.04, 0.026], { sides: 6, rings: 14 }), 9, 1.35),
    iron(turned([[0, -0.1], [0.1, -0.1], [0.1, 0.1], [0, 0.1]], 10).rotateX(Math.PI / 2), 10, 1.2),
  ])),
  pan: join(kits([
    ...[0, 1, 2].flatMap((i) => chain([0, 0, 0], polar((i / 3) * Math.PI * 2 + 0.5, 0.24, -HANG + 0.06), 0.02)),
    iron(turned([[0, -HANG - 0.08], [0.16, -HANG - 0.05], [0.27, -HANG + 0.06], [0.29, -HANG + 0.07], [0.24, -HANG + 0.05], [0.14, -HANG - 0.02], [0, -HANG - 0.03]], 12), 11, 1.45),
  ])),
  pool: pool(0.2),
  weight: join([
    ...kits([
      ...chain([0, 0, 0], [0, -HANG + 0.14, 0], 0.028),
      iron(turned([[0, -HANG - 0.14], [0.17, -HANG - 0.13], [0.2, -HANG - 0.04], [0.15, -HANG + 0.1], [0.06, -HANG + 0.15], [0, -HANG + 0.15]], 8), 12, 1.25),
      // The seal of the house, on the side one sees.
      iron(turned([[0.075, -0.012], [0.085, 0.012], [0, 0.012]], 9).rotateX(Math.PI / 2).translate(0, -HANG - 0.02, 0.19), 13, 1.6),
    ]),
  ]),
  seal: piece(turned([[0.055, 0], [0.045, 0.02], [0, 0.024]], 8).rotateX(Math.PI / 2).translate(0, -HANG - 0.02, 0.2), 0xffffff, 1),
  float: drop(0.85),
});

// ---------------------------------------------------------------- the Ruins: a page to sign

const BOOK = 0.42, SLOPE = 0.62, DESK: Vec3 = [0, 0.86, 0.02];
/** The three lines of the right page: left end and width, in the page's own frame. */
const LINES = [-0.24, -0.03, 0.18].map((z, i) => ({ x: 0.2 * BOOK, z: z * 1.25 * BOOK / 0.42, w: (0.66 - (i === 2 ? 0.3 : 0)) * BOOK }));
const pagePieces = (): Pieces => ({
  painted: join(kits([
    marble(put(slab(0.8, 0.14, 0.64, 2), [0, 0, 0]), 2), marble(put(slab(0.56, 0.1, 0.44, 3), [0, 0.13, 0]), 3, { tone: 0.92 }),
    walnut(turned([[0.15, 0.22], [0.09, 0.32], [0.075, 0.55], [0.12, 0.62], [0.08, 0.7], [0.14, 0.8], [0, 0.8]], 9), 4, 1.35),
    ...[-1, 1].map((s) => brass(limb([[s * 0.1, 0.5, 0], [s * 0.26, 0.56, 0.02], [s * 0.34, 0.72, 0.04]], [0.022, 0.02, 0.016], { sides: 5, rings: 8 }), 5, 1.2)),
    walnut(put(slab(1.02, 0.055, 0.74, 5, 0.014), DESK, [SLOPE, 0, 0]), 5, 1.5),
    brass(put(slab(1.0, 0.05, 0.035, 6, 0.01), [0, 0.68, 0.33], [SLOPE, 0, 0]), 6, 1.2),
    ...openBook([0, 0.92, 0.06], BOOK, [SLOPE, 0, 0], { lines: 0, tone: 1.15 }),
    ...tome([-0.36, 0.14, 0.34], 0.26, 0.2, 0.08, 0.4, 0x5a2f3a), ...tome([-0.33, 0.22, 0.33], 0.22, 0.17, 0.07, -0.2, 0x39466a),
  ])),
  // The page someone else has signed, in ink long dry.
  signed: piece(join([-0.4, -0.2, 0, 0.2, 0.4].map((z, i) => put(new THREE.BoxGeometry(BOOK * (0.62 - (i % 2) * 0.16), 0.006, 0.02), [-BOOK * 0.52, BOOK * 0.232 + 0.012 - 0.0, z * BOOK * 1.3], [0, 0, 0.12]))), 0x4e4238),
  ...Object.fromEntries(LINES.map((l, i) => [`line${i}`, piece(new THREE.BoxGeometry(l.w, 0.008, 0.032).translate(l.w / 2, 0, 0), 0xffffff, 1)])),
  // A white feather with a split vane; its nib is at the origin.
  pen: join([
    piece(limb([[0, 0, 0], [0.03, 0.2, 0], [0.1, 0.44, 0], [0.2, 0.66, 0]], [0.006, 0.014, 0.012, 0.004], { sides: 5, rings: 8 }), 0xe8dcc0, 0.2),
    piece(warp(put(blob([0.075, 0.24, 0.012], { detail: 2, lump: 0.06, seed: 3 }), [0.12, 0.45, 0], [0, 0, -0.38]), (p) => { if (p.y > 0.4 && p.y < 0.45 && p.x > 0.13) p.x -= 0.05; }), (p, _n, out) => out.set(0xf2ead8).lerp(tone(0x7a5a66), smooth((0.3 - p.y) * 7)), 0.25, 50),
    piece(turned([[0, -0.005], [0.012, 0.03], [0.009, 0.09]], 5), 0xd8a850, 0.3),
  ]),
  float: drop(0.42),
});

// ---------------------------------------------------------------- the Void: two halves of one thing

const HEART_Y = 1.02, APART = 0.3;
const half = (s: 1 | -1): Geo => {
  const g = warp(blob([0.4, 0.46, 0.36], { detail: 2, lump: 0.12, grain: 2, seed: 9 }), (p) => { p.x = s > 0 ? Math.max(p.x, 0) : Math.min(p.x, 0); });
  // The cut faces still shine; the outside is as dull as any stone here.
  return piece(g, (p, n, out) => { if (Math.abs(p.x) < 0.012) out.set(0xb89aff).multiplyScalar(0.55 + 0.5 * smooth(1 - Math.hypot(p.y, p.z) * 2.4)); else out.set(0x7468a4).lerp(tone(0x241a44), smooth(0.45 - n.y * 0.6 + Math.sin(p.y * 17 + p.z * 9) * 0.12)); }, (p) => (Math.abs(p.x) < 0.012 ? 1 : 0.12), 24);
};
const halvesPieces = (): Pieces => ({
  painted: join(kits([
    ash(turned([[0, 0], [0.6, 0], [0.62, 0.1], [0.5, 0.17], [0, 0.17]], 7, { wobble: 0.1, seed: 2 }), 2, { tone: 0.8 }),
    ...[[0.5, 0.42, 0.62], [2.3, 0.4, 0.5], [3.9, 0.42, 0.72], [5.3, 0.4, 0.44]].map(([a, r, h], i) => put(obsidian(blade(h, 0.11, 4 + i, { sides: 5 }), 4 + i, { tone: 1.25, h }), polar(a, r, 0.1), [Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3])),
  ])),
  left: half(-1),
  right: half(1),
  seam: piece(warp(turned([[0.43, -0.018], [0.475, 0], [0.43, 0.018]], 20).rotateZ(Math.PI / 2), (p) => { p.y *= 1.08; p.z *= 0.86; }), 0xffffff, 1, 60),
  float: drop(1),
});

// ---------------------------------------------------------------- rigs

const MAKE: Record<Exclude<ShrineForm, 'roots'>, () => Pieces> = { font: fontPieces, scale: scalePieces, page: pagePieces, halves: halvesPieces };
/** Parts made of the hero's blood, and parts that wake in the world's own light. The rest is painted. */
const BLOODY = /^(pool|float|line)/, WOKEN = /^(eye|seal|seam)/;

export function buildShrine(form: ShrineForm): ModelRig {
  if (form === 'roots') {
    const r = buildProp('shrine', BLOOD), painted = paintedMat();
    track(r, painted);
    const g = sculpted('shrine.blooms', () => Object.fromEntries(BUDS.map((_, i) => [`bloom${i}`, flowers(i)])));
    for (const name of Object.keys(g)) r.body.add(r.parts[name] = mesh(g[name], painted));
    poseShrine(r, form, 0, 0);
    return r;
  }
  const r = rig(1.6), painted = paintedMat(), offered = magicMat(BLOOD, 2.4), given = magicMat(BLOOD, 2), woken = magicMat(look(form).light, 2.6);
  track(r, painted, offered, given, woken);
  // Only what is still on offer goes dark when the shrine is spent.
  r.glow.push(offered);
  const g = sculpted(`shrine.${form}`, MAKE[form]);
  for (const name of Object.keys(g)) {
    const m = mesh(g[name], name === 'float' ? offered : BLOODY.test(name) ? given : WOKEN.test(name) ? woken : painted);
    r.parts[name] = m;
    r.body.add(m);
  }
  poseShrine(r, form, 0, 0);
  return r;
}

const size = (o: THREE.Object3D, k: number): void => { o.visible = k > 0.01; o.scale.setScalar(Math.max(0.01, k)); };
/** On the sloping page: `u` along the line, `h` off the paper, `v` down the page. */
const onPage = (o: THREE.Object3D, u: number, h: number, v: number): void => {
  const c = Math.cos(SLOPE), s = Math.sin(SLOPE);
  o.position.set(u, 0.92 + h * c - v * s, 0.06 + h * s + v * c);
};

/** Puts the shrine where its answer says: `k` 0 before it is paid, 1 when it has answered. `time` only sways what waits. */
export function poseShrine(r: ModelRig, form: ShrineForm, k: number, time: number): void {
  const p = r.parts, bob = Math.sin(time * 2) * 0.05, fall = span(k, 0, 0.34);
  p.float.visible = k < 0.34;
  p.float.scale.setScalar(1 - fall * 0.7);
  if (form === 'roots') {
    p.float.position.y = 1.05 + bob - fall * 0.35;
    // Each root drinks in turn, lowest first in the eye: a push outward, then its flowers.
    BUDS.forEach((_, i) => size(p[`bloom${i}`], span(k, 0.34 + i * 0.16, 0.66 + i * 0.16)));
  } else if (form === 'font') {
    p.float.position.set(0, 1.34 + bob - fall * 0.4, -0.1);
    const full = span(k, 0.28, 0.6);
    size(p.pool, full);
    p.pool.position.set(0, 0.9 + full * 0.07, -0.1);
    HEADS.forEach((_, i) => { p[`eye${i}`].visible = k > 0.5 + [0.22, 0, 0.4][i]; });
  } else if (form === 'scale') {
    // The pan takes it, hangs a moment, and goes down past the level with a little give.
    const t = span(k, 0.36, 0.86), give = k > 0.6 && k < 1 ? Math.sin((k - 0.6) * 20) * 0.06 * (1 - k) * 2.5 : 0, a = TILT * (1 - 2 * t) + Math.sin(time * 1.3) * 0.015 * (1 - t) + give;
    p.beam.position.set(0, PIVOT, 0);
    p.beam.rotation.z = a;
    p.pan.position.set(Math.cos(a) * ARM, PIVOT + 0.03 + Math.sin(a) * ARM, 0);
    p.weight.position.set(-Math.cos(a) * ARM, PIVOT + 0.03 - Math.sin(a) * ARM, 0);
    p.seal.position.copy(p.weight.position);
    p.seal.visible = k > 0.8;
    size(p.pool, span(k, 0.24, 0.42));
    p.pool.position.copy(p.pan.position).y += -HANG + 0.045;
    p.float.position.copy(p.pan.position).y += -HANG + 0.32 + bob * 0.5 - fall * 0.24;
  } else if (form === 'page') {
    const read = [span(k, 0.24, 0.48), span(k, 0.48, 0.72), span(k, 0.72, 0.92)], now = k < 0.48 ? 0 : k < 0.72 ? 1 : 2;
    onPage(p.signed, 0, 0, 0);
    p.signed.rotation.x = SLOPE;
    LINES.forEach((l, i) => { const line = p[`line${i}`]; onPage(line, l.x, 0.125, l.z); line.rotation.set(SLOPE, 0, -0.1, 'XYZ'); line.visible = read[i] > 0.01; line.scale.x = Math.max(0.01, read[i]); });
    // Down to the page, along each line, and up again to stand by itself.
    const down = span(k, 0.06, 0.24) * (1 - span(k, 0.92, 1)), l = LINES[now];
    onPage(p.pen, 0.3 * (1 - down) + (l.x + l.w * read[now]) * down, 0.42 - 0.29 * down + bob * (1 - down), -0.06 * (1 - down) + l.z * down);
    p.pen.rotation.set(0.25, 0, -0.1 - 0.2 * down + (down > 0.9 ? Math.sin(k * 90) * 0.1 : 0));
    // The blood waits at the nib and is spent as it writes.
    p.float.position.copy(p.pen.position).y -= 0.03;
    p.float.scale.setScalar(1 - fall * 0.6);
  } else {
    const near = span(k, 0.3, 0.72), gap = APART * (1 - near), sway = Math.sin(time * 1.4) * 0.03 * (1 - near);
    for (const [name, s] of [['left', -1], ['right', 1]] as const) {
      p[name].position.set(s * (gap + 0.002), HEART_Y + s * (sway + 0.05 * (1 - near)), 0);
      p[name].rotation.set(s * 0.12 * (1 - near), 0.35 * s * (1 - near), s * -0.14 * (1 - near));
    }
    size(p.seam, span(k, 0.68, 0.84));
    p.seam.position.y = HEART_Y;
    p.float.position.set(0, HEART_Y + bob, 0);
    p.float.scale.setScalar(1 - span(k, 0.4, 0.7));
    p.float.visible = k < 0.7;
  }
}
