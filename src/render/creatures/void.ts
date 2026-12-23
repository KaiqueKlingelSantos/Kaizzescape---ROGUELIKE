import * as THREE from 'three';
import { mesh, rig, track, type ModelRig } from '../models';
import { finish, hide, leaf, loft, stand, strand, tone } from './anatomy';
import { addDrift } from './drift';
import { around, level, light, thorn, white } from './ruins';
import { Hand, join, noise3, put, sculpted, surface, type Paint, type Pieces, type Vec3 } from '../sculpt';

/**
 * What lives in the Void Dimension (docs/visual-overhaul/CREATURE_REDESIGN.md §5): Inverse Shard, Light Devourer,
 * Unthreaded Weaver and Broken Hourglass. One rule joins them: their parts do not touch, and they do not keep time with
 * each other. The floor is pale here, so bodies are near-black violet with light edges. Models face +z.
 */

const LAVENDER = 0xb9a8ea, BONE = 0xe6def2, BONE_DARK = 0x8d80a8;
const DEEP = new THREE.Color(0x07060e);

/** Dark glass: facets between near-black and lavender, picked per side so every edge reads. */
export function glass(color: number, seed: number, bright = 1): (i: number, j: number) => THREE.Color {
  const dark = new THREE.Color(tone(color, 0.9)), mid = new THREE.Color(tone(color, 2.6, 0x54488a, 0.35)), pale = new THREE.Color(LAVENDER);
  return (i, j) => {
    const k = noise3(i * 3.1 + 1, j * 2.3 + 1, 2, seed);
    return dark.clone().lerp(mid, Math.min(1, k * 1.5)).lerp(pale, (j % 3 === 0 ? 0.45 : 0.06) * bright * (i === 1 ? 1 : 0.6));
  };
}
/** A blade of dark glass from its point to its broken end. */
export function blade(tip: Vec3, end: Vec3, r: number, color: number, seed: number, sides = 5, bright = 1): THREE.BufferGeometry {
  const along: Vec3 = [end[0] - tip[0], end[1] - tip[1], end[2] - tip[2]];
  const len = Math.hypot(...along);
  const hand = new Hand(seed);
  const ring = (y: number, k: number): Vec3[] => around(sides, (a, j) => [Math.cos(a) * r * k * (1 + (j % 2) * 0.18), y + hand.off(len * 0.04), Math.sin(a) * r * k * 0.8]);
  const g = finish(loft([[[0, 0, 0]], ring(len * 0.62, 1), ring(len * 0.9, 0.72), [[hand.off(r * 0.4), len, 0]]], glass(color, seed, bright)), 0xffffff, 8);
  return stand(g, tip, along, Math.abs(along[1]) > len * 0.9 ? [1, 0, 0] : [0, 1, 0]);
}
/** A piece of a shell around the origin: `a` and `b` are its corners (turn, height angle), `r` its outer radii. */
export function shard(turns: readonly [number, number], lifts: readonly [number, number], r: Vec3, thick: number, shade: (i: number, j: number) => number | THREE.Color, how: Paint | number, chew = 0.12, seed = 1): THREE.BufferGeometry {
  const N = 4;
  const at = (u: number, v: number, k: number): Vec3 => {
    const bite = chew * (noise3(u * 5 + 1, v * 5 + 1, 1, seed) - 0.5) * 2;
    const edge = u === 0 || u === 1 || v === 0 || v === 1 ? bite : 0;
    const t = turns[0] + (turns[1] - turns[0]) * u + edge, l = lifts[0] + (lifts[1] - lifts[0]) * v + edge * 0.6;
    return [Math.cos(l) * Math.sin(t) * r[0] * k, Math.sin(l) * r[1] * k, Math.cos(l) * Math.cos(t) * r[2] * k];
  };
  // Its rim runs around the patch; the loops go face, rim, back.
  const rim: Array<[number, number]> = [];
  for (let i = 0; i < N; i++) rim.push([i / N, 0]);
  rim.push([1, 0], [1, 0.5]);
  for (let i = N; i > 0; i--) rim.push([i / N, 1]);
  rim.push([0, 1], [0, 0.5]);
  const inset = (k: number, s: number): Vec3[] => rim.map(([u, v]) => at(0.5 + (u - 0.5) * s, 0.5 + (v - 0.5) * s, k));
  return finish(loft([[at(0.5, 0.5, 1.05)], inset(1.04, 0.55), inset(1, 1), inset(1 - thick, 0.94), [at(0.5, 0.5, 1 - thick)]], shade), how, 26);
}
/** Turns a spin about the group's z into a level turn at height `y` (the view turns `halo`). */
function level3(r: ModelRig, y: number): THREE.Group {
  const tilt = new THREE.Group();
  tilt.position.set(0, y, 0);
  tilt.rotation.x = -Math.PI / 2;
  const spin = new THREE.Group();
  tilt.add(spin);
  r.body.add(tilt);
  r.parts.halo = spin;
  return spin;
}

