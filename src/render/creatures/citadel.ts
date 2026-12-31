import * as THREE from 'three';
import { glowMat, mesh, rig, track, type ModelRig } from '../models';
import { fade, finish, hide, hinge, leaf, loft, stand, strand, tone } from './anatomy';
import { block, join, noise3, put, sculpted, surface, type Paint, type Pieces, type Vec3 } from '../sculpt';

/**
 * The Citadel's sculpted garrison (docs/visual-overhaul/CREATURE_REDESIGN.md §3): Bolt Shieldbearer, Bloodletter
 * Gargoyle, Standard-Bearer, Gear Executioner and Blood Hound. One rule joins them: nobody is left inside the armor.
 * Blood moves it, and it shows in one lit seam per body. The floor is ash-grey, so each is a dark mass with worn, pale
 * edges, and a shield, wings, a banner, a gear or a cape carries its silhouette. Models face +z.
 */

const OAK = 0x6a4a34, OAK_DARK = 0x2e1f1a;
const GRANITE = 0x9a9296, GRANITE_DARK = 0x534c54;
const CRIMSON = 0xa8283a, CRIMSON_DARK = 0x3e0e18;
const GOLD = 0xb98f4a, GOLD_DARK = 0x4f3820;
const VOID = 0x0d090d;

// ---------------------------------------------------------------- local forms (creatures/anatomy.ts does the rest)

/** A ring of a skin: center, tilt of its axis (0 = up, π/2 = forward), half-width and half-depth. */
type Ring = readonly [x: number, y: number, z: number, tilt: number, a: number, b: number];

/** The point of a ring at angle `a`: π/2 is its front (or its chin, once the axis points forward), −π/2 its back. */
function on(r: Ring, a: number, k = 1): [number, number, number] {
  const v = Math.sin(a) * r[5] * k;
  return [r[0] + Math.cos(a) * r[4] * k, r[1] - v * Math.sin(r[3]), r[2] + v * Math.cos(r[3])];
}

const around = (n: number, f: (a: number, j: number) => Vec3): Vec3[] => Array.from({ length: n }, (_, j) => f((j / n) * Math.PI * 2, j));

/** Rings joined into a skin, `shades[i]` bright or dark: steps in width with a bright ring read as a worn lip of plate. */
const shell = (rings: readonly Ring[], sides: number, shades: readonly number[], how: Paint | number, crease = 34, turn = 0): THREE.BufferGeometry =>
  finish(loft(rings.map((r) => around(sides, (a) => on(r, a + turn))), (i) => shades[i] ?? 1), how, crease);

/** Beaten iron: dark below, paler where light and hands reach, dried blood in the low places. */
function iron(seed = 1, light = 0x68616e, dark = 0x2a2730): Paint {
  const hi = new THREE.Color(light), lo = new THREE.Color(dark), rust = new THREE.Color(0x54242a);
  return (p, n, out) => {
    const grain = noise3(p.x * 6 + 9, p.y * 5 + 9, p.z * 6 + 9, seed);
    out.copy(lo).lerp(hi, Math.min(1, Math.max(0, 0.3 + n.y * 0.38 + (grain - 0.5) * 0.7)));
    out.lerp(rust, 0.5 * Math.max(0, noise3(p.x * 3 + 5, p.y * 2 + 5, p.z * 3 + 5, seed + 4) - 0.45) * 2);
  };
}
const gold = (seed = 1): Paint => surface({ base: GOLD, mottle: GOLD_DARK, mottleSize: 9, seed });
const granite = (seed = 1): Paint => surface({ base: GRANITE, mottle: GRANITE_DARK, mottleSize: 4, edge: 0.35, seed });

/** A flat piece of `outline` (seen from +z, star-shaped around its middle), closed, with a worn bevel around its face. 6 triangles a point. */
function slab(outline: ReadonlyArray<readonly [number, number]>, back: number, front: number, bevel: number, how: Paint | number, rim = 1.55): THREE.BufferGeometry {
  const n = outline.length;
  const mx = outline.reduce((s, p) => s + p[0], 0) / n, my = outline.reduce((s, p) => s + p[1], 0) / n;
  const at = (z: number, inset = 0): Vec3[] => outline.map(([x, y]) => {
    const d = Math.hypot(x - mx, y - my) || 1, k = 1 - Math.min(0.8, inset / d);
    return [mx + (x - mx) * k, my + (y - my) * k, z];
  });
  return finish(loft([at(back), at(front - bevel), at(front, bevel), [[mx, my, front + bevel * 0.2]]], (i) => [0.7, rim, rim * 0.9, 0.95][i]), how, 24);
}
const quad = (x: number, y0: number, y1: number, w: number, top = w): ReadonlyArray<readonly [number, number]> => [[x - w / 2, y0], [x + w / 2, y0], [x + top / 2, y1], [x - top / 2, y1]];

