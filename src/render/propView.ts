import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PropKindId, PropMaterial } from '../data/props';
import type { Prop } from '../sim/props';
import type { World } from '../sim/world';
import { disposeTree } from './dispose';
import { piece, warp } from './interactables';
import type { ParticleSystem } from './particles';
import { blob, block, Hand, limb, noise3, plate, put, surface, turned, type Paint, type SurfacePaint, type Vec3 } from './sculpt';

/** Seconds of the wobble after a hit that did not break the object. */
const WOBBLE = 0.32;
/** Seconds for a broken object to collapse into its husk. */
const COLLAPSE = 0.16;
/** Height and width of the husk left on the floor, as shares of the standing model, and how dark it gets. */
const HUSK = { height: 0.1, width: 1.12, shade: 0.34 } as const;
/**
 * How things come apart (docs/loot-overhaul/PILOTO.md §6). `per` object, `max` alive, seconds of `life`, `bounce` kept off
 * the floor, `drag` through the air, `lift` of the throw and `hot`: how much brighter than its paint a piece is.
 */
type Debris = 'splinter' | 'slab' | 'shard' | 'scrap' | 'drop';
const DEBRIS: Readonly<Record<Debris, { per: number; max: number; life: number; gravity: number; bounce: number; drag: number; spin: number; speed: number; lift: number; hot: number }>> = {
  splinter: { per: 10, max: 40, life: 0.9, gravity: 14, bounce: 0.35, drag: 0.4, spin: 13, speed: 2.8, lift: 3, hot: 1 },
  slab: { per: 7, max: 28, life: 1.1, gravity: 20, bounce: 0.14, drag: 0.2, spin: 6, speed: 1.9, lift: 2.6, hot: 1 },
  shard: { per: 11, max: 44, life: 0.95, gravity: 9, bounce: 0.5, drag: 0.5, spin: 16, speed: 3.4, lift: 3.2, hot: 1.9 },
  scrap: { per: 10, max: 40, life: 1.4, gravity: 3.6, bounce: 0, drag: 2.6, spin: 5, speed: 2.6, lift: 3.4, hot: 1 },
  drop: { per: 9, max: 36, life: 0.7, gravity: 15, bounce: 0, drag: 0.6, spin: 0, speed: 2.4, lift: 3, hot: 1.25 },
};
const COMES_APART: Readonly<Record<PropMaterial, Debris>> = {
  silk: 'scrap', sap: 'drop', spore: 'drop', clay: 'slab', wax: 'drop', bronze: 'slab', wood: 'splinter', silver: 'shard',
  cask: 'splinter', paper: 'scrap', ink: 'shard', crystal: 'shard', thread: 'scrap', star: 'shard', knot: 'scrap',
};
const DEBRIS_FORM: Readonly<Record<Debris, () => THREE.BufferGeometry>> = {
  splinter: () => new THREE.ConeGeometry(0.035, 0.34, 4).scale(1, 1, 0.6),
  slab: () => new THREE.CylinderGeometry(0.13, 0.15, 0.055, 5),
  shard: () => new THREE.OctahedronGeometry(0.085, 0).scale(0.6, 1.7, 0.6),
  scrap: () => new THREE.PlaneGeometry(0.2, 0.1, 2, 1),
  drop: () => new THREE.IcosahedronGeometry(0.062, 0),
};
export const debrisOf = (m: PropMaterial): Debris => COMES_APART[m];

const CHIP_COLORS: Readonly<Record<PropMaterial, readonly number[]>> = {
  silk: [0xb9ad8c, 0x8f8468, 0x5a4430],
  sap: [0x2f5a34, 0x3f7a42, 0x7fd99a],
  spore: [0x7a2f3c, 0xb79c78, 0xffb35c],
  clay: [0xb87f66, 0x8f5f4c, 0xd8b06a],
  wax: [0xe6d8b4, 0xb9a47c, 0x5b5674],
  bronze: [0x6fb0a2, 0xc09a52, 0x8a6c58],
  wood: [0x8a5c38, 0x5a3a26, 0x9a94a0],
  silver: [0xc4cedb, 0xe9e2d2, 0x8fd8f0],
  cask: [0x6b3a2a, 0x8a8490, 0xd01c34],
  paper: [0xe8dcc0, 0x7a4a2e, 0xcfc0a0],
  ink: [0x9aa0b4, 0xffe6a0, 0xc09040],
  crystal: [0xd9b8ff, 0x8fe0ff, 0xc09040],
  thread: [0x8a6a4a, 0x9a78d8, 0xc05a6a],
  star: [0x3a3260, 0xffe9a8, 0x6a5e98],
  knot: [0x2a2040, 0xff5aa8, 0x7a7494],
};

// ---------------------------------------------------------------- models

function merged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return out;
}

/** Where an object faces: the camera's side when it stands unturned (it is turned at random in a room). */
const FRONT = Math.PI / 4;
/** `r` meters out from the axis toward `a` (0 is the front), at height `y`. */
const polar = (a: number, r: number, y: number): Vec3 => [Math.cos(FRONT + a) * r, y, Math.sin(FRONT + a) * r];
/** Turns a piece modelled toward +z so that it points toward `a`. */
const toward = (a: number) => Math.PI / 2 - FRONT - a;
const smooth = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const tone = (hex: number) => new THREE.Color(hex);

const BARK: SurfacePaint = { base: 0x6b4c34, mottle: 0x3a281b, mottleSize: 5, foot: 0x231a14, footHeight: 0.12, moss: 0x5f7a3a, mossCover: 0.42 };

/**
 * A traveler's pack swallowed by the forest: silk wound in slack, crossing bands, split down one side, with a brass
 * clasp and a boot still inside. One root hooks over its crown, three more hold its foot.
 */
function cocoonGeometry(): THREE.BufferGeometry {
  // The bands lie at a slant; the same slant tells the paint where a band is.
  const slant = (a: number) => 0.075 * Math.sin(a + 0.6) + 0.03 * Math.sin(a * 2 + 1);
  const lean = (y: number) => 0.1 * y * y;
  const ROWS: ReadonlyArray<readonly [number, number]> = [
    [0.12, 0.05], [0.27, 0.15], [0.28, 0.25], [0.38, 0.35], [0.35, 0.46], [0.41, 0.57], [0.345, 0.68], [0.34, 0.79], [0.225, 0.89], [0.21, 0.98], [0.02, 1.08],
  ];
  const split = (a: number, y: number) => {
    const off = Math.atan2(Math.sin(a - Math.PI / 5), Math.cos(a - Math.PI / 5)) - 0.25 * (y - 0.6);
    return { off: Math.abs(off), deep: smooth((y - 0.24) / 0.18) * smooth((1.0 - y) / 0.22) };
  };
  const body = warp(turned(ROWS, 10, { wobble: 0.06, seed: 5 }), (p) => {
    const a = Math.atan2(p.z, p.x);
    const { off, deep } = split(a, p.y);
    // One column of the side falls in; the two beside it curl over it as torn lips.
    const k = off < 0.3 ? 1 - 0.8 * deep : off < 0.8 ? 1 + 0.12 * deep : 1;
    const turn = off > 0.3 && off < 0.8 ? (Math.sin(a - Math.PI / 5) > 0 ? -0.2 : 0.2) * deep : 0;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    p.set((p.x * c - p.z * s) * k - lean(p.y), p.y + slant(a), (p.x * s + p.z * c) * k * 0.94);
  });
  const [pale, groove, damp, dark, ember] = [tone(0xcdc1a0), tone(0x54452f), tone(0x483d2e), tone(0x0b0604), tone(0x9a4a12)];
  const silk: Paint = (p, n, out) => {
    const x = p.x + lean(p.y);
    const a = Math.atan2(p.z, x);
    const y = p.y - slant(a);
    // Ridge or groove: the nearest row of the profile.
    let row = 0;
    for (let i = 1; i < ROWS.length; i++) if (Math.abs(ROWS[i][1] - y) < Math.abs(ROWS[row][1] - y)) row = i;
    out.copy(groove).lerp(pale, (row % 2 ? 0.7 : 0.1) + 0.3 * noise3(p.x * 6, p.y * 6, p.z * 6, 3));
    out.lerp(damp, 0.8 * (1 - smooth(p.y / 0.4)));
    const { off, deep } = split(a, y);
    // The inner side of the torn lips is in the dark.
    if (off < 0.85 && deep > 0.3 && (n.x * x + n.z * p.z) / Math.hypot(x, p.z) < 0.6) out.lerp(dark, 0.72);
    if (Math.hypot(x, p.z) < ROWS[row][0] * 0.6 && deep > 0.15) out.copy(dark).lerp(ember, 0.5 * smooth((0.55 - y) / 0.25));
  };
  const grip = (a: number, r: number, h: number, bend: number, seed: number) => piece(limb(
    [polar(a, 0.27, h), polar(a + bend * 0.4, 0.4, h * 0.66), polar(a + bend, 0.47, 0.07), polar(a + bend * 1.6, r, 0)],
    [0.03, 0.07, 0.075, 0.012], { sides: 4, rings: 5, knots: 0.25, seed }), surface({ ...BARK, seed }), 0, 50);
  /** A thread wound across the bands, following the swell of the body. */
  const wrap = (from: number, turn: number, y0: number, y1: number, rings: number) => piece(limb(Array.from({ length: 8 }, (_, i) => {
    const t = i / 7;
    const a = from + turn * t;
    const y = y0 + (y1 - y0) * t;
    let k = 0;
    while (k < ROWS.length - 2 && ROWS[k + 1][1] < y) k++;
    const r = Math.max(ROWS[k][0], ROWS[k + 1][0]) - 0.005;
    return [Math.cos(a) * r - lean(y), y + slant(a), Math.sin(a) * r * 0.94];
  }), [0.01, 0.032, 0.03, 0.032, 0.008], { sides: 3, rings }), (p, _n, out) => out.copy(pale).lerp(damp, 0.7 * (1 - smooth(p.y / 0.5))), 0, 80);
  return merged([
    piece(body, silk, 0, 48),
    piece(limb([polar(2.9, 0.55, -0.02), polar(3, 0.45, 0.3), polar(3.3, 0.43, 0.78), polar(3.2, 0.24, 1.16), polar(0.4, 0.02, 1.2), polar(0.5, 0.15, 1.0)], [0.14, 0.095, 0.08, 0.065, 0.045, 0.012],
      { sides: 5, rings: 8, knots: 0.22, seed: 7 }), surface({ ...BARK, mossCover: 0.6, seed: 7 }), 0, 45),
    grip(1.3, 0.66, 0.44, 0.35, 11), grip(-1.25, 0.61, 0.36, -0.3, 12), grip(-2.35, 0.64, 0.5, 0.3, 13),
    wrap(1.5, 4.2, 0.28, 0.9, 12), wrap(5.6, -4.3, 0.36, 0.72, 11),
    // What the forest kept: a brass clasp, and the toe of a boot.
    piece(put(turned([[0.07, 0], [0.085, 0.025], [0.05, 0.03], [0, 0.055]], 6), polar(0.03, 0.2, 0.62), [Math.PI / 2 - 0.35, 0, 0]), (p, _n, out) => out.set(0xf0b04a).multiplyScalar(0.6 + 0.4 * smooth((p.y - 0.55) * 8)), 0.55, 20),
    piece(put(limb([[0, 0, 0], [0, 0.02, 0.12], [0, -0.01, 0.2]], [0.06, 0.075, 0.035], { sides: 4, rings: 2 }), polar(-0.05, 0.22, 0.34), [0.55, toward(-0.05), 0]), surface({ base: 0x6a3f22, mottle: 0x3d2413 }), 0, 60),
  ]);
}