// ---------------------------------------------------------------- Inverse Shard

function shardPieces(color: number): Pieces {
  const body: THREE.BufferGeometry[] = [], lit: THREE.BufferGeometry[] = [];
  const C: Vec3 = [0, 0.98, 0];
  const from = (turn: number, lift: number, q: number): Vec3 => [C[0] + Math.sin(turn) * Math.cos(lift) * q, C[1] + Math.sin(lift) * q, C[2] + Math.cos(turn) * Math.cos(lift) * q];
  // The two great halves it had: one hangs, one stands, both points at the middle.
  body.push(blade([0.01, 1.26, -0.1], [0.07, 1.62, -0.36], 0.2, color, 3, 6), blade([0, 0.74, 0], [-0.03, 0.1, 0.02], 0.2, color, 4, 6));
  // The burst, on its way back in.
  const burst: Array<[number, number, number, number, number]> = [
    [2.0, 0.5, 0.38, 0.8, 0.12], [4.3, 0.46, 0.38, 0.84, 0.13], [0.9, 0.2, 0.4, 0.78, 0.09], [5.3, 0.24, 0.4, 0.74, 0.09],
    [1.3, -0.55, 0.36, 0.76, 0.12], [3.2, -0.5, 0.36, 0.72, 0.11], [4.9, -0.6, 0.36, 0.78, 0.12], [0.1, -0.5, 0.38, 0.7, 0.09],
  ];
  burst.forEach(([t, l, a, b, r], i) => body.push(blade(from(t, l, a), from(t, l, b), r, color, 10 + i)));
  // The dark star.
  body.push(finish(loft([[from(0, 1.57, 0.2)], ...[0.7, -0.1, -0.8].map((l) => around(7, (a) => from(a, l, 0.2))), [from(0, -1.57, 0.2)]]), (_p, n, out) => { out.copy(DEEP).multiplyScalar(1 + Math.max(0, n.y) * 3); }, 20));
  // Its light, squeezed out of it: short rays all around, longer toward the front.
  for (let i = 0; i < 13; i++) {
    const l = Math.asin(1 - (2 * (i + 0.5)) / 13), t = i * 2.4;
    lit.push(white(strand([from(t, l, 0.17), from(t, l, 0.4)], [0.06, 0.002], { sides: 4, rings: 1 })));
  }
  lit.push(white(put(loft([around(18, (a) => [Math.cos(a) * 0.29, Math.sin(a) * 0.29, 0.0] as Vec3), around(18, (a) => [Math.cos(a) * 0.235, Math.sin(a) * 0.235, 0.03] as Vec3), around(18, (a) => [Math.cos(a) * 0.235, Math.sin(a) * 0.235, -0.03] as Vec3), around(18, (a) => [Math.cos(a) * 0.29, Math.sin(a) * 0.29, 0.0] as Vec3)]), C, [-0.75, 0, 0])));
  // The ring, local to its axle: six spikes, tips inward.
  const ring: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), z = (i % 2) * 0.1 - 0.05;
    ring.push(blade([c * 0.46, s * 0.46, z * 0.4], [c * (0.84 + (i % 3) * 0.04), s * (0.84 + (i % 3) * 0.04), z], 0.085, 0x6a5e90, 30 + i, 4, 1.8));
  }
  // Two slabs of the outside, still arriving.
  const slab = (seed: number) => shard([-0.55, 0.55], [-0.5, 0.45], [0.7, 0.72, 0.7], 0.12, glass(color, seed), 0xffffff, 0.16, seed).translate(0, 0, -0.68);
  return { body: join(body), lit: join(lit), ring: join(ring), slabA: put(slab(5), [0, 0, 0], [0, 2.5, 0.2]), slabB: put(slab(8), [0, 0, 0], [0.2, -1.9, -0.3], 0.85) };
}