/** A rivet: a four-sided stud on a face looking along `out`. */
function stud(at: Vec3, out: Vec3, r: number, how: Paint | number): THREE.BufferGeometry {
  return stand(finish(loft([around(4, (a) => [Math.cos(a) * r, -r * 0.3, Math.sin(a) * r]), [[0, r * 0.8, 0]]], (i) => [0.7, 1.5][i]), how, 30), at, out, Math.abs(out[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0]);
}

/**
 * Heavy cloth: `at(u, v)` runs across and down, the back lies `thick` behind it, and the last row is a sharp edge.
 * Every second column is a fold, shaded dark.
 */
function cloth(cols: number, rows: number, at: (u: number, v: number, j: number) => Vec3, thick: Vec3, how: Paint | number, crease = 40): THREE.BufferGeometry {
  const loops: Vec3[][] = [];
  for (let i = 0; i <= rows; i++) {
    const v = i / rows, k = i === rows ? 0.05 : 1;
    const row: Vec3[] = Array.from({ length: cols + 1 }, (_, j) => at(j / cols, v, j));
    for (let j = cols - 1; j > 0; j--) { const p = at(j / cols, v, j); row.push([p[0] - thick[0] * k, p[1] - thick[1] * k, p[2] - thick[2] * k]); }
    loops.push(row);
  }
  return finish(loft(loops, (_, j) => (j > cols ? 0.5 : j % 2 ? 0.6 : 1.15)), how, crease);
}

const bar = (a: Vec3, b: Vec3, r: number, how: Paint | number, sides = 4): THREE.BufferGeometry => finish(strand([a, b], [r, r], { sides, rings: 1, cut: true }), how, 40);
const thorn = (a: Vec3, b: Vec3, r: number, how: Paint | number, sides = 4): THREE.BufferGeometry => finish(strand([a, b], [r, 0.004], { sides, rings: 1 }), how, 30);
const white = (g: THREE.BufferGeometry): THREE.BufferGeometry => finish(g, 0xffffff);
const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** An armored limb: a dark sleeve of mail under plates that flare at the joints. */
function plated(path: readonly Vec3[], radii: readonly number[], how: Paint, sides = 6): THREE.BufferGeometry {
  return finish(strand(path, radii, { sides, rings: radii.length - 1, cut: true }), how, 32);
}

/** A cap of plate with a rolled rim, `down` meters deep, opening along −`up`. */
function cap(at: Vec3, up: Vec3, r: number, h: number, how: Paint, sides = 8): THREE.BufferGeometry {
  const ring = (k: number, y: number) => around(sides, (a) => [Math.cos(a) * r * k, y * h, Math.sin(a) * r * k] as Vec3);
  return stand(finish(loft([ring(0.86, -0.12), ring(1.06, -0.08), ring(1, 0.12), ring(0.66, 0.68), [[0, h, 0]]], (i) => [0.3, 1.6, 0.85, 1, 1.35][i]), how, 32), at, up, [0, 0.1, 1]);
}

// ---------------------------------------------------------------- Standard-Bearer

/** The standard, its foot at the origin: the spear, and what hangs from it. The bearer carries it; planted, it stands alone. */
export function bannerPieces(): Pieces {
  const steel = iron(3), brass = gold(2);
  const haft: THREE.BufferGeometry[] = [], staff: THREE.BufferGeometry[] = [];
  const pole = surface({ base: OAK, mottle: OAK_DARK, mottleSize: 6, footHeight: 0.3, foot: 0x1a1416 });
  haft.push(finish(strand([[0, 0, 0], [0.015, 0.9, 0], [0, 1.8, -0.02], [0, 2.52, -0.03]], [0.035, 0.042, 0.04, 0.036], { sides: 5, rings: 4, cut: true }), pole, 40));
  haft.push(thorn([0, 0.14, 0], [0, -0.005, 0], 0.055, steel, 5));
  for (const y of [0.62, 1.2]) haft.push(finish(strand([[0.01, y, 0], [0.01, y + 0.07, 0]], [0.058, 0.058], { sides: 6, rings: 1, cut: true }), brass, 34));
  // The spear crowned with the Regents' five thorns.
  haft.push(finish(leaf([0, 2.5, -0.03], [0, 2.88, -0.05], 0.15, [0, 0.4, 1], 0, 0.3), steel, 24));
  for (const a of [0.0, 1.1, 2.04, 3.14]) haft.push(thorn([Math.cos(a) * 0.05, 2.5, -0.03 + Math.sin(a) * 0.05], [Math.cos(a) * 0.15, 2.68, -0.03 + Math.sin(a) * 0.13], 0.034, brass, 3));
  // The yard, tipped with iron, slung from the spear by chains.
  const L = -0.31, R = 0.53;
  staff.push(finish(strand([[L - 0.02, 2.36, 0.02], [0.1, 2.42, 0.03], [R + 0.02, 2.36, 0.02]], [0.028, 0.045, 0.028], { sides: 5, rings: 2, cut: true }), pole, 40));
  for (const [x, s] of [[L, -1], [R, 1]]) { staff.push(finish(leaf([x - s * 0.03, 2.36, 0.02], [x + s * 0.045, 2.36, 0.02], 0.12, [0, 0.4, 1], 0, 0.45), brass, 24)); staff.push(bar([x * 0.86 + 0.01, 2.39, 0.02], [0, 2.56, -0.03], 0.012, steel, 3)); }

  // The banner: heavy, bellied by a wind nobody feels, torn into tongues, a dark border and a gilt hem.
  const long = [1.16, 0.9, 1.24, 0.98, 1.3, 1.02, 1.2, 0.86, 1.1];
  const C = 8, ROWS = 6;
  const sheet = (u: number, v: number, j: number, out = 0): Vec3 => {
    const wave = Math.sin(u * 7.5 + v * 2.2) * 0.05 * (0.35 + v) + (j % 2 ? -0.02 : 0.018);
    return [L + (R - L) * (0.03 + 0.94 * u) + 0.015 * Math.sin(v * 5), 2.35 - v * (v > 0.7 ? long[j] : 1.04), 0.06 + 0.24 * v ** 1.5 + wave + out];
  };
  const clothRed = new THREE.Color(0xb42c3e), clothLow = new THREE.Color(0x5c1420), border = new THREE.Color(0x2a1218), gilt = new THREE.Color(0xc79a50);
  staff.push(cloth(C, ROWS, sheet, [0, 0, 0.035], (p, n, out) => {
    const v = (2.35 - p.y) / 1.04, u = (p.x - L) / (R - L);
    out.copy(clothRed).lerp(clothLow, Math.min(1, v * 0.75 + noise3(p.x * 5 + 4, p.y * 4, 3, 2) * 0.35));
    if (n.z < -0.2) out.multiplyScalar(0.5);
    if (u < 0.1 || u > 0.9) out.lerp(border, 0.85);
    if (v > 0.93) out.lerp(gilt, 0.18);
  }, 46));
  // It is nailed on, like the bearer.
  for (const u of [0.05, 0.35, 0.65, 0.95]) { const p = sheet(u, 0.02, 0); staff.push(stud([p[0], p[1] + 0.02, p[2] + 0.02], [0, 0.3, 1], 0.035, brass)); }
  // Blazon: the Eternal Watch, an open eye that has wept one drop. Gilt under the light, so it holds with the glow dimmed.
  const E: Vec3 = [0.11, 1.98, 0.2];
  const lid = (k: number, z: number) => around(10, (a) => { const c = Math.cos(a); return [E[0] + c * 0.27 * k, E[1] + Math.sin(a) * 0.15 * k * (1 - 0.55 * c * c), E[2] + z] as Vec3; });
  const tilt = (g: THREE.BufferGeometry) => put(put(g, [-E[0], -E[1], -E[2]]), E, [-0.16, 0, 0]);
  staff.push(tilt(finish(loft([lid(1.12, -0.05), lid(1, 0.0), lid(0.78, 0.0), lid(0.72, -0.02), [[E[0], E[1], E[2] - 0.02]]], (i) => [0.8, 1.5, 1.2, 0.12, 0.1][i]), brass, 30)));
  const crest = [
    tilt(white(loft([around(6, (a) => [E[0] + Math.cos(a) * 0.075, E[1] + Math.sin(a) * 0.09, E[2] - 0.01] as Vec3), [[E[0], E[1], E[2] + 0.04]]]))),
    tilt(white(loft([[[E[0], E[1] - 0.18, E[2] + 0.02]], ...[[0.05, -0.31], [0.06, -0.37], [0.035, -0.42]].map(([w, y]) => around(4, (a) => [E[0] + Math.cos(a) * w, E[1] + y, E[2] + 0.035 + Math.sin(a) * w * 0.4] as Vec3)), [[E[0], E[1] - 0.45, E[2] + 0.035]]]))),
  ];
  return { haft: join(haft), cloth: join(staff), crest: join(crest) };
}

function standardBearerPieces(color: number): Pieces {
  const parts: THREE.BufferGeometry[] = [];
  const steel = iron(3), brass = gold(2);
  const robe = surface({ base: tone(color, 1.7, CRIMSON, 0.25), mottle: tone(color, 0.7), mottleSize: 5, footHeight: 0.4, foot: 0x1d1014, seed: 2 });
  const red = fade(CRIMSON, CRIMSON_DARK, (p) => 0.75 - p.y * 0.5, 5);
  // Leans away from the weight it carries.
  const X = -0.19;

  // The surcoat: narrow at the waist, split into heavy folds, no feet under it.
  const S = 14;
  const skirt: Ring[] = [[X, 0, -0.04, 0, 0.4, 0.38], [X, 0.14, -0.04, 0, 0.35, 0.32], [X, 0.5, -0.02, 0, 0.25, 0.22], [X, 0.82, 0, 0, 0.17, 0.14], [X, 0.9, 0, 0, 0.14, 0.12]];
  parts.push(finish(loft(skirt.map((r, i) => around(S, (a, j) => {
    const w = noise3(j * 1.7, 3, 2), p = on(r, a, (1 - (j % 2) * [0.3, 0.3, 0.22, 0.12, 0][i] * (0.6 + w)) * (i === 0 ? 0.85 + 0.35 * w : 1));
    return i === 0 ? [p[0], (j % 2) * 0.13 * w + 0.004, p[2]] : p;
  })), (_, j) => (j % 2 ? 0.5 : 1.15)), robe, 34));

  // An empty cuirass: wasp waist, a keel down the breast, lames over the hips.
  parts.push(shell([[X, 0.72, 0, 0, 0.27, 0.25], [X, 0.78, 0, 0, 0.29, 0.27], [X, 0.88, 0, 0, 0.18, 0.16], [X, 1.0, 0.02, 0, 0.2, 0.19], [X, 1.22, 0.02, 0.1, 0.29, 0.24], [X, 1.36, -0.01, 0.1, 0.2, 0.16], [X, 1.42, -0.01, 0.1, 0.12, 0.11]], 8, [0.5, 1.6, 0.6, 1, 1.25, 0.9, 0.4], steel, 32, Math.PI / 8));
  parts.push(finish(strand([[X, 0.9, 0.17], [X, 1.14, 0.29], [X, 1.36, 0.17]], [0.03, 0.05, 0.02], { sides: 4, rings: 2, cut: true }), brass, 40));
  // The gorget stands up like the rim of a well: nothing rises out of it but the helm.
  parts.push(finish(loft([[X, 1.32, 0, 0, 0.16, 0.15], [X, 1.45, 0, 0, 0.2, 0.19], [X, 1.44, 0, 0, 0.15, 0.14], [X, 1.34, 0, 0, 0.05, 0.05]].map((r) => around(8, (a) => on(r as unknown as Ring, a))), (i) => [0.9, 1.6, 0.3, 0.05][i]), steel, 34));

  // Pauldrons in two lames, the upper one winged like a herald's.
  for (const s of [-1, 1]) {
    parts.push(cap([X + s * 0.32, 1.2, -0.01], [s * 0.8, 1, 0], 0.15, 0.14, steel, 7), cap([X + s * 0.27, 1.3, -0.01], [s * 0.45, 1, 0], 0.17, 0.15, steel, 7));
  }

  // The helm: a tall closed bascinet drawn forward to a beak, and a crest of dyed horsehair.
  const H: Vec3 = [X, 1.56, 0.03];
  const helm: Array<[number, number, number, number]> = [[-0.13, 0.12, 0.12, 0.02], [-0.06, 0.15, 0.19, 0.04], [0.02, 0.152, 0.2, 0.035], [0.1, 0.13, 0.15, 0], [0.18, 0.075, 0.08, -0.03]];
  parts.push(finish(loft([...helm.map(([y, a, b, z]) => around(8, (t) => {
    const f = Math.max(0, Math.sin(t)) ** 6;
    return [H[0] + Math.cos(t) * a, H[1] + y - f * 0.02, H[2] + z + Math.sin(t) * b * (1 + f * 0.25)] as Vec3;
  })), [[H[0], H[1] + 0.22, H[2] - 0.05]]], (i, j) => [0.7, 1.35, 0.75, 1.2, 1.1, 1.5][i] * (j === 2 ? 1.35 : 1)), steel, 30));
  // A dark band behind the slit, so the light stands in a hole.
  const slit = (s: number, k: number, w: number): THREE.BufferGeometry => leaf([H[0] + s * 0.012, H[1] + 0.005, H[2] + 0.275 * k], [H[0] + s * 0.155, H[1] + 0.045, H[2] + 0.12 * k], w, [s * 0.65, 0.35, 0.75], 0, 0.3);
  const lit: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) { parts.push(finish(slit(s, 1, 0.095), VOID, 30)); lit.push(white(slit(s, 1.06, 0.06))); }
  const hair = fade(0x8c2030, 0xd8606a, (p) => (p.y - 1.6) * 3.5, 6);
  for (const [y, z, l, w] of [[1.74, 0.08, 0.14, 0.1], [1.77, 0.02, 0.17, 0.11], [1.76, -0.05, 0.22, 0.12], [1.7, -0.11, 0.26, 0.12], [1.6, -0.14, 0.28, 0.12]]) {
    parts.push(finish(leaf([X, y - 0.05, z], [X, y + 0.06 - (0.08 - z) * 0.9, z - l], w, [1, 0.0, 0.0], 0.0, 0.42), hair, 26));
  }

  // The banner's torn half, worn as a cape.
  parts.push(cloth(6, 4, (u, v, j) => [X + (u - 0.5) * (0.42 + 0.34 * v), 1.36 - v * [1.05, 1.2, 1.0, 1.26, 1.1, 1.22, 0.9][j], -0.15 - 0.3 * v ** 1.4 - (j % 2) * 0.05 + Math.abs(u - 0.5) * 0.16], [0, 0, -0.03], red));

  // The left hand carries the horn nobody will ever sound again.
  parts.push(plated([[X - 0.36, 1.2, 0], [X - 0.44, 0.98, 0.04], [X - 0.4, 0.8, 0.18]], [0.075, 0.06, 0.09, 0.055, 0.07], steel));
  parts.push(finish(strand([[X - 0.36, 0.8, 0.12], [X - 0.41, 0.72, 0.26], [X - 0.34, 0.76, 0.27]], [0.055, 0.05, 0.02], { sides: 5, rings: 2 }), steel, 40));
  const horn = finish(strand([[X - 0.28, 0.84, 0.46], [X - 0.4, 0.74, 0.3], [X - 0.46, 0.6, 0.08], [X - 0.42, 0.52, -0.16], [X - 0.36, 0.52, -0.3]], [0.025, 0.045, 0.055, 0.075, 0.13], { sides: 7, rings: 6, cut: true }), surface({ base: 0xcdbb98, mottle: 0x5a4636, mottleSize: 6 }), 40);
  parts.push(horn);
  for (const [a, b] of [[[X - 0.33, 0.8, 0.4], [X - 0.36, 0.77, 0.35]], [[X - 0.43, 0.53, -0.1], [X - 0.415, 0.52, -0.17]]] as Array<[Vec3, Vec3]>) parts.push(finish(strand([a, b], [0.055 + 0.04 * (a[2] < 0 ? 1 : 0), 0.06 + 0.045 * (a[2] < 0 ? 1 : 0)], { sides: 7, rings: 1, cut: true }), brass, 34));

  // ---- what holds the standard (bannerPieces), local to its foot at (0.36, 0, 0.1)
  const banner = bannerPieces(), staff = [banner.haft];
  // The arm that holds it: a spike through gauntlet and pole, driven from the front.
  staff.push(plated([[-0.62, 1.24, -0.12], [-0.2, 1.06, -0.02], [-0.02, 1.02, 0.03]], [0.07, 0.07, 0.095, 0.05, 0.065], steel));
  for (let f = 0; f < 3; f++) staff.push(finish(strand([[-0.05, 0.95 + f * 0.055, 0.02], [0.02, 0.955 + f * 0.055, 0.085], [0.08, 0.95 + f * 0.055, 0.01]], [0.034, 0.034, 0.016], { sides: 4, rings: 2 }), steel, 40));
  staff.push(finish(strand([[0.02, 1.03, 0.0], [0.03, 1.09, 0.2]], [0.026, 0.026], { sides: 4, rings: 1, cut: true }), brass, 40), stud([0.03, 1.09, 0.2], [0.05, 0.3, 1], 0.06, brass));
  return { flesh: join(parts), staff: join(staff), lit: join(lit), cloth: banner.cloth, crest: banner.crest };
}