/** A bud split by its own sap: five thick petals about a glowing drop, one of them already fallen open and dripping. */
function sapBloomGeometry(): THREE.BufferGeometry {
  const [deep, skin, rib, tip, shine] = [tone(0x173824), tone(0x3b7043), tone(0x9cc274), tone(0xe6eeb0), tone(0x4fb562)];
  const petalAt = (a: number, h: number, w: number, tilt: number, belly: number, flick: number) => {
    const form = warp(plate(h, [0.07, w * 0.9, w, w * 0.6, 0.012], 0.075, { bow: 0.12, cols: 2 }), (p) => { const v = p.y / h; p.z += belly * Math.sin(Math.PI * Math.min(1, v * 1.25)) + flick * smooth((v - 0.6) / 0.4); });
    return piece(form, (p, n, out) => {
      const v = Math.min(1, p.y / h);
      out.copy(deep).lerp(skin, smooth(v * 1.7) * (0.65 + 0.35 * noise3(p.x * 9, p.y * 5, 2, 4)));
      if (Math.abs(p.x) < 0.02 && n.z > 0) out.lerp(rib, 0.6);
      // The side turned to the sap is lit by it.
      if (n.z < -0.2) out.lerp(shine, 0.7);
      out.lerp(tip, 0.9 * smooth((v - 0.7) / 0.3));
    }, (p, n) => (n.z < -0.2 ? 0.18 * (1 - p.y / h) : 0), 60).rotateX(tilt).translate(0, 0.16, 0.1).rotateY(toward(a));
  };
  const leaf = (a: number, len: number, lift: number) => piece(plate(len, [0.05, 0.13, 0.1, 0.01], 0.035, { bow: -0.05, curl: -0.14, cols: 2 }),
    (p, _n, out) => out.copy(deep).lerp(skin, 0.2 + 0.7 * smooth(p.y / len)).lerp(rib, Math.abs(p.x) < 0.02 ? 0.35 : 0), 0, 60)
    .rotateX(Math.PI / 2 - lift).translate(0, 0.05, 0.1).rotateY(toward(a));
  const [hot, sap, low] = [tone(0xb4ff9c), tone(0x2fd668), tone(0x0a6a34)];
  const drop = warp(blob([0.2, 0.27, 0.2], { detail: 1, lump: 0.12, seed: 6 }), (p) => { if (p.y > 0) { const k = 1 - 0.45 * (p.y / 0.27) ** 2; p.x *= k; p.z *= k; p.y *= 1.2; } });
  return merged([
    piece(drop, (p, _n, out) => out.copy(low).lerp(sap, smooth(p.y / 0.3 + 0.75)).lerp(hot, 0.7 * smooth(p.y / 0.3 - 0.2)), 0.7, 70).translate(0.01, 0.52, 0.01),
    piece(limb([[0, 0, 0], [0.02, 0.14, 0], [0, 0.3, 0]], [0.2, 0.12, 0.17], { sides: 6, rings: 3, ridge: 0.14, ridges: 3 }), surface({ base: 0x4a5a34, mottle: 0x2a3420, foot: 0x1c1a12, footHeight: 0.12 })),
    // The fallen petal, and the sap that follows it down.
    petalAt(0.15, 0.55, 0.19, 1.25, 0.05, -0.1),
    piece(limb([polar(0.1, 0.13, 0.42), polar(0.12, 0.3, 0.36), polar(0.16, 0.5, 0.27), polar(0.16, 0.6, 0.06)], [0.08, 0.05, 0.03, 0.05], { sides: 4, rings: 4 }), (p, _n, out) => out.copy(sap).lerp(low, 0.4 - p.y), 0.8, 70),
    petalAt(1.5, 0.72, 0.18, 0.34, 0.12, 0.12), petalAt(2.7, 0.9, 0.2, 0.2, 0.13, 0.05), petalAt(-2.25, 0.74, 0.18, 0.34, 0.12, 0.14), petalAt(-1.05, 0.6, 0.17, 0.5, 0.1, 0.12),
    leaf(0.85, 0.46, 0.2), leaf(2.1, 0.52, 0.12), leaf(-2.9, 0.44, 0.3), leaf(-0.45, 0.5, 0.18),
  ]);
}

/** A fungus about to give: a lopsided cap blistered with light, its crown already burst into a ragged burning mouth. */
function sporeswellGeometry(): THREE.BufferGeometry {
  const COLS = 11;
  const crown: Vec3 = [0.05, 0, 0.03];
  /** Lopsided: it leans and one flank hangs lower. */
  const sag = (p: THREE.Vector3) => {
    const k = 1 + 0.16 * (noise3(p.x * 3 + 4, p.y * 3, p.z * 3 + 4, 8) - 0.5) * 2;
    const y = p.y - 0.5;
    p.set(p.x * k + crown[0] * y * 2, p.y - 0.07 * (p.x - p.z), p.z * k + crown[2] * y * 2);
  };
  const cap = warp(turned([[0.12, 0.4], [0.36, 0.4], [0.45, 0.48], [0.46, 0.61], [0.39, 0.77], [0.29, 0.88], [0.23, 0.98], [0.15, 0.9], [0, 0.8]], COLS), (p) => {
    const j = Math.round((Math.atan2(p.z, p.x) / (Math.PI * 2)) * COLS);
    // Torn flaps: every other column of the lip stands up and out.
    if (p.y > 0.95) { const up = ((j + COLS) % 3) - 0.8; p.y += 0.09 * up; p.x *= 1 + 0.16 * up; p.z *= 1 + 0.16 * up; }
    sag(p);
  });
  const [flesh, bruise, rim, fire, white] = [tone(0x8c2b36), tone(0x3f1220), tone(0xd9a27c), tone(0xff6a14), tone(0xffc266)];
  const skin: Paint = (p, n, out) => {
    const r = Math.hypot(p.x - 0.03, p.z);
    if (n.y < -0.5) { out.copy(fire).lerp(bruise, smooth((r - 0.2) / 0.2)); return; }
    out.copy(flesh).lerp(bruise, 0.85 * noise3(p.x * 5, p.y * 5, p.z * 5, 3)).lerp(bruise, 0.7 * (1 - smooth((p.y - 0.4) / 0.25)));
    if (r < 0.3 && p.y > 0.7) out.lerp(rim, smooth((p.y - 0.84) / 0.08));
    if (r < 0.2 && p.y < 0.96) out.copy(fire).lerp(white, smooth((0.12 - r) / 0.1));
  };
  const heat = (p: THREE.Vector3, n: THREE.Vector3) => (Math.hypot(p.x - 0.03, p.z) < 0.2 && p.y > 0.7 && p.y < 0.96 ? 0.85 : n.y < -0.5 ? 0.6 : 0);
  /** A point on the cap: `a` around, `t` from the lip (0) to the rim (1). */
  const on = (a: number, t: number, lift = 0): Vec3 => {
    const [r, y] = t < 0.5 ? [0.27 + 0.13 * (t * 2), 0.92 - 0.16 * (t * 2)] : [0.4 + 0.06 * (t * 2 - 1), 0.76 - 0.18 * (t * 2 - 1)];
    const p = new THREE.Vector3(...polar(a, r + lift - 0.01, y + lift * 0.6 - 0.008));
    sag(p);
    return [p.x, p.y, p.z];
  };
  const crack = (a: number, seed: number) => {
    const h = new Hand(seed);
    return piece(limb([on(a, -0.1), on(a + h.off(0.16), 0.3), on(a + h.off(0.22), 0.6), on(a + h.off(0.2), 0.95)], [0.034, 0.026, 0.02, 0.004], { sides: 3, rings: 4 }), (p, _n, c) => c.copy(fire).lerp(white, 0.55 * smooth((p.y - 0.6) * 3)), 0.85);
  };
  const blister = (a: number, t: number, r: number) => {
    const [x, y, z] = on(a, t, -0.02);
    const out = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, (y - 0.5) * 1.1, z).normalize());
    return piece(turned([[r * 1.25, 0], [r * 0.95, r * 0.35], [r * 0.6, r * 0.8], [0, r]], 6), (p, _n, c) => { if (p.y < r * 0.2) c.copy(bruise); else c.copy(fire).lerp(white, 0.8 * smooth(p.y / r - 0.3)); }, (p) => (p.y < r * 0.2 ? 0 : 0.8), 80)
      .applyQuaternion(out).translate(x, y, z);
  };
  const stalk: SurfacePaint = { base: 0xb39a7c, mottle: 0x7a5f4c, mottleSize: 6, foot: 0x3a2a20, footHeight: 0.16 };
  const bud = (a: number, r: number, s: number, tilt: number) => [
    piece(limb([[0, 0, 0], [tilt * 0.05, 0.18 * s, 0]], [0.075 * s, 0.05 * s], { sides: 4, rings: 1 }), surface(stalk)).translate(...polar(a, r, 0)),
    piece(turned([[0.04 * s, 0.13 * s], [0.17 * s, 0.12 * s], [0.12 * s, 0.25 * s], [0, 0.4 * s]], 6, { wobble: 0.25, seed: 3 }), (p, n, c) => c.copy(n.y < -0.5 ? fire : flesh).lerp(bruise, n.y < -0.5 ? 0 : 0.75 - p.y * 2.2).lerp(rim, n.y < -0.5 ? 0 : smooth((p.y / s - 0.27) * 7) * 0.8), (_p, n) => (n.y < -0.5 ? 0.6 : 0), 70).rotateZ(-tilt * 0.3).translate(...polar(a, r, 0)),
  ];
  return merged([
    piece(cap, skin, heat, 42),
    piece(limb([[0.02, -0.02, 0], [0.05, 0.16, 0.02], [0, 0.44, 0]], [0.27, 0.17, 0.2], { sides: 7, rings: 3, ridge: 0.1, ridges: 3, twist: 0.12, knots: 0.1 }), surface(stalk)),
    crack(0.25, 3), crack(1.75, 4), crack(-1.35, 9), crack(3.0, 6),
    blister(0.8, 0.5, 0.085), blister(-0.55, 0.4, 0.115), blister(2.35, 0.5, 0.12), blister(-2.3, 0.55, 0.1), blister(-0.25, 0.95, 0.06),
    ...bud(-0.35, 0.45, 1, 1), ...bud(1.9, 0.44, 0.72, -1),
  ]);
}

const CRYPT_STONE: SurfacePaint = { base: 0x968b76, mottle: 0x635949, mottleSize: 5, moss: 0xb3a78c, mossCover: 0.4, foot: 0x2b2430, footHeight: 0.1, edge: 0.4 };
const TIMBER: SurfacePaint = { base: 0x7d6048, mottle: 0x452f20, mottleSize: 6, edge: 0.35, foot: 0x231a18, footHeight: 0.14 };