/**
 * Inverse Shard: an explosion running backwards. A burst of dark glass, every point aimed at a small black star whose
 * light is squeezed out around it; six spikes circle it, tips inward, so the pull reads before the windup does.
 */
export function inverseShard(color: number, accent: number): ModelRig {
  const g = sculpted(`inverseShard ${color}`, () => shardPieces(color));
  const r = rig(1.6);
  const flesh = hide();
  flesh.roughness = 0.34;
  const glow = light(accent, 2.1);
  track(r, flesh, glow);
  r.glow.push(glow);
  r.body.add(mesh(g.body, flesh), mesh(g.lit, glow));
  level3(r, 0.98).add(mesh(g.ring, flesh));
  addDrift(r, [0.42, 1.24, -0.44], g.slabA, flesh);
  addDrift(r, [-0.56, 0.72, -0.2], g.slabB, flesh);
  return r;
}

// ---------------------------------------------------------------- Light Devourer

/** How far the mouth looks up (radians): the camera looks down at 52°, so it sees into it from every side it turns to. */
const GAPE = 0.62;
const MAW: Vec3 = [0, 0.78, 0.0];

function devourerPieces(color: number): Pieces {
  const parts: THREE.BufferGeometry[] = [];
  const face = (g: THREE.BufferGeometry) => put(g, MAW, [-GAPE, 0, 0]);
  const skin = surface({ base: tone(color, 1.9, 0x3a2f5c, 0.4), mottle: tone(color, 0.7), mottleSize: 5, edge: 0.45, seed: 3 });
  const N = 14;
  const lip = (r: number, z: number, wave = 0): Vec3[] => around(N, (a, j) => { const q = r * (1 + wave * (j % 2 ? 1 : -1)); return [Math.cos(a) * q * 1.06, Math.sin(a) * q * 0.94, z]; });
  // Flesh: a sack that is only there to hold a mouth open, then the throat inside it.
  parts.push(face(finish(loft([[[0, 0, -0.62]], lip(0.36, -0.52), lip(0.56, -0.24), lip(0.61, 0.08), lip(0.585, 0.3, 0.015), lip(0.5, 0.36, 0.02), lip(0.4, 0.2), lip(0.27, -0.06), lip(0.12, -0.28), [[0, 0, -0.32]]],
    (i, j) => [0.6, 0.7, 0.8, 1, 1.35, 0.9, 0.3, 0.12, 0.06, 0.04][i] * (j % 2 ? 1 : 0.84)), skin, 34)));
  // Teeth: two rows of broken glass, long above, crooked below.
  const bone = surface({ base: BONE, mottle: BONE_DARK, mottleSize: 6, edge: 0.2, seed: 4 });
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2 + 0.12, c = Math.cos(a), s = Math.sin(a);
    const l = 0.2 + 0.1 * noise3(i * 2.7 + 1, 1, 1, 6) + (s > 0.3 ? 0.08 : 0);
    const at = (q: number, z: number): Vec3 => [c * q * 1.06, s * q * 0.94, z];
    parts.push(face(finish(strand([at(0.51, 0.31), at(0.47, 0.44), at(0.5 - l, 0.42)], [0.062, 0.05, 0.004], { sides: 4, rings: 3, flat: 0.7 }), bone, 26)));
    if (i % 2) parts.push(face(finish(strand([at(0.37, 0.15), at(0.2, 0.2)], [0.04, 0.003], { sides: 4, rings: 1 }), bone, 26)));
  }
  // Four claws under it: the pieces it walks on do not reach it.
  for (const s of [-1, 1]) for (const z of [0.36, -0.36]) {
    const f = z > 0 ? 1 : -1;
    parts.push(finish(strand([[0.36 * s, 0.24, z * 0.8], [0.5 * s, 0.16, z], [0.55 * s, 0.03, z * 1.18]], [0.1, 0.1, 0.075], { sides: 6, rings: 3, cut: true, seed: 5 }), skin, 34));
    for (const o of [-0.06, 0.06]) parts.push(thorn([0.55 * s + o, 0.06, z * 1.18], [0.58 * s + o * 1.8, 0.0, z * 1.18 + f * 0.16], 0.045, bone, 4));
  }
  // The shell: plates of a night sky, off the flesh and off each other.
  const plateShade = (i: number): number => [1.15, 1.0, 1.9, 0.4, 0.3][i];
  const night = surface({ base: tone(color, 1.5, 0x2a2050, 0.4), mottle: tone(color, 0.8), mottleSize: 6, edge: 0.5, seed: 9 });
  const R: Vec3 = [0.8, 0.78, 0.74];
  const plate = (t: [number, number], l: [number, number], seed: number, k = 1) => shard(t, l, [R[0] * k, R[1] * k, R[2] * k], 0.1, plateShade, night, 0.1, seed);
  const seat = (g: THREE.BufferGeometry) => g.translate(0, 0.8, -0.06);
  parts.push(seat(plate([2.65, 3.65], [-0.25, 0.42], 11)), seat(plate([1.62, 2.5], [-0.2, 0.5], 12)), seat(plate([3.78, 4.66], [-0.2, 0.5], 13)), seat(plate([2.2, 3.1], [0.55, 1.12], 14)));
  // Small stars caught in the shell: spines along its back.
  for (const [t, l, h] of [[2.0, 0.2, 0.2], [3.12, 0.1, 0.24], [4.25, 0.2, 0.2], [2.62, 0.85, 0.2]]) {
    const n: Vec3 = [Math.cos(l) * Math.sin(t), Math.sin(l), Math.cos(l) * Math.cos(t)];
    const p = (q: number): Vec3 => [n[0] * q * 0.84, 0.8 + n[1] * q * 0.82, -0.06 + n[2] * q * 0.78];
    parts.push(blade(p(1 + h * 1.1), p(0.9), 0.09, color, 20 + Math.round(t * 10), 4, 1.5));
  }
  const loose = [plate([-0.55 + Math.PI, 0.5 + Math.PI], [0.5, 1.15], 15, 1.04), plate([2.6, 3.7], [-0.75, -0.32], 16, 1.02)];
  // Light: three eyes over the lip, and the last one it ate, deep in the throat.
  const lit: THREE.BufferGeometry[] = [];
  for (const [a, k] of [[1.02, 0.8], [1.57, 1], [2.12, 0.8]]) lit.push(face(white(leaf([Math.cos(a) * 0.62 * 1.06 - 0.075 * k, Math.sin(a) * 0.59, 0.27], [Math.cos(a) * 0.62 * 1.06 + 0.075 * k, Math.sin(a) * 0.59 + (a === 1.57 ? 0 : a < 1.5 ? -0.04 : 0.04), 0.27], 0.1 * k, [0, 0.45, 1], 0, 0.5))));
  lit.push(face(put(white(loft([[[0, 0, -0.1]], around(6, (a) => [Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0] as Vec3), [[0, 0, 0.1]]])), [0, 0, -0.14])));
  const rim = face(white(loft([lip(0.515, 0.335), lip(0.555, 0.375), lip(0.59, 0.335), lip(0.555, 0.315), lip(0.515, 0.335)])));
  return { body: join(parts), lit: join(lit), rim, plateA: loose[0].translate(0, -0.55, 0.32), plateB: loose[1].translate(0, 0.4, 0.62) };
}