/**
 * Standard-Bearer: a herald nailed to the banner it carries. A narrow empty harness over a split surcoat, leaning away
 * from a crimson standard that towers over it; the eye on the cloth is lit, and so is the slit of the helm.
 */
export function standardBearer(color: number, accent: number): ModelRig {
  const g = sculpted(`standardBearer ${color}`, () => standardBearerPieces(color));
  const r = rig(2.7);
  const flesh = hide();
  const glow = glowMat(accent, 2.2);
  track(r, flesh, glow);
  r.glow.push(glow);
  r.body.add(mesh(g.flesh, flesh), mesh(g.lit, glow));
  hinge(r, 'staff', [0.36, 0, 0.1], g.staff, flesh);
  // The cloth comes off with the banner it plants; the spear stays in its hand.
  const cloth = new THREE.Group();
  cloth.add(mesh(g.cloth, flesh), mesh(g.crest, glow));
  r.parts.staff.add(cloth);
  r.parts.standard = cloth;
  return r;
}

// ---------------------------------------------------------------- Bolt Shieldbearer

function shieldbearerPieces(color: number): Pieces {
  const parts: THREE.BufferGeometry[] = [];
  const steel = iron(7, tone(color, 2.5, 0x8a828e, 0.4), tone(color, 0.85));
  const dark = iron(8, 0x5c5560, 0x242029);

  // Pillar legs in greaves, planted wide.
  for (const s of [-1, 1]) {
    const x = 0.24 * s;
    parts.push(shell([[x, 0, 0.02, 0, 0.17, 0.21], [x, 0.1, 0.02, 0, 0.17, 0.2], [x, 0.14, -0.02, 0, 0.1, 0.11], [x, 0.36, -0.04, 0, 0.14, 0.15], [x, 0.42, -0.04, 0, 0.16, 0.17], [x * 0.9, 0.56, -0.05, 0, 0.12, 0.13]], 7, [0.6, 1.5, 0.6, 1.1, 1.6, 0.5], steel));
  }
  // The body: a squat keep of banded plates.
  parts.push(shell([
    [0, 0.42, -0.06, 0, 0.3, 0.24], [0, 0.5, -0.06, 0, 0.42, 0.33], [0, 0.7, -0.07, 0, 0.38, 0.3], [0, 0.72, -0.07, 0, 0.46, 0.36], [0, 0.94, -0.08, 0, 0.44, 0.34], [0, 0.96, -0.08, 0, 0.5, 0.38],
    [0, 1.2, -0.08, 0, 0.44, 0.32], [0, 1.3, -0.04, 0, 0.2, 0.19]], 10, [0.4, 1.5, 0.7, 1.55, 0.7, 1.5, 0.95, 0.5], steel, 30));
  // What is left of its colors hangs behind.
  parts.push(cloth(4, 3, (u, v, j) => [(u - 0.5) * (0.5 + 0.16 * v), 1.16 - v * [0.78, 0.98, 0.84, 1.02, 0.72][j], -0.4 - 0.1 * v - (j % 2) * 0.045 + Math.abs(u - 0.5) * 0.12], [0, 0, -0.03], fade(CRIMSON, CRIMSON_DARK, (p) => 1 - p.y * 0.85, 3)));

  // Merlon shoulders: two teeth of the battlement, strapped on.
  for (const s of [-1, 1]) {
    const lean: Vec3 = [0.06, 0, -0.16 * s];
    parts.push(put(finish(block(0.32, 0.2, 0.46, { chamfer: 0.035, wear: 0.018, taper: -0.06, seed: 3 + s }), granite(2 + s), 30), [0.47 * s, 1.16, -0.06], lean));
    for (const z of [-0.14, 0.15]) parts.push(put(finish(block(0.31, 0.15, 0.16, { chamfer: 0.03, wear: 0.015, taper: 0.1, seed: 7 + s + z * 10 }), granite(4 + s), 30), [0.5 * s, 1.35, z - 0.05], lean));
    parts.push(finish(strand([[0.32 * s, 1.08, 0.2], [0.47 * s, 1.37, 0.02], [0.52 * s, 1.37, -0.02], [0.68 * s, 1.1, 0.0]], [0.036, 0.036, 0.036, 0.036], { sides: 4, rings: 3, cut: true }), dark, 34));
  }

  // The helm: a turret, open at the top. There is nobody in it.
  const H: Vec3 = [0, 1.28, 0.0];
  const T = 8;
  const crown = (r: number, lo: number, hi: number): Vec3[] => around(T * 2, (a, j) => [H[0] + Math.cos(a - 0.2) * r, H[1] + (j % 4 < 2 ? hi : lo), H[2] + Math.sin(a - 0.2) * r]);
  parts.push(shell([[H[0], H[1], H[2], 0, 0.24, 0.24], [H[0], H[1] + 0.06, H[2], 0, 0.24, 0.24], [H[0], H[1] + 0.08, H[2], 0, 0.205, 0.205], [H[0], H[1] + 0.3, H[2], 0, 0.2, 0.2], [H[0], H[1] + 0.34, H[2], 0, 0.25, 0.25]], T, [0.7, 1.4, 0.75, 0.95, 1.4], steel, 30, Math.PI / 8));
  parts.push(finish(loft([crown(0.235, 0.33, 0.33), crown(0.255, 0.42, 0.55), crown(0.175, 0.42, 0.55), crown(0.16, 0.33, 0.33), [[H[0], H[1] + 0.26, H[2]]]], (i) => [0.9, 1.5, 1.2, 0.25, 0.04][i]), steel, 30));
  // Its arrow loop: a wide slit and a short one, with the blood alight behind them.
  const loop = (half: number, y0: number, y1: number, r: number): THREE.BufferGeometry => {
    const at = (a: number, y: number, q: number): Vec3 => [H[0] + Math.sin(a) * q, H[1] + y, H[2] + Math.cos(a) * q];
    const n = 4;
    return loft(Array.from({ length: n + 1 }, (_, i) => { const a = -half + (2 * half * i) / n; return [at(a, y0, r - 0.03), at(a, y0, r), at(a, y1, r), at(a, y1, r - 0.03)]; }));
  };
  parts.push(finish(loop(0.95, 0.125, 0.25, 0.222), VOID, 30), finish(loop(0.2, 0.06, 0.27, 0.224), VOID, 30));
  const lit = [white(loop(0.86, 0.16, 0.215, 0.236)), white(loop(0.1, 0.09, 0.25, 0.238))];

  // The crossbow lies in a crenel of the gate, wound and loaded.
  const B: Vec3 = [-0.36, 1.46, 0.4];
  const wood = surface({ base: OAK, mottle: OAK_DARK, mottleSize: 7, seed: 4 });
  parts.push(finish(strand([[B[0], B[1] - 0.05, B[2] - 0.42], [B[0], B[1] + 0.005, B[2] - 0.1], [B[0], B[1], B[2] + 0.34]], [0.06, 0.045, 0.05], { sides: 4, rings: 2, cut: true }), wood, 34));
  const limbs: Vec3[] = [[B[0] - 0.36, B[1] + 0.02, B[2] + 0.06], [B[0] - 0.24, B[1] + 0.03, B[2] + 0.25], [B[0], B[1] + 0.02, B[2] + 0.31], [B[0] + 0.24, B[1] + 0.03, B[2] + 0.25], [B[0] + 0.36, B[1] + 0.02, B[2] + 0.06]];
  parts.push(finish(strand(limbs, [0.02, 0.04, 0.05, 0.04, 0.02], { sides: 4, rings: 6, cut: true }), steel, 34));
  for (const s of [0, 4]) parts.push(bar(limbs[s], [B[0], B[1] + 0.05, B[2] - 0.12], 0.011, 0xd8cdb8, 3));
  parts.push(finish(strand([[B[0], B[1] + 0.055, B[2] - 0.1], [B[0], B[1] + 0.055, B[2] + 0.36]], [0.016, 0.016], { sides: 3, rings: 1, cut: true }), 0x8a7458, 40));
  parts.push(finish(leaf([B[0], B[1] + 0.055, B[2] + 0.33], [B[0], B[1] + 0.05, B[2] + 0.5], 0.085, [0, 1, 0.1], 0, 0.4), steel, 24));
  parts.push(plated([[-0.44, 1.12, -0.05], [-0.62, 1.12, 0.1], [B[0] - 0.02, B[1] - 0.09, B[2] - 0.2]], [0.1, 0.08, 0.1, 0.065, 0.07], steel));
  // The other arm runs into the back of the gate.
  parts.push(plated([[0.44, 1.08, -0.04], [0.52, 0.86, 0.1], [0.24, 0.82, 0.36]], [0.1, 0.08, 0.1, 0.07, 0.07], steel));
  // Spare bolts across its back.
  for (const [x, s] of [[0.06, -0.2], [0.16, -0.05], [0.25, 0.12]]) {
    parts.push(bar([x, 0.88, -0.44], [x + s * 0.6, 1.36, -0.4], 0.016, 0x8a7458, 3));
    parts.push(finish(leaf([x + s * 0.5, 1.3, -0.4], [x + s * 0.72, 1.46, -0.39], 0.09, [0.3, 0.2, -1], 0, 0.3), 0xc7b48c, 24));
  }
  parts.push(shell([[0.12, 0.62, -0.45, -0.05, 0.12, 0.07], [0.13, 0.98, -0.45, -0.05, 0.15, 0.09], [0.13, 1.0, -0.45, -0.05, 0.1, 0.05]], 6, [0.6, 1.4, 0.1], surface({ base: 0x5a3226, mottle: 0x2c1816, mottleSize: 7 }), 40));

  // ---- the gate, local to (0, 0.82, 0.48): leaning back on its bearer's shoulder
  const gate: THREE.BufferGeometry[] = [];
  const bow = (x: number) => 0.13 - 0.34 * x * x;
  const W = 0.262;
  for (let i = -2; i <= 2; i++) {
    const x = i * W, crimson = i % 2 !== 0;
    const c = new THREE.Color(crimson ? 0x8c2432 : OAK), low = new THREE.Color(crimson ? 0x461018 : OAK_DARK), wornWood = new THREE.Color(0x8a6a4c), wet = new THREE.Color(0x2a0c12);
    const how: Paint = (p, _n, out) => {
      const grain = noise3(p.x * 22 + 40, p.y * 1.6 + 7, i + 5, 3);
      out.copy(c).lerp(low, grain * 0.8);
      // Paint scoured off where blows land.
      if (crimson) out.lerp(wornWood, Math.min(0.8, Math.max(0, (noise3(p.x * 5 + 30, p.y * 4 + 9, 1, i + 9) - 0.6) * 5)));
      out.lerp(wet, Math.min(0.8, Math.max(0, (-0.35 - p.y) * 2.2)));
    };
    gate.push(put(slab(quad(0, -0.66 + (i & 1) * 0.03, 0.5, W * 0.97), -0.04, 0.05, 0.022, how, 1.4), [x, 0, bow(x)], [0, x * 0.5, 0]));
    // The portcullis under it still has its teeth.
    gate.push(finish(strand([[x, -0.56, bow(x) + 0.02], [x, -0.65, bow(x) + 0.03], [x, -0.735, bow(x) + 0.02]], [0.06, 0.055, 0.005], { sides: 4, rings: 2 }), steel, 28));
  }
  /** An iron band laid across the planks. */
  const band = (y: number, h: number, t = 0.1) => finish(loft([-0.67, -0.4, 0, 0.4, 0.67].map((x) => { const z = bow(x) + 0.03; return [[x, y - h / 2, z], [x, y - h / 2 + 0.012, z + t * 0.45], [x, y + h / 2 - 0.012, z + t * 0.45], [x, y + h / 2, z]] as Vec3[]; }), (_, j) => (j === 2 ? 1.6 : j === 1 ? 0.95 : 0.6)), steel, 30);
  gate.push(band(-0.42, 0.12), band(0.46, 0.13));
  for (const y of [-0.42, 0.46]) for (const x of [-0.53, -0.26, 0.26, 0.53]) gate.push(stud([x, y, bow(x) + 0.075], [x * 0.6, 0.1, 1], 0.034, GOLD));
  for (const s of [-1, 1]) gate.push(finish(strand([[0.665 * s, -0.64, bow(0.66) + 0.01], [0.665 * s, 0.58, bow(0.66) + 0.01]], [0.06, 0.06], { sides: 4, rings: 2, cut: true }), steel, 34));
  // Battlements of iron along the top; the second gap from the left holds the bow.
  for (const [x, w] of [[-0.585, 0.17], [-0.12, 0.19], [0.18, 0.19], [0.53, 0.26]]) gate.push(put(slab(quad(0, 0, 0.17, w, w * 0.9), -0.05, 0.06, 0.028, steel), [x, 0.51, bow(x)], [0, x * 0.5, 0]));
  // A barred window, black behind.
  const win: ReadonlyArray<readonly [number, number]> = [[-0.2, -0.24], [0.2, -0.24], [0.2, 0.18], [0.12, 0.29], [0, 0.33], [-0.12, 0.29], [-0.2, 0.18]];
  const grow = (k: number, z: number): Vec3[] => win.map(([x, y]) => [x * k, 0.03 + (y - 0.03) * k, bow(0) + z]);
  gate.push(finish(loft([grow(1.32, 0.03), grow(1.24, 0.1), grow(1.04, 0.1), grow(0.98, 0.055), [[0, 0.03, bow(0) + 0.055]]], (i) => [0.7, 1.5, 1.2, 0.07, 0.05][i]), steel, 28));
  for (const x of [-0.1, 0, 0.1]) gate.push(bar([x, -0.24, bow(0) + 0.085], [x, 0.3 - Math.abs(x) * 0.4, bow(0) + 0.085], 0.019, steel));
  for (const y of [-0.09, 0.09]) gate.push(bar([-0.21, y, bow(0) + 0.095], [0.21, y, bow(0) + 0.095], 0.019, steel));
  const lean = put(join(gate), [0, 0, 0], [-0.13, 0, 0]);
  return { flesh: join(parts), shield: lean, lit: join(lit) };
}