/**
 * A burial urn with a sleeper's face pressed into the clay: whoever filled it wished for something, and the wish
 * still shines in the lines cut around its belly. Its mouth is tied shut under cloth and sealed with wax.
 */
function votiveJarGeometry(): THREE.BufferGeometry {
  const clay = surface({ base: 0xc08c6c, mottle: 0x7c5040, mottleSize: 4, foot: 0x3a2826, footHeight: 0.16, edge: 0.3, seed: 4 });
  const wish = tone(0x9fc4ff), pale = tone(0xe9f2ff);
  const lit: Paint = (p, _n, c) => c.copy(wish).lerp(pale, 0.5 * smooth((p.y - 0.4) * 3));
  // The belly's radius at height y, so that what is cut into it lies on it.
  const R = (y: number) => 0.36 * Math.sqrt(Math.max(0, 1 - ((y - 0.52) / 0.55) ** 2));
  const cut = (pts: ReadonlyArray<readonly [number, number]>, r: number) => piece(limb(pts.map(([a, y]) => polar(a, R(y) + 0.004, y)), pts.map((_, i) => (i === 0 || i === pts.length - 1 ? r * 0.5 : r)), { sides: 3, rings: pts.length - 1 }), lit, 0.85, 70);
  const handle = (a: number) => piece(limb([polar(a, 0.33, 0.66), polar(a, 0.47, 0.76), polar(a, 0.4, 0.95), polar(a, 0.17, 0.95)], [0.055, 0.042, 0.038, 0.05], { sides: 4, rings: 5 }), clay, 0, 60);
  const cloth = warp(turned([[0.2, 0.9], [0.27, 0.93], [0.17, 0.98], [0.2, 1.03], [0.17, 1.1], [0, 1.13]], 9), (p) => { const a = Math.atan2(p.z, p.x); if (p.y < 0.95) { p.y -= 0.05 * (0.5 + 0.5 * Math.sin(a * 5)); } });
  return merged([
    piece(turned([[0.17, 0], [0.19, 0.05], [0.25, 0.14], [0.35, 0.38], [0.365, 0.56], [0.32, 0.76], [0.2, 0.9]], 11, { wobble: 0.03, seed: 4 }), clay, 0, 40),
    piece(cloth, surface({ base: 0xb9ac92, mottle: 0x6d6156, mottleSize: 7, seed: 8 }), 0, 50),
    piece(new THREE.TorusGeometry(0.18, 0.026, 3, 9).rotateX(Math.PI / 2).translate(0, 0.975, 0), 0x6a4a34),
    piece(put(turned([[0.075, 0], [0.085, 0.02], [0.045, 0.035], [0, 0.03]], 7, { wobble: 0.2, seed: 2 }), polar(0.05, 0.19, 0.985), [Math.PI / 2 - 0.2, toward(0.05), 0]), 0x9a3f4e, 0.05),
    // The face: brow, cheeks and nose raised from the clay, eyes closed.
    piece(put(warp(blob([0.15, 0.2, 0.075], { detail: 1, lump: 0.02 }), (p) => { if (p.y < 0) p.x *= 1 + p.y * 1.7; if (p.z > 0.02 && Math.abs(p.x) < 0.035 && p.y < 0.05 && p.y > -0.06) p.z += 0.018; }), polar(0, 0.32, 0.61), [-0.12, toward(0), 0]), surface({ base: 0xdcb592, mottle: 0xa9785c, mottleSize: 6, seed: 6 }), 0, 60),
    ...[-1, 1].map((s) => piece(limb([polar(0.09 * s, 0.415, 0.625), polar(0.18 * s, 0.4, 0.605), polar(0.28 * s, 0.375, 0.63)], [0.006, 0.014, 0.006], { sides: 3, rings: 3 }), 0x4a2c26)),
    piece(limb([polar(-0.09, 0.392, 0.5), polar(0, 0.4, 0.492), polar(0.09, 0.392, 0.5)], [0.005, 0.012, 0.005], { sides: 3, rings: 3 }), 0x4a2c26),
    // The wish: rays around the face and one line around the belly.
    ...[0.62, 1.0, 1.4, 5.66, 5.28, 4.88].map((a) => cut([[a, 0.76], [a + (a < 3 ? 0.06 : -0.06), 0.62], [a, 0.48]], 0.02)),
    cut(Array.from({ length: 9 }, (_, i) => [0.35 + (i / 8) * (Math.PI * 2 - 0.7), 0.4 + (i % 2) * 0.035] as const), 0.017),
    handle(1.95), handle(-1.95),
  ]);
}

/** A block of the crypt with a skull set on it, drowned in its own candles. Warm light: the only kind that heals here. */
function candleShrineGeometry(): THREE.BufferGeometry {
  const flameLow = tone(0xff7a22), flameTop = tone(0xffc058), body = tone(0xf2dfb6), under = tone(0xb48a54);
  const waxy: Paint = (p, n, c) => c.copy(under).lerp(body, smooth(0.35 + 0.5 * n.y + 0.5 * p.y + 0.35 * (noise3(p.x * 6, p.y * 6, p.z * 6, 3) - 0.5)));
  const h = new Hand(31);
  const candle = (a: number, r: number, base: number, tall: number, w: number) => {
    const [x, , z] = polar(a, r, 0);
    return [
      // The wax glows just under its flame.
      piece(turned([[w * 1.5, 0], [w * 1.05, w], [w, tall], [0, tall - w * 0.3]], 5, { wobble: 0.16, seed: Math.round(a * 9) }), waxy, (p) => 0.06 + 0.34 * smooth((p.y / tall - 0.5) * 2), 60).translate(x, base, z),
      piece(turned([[0, 0], [w * 0.62, w * 1.0], [0, w * 3.3]], 5), (p, _n, c) => c.copy(flameLow).lerp(flameTop, smooth(p.y / (w * 1.8))), 1, 80).translate(x, base + tall - w * 0.3, z),
    ];
  };
  const drip = (a: number, r: number, y: number, len: number) => piece(limb([polar(a, r - 0.09, y + 0.01), polar(a, r, y), polar(a, r + 0.015, y - len * 0.6), polar(a, r + 0.02, y - len)], [0.05, 0.05, 0.03, 0.042], { sides: 4, rings: 3 }), waxy, 0.05, 70);
  const skull = warp(blob([0.15, 0.155, 0.18], { detail: 1, lump: 0.02 }), (p) => { if (p.y < -0.02 && p.z > 0) { p.x *= 0.78; p.z *= 0.92; } });
  const socket = (x: number, y: number, r: number) => piece(blob([r, r * 1.1, 0.03], { detail: 0, lump: 0 }).translate(x, y, 0.15), 0x2a1712, 0);
  const head = [piece(skull, surface({ base: 0xe4d5ac, mottle: 0x8f7a50, mottleSize: 8, seed: 5 }), 0, 60), socket(0.062, -0.01, 0.044), socket(-0.062, -0.01, 0.044), socket(0, -0.075, 0.02),
    piece(limb([[-0.06, -0.125, 0.125], [0, -0.13, 0.15], [0.06, -0.125, 0.125]], [0.02, 0.028, 0.02], { sides: 4, rings: 3 }), 0xcbb98c)]
    .map((g) => put(g, polar(0, 0.18, 0.63), [-0.22, toward(0), 0]));
  return merged([
    piece(block(0.74, 0.16, 0.74, { chamfer: 0.04, wear: 0.02, seed: 3 }), surface(CRYPT_STONE)),
    piece(block(0.52, 0.32, 0.52, { chamfer: 0.04, wear: 0.02, taper: 0.06, seed: 4 }), surface(CRYPT_STONE)).translate(0, 0.14, 0),
    // Wax pooled over the block's edge.
    piece(turned([[0.3, 0.42], [0.36, 0.45], [0.33, 0.5], [0.18, 0.55], [0, 0.56]], 12, { wobble: 0.14, seed: 7 }), waxy, 0.06, 60),
    ...Array.from({ length: 6 }, (_, i) => drip((i / 6) * Math.PI * 2 + h.off(0.15), 0.32, 0.46, h.range(0.14, 0.36))),
    ...head,
    ...candle(Math.PI, 0.1, 0.52, 0.5, 0.075), ...candle(2.25, 0.2, 0.5, 0.33, 0.06), ...candle(-2.2, 0.21, 0.5, 0.27, 0.058), ...candle(1.2, 0.26, 0.49, 0.16, 0.05), ...candle(-1.1, 0.27, 0.49, 0.2, 0.05),
    ...candle(0.75, 0.4, 0.14, 0.13, 0.05), ...candle(-0.7, 0.41, 0.14, 0.2, 0.052), ...candle(2.9, 0.42, 0.12, 0.16, 0.05),
  ]);
}

/** A verdigris bell lashed to a crooked frame; the light in its wound is the note it is still holding. */
function crackedBellGeometry(): THREE.BufferGeometry {
  const bronze = surface({ base: 0x7d6a42, mottle: 0x43382a, mottleSize: 4, moss: 0x6fb0a2, mossCover: 0.62, edge: 0.6, seed: 3 });
  const note = tone(0x6ff0e0), hot = tone(0xf0fffb);
  const rad = (y: number) => (y < 0.34 ? 0.375 - (y - 0.24) * 0.6 : y < 0.6 ? 0.315 - (y - 0.34) * 0.24 : 0.253 - (y - 0.6) * 0.2);
  const wound = (pts: ReadonlyArray<readonly [number, number]>, r: number) => piece(limb(pts.map(([a, y]) => polar(a, rad(y) + 0.004, y)), pts.map((_, i) => (r * (pts.length - i)) / pts.length), { sides: 3, rings: pts.length }), (p, _n, c) => c.copy(note).lerp(hot, 0.6 - p.y * 0.5), 1, 70);
  const W = 0.47;
  // The frame stands across the front, along +x −z on screen.
  const across = (x: number, y: number, z: number): Vec3 => { const c = Math.SQRT1_2; return [x * c + z * c, y, -x * c + z * c]; };
  const post = (s: number) => piece(limb([across(W * 1.02 * s, 0, 0.0), across(W * 0.98 * s, 0.5, 0.02 * s), across(W * 0.84 * s, 1.14, 0)], [0.075, 0.062, 0.055], { sides: 5, rings: 3, knots: 0.14, seed: 3 + s }), surface(TIMBER), 0, 50);
  const foot = (s: number) => piece(limb([across(W * 1.0 * s, 0.05, -0.27), across(W * 1.02 * s, 0.09, 0), across(W * 1.0 * s, 0.05, 0.27)], [0.045, 0.065, 0.045], { sides: 4, rings: 2 }), surface(TIMBER), 0, 50);
  const lash = (s: number) => piece(put(new THREE.TorusGeometry(0.085, 0.026, 3, 6).scale(1, 1, 1.6), across(W * 0.85 * s, 1.07, 0), [0, Math.PI / 4, 0.25]), 0xb39a6a);
  const band = (y: number, r: number) => piece(new THREE.TorusGeometry(r, 0.022, 3, 12).rotateX(Math.PI / 2).translate(0, y, 0), 0xb08a48);
  return merged([
    piece(turned([[0.33, 0.27], [0.375, 0.23], [0.385, 0.27], [0.32, 0.35], [0.3, 0.44], [0.262, 0.6], [0.25, 0.74], [0.17, 0.88], [0, 0.925]], 12, { wobble: 0.025, seed: 9 }), bronze, 0, 36),
    piece(turned([[0, 0.5], [0.33, 0.25]], 12), 0x0f1413),
    band(0.4, 0.312), band(0.68, 0.262),
    piece(limb([[0, 0.5, 0], [0.02, 0.3, 0.02], [0.03, 0.17, 0.03]], [0.02, 0.03, 0.075], { sides: 5, rings: 3 }), 0x2f2b28),
    wound([[0.12, 0.25], [-0.04, 0.36], [0.16, 0.46], [0.0, 0.58], [0.14, 0.7], [0.08, 0.8]], 0.05), wound([[0.16, 0.46], [0.38, 0.52], [0.46, 0.62]], 0.028), wound([[-0.04, 0.36], [-0.28, 0.42]], 0.026),
    // What it sings through the split: light on the ground under the rim.
    piece(turned([[0.27, 0.012], [0, 0.02]], 10), 0x6ff0e0, 0.28),
    piece(limb([across(-W * 1.28, 1.2, 0), across(0, 1.12, 0.02), across(W * 1.24, 1.15, 0)], [0.055, 0.075, 0.05], { sides: 5, rings: 4, knots: 0.16, seed: 8 }), surface(TIMBER), 0, 50),
    piece(limb([[0, 0.9, 0], [0.02, 1.0, 0.02], [0, 1.1, 0]], [0.05, 0.035, 0.05], { sides: 5, rings: 2 }), 0xb39a6a),
    piece(new THREE.TorusGeometry(0.1, 0.028, 3, 6).rotateY(Math.PI / 4).translate(0, 1.12, 0), 0xb39a6a),
    post(1), post(-1), foot(1), foot(-1), lash(1), lash(-1),
  ]);
}