/**
 * Light Devourer: the dark inside a lantern. A round mouth as wide as its body, two rows of glass teeth around the last
 * light it ate, under a shell of broken night. The rim (`maw`) brightens steadily with every light it swallows.
 */
export function lightDevourer(color: number, accent: number): ModelRig {
  const g = sculpted(`lightDevourer ${color}`, () => devourerPieces(color));
  const r = rig(1.6);
  const flesh = hide();
  const glow = light(accent, 2.2);
  const rim = light(accent, 1.2);
  rim.userData.maw = true;
  track(r, flesh, glow, rim);
  r.glow.push(glow);
  r.body.add(mesh(g.body, flesh), mesh(g.lit, glow));
  const maw = mesh(g.rim, rim);
  r.body.add(maw);
  r.parts.maw = maw;
  addDrift(r, [0, 1.42, -0.38], g.plateA, flesh);
  addDrift(r, [0, 0.42, -0.7], g.plateB, flesh);
  return r;
}

// ---------------------------------------------------------------- Unthreaded Weaver

function weaverPieces(color: number): Pieces {
  const body: THREE.BufferGeometry[] = [], lit: THREE.BufferGeometry[] = [];
  const cloth = surface({ base: tone(color, 2.2, 0x6a56a8, 0.5), mottle: tone(color, 1.3, 0x3a2c62, 0.5), mottleSize: 5, edge: 0.35, seed: 3 });
  const bone = surface({ base: BONE, mottle: BONE_DARK, mottleSize: 7, edge: 0.15, seed: 5 });
  const N = 14;
  /** A fold of robe: an open band of cloth with a torn lower edge and a dark inside. */
  const band = (rows: ReadonlyArray<readonly [number, number, number]>, tear: number, seed: number, dz = 0): THREE.BufferGeometry => {
    const ring = ([y, a, b]: readonly [number, number, number], i: number, k = 1): Vec3[] => around(N, (t, j) => {
      const fold = 1 + (j % 2 ? 0.1 : -0.06) * (i / rows.length + 0.35);
      const low = i === rows.length - 1 ? (noise3(j * 1.9 + 1, seed, 1, seed) - 0.3) * tear : 0;
      return [Math.cos(t) * a * fold * k, y - low, dz + Math.sin(t) * b * fold * k];
    });
    const out = rows.map((q, i) => ring(q, i));
    const inside = [ring(rows[rows.length - 1], rows.length - 1, 0.88), ring(rows[0], 0, 0.8)];
    return finish(loft([[[0, rows[0][0] + 0.02, dz]], ring(rows[0], 0, 0.82), ...out, ...inside], (i, j) => (i < 2 ? 0.16 : i >= out.length + 2 ? 0.14 : (j % 2 ? 1.2 : 0.62) * (i === out.length + 1 ? 1.35 : 1))), cloth, 44);
  };
  // The skirt and the shoulders stay; what was between them is a loose piece.
  body.push(band([[0.6, 0.23, 0.2], [0.46, 0.31, 0.27], [0.26, 0.44, 0.38]], 0.22, 4));
  body.push(band([[1.43, 0.11, 0.1], [1.37, 0.27, 0.19], [1.25, 0.35, 0.24], [1.1, 0.29, 0.23]], 0.12, 5));
  const waist = band([[0.96, 0.21, 0.17], [0.86, 0.24, 0.2], [0.74, 0.28, 0.24]], 0.12, 6).translate(0, -0.84, 0);
  // The hem has come undone: threads run from it to the floor, some of them lit.
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2 + 0.2, c = Math.cos(a), s = Math.sin(a), k = noise3(i * 3.3 + 1, 1, 1, 8);
    const path: Vec3[] = [[c * 0.4, 0.3, s * 0.34], [c * 0.46, 0.15, s * 0.4], [c * (0.5 + k * 0.18), 0.012, s * (0.44 + k * 0.18)]];
    (i % 3 === 0 ? lit : body).push(i % 3 === 0 ? white(strand(path, [0.016, 0.016, 0.004], { sides: 3, rings: 3 })) : finish(strand(path, [0.03, 0.024, 0.005], { sides: 4, rings: 3 }), cloth, 40));
  }
  // The hood: open at the front, with nothing in it.
  const hood = (y: number, a: number, b: number, z: number, open: number): Vec3[] => around(12, (t) => { const front = Math.max(0, Math.sin(t)); return [Math.cos(t) * a, y + front * open, z + Math.sin(t) * b * (1 - front * 0.45)] as Vec3; });
  body.push(finish(loft([hood(1.38, 0.13, 0.12, -0.02, 0), hood(1.47, 0.19, 0.2, -0.02, 0.0), hood(1.6, 0.2, 0.22, -0.03, 0.03), hood(1.72, 0.16, 0.19, -0.05, 0.03), hood(1.8, 0.09, 0.11, -0.09, 0.0), [[0, 1.84, -0.17]]], (i, j) => (j >= 1 && j <= 5 && i > 0 && i < 4 ? 0.1 : [0.6, 1, 1.15, 1.2, 1.35, 1.5][i])), cloth, 40));
  // The mask hangs a hand in front of it: a blank needle of bone with one line cut across.
  const mask = (g: THREE.BufferGeometry) => put(g, [0, 1.55, 0.235], [-0.24, 0, 0]);
  body.push(mask(finish(loft([[[0, 0.27, -0.03]], ...([[0.15, 0.075, 0.03], [0.03, 0.105, 0.05], [-0.09, 0.075, 0.04]] as const).map(([y, w, d]): Vec3[] => [[w, y, -0.03], [w * 0.55, y, d * 0.6], [0, y, d], [-w * 0.55, y, d * 0.6], [-w, y, -0.03]]), [[0, -0.27, -0.03]]], (_, j) => [0.7, 1, 1.12, 1, 0.7][j]), bone, 24)));
  lit.push(mask(white(leaf([-0.09, 0.045, 0.046], [0.09, 0.045, 0.046], 0.055, [0, 0.2, 1], 0, 0.4))));
  // ---- the crown, local to its axle: needles standing in the air around the hood
  const crown: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), q = 0.27, h = [0.16, 0.1, 0.14, 0.08, 0.15, 0.1, 0.12][i];
    crown.push(finish(strand([[c * q, s * q, -0.16], [c * q, s * q, 0], [c * (q + 0.04), s * (q + 0.04), h]], [0.006, 0.024, 0.004], { sides: 4, rings: 2 }), bone, 30));
  }
  // ---- arms, local to the shoulder: a sleeve, then nothing, then what it works with
  const sleeve = (s: number) => finish(loft([[[0, 0.05, 0]], level(9, 0.0, 0.075, 0.075, 0), level(9, -0.2, 0.08, 0.075, 0.05), around(9, (t, j) => [Math.cos(t) * 0.13 + 0.03 * s, -0.42 - (j % 2) * 0.05, 0.12 + Math.sin(t) * 0.11] as Vec3), level(9, -0.36, 0.09, 0.08, 0.1), [[0, -0.28, 0.08]]], (i, j) => [0.9, 1.1, j % 2 ? 1.1 : 0.65, j % 2 ? 1.4 : 0.8, 0.12, 0.1][i]), cloth, 40);
  // Right: the spindle, wound with light.
  const S: Vec3 = [0.05, -0.62, 0.2];
  const spin = (g: THREE.BufferGeometry) => put(g, S, [0.35, 0, -0.28]);
  const armR = [sleeve(1), spin(finish(strand([[0, 0.3, 0], [0, 0.0, 0], [0, -0.32, 0]], [0.012, 0.03, 0.004], { sides: 5, rings: 4 }), bone, 30)), ...[0.13, -0.12].map((y) => spin(finish(loft([[[0, y + 0.03, 0]], level(8, y, 0.095), [[0, y - 0.03, 0]]]), bone, 24)))];
  const wound = spin(white(loft([level(8, 0.11, 0.05), level(8, 0.05, 0.1), level(8, -0.04, 0.1), level(8, -0.1, 0.05)])));
  // Left: the thread that was pulled, still running out of the cuff.
  const loose = [-0.09, -0.03, 0.03, 0.09].map((x, i) => white(strand([[x * 0.5, -0.36, 0.11], [x, -0.6, 0.16 + (i % 2) * 0.05], [x * 2.1, -0.8, 0.12], [x * 1.5, -1.0 - (i % 2) * 0.1, 0.22]], [0.016, 0.016, 0.014, 0.003], { sides: 3, rings: 6 })));
  return { body: join(body), lit: join(lit), waist, crown: join(crown), sleeveL: sleeve(-1), threads: join(loose), armR: join(armR), wound };
}