/**
 * Bolt Shieldbearer: a section of the fortress gate that learned to march. A barred slab of oak and iron wider than its
 * bearer, battlement teeth for shoulders, a turret for a helm, and a crossbow laid in a crenel.
 */
export function shieldbearer(color: number, accent: number): ModelRig {
  const g = sculpted(`shieldbearer ${color}`, () => shieldbearerPieces(color));
  const r = rig(1.8);
  const flesh = hide();
  const glow = glowMat(accent, 2.4);
  track(r, flesh, glow);
  r.glow.push(glow);
  r.body.add(mesh(g.flesh, flesh), mesh(g.lit, glow));
  // The gate is its own part: the view lowers it while the guard is down (reload, stagger).
  hinge(r, 'shield', [0, 0.82, 0.48], g.shield, flesh);
  return r;
}

// ---------------------------------------------------------------- Gear Executioner

/** A toothed wheel around the z axis: rim, spokes and an open hub. */
function gearWheel(how: Paint, teeth: number, r: number, t: number): THREE.BufferGeometry[] {
  const n = teeth * 4;
  const rim = (k: number, z: number, inner = false) => around(n, (a, j) => {
    const q = inner ? k : j % 4 < 2 ? k * 1.24 : k;
    // Steep flanks, flat tops.
    const b = a + (inner ? 0 : [0.05, 0.02, -0.1, 0.03][j % 4]);
    return [Math.cos(b) * q, Math.sin(b) * q, z] as Vec3;
  });
  const parts = [finish(loft([rim(r, -t), rim(r, t), rim(r * 0.74, t, true), rim(r * 0.74, -t, true), rim(r, -t)], (i, j) => (i === 2 || i === 3 ? 0.6 : j % 4 < 2 ? 1.6 : 0.95)), how, 30)];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    parts.push(finish(strand([[Math.cos(a) * r * 0.16, Math.sin(a) * r * 0.16, 0], [Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8, 0]], [0.075, 0.05], { sides: 4, rings: 1, cut: true, flat: 1, up: [0, 0, 1] }), how, 34));
  }
  return parts;
}