const OAK_BOARD: SurfacePaint = { base: 0x9a6640, mottle: 0x54331f, mottleSize: 7, edge: 0.4, foot: 0x2a1a16, footHeight: 0.1 };
const FORGED: SurfacePaint = { base: 0x7f7a88, mottle: 0x4a4550, mottleSize: 8, edge: 0.7 };
/** Turns a form modelled toward +z so that its face looks at the camera's side. */
const faced = (g: THREE.BufferGeometry) => g.rotateY(toward(0));

/**
 * A soldier's locker, packed for a war that never came: a coffered oak trunk in iron, the owner's crimson cloak
 * caught in the lid, a helm left on top and a short sword strapped to the side.
 */
function warTrunkGeometry(): THREE.BufferGeometry {
  const oak = surface({ ...OAK_BOARD, seed: 3 }), iron = surface({ ...FORGED, seed: 4 });
  const cloth: Paint = (p, n, c) => c.set(0xb02438).lerp(tone(0x4a0c1a), 0.75 * noise3(p.x * 9, p.y * 3, p.z * 9, 6)).lerp(tone(0xff8a7a), 0.12 * smooth(n.y));
  const lid = warp(block(0.92, 0.2, 0.58, { chamfer: 0.05, wear: 0.012, seed: 6 }), (p) => { if (p.y > 0.1) { p.z *= 0.74; p.y += 0.03; } });
  const strapAt = (x: number) => [
    piece(new THREE.BoxGeometry(0.09, 0.49, 0.62).translate(0, 0.245, 0), iron).translate(x, 0.03, 0),
    piece(warp(block(0.095, 0.255, 0.63, { chamfer: 0.012 }), (p) => { if (p.y > 0.12) p.z *= 0.74; }), iron).translate(x, 0.46, 0),
  ];
  const boards = [0.05, 0.19, 0.33].map((y, i) => piece(block(0.86, 0.132, 0.54, { chamfer: 0.014, wear: 0.01, seed: 10 + i }), oak).translate(0, y, 0));
  const helm = [
    piece(turned([[0.17, 0], [0.18, 0.05], [0.165, 0.15], [0.11, 0.24], [0.03, 0.29], [0, 0.29]], 9), iron, 0, 40),
    // The slit, the nose guard and the crest.
    piece(new THREE.BoxGeometry(0.24, 0.035, 0.05).translate(0, 0.017, 0), 0x120c10).translate(0, 0.09, 0.145),
    piece(new THREE.BoxGeometry(0.035, 0.2, 0.04).translate(0, 0.1, 0), surface({ base: 0xd09a48, mottle: 0x7a5428, edge: 0.5 })).translate(0, 0.02, 0.172),
    piece(plate(0.12, [0.02, 0.17, 0.12, 0.02], 0.045, { cols: 2 }), cloth).rotateY(Math.PI / 2).translate(0, 0.25, -0.02),
  ].map((g) => put(g, [-0.2, 0.71, 0], [0.02, 0.35, 0.05]));
  return merged([
    ...boards,
    piece(lid, oak, 0, 36).translate(0, 0.475, 0),
    ...strapAt(-0.27), ...strapAt(0.27),
    ...[-1, 1].flatMap((x) => [-1, 1].map((z) => piece(new THREE.BoxGeometry(0.1, 0.09, 0.1).translate(0, 0.045, 0), iron).translate(0.4 * x, 0, 0.24 * z))),
    // Lock and hasp, the one bright thing on it.
    piece(plate(0.2, [0.05, 0.08, 0.085, 0.07], 0.04, { cols: 1 }), surface({ base: 0xe0a94e, mottle: 0x8a5c28, mottleSize: 8, edge: 0.5 }), 0.55).translate(-0.09, 0.32, 0.3),
    piece(new THREE.BoxGeometry(0.024, 0.07, 0.02), 0x1a0f0c).translate(-0.09, 0.41, 0.325),
    // The cloak caught in the lid.
    piece(warp(plate(0.42, [0.07, 0.15, 0.13, 0.11], 0.03, { bow: 0.05, cols: 4 }), (p) => { p.z += 0.03 * Math.sin(p.x * 40) * (1 - p.y / 0.42); if (p.y < 0.05) p.y += 0.05 * Math.abs(Math.sin(p.x * 22)); }), cloth, 0.05, 60).translate(0.12, 0.07, 0.33),
    piece(warp(plate(0.3, [0.05, 0.1, 0.12, 0.13], 0.03, { bow: 0.04, cols: 2 }), (p) => { p.z += 0.025 * Math.sin(p.x * 36) * (1 - p.y / 0.3); }), cloth, 0.05, 60).rotateY(Math.PI / 2).translate(0.47, 0.19, 0.04),
    ...helm,
    // The short sword across the lid.
    ...[piece(plate(0.52, [0.035, 0.04, 0.036, 0.004], 0.022, { cols: 2 }), surface({ base: 0xd6dae6, mottle: 0x8890a4, mottleSize: 9, edge: 0.6 })), piece(new THREE.BoxGeometry(0.2, 0.035, 0.04), surface({ base: 0xc08c40, mottle: 0x6e4a24 })).translate(0, -0.012, 0), piece(turned([[0.02, -0.17], [0.024, -0.1], [0.018, -0.03]], 5), 0x5a2028), piece(turned([[0, -0.22], [0.034, -0.195], [0, -0.165]], 5), 0xc08c40)]
      .map((g) => put(g, [0.13, 0.725, 0.12], [Math.PI / 2, 2.0, 0])),
  ].map(faced));
}

/**
 * A field surgeon's stand: a silver bowl of clean water on an iron tripod, white linen over its rim and a flask of the
 * same water below. The one pale, cool light among all the red.
 */
function surgeonBasinGeometry(): THREE.BufferGeometry {
  const iron = surface({ ...FORGED, seed: 7 });
  const silver = surface({ base: 0xc9d2de, mottle: 0x7f8a9c, mottleSize: 6, edge: 0.6, seed: 2 });
  const linen: Paint = (p, n, c) => c.set(0xf0e8d8).lerp(tone(0xa79c96), 0.55 * noise3(p.x * 10, p.y * 5, p.z * 10, 9)).lerp(tone(0x8f1c2c), 0.7 * smooth((0.18 - Math.hypot(p.x * 0.9 + 0.02, p.y - 0.12)) * 9)).multiplyScalar(0.86 + 0.14 * n.y);
  const deep = tone(0x1c7f9c), clear = tone(0x8feaff), pale = tone(0xeaffff);
  const water: Paint = (p, _n, c) => { const r = Math.hypot(p.x, p.z); const ripple = 0.5 + 0.5 * Math.sin(r * 34); c.copy(deep).lerp(clear, 0.35 + 0.5 * ripple).lerp(pale, 0.65 * smooth((0.1 - r) * 12)); };
  const leg = (a: number) => [
    piece(limb([polar(a, 0.3, 0.62), polar(a, 0.16, 0.36), polar(a, 0.38, 0.05), polar(a, 0.45, 0.02)], [0.032, 0.034, 0.03, 0.045], { sides: 4, rings: 6 }), iron, 0, 60),
  ];
  const cloth = warp(plate(0.62, [0.11, 0.15, 0.14, 0.15], 0.028, { bow: 0.03, cols: 4 }), (p) => {
    p.z += 0.025 * Math.sin(p.x * 34);
    // Over the rim: the top third falls back into the bowl.
    if (p.y > 0.42) { const k = p.y - 0.42; p.z -= k * 0.9; p.y = 0.42 + 0.05 * Math.sin(k * 9) - k * 0.1; }
  });
  return merged([
    piece(turned([[0.1, 0.52], [0.24, 0.56], [0.36, 0.66], [0.41, 0.78], [0.45, 0.8], [0.45, 0.835], [0.4, 0.835], [0.36, 0.77]], 14), silver, 0, 44),
    piece(turned([[0.385, 0.785], [0.25, 0.79], [0.12, 0.795], [0, 0.8]], 14), water, 0.75, 80),
    // The ring of the stand and a band of old gold under the lip.
    piece(new THREE.TorusGeometry(0.3, 0.026, 4, 14).rotateX(Math.PI / 2).translate(0, 0.62, 0), iron),
    piece(new THREE.TorusGeometry(0.4, 0.017, 3, 14).rotateX(Math.PI / 2).translate(0, 0.752, 0), surface({ base: 0xe0b04e, mottle: 0x8a6430 })),
    ...leg(0.5), ...leg(0.5 + (Math.PI * 2) / 3), ...leg(0.5 - (Math.PI * 2) / 3),
    piece(new THREE.TorusGeometry(0.17, 0.02, 3, 10).rotateX(Math.PI / 2).translate(0, 0.36, 0), iron),
    piece(cloth, linen, 0.06, 60).translate(0, 0.42, 0.45).rotateY(toward(-0.35)),
    // Flask, scissors-case and rolled bandages at its foot.
    piece(turned([[0.06, 0], [0.13, 0.05], [0.13, 0.14], [0.045, 0.22], [0.04, 0.3], [0.055, 0.32], [0, 0.32]], 8), (p, _n, c) => c.copy(deep).lerp(clear, smooth(0.9 - p.y * 4)).lerp(tone(0xd9c7a0), p.y > 0.27 ? 1 : 0), (p) => (p.y < 0.2 ? 0.55 : 0), 60).translate(0, 0, 0),
    ...[[0.95, 0.38, 0.075], [1.3, 0.34, 0.06]].flatMap(([a, r, w]) => [piece(turned([[w, 0], [w, 0.17], [w * 0.4, 0.175], [0, 0.16]], 8), (_p, n, c) => c.set(n.y > 0.5 ? 0xb8a894 : 0xe9dfcc), 0.04, 50).rotateZ(Math.PI / 2).rotateY(a).translate(...polar(a, r, w))]),
  ]);
}