/**
 * Unthreaded Weaver: a Weaver whose thread was pulled. A robe with nobody in it, in three pieces, coming undone from the
 * hem; a blank bone mask hangs before the hood, a crown of needles turns over it, and one sleeve still spins.
 */
export function unthreadedWeaver(color: number, accent: number): ModelRig {
  const g = sculpted(`unthreadedWeaver ${color}`, () => weaverPieces(color));
  const r = rig(1.9);
  const flesh = hide();
  const glow = light(accent, 1.9);
  // Needles are too thin for an outline: a two-sided material gets none (models.ts outlineScale).
  const needles = hide();
  needles.side = THREE.DoubleSide;
  track(r, flesh, glow, needles);
  r.glow.push(glow);
  r.body.add(mesh(g.body, flesh), mesh(g.lit, glow));
  for (const [name, x, cloth, shine] of [['armL', -0.2, g.sleeveL, g.threads], ['armR', 0.2, g.armR, g.wound]] as const) {
    const arm = new THREE.Group();
    arm.position.set(x, 1.26, 0);
    arm.add(mesh(cloth, flesh), mesh(shine, glow));
    r.body.add(arm);
    r.parts[name] = arm;
  }
  level3(r, 1.82).add(mesh(g.crown, needles));
  addDrift(r, [0, 0.84, 0], g.waist, flesh);
  return r;
}