/** A shoulder of the siege engine: two lames under a spiked cap. */
function shoulder(s: number, how: Paint): THREE.BufferGeometry[] {
  return [
    cap([0.1 * s, -0.2, 0], [1.3 * s, 1, 0], 0.22, 0.12, how, 8), cap([0.06 * s, -0.09, 0], [0.95 * s, 1, 0], 0.26, 0.12, how, 8), cap([0, 0.02, 0], [0.6 * s, 1, 0], 0.27, 0.14, how, 8),
    ...[[-0.12, 0.13], [0.03, 0.17], [0.15, 0.1]].map(([z, l]) => finish(strand([[0.07 * s, 0.1, z], [0.14 * s, 0.14 + l * 0.5, z * 1.15], [0.17 * s, 0.14 + l, z * 1.25]], [0.055, 0.04, 0.004], { sides: 4, rings: 2 }), fade(0x4a4248, 0xb8aeb0, (p) => (p.y - 0.1) * 6), 30)),
  ];
}

function executionerPieces(color: number): Pieces {
  const parts: THREE.BufferGeometry[] = [];
  const steel = iron(11, 0x6c6468, 0x2a2428), rust = iron(12, tone(color, 1.7, 0x7a5a48, 0.4), tone(color, 0.6));
  const leather = surface({ base: 0x6a2428, mottle: 0x2c0e12, mottleSize: 4, footHeight: 0.35, foot: 0x1a080b, seed: 3 });

  // Legs like the feet of a siege tower.
  for (const s of [-1, 1]) {
    const x = 0.33 * s;
    parts.push(shell([[x, 0, 0.04, 0, 0.23, 0.3], [x, 0.12, 0.04, 0, 0.23, 0.28], [x, 0.17, 0, 0, 0.14, 0.16], [x, 0.4, -0.02, 0, 0.2, 0.2], [x, 0.48, -0.02, 0, 0.23, 0.23], [x * 0.8, 0.68, -0.02, 0, 0.17, 0.18]], 7, [0.6, 1.5, 0.55, 1, 1.55, 0.5], rust, 32, s * 0.3));
  }
  // The barrel: hoops of plate riveted over nothing.
  parts.push(shell([
    [0, 0.5, 0, 0, 0.36, 0.3], [0, 0.58, 0, 0, 0.52, 0.42], [0, 0.8, 0, 0, 0.55, 0.45], [0, 0.82, 0, 0, 0.62, 0.5], [0, 1.08, 0.01, 0, 0.62, 0.5], [0, 1.1, 0.01, 0, 0.69, 0.55],
    [0, 1.36, 0.02, 0, 0.66, 0.5], [0, 1.52, 0.03, 0, 0.52, 0.4], [0, 1.62, 0.06, 0, 0.3, 0.26]], 12, [0.4, 1.4, 0.65, 1.55, 0.7, 1.55, 0.95, 1.1, 0.5], rust, 30));
  for (let i = 0; i < 9; i++) { const a = 0.2 + (i / 8) * (Math.PI - 0.4); if (i > 2 && i < 6) continue; parts.push(stud([Math.cos(a) * 0.68, 1.19, 0.01 + Math.sin(a) * 0.54], [Math.cos(a), 0.1, Math.sin(a)], 0.045, steel)); }
  // The headsman's apron, stiff with what it has done.
  parts.push(cloth(6, 5, (u, v, j) => {
    const s = u * 2 - 1, w = 0.27 + 0.1 * v;
    return [s * w, 1.24 - v * (v > 0.75 ? [0.86, 1.06, 0.92, 1.1, 0.98, 1.08, 0.8][j] : 1), 0.6 - 0.1 * s * s - 0.12 * Math.max(0, v - 0.5) + (j % 2 ? -0.025 : 0.015)];
  }, [0, 0, 0.035], leather));
  parts.push(finish(strand([[-0.66, 0.86, 0.0], [-0.4, 0.8, 0.48], [0, 0.78, 0.64], [0.4, 0.8, 0.48], [0.66, 0.86, 0.0]], [0.05, 0.05, 0.05, 0.05, 0.05], { sides: 4, rings: 6, cut: true }), surface({ base: 0x40282a, mottle: 0x1c1012, mottleSize: 8 }), 40));
  parts.push(slab([[-0.09, 0.7], [0.09, 0.7], [0.11, 0.79], [0, 0.88], [-0.11, 0.79]], 0.64, 0.72, 0.022, gold(4)));

  // The hood: a cowl laid over the shoulders, drawn up to a point that sags to one side.
  const HX = 0;
  const hood: Ring[] = [
    [HX, 1.34, 0.06, 0.08, 0.64, 0.52], [HX, 1.56, 0.08, 0.15, 0.47, 0.42], [HX, 1.68, 0.14, 0.2, 0.27, 0.27], [HX, 1.82, 0.18, 0.2, 0.25, 0.27], [HX, 1.98, 0.14, 0.05, 0.19, 0.2], [HX - 0.03, 2.14, 0.04, -0.3, 0.1, 0.11],
  ];
  const cowl = fade(0x8a3038, 0x32121a, (p) => 1.15 - (p.y - 1.25) * 1.1, 7);
  parts.push(finish(loft([...hood.map((r, i) => around(14, (a, j) => {
    const p = on(r, a, 1 - (j % 2) * [0.02, 0.1, 0.12, 0.05, 0.05, 0.1][i]);
    // A hem in tongues, and a brow that hangs over the slits.
    if (i === 0) p[1] -= (j % 2 ? 0 : 0.09) + 0.05 * noise3(j * 1.9, 2, 1);
    if (i === 3) { const f = Math.max(0, Math.sin(a)) ** 3; p[2] += 0.035 * f; }
    return p;
  })), [[HX - 0.1, 2.24, -0.12]]], (i, j) => (i === 3 ? 1.2 : j % 2 ? 0.6 : 1.12)), cowl, 38));
  const lit: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const eye = (k: number, w: number, thick: number) => leaf([HX + s * 0.035, 1.735, 0.5 + k], [HX + s * 0.215, 1.83, 0.385 + k], w, [s * 0.45, 0.35, 0.85], 0, thick);
    parts.push(finish(eye(0, 0.16, 0.1), VOID, 30));
    lit.push(white(eye(0.02, 0.085, 0.3)));
  }

  // The housing that holds the axle.
  parts.push(shell([[0, 1.35, -0.3, Math.PI / 2, 0.3, 0.3], [0, 1.35, -0.42, Math.PI / 2, 0.24, 0.24], [0, 1.35, -0.42, Math.PI / 2, 0.1, 0.1]].reverse() as unknown as Ring[], 8, [0.6, 1.4, 0.6], steel));

  // ---- the gear, around its hub
  const wheel = gearWheel(iron(14, 0x8a7a68, 0x352b2a), 9, 0.6, 0.075);
  const ringZ = (r: number, z: number) => around(8, (a) => [Math.cos(a) * r, Math.sin(a) * r, z] as Vec3);
  wheel.push(finish(loft([ringZ(0.2, 0.1), ringZ(0.21, -0.1), ringZ(0.17, -0.15), ringZ(0.12, -0.15), ringZ(0.11, -0.1), [[0, 0, -0.1]]], (i) => [0.6, 0.9, 1.5, 1.2, 0.2, 0.1][i]), gold(5), 34));
  const hub = white(loft([ringZ(0.105, -0.11), ringZ(0.075, -0.165), [[0, 0, -0.185]]]));

  // ---- left arm, local to its shoulder: chain wound to the elbow and a hook where the fist was
  const left: THREE.BufferGeometry[] = [];
  left.push(...shoulder(-1, steel));
  left.push(plated([[-0.06, -0.1, 0], [-0.2, -0.46, 0.04], [-0.18, -0.78, 0.2]], [0.13, 0.12, 0.17, 0.15, 0.12], rust, 7));
  for (let i = 0; i < 3; i++) {
    const c = mix([-0.21, -0.48, 0.06], [-0.18, -0.74, 0.18], i / 2), q = 0.175 - i * 0.012;
    left.push(finish(strand(Array.from({ length: 6 }, (_, k) => { const a = (k / 5) * Math.PI * 2; return [c[0] + Math.cos(a) * q, c[1] + Math.sin(a) * 0.05 + i * 0.01, c[2] + Math.sin(a) * q] as Vec3; }), [0.036, 0.036], { sides: 4, rings: 6, cut: true, flute: 0.25 }), steel, 40));
  }
  left.push(finish(strand([[-0.18, -0.74, 0.18], [-0.17, -0.95, 0.24], [-0.15, -1.13, 0.4], [-0.13, -1.06, 0.6], [-0.13, -0.87, 0.6]], [0.09, 0.075, 0.08, 0.06, 0.008], { sides: 5, rings: 7 }), steel, 34));

  // ---- right arm: the guillotine it was built around
  const right: THREE.BufferGeometry[] = [];
  right.push(...shoulder(1, steel));
  right.push(plated([[0.06, -0.1, 0], [0.2, -0.36, 0.06], [0.22, -0.52, 0.24]], [0.13, 0.12, 0.16, 0.12, 0.13], rust, 7));
  const frame: THREE.BufferGeometry[] = [];
  const beam = surface({ base: OAK, mottle: OAK_DARK, mottleSize: 5, edge: 0.5, seed: 8 });
  for (const s of [-1, 1]) frame.push(slab(quad(0.33 * s, -0.78, 0.2, 0.1), -0.06, 0.06, 0.02, beam, 1.4));
  frame.push(slab([[-0.42, 0.06], [0.42, 0.06], [0.44, 0.2], [0, 0.29], [-0.44, 0.2]], -0.09, 0.1, 0.03, steel));
  const edge = new THREE.Color(0xe2dce0), plateHi = new THREE.Color(0x6e6872), plateLo = new THREE.Color(0x3a353c), blood = new THREE.Color(0x8a1420);
  // The blade: a hand of dark steel over a wide ground edge, red where it last landed.
  const bl = (x: number, up: number, z: number): Vec3 => [x, -0.86 + (0.29 - x) * 0.42 + up, z];
  frame.push(finish(loft([
    [-0.29, 0, 0.29].map((x) => bl(x, 0, 0)).concat([0.29, 0, -0.29].map((x) => bl(x, 0, 0.002))),
    [-0.29, 0, 0.29].map((x) => bl(x, 0.13, 0.03)).concat([0.29, 0, -0.29].map((x) => bl(x, 0.13, -0.03))),
    [-0.29, 0, 0.29].map((x) => bl(x, 0.15, 0.03)).concat([0.29, 0, -0.29].map((x) => bl(x, 0.15, -0.03))),
    ([[-0.29, -0.14, 0.035], [0, -0.14, 0.035], [0.29, -0.14, 0.035], [0.29, -0.14, -0.035], [0, -0.14, -0.035], [-0.29, -0.14, -0.035]] as Vec3[]), [[0, -0.13, 0]]]), (p, _n, out) => {
    const up = p.y - (-0.86 + (0.29 - p.x) * 0.42);
    out.copy(plateLo).lerp(plateHi, noise3(p.x * 6 + 4, p.y * 6 + 9, 3, 2));
    if (up < 0.14) out.lerp(edge, 0.9);
    out.lerp(blood, up < 0.05 ? 0.75 * noise3(p.x * 4 + 6, 1, 1, 4) + 0.15 : 0);
  }, 24));
  frame.push(slab([[-0.24, -0.16], [0.24, -0.16], [0.2, -0.02], [-0.2, -0.02]], -0.07, 0.08, 0.025, steel));
  frame.push(bar([0, -0.05, 0], [0, 0.2, 0], 0.024, 0xa89468));
  // Held out flat enough that its face is what you see coming.
  right.push(put(join(frame), [0.26, -0.4, 0.36], [-0.5, 0, 0.06]));
  return { flesh: join(parts), lit: join(lit), gear: join(wheel), hub, armL: join(left), armR: join(right) };
}