/**
 * The Bloodfont, casked: a swollen barrel on a cradle, hoops straining and every seam lit from within. Its bung has
 * already blown, and what is inside is on its way out.
 */
function bloodCaskGeometry(): THREE.BufferGeometry {
  const STAVES = 12;
  const iron = surface({ ...FORGED, seed: 9 });
  const wood = surface({ base: 0x7c4430, mottle: 0x3a1c18, mottleSize: 5, edge: 0.35, foot: 0x1e1010, footHeight: 0.14, seed: 8 });
  const low = tone(0x6a0410), blood = tone(0xd8102a), hot = tone(0xff6a4a);
  const rad = (y: number) => 0.31 + 0.115 * Math.sin(Math.PI * smooth((y - 0.02) / 0.96)) ** 0.8;
  const lit: Paint = (p, _n, c) => c.copy(low).lerp(blood, smooth(0.3 + p.y)).lerp(hot, 0.5 * smooth((p.y - 0.8) * 3));
  /** Light between two staves, widest at the belly. */
  const seam = (i: number, y0: number, y1: number, w: number) => {
    const a = ((i + 0.5) / STAVES) * Math.PI * 2 - FRONT;
    const ys = [0, 0.33, 0.66, 1].map((t) => y0 + (y1 - y0) * t);
    return piece(limb(ys.map((y) => polar(a, rad(y) + 0.002, y)), [0.006, w, w, 0.006], { sides: 3, rings: 3 }), lit, 1, 70);
  };
  const hoop = (y: number, tilt: number) => piece(new THREE.TorusGeometry(rad(y) + 0.008, 0.03, 4, 13).rotateX(Math.PI / 2).rotateZ(tilt).translate(0, y, 0), iron, 0, 60);
  const body = warp(turned([[0.3, 0.03], [rad(0.16), 0.16], [rad(0.32), 0.32], [rad(0.5), 0.5], [rad(0.68), 0.68], [rad(0.84), 0.84], [0.315, 0.97], [0.27, 0.97], [0.265, 0.91], [0, 0.91]], STAVES), (p) => {
    // Staves stand a little apart: every other one sits proud.
    const j = Math.round((Math.atan2(p.z, p.x) / (Math.PI * 2)) * STAVES + STAVES);
    const k = j % 2 ? 1.02 : 0.985;
    if (p.y > 0.95) p.y += (j % 3) * 0.018;
    p.x *= k; p.z *= k;
  });
  const boss = polar(0, 0.4, 0.5);
  return merged([
    piece(body, (p, n, c) => { wood(p, n, c); if (n.y > 0.7 && p.y > 0.85 && p.y < 0.94) c.lerp(tone(0x2a0a10), 0.5); }, 0, 30),
    hoop(0.17, 0.02), hoop(0.36, -0.03), hoop(0.68, 0.04), hoop(0.86, -0.02),
    ...[0, 1, 2, 3, 5, 7, 8, 10, 11].map((i, k) => seam(i, 0.1 + (k % 3) * 0.05, 0.9 - (k % 2) * 0.12, 0.016 + (k % 3) * 0.006)),
    // The mark that says what it holds, in iron: a drop inside a ring.
    piece(put(new THREE.TorusGeometry(0.135, 0.024, 4, 12), polar(0, 0.432, 0.52), [0, toward(0), 0]), iron, 0, 60),
    piece(put(turned([[0, -0.09], [0.065, -0.045], [0.07, 0], [0.035, 0.055], [0, 0.11]], 7).scale(1, 1, 0.45), [boss[0] * 1.06, 0.515, boss[2] * 1.06], [0, toward(0), 0]), lit, 0.8, 80),
    // The blown bung: a small crown of blood standing over the lid.
    piece(turned([[0.17, 0.915], [0.12, 0.935], [0.05, 1.0], [0.055, 1.06], [0, 1.13]], 8, { wobble: 0.2, seed: 5 }), lit, 0.6, 70),
    ...[0.4, 2.3, 4.2].map((a) => piece(limb([polar(a, 0.06, 0.95), polar(a, 0.14, 1.06), polar(a, 0.21, 1.02)], [0.035, 0.022, 0.03], { sides: 4, rings: 3 }), lit, 0.6, 70)),
    // What runs down the staves, and the pool it makes.
    piece(limb([polar(0.62, 0.2, 0.93), polar(0.62, 0.34, 0.97), polar(0.6, rad(0.7) + 0.02, 0.7), polar(0.64, rad(0.4) + 0.02, 0.36)], [0.04, 0.04, 0.03, 0.045], { sides: 4, rings: 5 }), lit, 0.4, 70),
    piece(limb([polar(-0.7, 0.2, 0.93), polar(-0.7, 0.34, 0.97), polar(-0.72, rad(0.7) + 0.02, 0.76), polar(-0.7, rad(0.6) + 0.02, 0.58)], [0.035, 0.035, 0.026, 0.038], { sides: 4, rings: 4 }), lit, 0.4, 70),
    piece(turned([[0.5, 0.012], [0.3, 0.02], [0, 0.022]], 11, { wobble: 0.22, seed: 6 }), (_p, _n, c) => c.set(0x4a0610), 0.12, 80),
    // The cradle.
    ...[-1, 1].map((s) => piece(block(0.86, 0.11, 0.13, { chamfer: 0.025, wear: 0.015, seed: 12 + s }), surface({ ...OAK_BOARD, base: 0x6a4630 })).translate(0, 0, 0.2 * s).rotateY(toward(0) + 0.12 * s)),
  ]);
}

const WALNUT: SurfacePaint = { base: 0x8a5636, mottle: 0x46291b, mottleSize: 7, edge: 0.45, foot: 0x241720, footHeight: 0.1 };
const GILT: SurfacePaint = { base: 0xd9a64c, mottle: 0x7a5226, mottleSize: 8, edge: 0.6 };
const PAGE = 0xeadfc4;

/** An open book lying flat: two swelling pages on a cloth cover, with lines of writing. Its spine runs along z. */
function openBook(w: number, d: number, cover: number): THREE.BufferGeometry[] {
  const half = (s: number) => piece(warp(new THREE.BoxGeometry(w, 0.035, d, 4, 1, 1).translate((w / 2) * s, 0.03, 0), (p) => { p.y += p.y > 0.03 ? 0.045 * Math.sin(Math.min(1, Math.abs(p.x) / w) * Math.PI * 0.85) : 0; }), surface({ base: PAGE, mottle: 0xb8a47c, mottleSize: 7 }), 0.08, 50);
  const line = (s: number, z: number, long: number) => piece(new THREE.BoxGeometry(long, 0.006, 0.013).translate((w * 0.5) * s, 0.092, z), 0x3a2c44);
  return [
    piece(new THREE.BoxGeometry(w * 2.12, 0.02, d * 1.08).translate(0, 0.008, 0), surface({ base: cover, mottle: 0x2a1a24 })),
    half(1), half(-1),
    ...[-1, 1].flatMap((s) => [-0.3, -0.1, 0.1, 0.3].map((t, i) => line(s, d * t, w * (i === 3 ? 0.36 : 0.62)))),
  ];
}

/**
 * A scholar's writing desk, left mid-sentence: a sloped walnut top on turned legs, an open book, a brass lamp still
 * burning, a scroll hanging off the edge and more volumes stacked beneath.
 */
function readingDeskGeometry(): THREE.BufferGeometry {
  const wood = surface({ ...WALNUT, seed: 4 }), gilt = surface(GILT);
  const slope = 0.3;
  const leg = (x: number, z: number, tall: number) => piece(turned([[0.05, 0], [0.034, 0.1], [0.052, tall * 0.55], [0.036, tall * 0.68], [0.055, tall]], 5), wood, 0, 45).translate(x, 0, z);
  const onTop = (g: THREE.BufferGeometry, x: number, z: number, ry = 0) => put(g, [x, 0.75 - z * Math.tan(slope), z], [slope, ry, 0]);
  const volume = (y: number, w: number, d: number, h: number, ry: number, color: number) => [
    piece(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), surface({ base: color, mottle: 0x1c1420, mottleSize: 6, edge: 0.4 })).rotateY(ry).translate(-0.12, y, 0),
    piece(new THREE.BoxGeometry(w * 0.94, h * 0.66, 0.02).translate(0, h / 2, d / 2 + 0.002), PAGE).rotateY(ry).translate(-0.12, y, 0),
  ];
  return merged([
    onTop(piece(block(1.0, 0.07, 0.64, { chamfer: 0.02, wear: 0.01, seed: 8 }), wood), 0, 0),
    onTop(piece(new THREE.BoxGeometry(0.98, 0.05, 0.035).translate(0, 0.09, 0.3), gilt), 0, 0),
    piece(new THREE.BoxGeometry(0.88, 0.14, 0.5), wood).translate(0, 0.64, 0),
    // The drawer front and its pull.
    piece(new THREE.BoxGeometry(0.42, 0.085, 0.02).translate(0, 0.635, 0.255), surface({ ...WALNUT, base: 0xa56b42 })),
    piece(blob([0.022, 0.022, 0.022], { detail: 0 }).translate(0, 0.635, 0.275), gilt),
    leg(0.38, 0.2, 0.58), leg(-0.38, 0.2, 0.58), leg(0.38, -0.2, 0.58), leg(-0.38, -0.2, 0.58),
    piece(new THREE.BoxGeometry(0.8, 0.04, 0.44), wood).translate(0, 0.15, 0),
    ...volume(0.17, 0.36, 0.28, 0.08, 0.1, 0x8a2f3c), ...volume(0.25, 0.32, 0.26, 0.07, -0.2, 0x2f5f8a), ...volume(0.32, 0.28, 0.22, 0.06, 0.28, 0x3f7a52),
    ...openBook(0.23, 0.34, 0x6a2a4c).map((g) => onTop(g.translate(0, 0.075, 0), -0.12, 0.02, 0.06)),
    // The lamp: brass foot, glass flame. The one warm point that marks the object in the dark.
    piece(turned([[0.09, 0], [0.075, 0.03], [0.022, 0.06], [0.022, 0.16], [0.07, 0.19], [0.05, 0.215], [0, 0.215]], 8), gilt).translate(0.36, 0.86, -0.17),
    piece(turned([[0, 0], [0.055, 0.05], [0.048, 0.12], [0, 0.21]], 7), (p, _n, c) => c.set(0xff9a3a).lerp(tone(0xfff0c0), smooth(p.y * 7)), 1, 70).translate(0.36, 1.07, -0.17),
    // A scroll unrolled over the front edge.
    piece(warp(plate(0.5, [0.075, 0.08, 0.078, 0.08], 0.012, { cols: 2 }), (p) => { p.z += 0.03 * Math.sin(p.y * 13); }), surface({ base: PAGE, mottle: 0xb09a70, mottleSize: 6 }), 0.06, 60).translate(0.29, 0.22, 0.36),
    piece(turned([[0, -0.09], [0.035, -0.09], [0.035, 0.09], [0, 0.09]], 6), surface({ base: 0xcdbb92, mottle: 0x8a744c })).rotateZ(Math.PI / 2).translate(0.29, 0.22, 0.37),
    ...[0.32, 0.4, 0.48].map((y, i) => piece(new THREE.BoxGeometry(0.1 - i * 0.012, 0.012, 0.012).translate(0.29, y, 0.395), 0x3a2c44)),
  ].map(faced));
}