// ---------------------------------------------------------------- Broken Hourglass

function hourglassPieces(color: number): Pieces {
  const body: THREE.BufferGeometry[] = [], sand: THREE.BufferGeometry[] = [];
  const stone = surface({ base: tone(color, 1.35), mottle: tone(color, 0.6), mottleSize: 4, edge: 0.5, foot: 0x17131f, footHeight: 0.25, seed: 3 });
  const bronze = surface({ base: 0xa88a5a, mottle: 0x4a3a30, mottleSize: 7, edge: 0.3, seed: 6 });
  const S = 9;
  /** A round slab with a bite out of it. */
  const slab = (y: number, h: number, r: number, bites: Record<number, number>, seed: number): THREE.BufferGeometry[] => {
    const ring = (yy: number, k: number): Vec3[] => around(S, (a, j) => { const q = r * k * (bites[j] ?? 1 + (noise3(j * 2.1 + 1, seed, 1, seed) - 0.5) * 0.06); return [Math.cos(a) * q, yy, Math.sin(a) * q]; });
    return [finish(loft([[[0, y - 0.03, 0]], ring(y, 0.9), ring(y + h * 0.25, 1), ring(y + h * 0.75, 1), ring(y + h, 0.9), [[0, y + h, 0]]], (i) => [0.4, 0.6, 0.9, 1.1, 1.3, 1.05][i]), stone, 30),
      finish(loft([ring(y + h * 0.36, 1.015), ring(y + h * 0.4, 1.05), ring(y + h * 0.6, 1.05), ring(y + h * 0.64, 1.015)]), bronze, 30)];
  };
  // Three stub feet, the base, and the lower halves of its posts.
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5, c = Math.cos(a), s = Math.sin(a);
    body.push(finish(loft([level(6, 0.0, 0.13, 0.13), level(6, 0.09, 0.16, 0.16), level(6, 0.24, 0.1, 0.1)].map((l) => l.map(([x, y, z]) => [x + c * 0.52, y, z + s * 0.52] as Vec3)), (i2) => [0.7, 1.2, 0.8][i2]), stone, 30));
  }
  body.push(...slab(0.24, 0.17, 0.74, { 7: 0.72 }, 11));
  const post = (a: number, y0: number, y1: number, seed: number, up: boolean): THREE.BufferGeometry => {
    const c = Math.cos(a) * 0.6, s = Math.sin(a) * 0.6, lean = 0.05 * (seed % 2 ? 1 : -1);
    const ring = (y: number, w: number, slant = 0): Vec3[] => around(5, (t) => [c + lean * (y - y0) + Math.cos(t + a) * w, y + slant * Math.cos(t), s + Math.sin(t + a) * w]);
    const broken = 0.09;
    return finish(loft(up ? [ring(y0, 0.1), ring(y0 + 0.08, 0.075), ring(y1, 0.07, broken), [[c, y1 - 0.02, s]]] : [[[c, y0 + 0.03, s]], ring(y0, 0.07, broken), ring(y1 - 0.08, 0.075), ring(y1, 0.1)], (i) => (up ? [1, 1, 1.3, 0.5] : [0.5, 0.8, 1, 1])[i]), stone, 34);
  };
  const A = [0.95, 3.05, 5.15];
  body.push(post(A[0], 0.4, 0.92, 1, true), post(A[1], 0.4, 1.12, 2, true), post(A[2], 0.4, 0.74, 3, true));
  // Glass: panes of a bulb, some of them gone, so the sand shows from anywhere.
  const pane = (bulb: ReadonlyArray<readonly [number, number]>, j: number, seed: number): THREE.BufferGeometry => {
    const a0 = (j / 8) * Math.PI * 2 + 0.05, a1 = ((j + 1) / 8) * Math.PI * 2 - 0.05;
    const last = bulb.length - 1;
    const rows = bulb.map(([y, q], i): Vec3[] => {
      const chew = i === last ? (noise3(j * 3 + 1, seed, 1, seed) - 0.5) * 0.14 : 0;
      const p = (a: number, k: number, d = 0): Vec3 => [Math.cos(a) * q * k, y + d, Math.sin(a) * q * k];
      return [p(a0, 1, chew), p((a0 + a1) / 2, 1.03), p(a1, 1, -chew), p(a1, 0.9, -chew), p((a0 + a1) / 2, 0.93), p(a0, 0.9, chew)];
    });
    const lo = new THREE.Color(0x3e3a66), hi = new THREE.Color(0xc9c2f2);
    return finish(loft([[rows[0][1]], ...rows, [rows[last][1]]], (i, k) => lo.clone().lerp(hi, k === 0 || k === 2 ? 0.75 : k === 1 ? 0.25 + 0.12 * i : 0.08)), 0xffffff, 20);
  };
  const LOW: Array<[number, number]> = [[0.42, 0.3], [0.58, 0.45], [0.78, 0.4], [0.98, 0.17]];
  const HIGH: Array<[number, number]> = [[1.6, 0.32], [1.47, 0.44], [1.3, 0.37], [1.14, 0.16]];
  for (const j of [0, 2, 3, 4, 5, 7]) body.push(pane(LOW, j, 5));
  for (const j of [0, 3, 4, 5, 6]) body.push(put(pane(HIGH, j, 7), [0.05, 0.02, -0.02], [0.05, 0, -0.07]));
  // The sand: a heap that loses, a heap that gains, and the thread of it going the wrong way.
  sand.push(white(loft([level(9, 0.43, 0.34), level(9, 0.52, 0.33), level(9, 0.66, 0.16), [[0, 0.76, 0]]])));
  sand.push(put(white(loft([[[0, 1.64, 0]], level(9, 1.6, 0.34), level(9, 1.5, 0.36), level(9, 1.36, 0.17), [[0, 1.26, 0]]])), [0.05, 0.02, -0.02], [0.05, 0, -0.07]));
  sand.push(white(strand([[0, 0.72, 0], [0.012, 0.98, 0], [0.03, 1.32, -0.01]], [0.05, 0.022, 0.045], { sides: 5, rings: 4, cut: true })));
  // The top came off with the ends of its posts, and one post hangs alone.
  const lid = join([...slab(1.66, 0.17, 0.72, { 0: 0.8, 1: 0.34, 2: 0.16, 3: 0.4 }, 12), post(A[1], 1.36, 1.67, 5, false), post(A[2], 1.42, 1.67, 4, false)]).translate(0, -1.7, 0);
  const stump = put(post(0, -0.2, 0.2, 6, true).translate(-0.6, 0, 0), [0, 0, 0], [0.5, 0, 0.45]);
  // ---- what circles it, local to the axle: lit grains, and the numbers it lost
  const grains: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + (i % 2) * 0.15, q = 0.95 + (i % 3) * 0.05, w = 0.05 + (i % 3) * 0.012;
    grains.push(put(white(loft([[[0, 0, -w * 1.4]], around(4, (t) => [Math.cos(t) * w, Math.sin(t) * w, 0] as Vec3), [[0, 0, w * 1.4]]])), [Math.cos(a) * q, Math.sin(a) * q, (i % 4) * 0.16 - 0.24], [0.3 * i, 0.2 * i, 0]));
  }
  return { body: join(body), sand: join(sand), lid: put(lid, [0, 0, 0], [-0.2, 0.1, -0.1]), stump, grains: join(grains) };
}

/**
 * Broken Hourglass: the hour that would not end. Two bulbs of cracked glass that no longer meet, in a stone frame snapped
 * at the waist; the lid hangs where it stopped, grains circle it, and the sand between the bulbs falls up.
 */
export function brokenHourglass(color: number, accent: number): ModelRig {
  const g = sculpted(`brokenHourglass ${color}`, () => hourglassPieces(color));
  const r = rig(1.9);
  const flesh = hide();
  const glow = light(accent, 1.7);
  track(r, flesh, glow);
  r.glow.push(glow);
  r.body.add(mesh(g.body, flesh), mesh(g.sand, glow));
  level3(r, 1.1).add(mesh(g.grains, glow));
  addDrift(r, [0, 1.7, -0.06], g.lid, flesh);
  addDrift(r, [0.42, 1.16, -0.6], g.stump, flesh);
  return r;
}