/**
 * Gear Executioner: a siege engine wearing a headsman's hood. A barrel of riveted hoops under a sagging cowl, a great
 * gear turning on its back around a lit hub, a hook for one hand and a whole guillotine for the other.
 */
export function executioner(color: number, accent: number): ModelRig {
  const g = sculpted(`executioner ${color}`, () => executionerPieces(color));
  const r = rig(2.3);
  const flesh = hide();
  const glow = glowMat(accent, 2.2);
  track(r, flesh, glow);
  r.glow.push(glow);
  r.body.add(mesh(g.flesh, flesh), mesh(g.lit, glow));
  // The gear turns while it charges (view: spin part).
  hinge(r, 'spin', [0, 1.35, -0.5], g.gear, flesh);
  r.parts.spin.add(mesh(g.hub, glow));
  hinge(r, 'armL', [-0.72, 1.5, 0], g.armL, flesh);
  hinge(r, 'armR', [0.72, 1.5, 0], g.armR, flesh);
  return r;
}

// ---------------------------------------------------------------- Bloodletter Gargoyle

function gargoylePieces(color: number): Pieces {
  const parts: THREE.BufferGeometry[] = [];
  const base = tone(color, 1.75, 0x8a8088, 0.25), deep = tone(color, 0.6, 0x1c1620, 0.35);
  const stoneHi = new THREE.Color(base), stoneLo = new THREE.Color(deep), stain = new THREE.Color(0x7a1420), lichen = new THREE.Color(0x8c8a72);
  /** Weathered granite, stained along the line the blood runs. */
  const stone = (seed: number, run = 0): Paint => (p, n, out) => {
    const k = noise3(p.x * 6 + 9, p.y * 6 + 9, p.z * 6 + 9, seed);
    out.copy(stoneLo).lerp(stoneHi, Math.min(1, Math.max(0, 0.42 + n.y * 0.4 + (k - 0.5) * 0.6)));
    out.lerp(lichen, Math.min(0.6, Math.max(0, (noise3(p.x * 4 + 3, p.y * 4 + 3, p.z * 4 + 3, seed + 5) - 0.66) * 4)) * Math.max(0, n.y));
    if (run) out.lerp(stain, run * Math.max(0, 1 - Math.abs(p.x) * 8) * (0.5 + k * 0.5));
  };

  // Haunches to gullet in one carved mass, a gutter cut along its back like any rain spout's.
  const S = 12;
  const spine: Array<[number, number, number, number, number]> = [
    [0.12, -0.52, 0.5, 0.06, 0.06], [0.2, -0.42, 0.9, 0.19, 0.17], [0.26, -0.22, 1.35, 0.25, 0.22], [0.36, 0.0, 1.3, 0.24, 0.21], [0.47, 0.18, 1.15, 0.16, 0.16], [0.56, 0.34, 1.4, 0.125, 0.125], [0.6, 0.46, 1.6, 0.13, 0.12],
  ];
  const gut = [0, 0.02, 0.07, 0.075, 0.065, 0.06, 0.05];
  parts.push(finish(loft(spine.map(([y, z, tilt, a, b], i) => around(S, (t, j) => {
    const p = on([0, y, z, tilt, a, b], t, 1 - (j % 2) * 0.06);
    // j = 9 is the top of the back.
    if (j === 9) { p[1] -= gut[i] * Math.sin(tilt); p[2] += gut[i] * -Math.cos(tilt); }
    return p;
  })), (_, j) => (j === 9 ? 0.25 : j === 8 || j === 10 ? 1.4 : j % 2 ? 0.75 : 1.05)), stone(3, 0.5), 34));
  // Blood in the gutter: what falls on the Citadel runs down here.
  const run = [2, 3, 4, 5, 6].map((i) => {
    const [y, z, tilt, , b] = spine[i], up = b - gut[i] * 0.45;
    const [cy, cz] = [y + up * Math.sin(tilt), z - up * Math.cos(tilt)], w = [0.02, 0.036, 0.034, 0.032, 0.03][i - 2];
    return [[-w, cy, cz], [0, cy + 0.006, cz], [w, cy, cz], [0, cy - 0.03, cz]] as Vec3[];
  });
  const lit: THREE.BufferGeometry[] = [white(loft([[[0, run[0][1][1] - 0.01, run[0][1][2] - 0.09]], ...run]))];

  // The head: a long spout with the mouth worn open. Upper jaw, lower jaw, and the channel between them.
  const jaw = (rows: Array<[number, number, number, number]>, how: Paint, s: number) => finish(loft(rows.map(([y, z, w, h]) => [[-w, y, z], [-w * 0.72, y + h * 0.8 * s, z], [0, y + h * s, z], [w * 0.72, y + h * 0.8 * s, z], [w, y, z], [w * 0.55, y + 0.02 * s, z], [-w * 0.55, y + 0.02 * s, z]] as Vec3[]),
    (i, j) => (j === 0 || j === 4 ? 1.45 : j > 4 ? 0.3 : i === 1 ? 0.8 : 1.1)), how, 34);
  parts.push(jaw([[0.58, 0.38, 0.12, 0.13], [0.6, 0.5, 0.16, 0.15], [0.62, 0.62, 0.13, 0.1], [0.63, 0.78, 0.115, 0.09], [0.6, 0.9, 0.1, 0.04]], stone(6), 1));
  parts.push(jaw([[0.56, 0.36, 0.11, 0.12], [0.48, 0.52, 0.12, 0.1], [0.4, 0.68, 0.1, 0.075], [0.37, 0.8, 0.08, 0.045]], stone(7, 0.8), -1));
  // Snarl: nostril ridge, a brow over blind stone eyes, teeth.
  for (const s of [-1, 1]) {
    parts.push(finish(strand([[0.03 * s, 0.76, 0.7], [0.09 * s, 0.8, 0.55], [0.17 * s, 0.76, 0.46]], [0.02, 0.05, 0.02], { sides: 4, rings: 2, cut: true }), stone(8), 34));
    parts.push(finish(leaf([0.06 * s, 0.745, 0.645], [0.15 * s, 0.705, 0.545], 0.06, [s * 0.5, 0.6, 0.6], 0, 0.4), 0x1c1418, 28));
    // Ram's horns, swept back over the wings.
    parts.push(finish(strand([[0.09 * s, 0.72, 0.42], [0.2 * s, 0.88, 0.32], [0.3 * s, 0.94, 0.12], [0.33 * s, 0.84, -0.02]], [0.06, 0.05, 0.036, 0.006], { sides: 5, rings: 5, flute: 0.2 }), fade(deep, 0xc4b8b4, (p) => (0.45 - p.z) * 2.4, 4), 34));
    parts.push(finish(leaf([0.13 * s, 0.68, 0.44], [0.3 * s, 0.7, 0.34], 0.1, [0, 0.6, 0.8], 0.1), stone(9), 28));
    for (const [z, l] of [[0.86, 0.09], [0.76, 0.06], [0.66, 0.05]]) parts.push(thorn([s * 0.085, 0.61, z], [s * 0.08, 0.61 - l, z + 0.01], 0.022, 0xd2c6bc, 3));
    for (const [z, y, l] of [[0.77, 0.385, 0.08], [0.67, 0.42, 0.06]]) parts.push(thorn([s * 0.075, y - 0.01, z], [s * 0.08, y + l, z + 0.02], 0.022, 0xd2c6bc, 3));
  }
  // The throat alight, and the thread it pours.
  lit.push(white(loft([around(6, (a) => [Math.cos(a) * 0.07, 0.52 + Math.sin(a) * 0.05, 0.5] as Vec3), [[-0.055, 0.44, 0.64], [0, 0.43, 0.64], [0.055, 0.44, 0.64], [0.05, 0.475, 0.64], [0, 0.49, 0.64], [-0.05, 0.475, 0.64]], [[-0.045, 0.395, 0.8], [0, 0.385, 0.8], [0.045, 0.395, 0.8], [0.03, 0.415, 0.8], [0, 0.42, 0.8], [-0.03, 0.415, 0.8]], [[0, 0.37, 0.86]]])));
  lit.push(white(strand([[0, 0.4, 0.82], [0.0, 0.3, 0.875], [0.005, 0.08, 0.88]], [0.032, 0.022, 0.004], { sides: 4, rings: 3 })));

  // Clutching the piece of cornice it was carved on.
  const ledge = granite(5);
  parts.push(put(finish(block(0.66, 0.14, 0.4, { chamfer: 0.03, wear: 0.03, seed: 5 }), ledge, 30), [0.02, -0.2, 0.05], [0.12, 0.1, 0.05]));
  parts.push(put(finish(block(0.46, 0.13, 0.28, { chamfer: 0.03, wear: 0.035, taper: -0.2, seed: 9 }), ledge, 30), [-0.02, -0.34, 0.02], [0.12, 0.05, -0.06]));
  for (const s of [-1, 1]) {
    // Forelegs braced at its lip, hind legs folded high.
    parts.push(finish(strand([[0.17 * s, 0.38, 0.06], [0.29 * s, 0.16, 0.14], [0.2 * s, -0.04, 0.16]], [0.095, 0.06, 0.055], { sides: 6, rings: 4, knots: 0.2, cut: true }), stone(10), 36));
    parts.push(finish(strand([[0.14 * s, 0.24, -0.26], [0.33 * s, 0.22, -0.08], [0.32 * s, 0.06, -0.24], [0.22 * s, -0.06, -0.1]], [0.12, 0.12, 0.06, 0.05], { sides: 6, rings: 5, cut: true }), stone(11), 36));
    for (const [x, z] of [[0.2, 0.17], [0.22, -0.09]]) for (const o of [-0.05, 0, 0.05]) parts.push(finish(strand([[x * s + o, -0.03, z - 0.02], [x * s + o * 1.4, -0.03, z + 0.08], [x * s + o * 1.5, -0.14, z + 0.1]], [0.034, 0.03, 0.004], { sides: 3, rings: 2 }), stone(12), 40));
  }
  // A hooked tail, chipped to a barb.
  parts.push(finish(strand([[0, 0.16, -0.46], [0.06, 0.02, -0.66], [0.2, 0.0, -0.78], [0.28, 0.16, -0.8]], [0.07, 0.045, 0.035, 0.03], { sides: 5, rings: 5, cut: true }), stone(13), 36));
  parts.push(finish(leaf([0.27, 0.12, -0.8], [0.33, 0.36, -0.78], 0.17, [0.2, 0.5, -0.6], 0, 0.3), stone(14), 28));

  // ---- the wings, each local to its shoulder: ribs over a scalloped sheet of stone, cracked by frost
  const wing = (s: number): THREE.BufferGeometry => {
    const w: THREE.BufferGeometry[] = [];
    // The left one has lost its last finger.
    const span = s < 0 ? 0.63 : 0.75;
    const lift = (u: number) => 0.06 + 0.3 * u - 0.12 * u * u;
    const lead = (u: number) => 0.02 + 0.14 * Math.sin(u * 2.6);
    const C = s < 0 ? 4 : 6;
    const tail = s < 0 ? [0.32, 0.52, 0.4, 0.6, 0.22] : [0.32, 0.52, 0.38, 0.62, 0.42, 0.56, 0.02];
    w.push(cloth(C, 3, (u, v, j) => {
      const x = u * span, sag = -0.05 * Math.sin(v * Math.PI) * (j % 2) + 0.09 * v;
      return [s * (x + (j % 2 ? 0 : 0.03) * v), lift(u) + sag, lead(u) - v * tail[j]];
    }, [0, 0.035, 0], (p, n, out) => {
      const k = noise3(p.x * 7 + 9, 2, p.z * 7 + 9, 5);
      out.copy(stoneLo).lerp(stoneHi, k * 0.4);
      if (n.y < 0) out.multiplyScalar(0.6);
      // Frost cracks.
      const c = Math.abs(noise3(p.x * 5 + 20, 1, p.z * 5 + 20, 8) - 0.5);
      if (c < 0.045) out.multiplyScalar(0.45);
    }, 30));
    const ribPaint = surface({ base: tone(color, 2.4, 0xa89c9c, 0.4), mottle: stoneLo.getHex(), mottleSize: 6, seed: 15 + s });
    const rib = (pts: Vec3[], r: number[]) => w.push(finish(strand(pts, r, { sides: 5, rings: (pts.length - 1) * 2 }), ribPaint, 34));
    rib([[0, 0, 0], [s * span * 0.3, lift(0.3) + 0.06, lead(0.3) + 0.02], [s * span * 0.62, lift(0.62) + 0.05, lead(0.62) + 0.02], [s * span * (s < 0 ? 1 : 1.02), lift(1) + 0.02, lead(1)]], [0.075, 0.06, 0.05, s < 0 ? 0.035 : 0.01]);
    for (const j of s < 0 ? [1, 3] : [1, 3, 5]) { const u = j / C; rib([[s * u * span * 0.94, lift(u) + 0.035, lead(u)], [s * u * span, lift(u) + 0.05, lead(u) - tail[j] * 0.5], [s * u * span * 1.02, lift(u) + 0.07, lead(u) - tail[j] * 1.05]], [0.04, 0.028, 0.005]); }
    // The thumb claw at the wrist.
    w.push(finish(strand([[s * span * 0.45, lift(0.45) + 0.05, lead(0.45)], [s * span * 0.47, lift(0.45) + 0.2, lead(0.45) + 0.1], [s * span * 0.4, lift(0.45) + 0.24, lead(0.45) + 0.2]], [0.04, 0.03, 0.004], { sides: 4, rings: 2 }), 0xc4b8b4, 34));
    return join(w);
  };
  return { flesh: join(parts), lit: join(lit), wingL: wing(-1), wingR: wing(1) };
}