/**
 * An inkwell the size of a font, of the same marble as the academy: gold clasps, and ink that is light. A quill taller
 * than a child stands in it, and what it last wrote still hangs in the air around the rim.
 */
function inkWellGeometry(): THREE.BufferGeometry {
  const stone = surface({ base: 0xb0b4c6, mottle: 0x6c7088, mottleSize: 5, edge: 0.5, foot: 0x34364a, footHeight: 0.1, seed: 5 });
  const gilt = surface(GILT);
  const deep = tone(0xffb648), pale = tone(0xfff4cc);
  const ink: Paint = (p, _n, c) => c.copy(deep).lerp(pale, smooth(1.1 - Math.hypot(p.x, p.z) * 3.4));
  const clasp = (a: number) => piece(limb([polar(a, 0.27, 0.72), polar(a, 0.41, 0.56), polar(a, 0.45, 0.36), polar(a, 0.33, 0.1), polar(a, 0.42, 0.03)], [0.025, 0.032, 0.034, 0.032, 0.045], { sides: 4, rings: 6 }), gilt, 0, 60);
  const spill = (a: number, low: number) => piece(limb([polar(a, 0.2, 0.75), polar(a, 0.29, 0.76), polar(a, 0.35, 0.62), polar(a, 0.445, low)], [0.045, 0.045, 0.03, 0.045], { sides: 4, rings: 5 }), (p, _n, c) => c.copy(pale).lerp(deep, smooth(1.4 - p.y * 1.6)), 0.8, 70);
  // The feather: a bent shaft and one long vane, notched where barbs have parted.
  const vane = warp(plate(0.62, [0.02, 0.1, 0.13, 0.1, 0.012], 0.016, { bow: 0.05, cols: 4 }), (p) => { if (Math.abs(p.x) > 0.05) p.y += 0.03 * Math.sin(p.y * 40) - Math.abs(p.x) * 0.5; });
  const quill = [
    piece(vane, (p, _n, c) => c.set(0xf4f0ff).lerp(tone(0x6f7fd0), smooth((p.y - 0.12) * 1.9)), 0.1, 60).translate(0, 0.24, 0),
    piece(limb([[0, -0.1, 0], [0, 0.26, 0.012], [0, 0.84, 0]], [0.012, 0.018, 0.006], { sides: 4, rings: 3 }), gilt),
  ].map((g) => put(g, polar(Math.PI * 0.9, 0.05, 0.74), [-0.12, toward(0), 0.32]));
  /** Letters of light standing round the rim. */
  const mark = (a: number, y: number, k: number) => [
    piece(new THREE.BoxGeometry(0.022, 0.13 * k, 0.014), 0xffe9b0, 1),
    piece(new THREE.BoxGeometry(0.08 * k, 0.022, 0.014).translate(0.03 * k, 0.045 * k, 0), 0xffe9b0, 1),
  ].map((g) => put(g, polar(a, 0.5, y), [0, toward(a), 0.15]));
  return merged([
    piece(block(0.78, 0.09, 0.78, { chamfer: 0.05, wear: 0.02, seed: 6 }), stone),
    piece(turned([[0.27, 0.08], [0.42, 0.18], [0.45, 0.34], [0.4, 0.52], [0.26, 0.64], [0.23, 0.69], [0.31, 0.75], [0.31, 0.79], [0.24, 0.79], [0.22, 0.73]], 12), stone, 0, 40),
    piece(new THREE.TorusGeometry(0.255, 0.026, 4, 12).rotateX(Math.PI / 2).translate(0, 0.665, 0), gilt),
    piece(turned([[0.23, 0.735], [0.12, 0.755], [0, 0.76]], 12), ink, 1, 80),
    clasp(0.75), clasp(-0.75), clasp(Math.PI - 0.6), clasp(Math.PI + 0.6),
    spill(0.12, 0.3), spill(-0.32, 0.44),
    // A drop of the same light set in the belly, as a maker's mark.
    piece(put(turned([[0, -0.09], [0.06, -0.04], [0.06, 0.01], [0, 0.11]], 6).scale(1, 1, 0.5), polar(0.42, 0.44, 0.36), [0, toward(0.42), 0]), 0xffd070, 0.7, 70),
    piece(turned([[0.52, 0.012], [0.3, 0.02], [0, 0.022]], 11, { wobble: 0.2, seed: 3 }), 0x8a6a34, 0.16, 80),
    ...quill, ...mark(0.95, 0.98, 1), ...mark(-0.95, 1.06, 0.8), ...mark(-1.7, 0.94, 0.9),
  ]);
}

/**
 * A three-sided prism too full of light to hold still: it stands crooked in a brass ring that snapped, cracked from
 * foot to crown, throwing the colors it has already split onto the floor. Rose and gold, so it is never taken for the
 * room's blue crystals.
 */
function unstablePrismGeometry(): THREE.BufferGeometry {
  const gilt = surface(GILT);
  const stone = surface({ base: 0x7c8094, mottle: 0x4a4d62, mottleSize: 5, edge: 0.5, seed: 8 });
  const SPECTRUM = [0xff2f7a, 0xff8a1f, 0xffe04a, 0x2fe6a0, 0x3f8cff];
  const rose = tone(0xb01080), violet = tone(0x4a10b0), gold = tone(0xf07a20), pale = tone(0xff9ae0);
  const glass: Paint = (p, n, c) => {
    // One face violet, one rose, one gold: the light takes a side before it breaks out.
    const a = Math.atan2(n.z, n.x);
    c.copy(violet).lerp(rose, smooth(0.5 + 0.8 * Math.cos(a - 0.5))).lerp(gold, 0.75 * smooth(0.2 + Math.cos(a - 2.2))).lerp(pale, 0.55 * smooth((p.y - 0.12) * 2.2) * smooth(0.4 + n.y));
  };
  const hang = (g: THREE.BufferGeometry) => put(g, [0, 0.2, 0], [0.1, toward(0) + 0.35, -0.15]);
  const body = turned([[0.11, 0], [0.215, 0.24], [0.225, 0.76], [0, 1.3]], 3);
  const crack = (pts: Vec3[]) => hang(piece(limb(pts, pts.map((_, i) => (i === 0 || i === pts.length - 1 ? 0.004 : 0.024)), { sides: 3, rings: pts.length }), 0xffffff, 1, 80));
  /** A point on the face that looks at the camera: `u` across it, `y` up it. */
  const on = (u: number, y: number): Vec3 => { const r = y < 0.24 ? 0.11 + (y / 0.24) * 0.105 : y < 0.76 ? 0.222 : 0.225 * (1 - (y - 0.76) / 0.54); const a = Math.PI / 3, w = r * Math.cos(Math.PI / 3); return [Math.cos(a) * w - Math.sin(a) * u * r, y, Math.sin(a) * w + Math.cos(a) * u * r]; };
  const claw = (a: number) => piece(limb([polar(a, 0.42, 0.06), polar(a, 0.43, 0.24), polar(a, 0.3, 0.4), polar(a, 0.2, 0.52)], [0.06, 0.045, 0.04, 0.014], { sides: 4, rings: 4 }), gilt, 0, 60);
  const shard = (a: number, r: number, y: number, k: number, i: number) => piece(put(turned([[0, -0.12], [0.055, 0], [0, 0.15]], 3).scale(k, k, k), polar(a, r, y), [0.5, a * 3, 0.4]), SPECTRUM[i], 0.8, 20);
  /** A band of split color lying on the floor, widening as it goes. */
  const beam = (i: number) => {
    const a = -0.56 + i * 0.28;
    return piece(warp(new THREE.BoxGeometry(0.1, 0.006, 0.34).translate(0, 0.012 + i * 0.001, 0.17), (p) => { p.x *= 0.7 + p.z * 1.8; }), SPECTRUM[i], 0.55).rotateY(toward(a)).translate(...polar(a, 0.4, 0));
  };
  return merged([
    piece(turned([[0.42, 0], [0.43, 0.06], [0.33, 0.1], [0.26, 0.16], [0, 0.16]], 9, { wobble: 0.04, seed: 4 }), stone, 0, 40),
    claw(0.55), claw(0.55 + (Math.PI * 2) / 3), claw(0.55 - (Math.PI * 2) / 3),
    // The ring that held it, snapped where the prism outgrew it.
    piece(put(new THREE.TorusGeometry(0.4, 0.03, 4, 14, Math.PI * 1.62).rotateX(Math.PI / 2), [0, 0.74, 0], [0.16, -0.75, 0.12]), gilt, 0, 60),
    hang(piece(body, glass, 0.55, 10)),
    crack([on(-0.5, 0.2), on(0.25, 0.4), on(-0.3, 0.62), on(0.3, 0.84), on(0, 1.02)]), crack([on(0.25, 0.4), on(0.75, 0.52), on(0.6, 0.68)]), crack([on(-0.3, 0.62), on(-0.75, 0.72)]),
    shard(0.75, 0.44, 1.16, 1, 0), shard(-0.85, 0.45, 1.02, 0.85, 3), shard(2.6, 0.4, 1.3, 0.9, 1), shard(-0.55, 0.47, 0.5, 0.7, 4),
    ...[0, 1, 2, 3, 4].map(beam),
  ]);
}

const VOID_GLASS: SurfacePaint = { base: 0x443a6c, mottle: 0x1a1430, mottleSize: 5, edge: 0.8 };

/**
 * A spool as tall as a child, split from top to bottom by whatever was pulled off it last. What is still wound on it was
 * a forest, a banner, a page: bands of color, with one lit thread running off across the floor. A needle holds it shut.
 */
function threadSpoolGeometry(): THREE.BufferGeometry {
  const wood = surface({ base: 0x9a7452, mottle: 0x4a3226, mottleSize: 7, edge: 0.5, foot: 0x221a2c, footHeight: 0.08, seed: 3 });
  const bone = surface({ base: 0xe8e0f4, mottle: 0x9a8cb8, mottleSize: 6, edge: 0.4 });
  const SIDES = 10, SPLIT = 0.03;
  /** The half of a turned form on one side of the split: the other half's triangles are dropped, not just folded flat. */
  const half = (g: THREE.BufferGeometry, s: number) => {
    const p = g.getAttribute('position'), from = g.index!, keep: number[] = [];
    for (let i = 0; i < from.count; i += 3) {
      const t = [from.getX(i), from.getX(i + 1), from.getX(i + 2)];
      if (t.some((v) => p.getX(v) * s > 1e-3)) keep.push(...t);
    }
    return warp(g.setIndex(keep), (v) => { v.x = s * Math.max(0, s * v.x); });
  };
  const rim: Array<[number, number]> = [[0.4, 0], [0.45, 0.03], [0.45, 0.12], [0.36, 0.17], [0.2, 0.18]];
  const BANDS = [[0x5a48a4, 0.18], [0x3d7a55, 0.31], [0xa8384a, 0.46], [0xcfa24a, 0.6], [0x4668b4, 0.68], [0x6e50c0, 0.82], [0, 0.95]] as const;
  const sideOf = (s: number) => [
    piece(half(turned(rim, SIDES), s), wood, 0, 40),
    ...BANDS.slice(0, -1).map(([color, y], i) => {
      const top = BANDS[i + 1][1], r = 0.325 + 0.022 * Math.sin((i + 0.7) * 1.9);
      return piece(half(turned([[0.285, y], [r, (y + top) / 2], [0.285, top]], SIDES), s), (p, _n, c) => c.set(color).multiplyScalar(0.72 + 0.6 * noise3(p.x * 6, p.y * 60, p.z * 6, 5)), 0.1, 24);
    }),
    piece(half(turned([[0.2, 0.95], [0.4, 1.0], [0.43, 1.03], [0.43, 1.1], [0.36, 1.14], [0.1, 1.14], [0.08, 1.08], [0, 1.08]], SIDES), s), wood, 0, 40),
  ].map((g) => put(g, [SPLIT * s, s > 0 ? 0.04 : 0, 0], [0, 0, -0.05 * s]));
  const seam = (g: THREE.BufferGeometry) => g.rotateY(toward(0.12));
  return merged([
    ...sideOf(1).map(seam), ...sideOf(-1).map(seam),
    // What shows through the split.
    seam(piece(new THREE.BoxGeometry(0.11, 0.88, 0.6).translate(0, 0.62, 0), 0x9a6cff, 1)),
    // The needle, driven through both halves.
    ...[
      piece(limb([[-0.68, 0, 0], [-0.3, 0, 0], [0.5, 0, 0]], [0.004, 0.026, 0.034], { sides: 4, rings: 3 }), bone, 0.1, 40),
      piece(new THREE.TorusGeometry(0.06, 0.022, 3, 7).scale(1.5, 1, 1).translate(0.58, 0, 0), bone, 0.1, 40),
    ].map((g) => seam(put(g, [0, 0.7, 0.28], [0, 0.12, 0.42]))),
    // The end of the thread, off across the floor.
    piece(limb([polar(0.5, 0.33, 0.42), polar(0.42, 0.46, 0.24), polar(0.3, 0.52, 0.03), polar(0.0, 0.58, 0.02), polar(-0.3, 0.54, 0.02), polar(-0.5, 0.66, 0.02), polar(-0.4, 0.8, 0.015)], [0.018, 0.018, 0.018, 0.018, 0.018, 0.016, 0.006], { sides: 3, rings: 11 }), 0xcfa8ff, 1, 70),
  ]);
}

/**
 * A star that took root. It hovers over an open pod of dark glass, drinking from nothing, and lights the pod from
 * within: the one warm thing that grew here by itself.
 */
function starSeedGeometry(): THREE.BufferGeometry {
  const glass = surface({ ...VOID_GLASS, seed: 6 });
  const deep = tone(0xff9020), pale = tone(0xffefc0), up = new THREE.Vector3(0, 1, 0);
  const STAR = 0.94;
  const star: Paint = (p, _n, c) => { c.copy(pale).lerp(deep, smooth((Math.hypot(p.x, p.y - STAR, p.z) - 0.1) * 3)); };
  const ray = (dir: Vec3, long: number, wide: number) => piece(turned([[wide, 0], [wide * 0.42, long * 0.45], [0, long]], 4).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(...dir).normalize())).translate(0, STAR, 0), star, 0.9, 20);
  const petal = (i: number) => {
    const a = (i / 6) * Math.PI * 2 + 0.3, big = i % 2 ? 0.86 : 1.06;
    return piece(limb([polar(a, 0.13, 0.12), polar(a, 0.36, 0.2), polar(a, 0.47 * big, 0.42 * big), polar(a, 0.36 * big, 0.68 * big)], [0.07, 0.15, 0.1, 0.004], { sides: 5, rings: 5, flat: 0.5 }), (p, n, c) => {
      glass(p, n, c);
      // Lit on the side that faces the star.
      c.lerp(deep, 0.6 * smooth(-(p.x * n.x + p.z * n.z) / (Math.hypot(p.x, p.z) || 1) + 0.2) * smooth(p.y * 1.6));
    }, 0.14, 24);
  };
  const root = (a: number, r: number) => piece(limb([polar(a, 0.1, 0.13), polar(a + 0.12, r * 0.5, 0.07), polar(a - 0.12, r, 0.01)], [0.05, 0.045, 0.004], { sides: 4, rings: 4 }), glass, 0, 40);
  return merged([
    ...([[0, 1, 0], [0, -1, 0]] as Vec3[]).map((d) => ray(d, 0.44, 0.09)),
    ...([[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]] as Vec3[]).map((d) => ray(d, 0.34, 0.09)),
    ...([[1, 1, 1], [1, 1, -1], [-1, 1, 1], [-1, 1, -1], [1, -1, 1], [1, -1, -1], [-1, -1, 1], [-1, -1, -1]] as Vec3[]).map((d) => ray(d, 0.2, 0.07)),
    ...[0, 1, 2, 3, 4, 5].map(petal),
    piece(turned([[0.2, 0], [0.22, 0.07], [0.15, 0.15], [0, 0.17]], 8, { wobble: 0.08, seed: 3 }), glass, 0, 30),
    piece(turned([[0.13, 0.165], [0, 0.2]], 8), star, 0.9, 60),
    ...[0.2, 1.1, 2.0, 3.0, 3.9, 5.3].map((a, i) => root(a, 0.56 + (i % 2) * 0.16)),
    // Veins of light along the ground between the roots.
    ...[0.65, 1.55, -0.45].map((a) => piece(limb([polar(a, 0.2, 0.05), polar(a + 0.1, 0.38, 0.015), polar(a - 0.08, 0.62, 0.012)], [0.02, 0.016, 0.004], { sides: 3, rings: 3 }), 0xffb048, 1, 70)),
    // Sparks it has already shed.
    ...([[0.7, 0.42, 1.24, 0.05], [-1.0, 0.38, 1.08, 0.04], [2.4, 0.4, 1.3, 0.045]] as const).map(([a, r, y, k]) => piece(turned([[0, -k * 1.6], [k, 0], [0, k * 1.6]], 4), 0xffc860, 1, 20).translate(...polar(a, r, y))),
  ]);
}

/**
 * A knot tied around nothing. Black cord as thick as a wrist turns round a heart that is almost through; the floor has
 * started to go in, and its tiles lean toward it.
 */
function collapsingKnotGeometry(): THREE.BufferGeometry {
  const cord = surface({ base: 0x4c3e78, mottle: 0x1c1530, mottleSize: 6, edge: 0.6, seed: 4 });
  const hot = tone(0xff2f86), white = tone(0xffa8cc);
  const C = 0.64;
  // A (2, 3) torus knot, tipped toward the camera.
  const at = (t: number): Vec3 => { const q = 0.27 + 0.125 * Math.cos(3 * t); return [Math.cos(2 * t) * q, 0.15 * Math.sin(3 * t), Math.sin(2 * t) * q]; };
  const knot = limb(Array.from({ length: 25 }, (_, i) => at((i / 24) * Math.PI * 2)), [0.08, 0.08], { sides: 5, rings: 40 });
  const tilt = (g: THREE.BufferGeometry) => put(g, [0, C, 0], [0.5, toward(0), 0], [1.12, 1.25, 1.12]);
  const slab = (i: number) => {
    const a = (i / 7) * Math.PI * 2 + 0.2, w = 0.21 + (i % 2) * 0.07;
    return piece(put(new THREE.BoxGeometry(w, 0.06, w * 0.8), polar(a, 0.52 + (i % 3) * 0.06, 0.03 + (i % 3) * 0.05), [-0.5 - (i % 3) * 0.16, toward(a), 0.1 * (i % 2 ? 1 : -1)]), surface({ base: 0x8f8bb4, mottle: 0x5a5480, mottleSize: 5, edge: 0.4, seed: 30 + i }), 0, 30);
  };
  /** A cord drawn in from the floor. */
  const taut = (a: number, r: number, lit: boolean) => piece(limb([polar(a, r, 0.012), polar(a + 0.12, r * 0.62, 0.16), polar(a + 0.3, 0.26, C - 0.12)], lit ? [0.008, 0.016, 0.016] : [0.012, 0.035, 0.045], { sides: lit ? 3 : 4, rings: 4 }), lit ? 0xff5aa8 : cord, lit ? 1 : 0, 50);
  return merged([
    tilt(piece(knot, cord, 0, 50)),
    tilt(piece(blob([0.17, 0.15, 0.17], { detail: 1, lump: 0.18, seed: 3 }), (p, _n, c) => c.copy(hot).lerp(white, smooth(noise3(p.x * 8, p.y * 8, p.z * 8, 2) * 1.4 - 0.2)), 0.9, 20)),
    ...[0.2, 1.3, 2.5, 3.6, 4.9].map((a, i) => taut(a, 0.62 + (i % 2) * 0.1, false)),
    ...[0.75, -0.55, 2.0, 4.2].map((a) => taut(a, 0.66, true)),
    ...[0, 1, 2, 3, 4, 5, 6].map(slab),
    // Where the floor went: black, with a last thin rim of light round the hole.
    piece(turned([[0.4, 0.01], [0, 0.012]], 9, { wobble: 0.16, seed: 7 }), 0x0c0610, 0, 80),
    piece(turned([[0.44, 0.008], [0.41, 0.022], [0.375, 0.02]], 9, { wobble: 0.16, seed: 7 }), 0xff2f86, 0.7, 80),
  ]);
}

const MODELS: Readonly<Record<PropKindId, () => THREE.BufferGeometry>> = {
  'prop.forest.cocoon': cocoonGeometry,
  'prop.forest.sap_bloom': sapBloomGeometry,
  'prop.forest.sporeswell': sporeswellGeometry,
  'prop.catacombs.votive_jar': votiveJarGeometry,
  'prop.catacombs.candle_shrine': candleShrineGeometry,
  'prop.catacombs.cracked_bell': crackedBellGeometry,
  'prop.citadel.war_trunk': warTrunkGeometry,
  'prop.citadel.surgeon_basin': surgeonBasinGeometry,
  'prop.citadel.blood_cask': bloodCaskGeometry,
  'prop.ruins.reading_desk': readingDeskGeometry,
  'prop.ruins.ink_well': inkWellGeometry,
  'prop.ruins.unstable_prism': unstablePrismGeometry,
  'prop.void.thread_spool': threadSpoolGeometry,
  'prop.void.star_seed': starSeedGeometry,
  'prop.void.collapsing_knot': collapsingKnotGeometry,
};