/**
 * Bloodletter Gargoyle: a stone rain spout that now carries blood. It still grips the broken cornice it was carved on;
 * a lit gutter runs down its back into a long worn mouth, between two cracked wings of which one has lost its tip.
 */
export function gargoyle(color: number, accent: number): ModelRig {
  const g = sculpted(`gargoyle ${color}`, () => gargoylePieces(color));
  const r = rig(2.1);
  // It flies: its claws clear the floor.
  r.body.position.y = 1.1;
  const flesh = hide();
  const glow = glowMat(accent, 2.4);
  track(r, flesh, glow);
  r.glow.push(glow);
  r.body.add(mesh(g.flesh, flesh), mesh(g.lit, glow));
  // Wings pivot at the shoulder (flap animation).
  hinge(r, 'wingL', [-0.16, 0.32, -0.06], g.wingL, flesh);
  hinge(r, 'wingR', [0.16, 0.32, -0.06], g.wingR, flesh);
  return r;
}

// ---------------------------------------------------------------- Blood Hound

function bloodHoundPieces(color: number): Pieces {
  const parts: THREE.BufferGeometry[] = [];
  const hi = new THREE.Color(tone(color, 2.3, 0xc23a50, 0.4)), lo = new THREE.Color(tone(color, 0.7)), lining = new THREE.Color(0x1f070c);
  /** Heavy crimson cloth: lit crests, black folds, darker toward the tatters. */
  const velvet = (seed: number): Paint => (p, n, out) => {
    out.copy(lo).lerp(hi, Math.min(1, Math.max(0, 0.3 + n.y * 0.42 + (noise3(p.x * 6 + 9, p.y * 5 + 9, p.z * 5 + 9, seed) - 0.5) * 0.5)));
    out.lerp(lining, 0.55 * Math.max(0, 1 - p.y * 3.2));
  };
  const tatter = (from: Vec3, reach: number): Paint => { const a = new THREE.Color(tone(color, 1.9, 0xb83248, 0.3)); return (p, _n, out) => { out.copy(a).lerp(lining, Math.min(1, Math.hypot(p.x - from[0], p.y - from[1], p.z - from[2]) / reach)).multiplyScalar(0.8 + 0.4 * noise3(p.x * 9 + 5, p.y * 9 + 5, p.z * 9 + 5, 3)); }; };
  const brass = gold(6);

  // The back: a strip of cape thrown over nothing. It arches from the shoulders, dips, rises to the rump and tears.
  const C = 12, ROWS = 8;
  /** Along the body from nape to rump: height of the ridge, z, half-width, how far the sides hang. */
  const back: Array<[number, number, number, number]> = [
    [0.72, 0.44, 0.1, 0.18], [0.82, 0.3, 0.17, 0.3], [0.85, 0.12, 0.2, 0.36], [0.76, -0.06, 0.17, 0.28], [0.68, -0.22, 0.15, 0.2], [0.7, -0.38, 0.17, 0.26], [0.68, -0.54, 0.16, 0.28], [0.56, -0.68, 0.11, 0.2], [0.44, -0.84, 0.07, 0.1],
  ];
  const sheet = (i: number, j: number, inset = 0): Vec3 => {
    const [y, z, w, h] = back[i], t = (j / C) * 2 - 1, a = t * 1.95, fold = j % 2 ? 0.8 : 1.1;
    const k = fold - inset;
    const hem = (j === 0 || j === C ? 0.05 + 0.09 * noise3(i * 1.7, j, 4) : 0);
    // A ridge of cloth stands along the spine.
    const crest = j === C / 2 ? 0.035 : 0;
    return [Math.sin(a) * w * 1.05 * k, y - h * (1 - Math.cos(a)) * 0.72 * (k > 0.9 ? 1 : 0.96) - hem + crest - inset * 0.2, z + 0.03 * Math.sin(j * 2.1 + i)];
  };
  const loops: Vec3[][] = [];
  for (let i = 0; i <= ROWS; i++) {
    const row = Array.from({ length: C + 1 }, (_, j) => sheet(i, j));
    for (let j = C - 1; j > 0; j -= 2) row.push(sheet(i, j, 0.3));
    loops.push(row);
  }
  parts.push(finish(loft(loops, (i, j) => (j > C ? 0.12 : (j % 2 ? 0.36 : 1.25) * (i === 0 || i === ROWS ? 0.8 : 1))), velvet(3), 40));

  // The end of the cape streams behind it instead of a tail, split into tongues.
  const train = [0.3, 0.44, 0.34, 0.5, 0.38, 0.47, 0.28];
  parts.push(cloth(6, 5, (u, v, j) => {
    const k = u * 2 - 1, far = 0.56 + v * train[j];
    return [k * (0.13 + 0.17 * v) + 0.03 * Math.sin(v * 5 + j), 0.68 - 0.1 * k * k * (1 - v) - 0.2 * v * v + 0.06 * Math.sin(v * 4.5) + (j % 2 ? -0.035 : 0.02), -far];
  }, [0, 0.03, 0], tatter([0, 0.68, -0.6], 0.62)));
  // Strips torn loose along the flanks.
  for (const [x, y, z, tx, ty, tz, w] of [
    [0.17, 0.5, 0.1, 0.3, 0.2, -0.2, 0.09], [-0.17, 0.5, 0.06, -0.32, 0.2, -0.24, 0.09], [0.19, 0.42, -0.02, 0.24, 0.12, -0.28, 0.08], [0.15, 0.46, -0.42, 0.28, 0.16, -0.72, 0.09], [-0.15, 0.46, -0.4, -0.27, 0.18, -0.7, 0.09],
  ]) parts.push(finish(leaf([x, y, z], [tx, ty, tz], w, [tx, 1, -0.2], 0.1, 0.2), tatter([x, y, z], 0.45), 30));

  // Legs: the same cloth wrung into cords, mid-bound.
  const legs: Vec3[][] = [
    [[0.13, 0.6, 0.24], [0.2, 0.36, 0.3], [0.17, 0.2, 0.46], [0.18, 0.0, 0.62]],
    [[-0.13, 0.6, 0.24], [-0.2, 0.38, 0.14], [-0.18, 0.18, 0.24], [-0.2, 0.0, 0.34]],
    [[0.12, 0.56, -0.46], [0.22, 0.38, -0.3], [0.19, 0.2, -0.5], [0.2, 0.0, -0.4]],
    [[-0.12, 0.56, -0.46], [-0.22, 0.4, -0.42], [-0.19, 0.24, -0.68], [-0.21, 0.0, -0.66]],
  ];
  legs.forEach((path, i) => {
    parts.push(finish(strand(path, [i < 2 ? 0.1 : 0.13, 0.075, 0.042, 0.052, 0.006], { sides: 6, rings: 7, flute: 0.3, twist: i % 2 ? 0.7 : -0.7 }), fade(tone(color, 1.7, 0xa02c40, 0.3), 0x26080e, (p) => 1.05 - p.y * 1.9, i + 2), 34));
    const foot = path[3];
    for (const s of [-1, 1]) parts.push(thorn([foot[0] + s * 0.015, 0.07, foot[2] - 0.02], [foot[0] + s * 0.05, 0.0, foot[2] + 0.11], 0.026, 0xc9a86a, 3));
  });

  // Her collar, now a mane: stiff points around the neck, gilded at the tips.
  for (let i = 0; i < 9; i++) {
    const a = -1.9 + (i / 8) * 3.8, c = Math.cos(a), s = Math.sin(a), l = (i % 2 ? 0.16 : 0.26) + 0.05 * c;
    const root: Vec3 = [s * 0.13, 0.66 + c * 0.11, 0.42], tip: Vec3 = [s * (0.15 + l), 0.68 + c * (0.09 + l * 0.75), 0.3 - 0.1 * c];
    const a0 = new THREE.Color(0x4a1420), g0 = new THREE.Color(0xd0a458);
    parts.push(finish(leaf(root, tip, 0.115, [-s * 0.4, -c * 0.4 + 0.25, 1], -0.08, 0.24), (p, _n, out) => {
      const k = Math.hypot(p.x - root[0], p.y - root[1], p.z - root[2]) / Math.hypot(tip[0] - root[0], tip[1] - root[1], tip[2] - root[2]);
      out.copy(a0).lerp(g0, k > 0.9 ? 0.95 : 0).multiplyScalar(0.7 + k * 0.6);
    }, 30));
  }
  // The clasp that held the cape, and a length of its chain.
  parts.push(stand(finish(loft([around(6, (a) => [Math.cos(a) * 0.075, -0.02, Math.sin(a) * 0.075] as Vec3), around(6, (a) => [Math.cos(a) * 0.08, 0.015, Math.sin(a) * 0.08] as Vec3), around(6, (a) => [Math.cos(a) * 0.045, 0.03, Math.sin(a) * 0.045] as Vec3), [[0, 0.015, 0]]], (i) => [0.7, 1.5, 1.2, 0.5][i]), brass, 34), [0, 0.5, 0.5], [0, -0.35, 1], [0, 1, 0]));

  // The head: a long wedge folded from the same cloth, seams for a muzzle, jaws thrown open.
  const head: Array<[number, number, number, number]> = [[0.7, 0.4, 0.09, 0.09], [0.73, 0.5, 0.125, 0.12], [0.72, 0.62, 0.115, 0.1], [0.68, 0.74, 0.07, 0.065], [0.655, 0.88, 0.052, 0.05]];
  parts.push(finish(loft([...head.map(([y, z, w, h], i) => [[-w, y - h * 0.35, z], [-w * 0.95, y + h * 0.45, z], [-w * 0.4, y + h * (i === 2 ? 0.75 : 0.95), z], [0, y + h * 1.05, z], [w * 0.4, y + h * (i === 2 ? 0.75 : 0.95), z], [w * 0.95, y + h * 0.45, z], [w, y - h * 0.35, z], [0, y - h * 0.2, z]] as Vec3[]), [[0, 0.645, 0.93]]],
    (i, j) => (j === 7 ? 0.15 : j === 3 ? 1.35 : j === 0 || j === 6 ? 1.15 : i === 2 && (j === 2 || j === 4) ? 0.6 : 0.95)), velvet(5), 34));
  const low: Array<[number, number, number, number]> = [[0.62, 0.42, 0.08, 0.08], [0.54, 0.56, 0.08, 0.06], [0.47, 0.7, 0.055, 0.045], [0.45, 0.8, 0.035, 0.03]];
  parts.push(finish(loft([...low.map(([y, z, w, h]) => [[-w, y, z], [0, y - 0.012, z], [w, y, z], [w * 0.7, y - h, z], [-w * 0.7, y - h, z]] as Vec3[]), [[0, 0.455, 0.85]]], (_, j) => (j === 1 ? 0.15 : j < 3 ? 1.25 : 0.75)), velvet(6), 34));
  // Needles and pins for teeth: she sewed it up herself.
  for (const s of [-1, 1]) {
    for (const [z, l] of [[0.86, 0.1], [0.78, 0.075], [0.7, 0.06], [0.62, 0.05]]) parts.push(thorn([s * (0.035 + (0.88 - z) * 0.2), 0.655, z], [s * (0.03 + (0.88 - z) * 0.2), 0.655 - l, z + 0.012], 0.016, 0xe8dcc4, 3));
    for (const [z, y] of [[0.79, 0.45], [0.7, 0.48], [0.61, 0.52]]) parts.push(thorn([s * (0.025 + (0.8 - z) * 0.18), y - 0.01, z], [s * (0.028 + (0.8 - z) * 0.18), y + 0.07, z + 0.015], 0.015, 0xe8dcc4, 3));
    // Ears: two corners of the hem, blown back.
    parts.push(finish(leaf([s * 0.075, 0.8, 0.5], [s * 0.17, 0.95, 0.3], 0.13, [s * 0.3, 0.5, 0.9], 0.1, 0.16), tatter([s * 0.075, 0.8, 0.5], 0.4), 30));
  }

  // The light behind its teeth and in its eyes.
  const lit = [
    white(loft([[[0, 0.62, 0.5]], ...[[0.6, 0.58, 0.07, 0.05], [0.565, 0.7, 0.045, 0.055], [0.555, 0.78, 0.028, 0.04]].map(([y, z, w, h]) => around(6, (a) => [Math.cos(a) * w, y + Math.sin(a) * h, z] as Vec3)), [[0, 0.55, 0.82]]])),
    ...[-1, 1].map((s) => white(leaf([s * 0.045, 0.775, 0.71], [s * 0.118, 0.79, 0.57], 0.058, [s * 0.6, 0.75, 0.35], 0, 0.45))),
  ];
  return { flesh: join(parts), lit: join(lit) };
}

/**
 * Blood Hound: a strip of Hemora's cape that ran away as a dog. A long low arch of folded cloth over nothing, legs wrung
 * from the same stuff, her spiked collar for a mane, and lit jaws set with needles; tatters stream where a tail should be.
 */
export function bloodHound(color: number, accent: number): ModelRig {
  const g = sculpted(`bloodHound ${color}`, () => bloodHoundPieces(color));
  const r = rig(0.95);
  const flesh = hide();
  const glow = glowMat(accent, 2.4);
  track(r, flesh, glow);
  r.glow.push(glow);
  r.body.add(mesh(g.flesh, flesh), mesh(g.lit, glow));
  return r;
}