/** One object on its own, for the model gallery (tools/gallery.ts). */
export function propModel(kind: PropKindId): THREE.Mesh {
  return new THREE.Mesh(MODELS[kind](), propMaterial());
}

/** Standard shading plus the per-vertex glow; the instance color dims both, the glow much faster, so a husk goes dark. */
function propMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vKzsGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKzsGlow = aGlow;\n#ifdef USE_INSTANCING_COLOR\nvKzsGlow *= min(1.0, instanceColor.r * instanceColor.r * instanceColor.r);\n#endif');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vKzsGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vKzsGlow;');
  };
  m.customProgramCacheKey = () => 'kzs-prop';
  return m;
}

// ---------------------------------------------------------------- view

interface KindMesh { mesh: THREE.InstancedMesh; props: Prop[] }
interface Chip { life: number; x: number; y: number; h: number; vx: number; vy: number; vh: number; spin: number; size: number }

/**
 * Draws the floor's destructible objects (sim/props.ts): one instanced mesh per kind present plus one for the chips of
 * a break, no shadow pass. Instances are rewritten only while one of them moves. A broken object leaves a dark husk,
 * so an explored room shows what was already taken. Reads the simulation only.
 */
export class PropView {
  readonly group = new THREE.Group();
  private readonly kinds: KindMesh[] = [];
  /** Per object index: seconds left of the hit wobble, and seconds since it broke (−1 while standing). */
  private readonly wobble: number[];
  /** How hard the last blow shook each object. */
  private readonly sway: number[];
  private readonly collapse: number[];
  /** One pool per way of coming apart found on this floor. */
  private readonly debris: Array<{ kind: Debris; mesh: THREE.InstancedMesh; next: number; chips: Chip[] }> = [];
  private moving = false;
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();

  constructor(private readonly world: World, private readonly particles: ParticleSystem) {
    const props = world.props;
    this.wobble = props.map(() => 0);
    this.sway = props.map(() => 1);
    this.collapse = props.map(() => -1);
    if (props.length === 0) return;
    const material = propMaterial();
    for (const kind of new Set(props.map((p) => p.kind))) {
      const mine = props.filter((p) => p.kind === kind);
      const mesh = new THREE.InstancedMesh(MODELS[kind](), material, mine.length);
      mesh.name = `props.${kind}`;
      mesh.receiveShadow = true;
      const entry = { mesh, props: mine };
      mine.forEach((_, i) => this.write(entry, i));
      mesh.computeBoundingSphere();
      this.kinds.push(entry);
      this.group.add(mesh);
    }
    for (const { props } of this.kinds) {
      const kind = COMES_APART[props[0].def.material];
      if (this.debris.some((d) => d.kind === kind)) continue;
      const { max } = DEBRIS[kind];
      const mesh = new THREE.InstancedMesh(DEBRIS_FORM[kind](), new THREE.MeshStandardMaterial({ roughness: kind === 'shard' ? 0.35 : 0.9, flatShading: true, side: kind === 'scrap' ? THREE.DoubleSide : THREE.FrontSide }), max);
      mesh.name = 'props.chips';
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.setColorAt(0, this.color.set(0xffffff));
      this.debris.push({ kind, mesh, next: 0, chips: Array.from({ length: max }, () => ({ life: 0, x: 0, y: 0, h: 0, vx: 0, vy: 0, vh: 0, spin: 0, size: 1 })) });
      this.group.add(mesh);
    }
  }

  /** `felt`: the share of the blow its kind lets through. What it shrugs off barely moves it; what it fears shakes it. */
  onHit(index: number, felt = 1): void {
    this.wobble[index] = WOBBLE;
    this.sway[index] = felt < 0.9 ? 0.3 : felt > 1.1 ? 1.7 : 1;
    this.moving = true;
    const p = this.world.props[index];
    this.particles.burst(p.x, p.y, 0.6, p.def.accent, { count: felt < 0.9 ? 2 : felt > 1.1 ? 11 : 5, speed: felt > 1.1 ? 3 : felt < 0.9 ? 1 : 2, life: 0.3, size: 0.13, drag: 3 }, felt < 0.9 ? 0.4 : 1.2);
  }

  onFuse(index: number): void {
    this.moving = true;
    const { x, y, def } = this.world.props[index];
    // A knot pulls: motes run in from the edge of its reach and arrive as it lets go.
    if (def.material !== 'knot') return;
    const { radius, fuse } = def.blast!;
    for (const [share, late] of [[1, 1], [0.7, 0.72], [0.45, 0.48]]) this.particles.ring(x, y, 0.35, radius * share, def.accent, 14, { out: -(radius * share) / (fuse * late), up: 0.25, life: fuse * late, size: 0.16, endSize: 0.05, drag: 0, tangent: 0.6 }, 1.5);
  }

  onBreak(index: number): void {
    const p = this.world.props[index];
    this.collapse[index] = 0;
    this.moving = true;
    this.particles.burst(p.x, p.y, 0.6, p.def.accent, { count: p.def.material === 'sap' ? 26 : 16, speed: 3, life: 0.55, size: 0.17, up: 1.6, gravity: 5, drag: 2.2 }, p.def.material === 'silk' ? 1 : 1.8);
    const pool = this.debris.find((d) => d.kind === COMES_APART[p.def.material])!, D = DEBRIS[pool.kind];
    const colors = CHIP_COLORS[p.def.material];
    for (let i = 0; i < D.per; i++) {
      const slot = pool.next++ % D.max;
      const c = pool.chips[slot];
      const a = (i / D.per) * Math.PI * 2 + Math.random();
      const s = D.speed * (0.5 + Math.random() * 0.7);
      c.life = D.life * (0.75 + Math.random() * 0.25);
      c.x = p.x; c.y = p.y; c.h = 0.3 + Math.random() * 0.5;
      c.vx = Math.cos(a) * s; c.vy = Math.sin(a) * s; c.vh = D.lift * (0.6 + Math.random() * 0.6);
      c.spin = Math.random() * 6; c.size = 0.7 + Math.random() * 0.8;
      pool.mesh.setColorAt(slot, this.color.set(colors[i % colors.length]).multiplyScalar(D.hot));
    }
    pool.mesh.count = D.max;
    pool.mesh.instanceColor!.needsUpdate = true;
  }

  update(dt: number): void {
    if (!this.moving) return;
    this.moving = this.updateChips(dt);
    const props = this.world.props;
    for (let i = 0; i < props.length; i++) {
      if (this.wobble[i] > 0) this.wobble[i] = Math.max(0, this.wobble[i] - dt);
      const c = this.collapse[i];
      if (c >= 0 && c < COLLAPSE) this.collapse[i] = Math.min(COLLAPSE, c + dt);
      if (this.wobble[i] > 0 || props[i].fuse >= 0 || (c >= 0 && this.collapse[i] < COLLAPSE)) this.moving = true;
    }
    for (const k of this.kinds) {
      for (let i = 0; i < k.props.length; i++) this.write(k, i);
      k.mesh.instanceMatrix.needsUpdate = true;
      k.mesh.instanceColor!.needsUpdate = true;
    }
  }

  private write(k: KindMesh, i: number): void {
    const p = k.props[i];
    const d = this.dummy;
    const w = (this.wobble[p.index] / WOBBLE) * this.sway[p.index];
    const sway = w > 0 ? Math.sin(w * 16) * 0.2 * w : 0;
    let height = 1;
    let width = 1;
    let shade = 1 + 0.9 * w * w;
    let swing = 0;
    let turn = 0;
    if (p.fuse >= 0 && p.def.material === 'bronze') {
      // Metal does not swell: it rocks harder and harder, brightening, until it rings.
      const f = 1 - p.fuse / p.def.blast!.fuse;
      swing = Math.sin(f * 14) * 0.24 * f;
      shade = 1 + 0.9 * f;
    } else if (p.fuse >= 0 && p.def.material === 'knot') {
      // It draws itself tight: smaller, brighter and turning, until it lets go.
      const f = 1 - p.fuse / p.def.blast!.fuse;
      width = 1 - 0.3 * f * f;
      height = 1 - 0.18 * f * f;
      turn = f * f * 2.4;
      shade = 1 + 1.6 * f;
    } else if (p.fuse >= 0) {
      // Swelling, not blinking: it grows and brightens steadily until it gives.
      const f = 1 - p.fuse / p.def.blast!.fuse;
      width = 1 + 0.32 * f * f;
      height = 1 + 0.22 * f * f;
      shade = 1 + 1.3 * f;
    } else if (p.broken) {
      const f = Math.min(1, Math.max(0, this.collapse[p.index]) / COLLAPSE);
      height = 1 + (HUSK.height - 1) * f;
      width = 1 + (HUSK.width - 1) * f;
      shade = 1 + (HUSK.shade - 1) * f;
    }
    d.position.set(p.x, 0, p.y);
    d.rotation.set(sway + swing, p.angle + turn, sway * 0.6);
    d.scale.set(width, height, width);
    d.updateMatrix();
    k.mesh.setMatrixAt(i, d.matrix);
    k.mesh.setColorAt(i, this.color.setScalar(shade));
  }

  /** Returns true while a chip is in the air. */
  private updateChips(dt: number): boolean {
    const d = this.dummy;
    let any = false;
    for (const pool of this.debris) {
      if (pool.mesh.count === 0) continue;
      const D = DEBRIS[pool.kind], slow = Math.exp(-D.drag * dt);
      let alive = false;
      for (let i = 0; i < D.max; i++) {
        const c = pool.chips[i];
        if (c.life > 0) {
          c.life -= dt;
          c.vh -= D.gravity * dt;
          c.vx *= slow; c.vy *= slow; c.vh *= slow;
          c.x += c.vx * dt;
          c.y += c.vy * dt;
          c.h += c.vh * dt;
          if (c.h <= 0.05) { c.h = 0.05; c.vh = Math.abs(c.vh) > 1 ? -c.vh * D.bounce : 0; c.vx *= 0.75; c.vy *= 0.75; }
          // It turns while it flies and lies still once it is down.
          if (c.h > 0.06) c.spin += dt * D.spin;
          alive = true;
        }
        d.position.set(c.x, c.h, c.y);
        d.rotation.set(c.spin, c.spin * 0.7 + i, c.spin * 0.5);
        d.scale.setScalar(c.life > 0 ? c.size * Math.min(1, c.life * 4) : 0);
        d.updateMatrix();
        pool.mesh.setMatrixAt(i, d.matrix);
      }
      pool.mesh.instanceMatrix.needsUpdate = true;
      if (alive) any = true;
      else pool.mesh.count = 0;
    }
    return any;
  }

  dispose(): void {
    disposeTree(this.group);
  }
}
