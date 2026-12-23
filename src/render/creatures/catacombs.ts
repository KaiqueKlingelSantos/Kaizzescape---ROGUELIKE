import * as THREE from 'three';
import { glowMat, mesh, rig, track, type ModelRig } from '../models';
import { bump, fade, finish, hide, hinge, leaf, loft, near, stand, strand, tone } from './anatomy';
import { blob, join, noise3, put, sculpted, surface, type Paint, type Pieces, type Vec3 } from '../sculpt';

/**
 * The Catacombs' sculpted creatures (docs/visual-overhaul/CREATURE_REDESIGN.md §2): Drowned Lamplighter, Bone Carillon,
 * Vertebra Crawler (whole and torn) and Echo Thief. One rule joins them: the Choir's dead have no faces, so a veil, a
 * bell, a blindfold or a stolen mask stands there. The floor is pale: every body carries a dark mass that reads on it,
 * and light comes only from lamps, clappers, marrow and voices. Models face +z with their feet at y = 0.
 */

const BONE = 0xbfa877, BONE_DARK = 0x5e4730, BONE_LIGHT = 0xeadbb0;

const bone = (seed = 1, foot = 0, base = BONE): Paint => surface({ base, mottle: BONE_DARK, mottleSize: 5, seed, ...(foot ? { footHeight: foot, foot: 0x4a3826 } : {}) });

// ---------------------------------------------------------------- local forms (creatures/anatomy.ts does the rest)

/** A ring of a skin: center, tilt of its axis (0 = up, π/2 = forward), half-width and half-depth. */
type Ring = readonly [x: number, y: number, z: number, tilt: number, a: number, b: number];

/** The point of a ring at angle `a`: π/2 is its front (or its chin, once the axis points forward), −π/2 its back. */
function on(r: Ring, a: number, k = 1): [number, number, number] {
  const v = Math.sin(a) * r[5] * k;
  return [r[0] + Math.cos(a) * r[4] * k, r[1] - v * Math.sin(r[3]), r[2] + v * Math.cos(r[3])];
}

const around = (n: number, f: (a: number, j: number) => Vec3): Vec3[] => Array.from({ length: n }, (_, j) => f((j / n) * Math.PI * 2, j));

/**
 * A strip of cloth: `at(u, v)` runs across and down, the back lies `thick` behind it, and the last row is a sharp
 * edge. Every second column is a fold, shaded dark.
 */
function cloth(cols: number, rows: number, at: (u: number, v: number) => Vec3, thick: Vec3, how: Paint | number, crease = 40): THREE.BufferGeometry {
  const loops: Vec3[][] = [];
  for (let i = 0; i <= rows; i++) {
    const v = i / rows, k = i === rows ? 0.05 : 1;
    const row: Vec3[] = Array.from({ length: cols + 1 }, (_, j) => at(j / cols, v));
    for (let j = cols - 1; j > 0; j--) { const p = at(j / cols, v); row.push([p[0] - thick[0] * k, p[1] - thick[1] * k, p[2] - thick[2] * k]); }
    loops.push(row);
  }
  return finish(loft(loops, (_, j) => (j > cols ? 0.45 : j % 2 ? 0.62 : 1.1)), how, crease);
}

/** A hand: `count` bent fingers from `at` along `dir`, spread along `across`, curled toward `curl`. */
function fingers(at: Vec3, dir: Vec3, across: Vec3, curl: Vec3, len: number, w: number, how: (tip: Vec3, reach: number) => Paint, count = 4): THREE.BufferGeometry[] {
  return Array.from({ length: count }, (_, i) => {
    const s = count > 1 ? i / (count - 1) - 0.5 : 0;
    const l = len * (1 - 0.32 * Math.abs(s - 0.1) * 2);
    const p = (k: number, c: number, o: number): Vec3 => [0, 1, 2].map((q) => at[q] + dir[q] * l * k + across[q] * s * o + curl[q] * l * c) as unknown as Vec3;
    return finish(strand([p(-0.1, 0, len * 0.4), p(0.45, -0.1, len * 0.75), p(1, 0.35, len * 0.95)], [w, w * 0.9, w * 0.15], { sides: 3, rings: 3 }), how(at, len), 50);
  });
}

/** A stub of candle: a melted, leaning column with a run of wax down its side and a dead wick. */
function candle(at: Vec3, up: Vec3, h: number, r: number, seed: number): THREE.BufferGeometry {
  const wax = surface({ base: 0xe6dab8, mottle: 0xb39f78, mottleSize: 9, footHeight: h * 0.5, foot: 0x9a8662, seed });
  const n = 7;
  const ring = (k: number, y: number, lump: number) => around(n, (a, j) => {
    const q = r * k * (1 + lump * (noise3(j * 1.7, y * 9, seed) - 0.4));
    return [Math.cos(a) * q, y + lump * 0.1 * r * Math.sin(a + seed), Math.sin(a) * q];
  });
  const body = finish(loft([ring(1.9, -h * 0.15, 1.1), ring(1.25, h * 0.16, 0.7), ring(0.86, h * 0.55, 0.3), ring(1.02, h * 0.95, 0.5), ring(0.55, h * 0.9, 0), [[0, h * 0.78, 0]]], (i) => [0.75, 0.95, 1, 1.15, 0.6, 0.4][i]), wax, 45);
  const wick = finish(strand([[0, h * 0.75, 0], [r * 0.12, h + r * 0.7, r * 0.1]], [r * 0.17, r * 0.05], { sides: 3, rings: 1 }), 0x1c1512, 80);
  return stand(join([body, wick]), at, up, Math.abs(up[2]) > 0.8 ? [0, 1, 0] : [0, 0, 1]);
}

const white = (g: THREE.BufferGeometry): THREE.BufferGeometry => finish(g, 0xffffff);

// ---------------------------------------------------------------- Drowned Lamplighter

function lamplighterPieces(color: number): Pieces {
  const wet = tone(color, 1.5, 0x35566a, 0.25), deep = tone(color, 0.5, 0x10141f, 0.35), skin = 0x9fb0a4, skinDark = 0x55686a;
  const drowned = (at: Vec3, reach: number): Paint => fade(skin, skinDark, near(at, reach), 3);
  const parts: THREE.BufferGeometry[] = [];

  // The shroud: soaked folds hanging from a hunched back to a hem that drags behind, torn in tongues.
  const S = 16;
  const body: Ring[] = [
    [0, 0.0, -0.06, 0, 0.45, 0.43], [0, 0.16, -0.05, 0, 0.36, 0.35], [-0.01, 0.5, -0.05, 0.03, 0.28, 0.26], [-0.02, 0.84, -0.09, 0.1, 0.29, 0.27],
    [-0.03, 1.12, -0.12, 0.35, 0.34, 0.31], [-0.02, 1.33, -0.06, 0.75, 0.25, 0.25], [0, 1.4, 0.06, 1.0, 0.14, 0.14],
  ];
  const loops = body.map((r, i) => around(S, (a, j) => {
    const w = noise3(j * 1.37, 5, 1);
    const fold = (j % 2) * (0.5 + 0.9 * w) * [0.16, 0.25, 0.23, 0.18, 0.1, 0.05, 0][i];
    const drag = i === 0 ? 0.92 + 0.3 * Math.max(0, -Math.sin(a)) + 0.3 * (w - 0.4) : 1;
    const p = on(r, a + (w - 0.5) * 0.22 + i * 0.05, (1 - fold) * drag);
    return i === 0 ? [p[0], (j % 2) * 0.12 * w + 0.004, p[2]] : p;
  }));
  const top = new THREE.Color(wet), low = new THREE.Color(deep), silt = new THREE.Color(0x6f8078);
  const soaked = (lift: number): Paint => (p, n, out) => {
    out.copy(low).lerp(top, Math.min(1, Math.max(0, lift + p.y * 0.5 + n.y * 0.25)));
    // A tide line of silt above the wet hem.
    const line = 0.24 + 0.1 * noise3(p.x * 7 + 4, 1, p.z * 7 + 4, 2);
    out.lerp(silt, 0.55 * Math.max(0, 1 - Math.abs(p.y - line) * 14));
    out.multiplyScalar(0.75 + noise3(p.x * 6 + 4, p.y * 4, p.z * 6 + 4, 3) * 0.45);
  };
  parts.push(finish(loft(loops, (_, j) => (j % 2 ? 0.52 : 1.12)), soaked(0.15), 34));
  // The hood, open toward its prey, black inside.
  const hood: Ring[] = [
    [0, 1.24, 0.0, 0.7, 0.2, 0.19], [0.0, 1.4, 0.05, 0.85, 0.25, 0.27], [0.01, 1.46, 0.2, 1.0, 0.255, 0.3], [0.01, 1.43, 0.36, 1.05, 0.23, 0.28],
    [0.01, 1.41, 0.31, 1.05, 0.175, 0.22], [0.01, 1.35, 0.12, 1.05, 0.1, 0.12],
  ];
  parts.push(finish(loft(hood.map((r, i) => around(12, (a, j) => {
    const p = on(r, a, [1, 1, 1.03, j % 2 ? 0.95 : 1.05, 1, 1][i] - (i < 3 ? (j % 2) * 0.07 : 0));
    // The brow juts and sags to one side.
    if (i === 3) { const k = Math.max(0, -Math.sin(a)); p[2] += 0.07 * k; p[1] -= 0.03 * k * (1 + Math.cos(a)); }
    return p;
  })), (i, j) => (i === 5 ? 0.02 : i === 4 ? 0.1 : i === 3 ? 1.6 : j % 2 ? 0.75 : 1.1)), soaked(0.25), 36));

  // The veil: grey gauze from brow to breast where a face should be, thin enough that something shines through.
  const gauze = new THREE.Color(0x8ea39c), gauzeLow = new THREE.Color(0x3a5260), shine = new THREE.Color(0xd2fff0);
  const rag = [0.62, 1.05, 0.72, 1.2, 0.84, 1.0, 0.55];
  parts.push(cloth(6, 6, (u, v) => {
    const s = u * 2 - 1, j = Math.round(u * 6);
    const lie = Math.min(1, v * 2), fall = Math.max(0, v * 2 - 1);
    const swell = Math.sin(lie * Math.PI) * 0.05 - 0.05 * s * s + (j % 2 ? -0.022 : 0.012);
    return [0.01 + s * (0.13 + 0.045 * lie - 0.03 * fall), 1.66 - 0.43 * lie - fall * 0.5 * rag[j] + swell * 0.5, 0.3 + 0.24 * lie - 0.04 * fall + swell * 0.87];
  }, [0, 0.02, 0.03], (p, _n, out) => {
    out.copy(gauze).lerp(gauzeLow, Math.min(1, Math.max(0, (1.3 - p.y) * 2.4)));
    out.lerp(shine, 0.7 * Math.max(0, 1 - Math.hypot((p.x - 0.01) * 6, (p.y - 1.42) * 5)));
  }));

  // Sleeves. The right one reaches for the crook; the left hangs open and empty-looking, its hand almost at the floor.
  const sleeve = (rings: Ring[], seed: number) => finish(loft(rings.map((r, i) => around(8, (a, j) => {
    const p = on(r, a, 1 - (j % 2) * 0.16);
    return i === rings.length - 2 ? [p[0], p[1] - (j % 2) * 0.09 * noise3(j, seed, 2), p[2]] : p;
  })), (i, j) => (i === rings.length - 1 ? 0.12 : j % 2 ? 0.6 : 1.12)), surface({ base: wet, mottle: deep, mottleSize: 5, seed }), 36);
  parts.push(sleeve([[0.14, 1.1, -0.06, 1.9, 0.15, 0.15], [0.32, 0.99, 0.04, 2.2, 0.13, 0.17], [0.37, 0.84, 0.18, 2.1, 0.13, 0.25], [0.34, 0.92, 0.08, 2.1, 0.06, 0.1]], 4));
  parts.push(sleeve([[-0.2, 1.14, -0.08, 2.6, 0.14, 0.17], [-0.39, 0.9, -0.01, 2.75, 0.1, 0.14], [-0.47, 0.6, 0.1, 2.6, 0.15, 0.25], [-0.45, 0.72, 0.05, 2.6, 0.06, 0.09]], 6));
  for (const [x, z, l, w] of [[-0.56, 0.02, 0.24, 0.1], [-0.42, -0.08, 0.3, 0.12], [-0.36, 0.1, 0.18, 0.09]]) parts.push(finish(leaf([x, 0.66, z], [x - 0.02, 0.66 - l, z - 0.01], w, [-1, 0, 0.4]), fade(wet, deep, (p) => (0.6 - p.y) * 4), 30));
  const wrist: Vec3 = [-0.5, 0.4, 0.26];
  parts.push(finish(strand([[-0.46, 0.72, 0.06], [-0.48, 0.54, 0.18], wrist], [0.05, 0.036, 0.046], { sides: 5, rings: 3 }), drowned([-0.42, 0.9, 0.06], 0.55), 60));
  parts.push(...fingers([-0.5, 0.39, 0.27], [-0.05, -0.8, 0.35], [1, 0, 0.35], [0, -0.2, -0.3], 0.31, 0.02, drowned));

  // Candles he still tends, stuck in their own wax along his spine. None is lit.
  parts.push(candle([-0.07, 1.46, -0.22], [-0.1, 1, -0.2], 0.24, 0.06, 1));
  parts.push(candle([0.13, 1.4, -0.22], [0.3, 1, -0.25], 0.15, 0.06, 2));
  parts.push(candle([-0.23, 1.32, -0.18], [-0.4, 1, -0.2], 0.2, 0.052, 3));
  const run = fade(0xe6dab8, 0xa8966e, (p) => (1.42 - p.y) * 2, 4);
  for (const [x, y, z, l] of [[-0.12, 1.36, -0.3, 0.42], [0.03, 1.36, -0.32, 0.28], [-0.29, 1.22, -0.2, 0.3], [0.2, 1.28, -0.22, 0.24]]) {
    parts.push(finish(strand([[x, y, z], [x * 1.12, y - l * 0.5, z - 0.12], [x * 1.1, y - l, z - 0.12]], [0.045, 0.026, 0.03], { sides: 4, rings: 2 }), run, 60));
  }

  // The crook: driftwood bent like a hook over nothing, the lantern on its tip. Local to the pole's foot.
  const staff: THREE.BufferGeometry[] = [];
  const wood = surface({ base: 0x5d5248, mottle: 0x2c2a2e, mottleSize: 6, footHeight: 0.4, foot: 0x23262c });
  staff.push(finish(strand([[0.0, 0, 0.02], [0.03, 0.45, 0.02], [-0.01, 0.95, 0], [0.05, 1.5, -0.1], [-0.02, 2.0, -0.2], [0.16, 2.2, -0.12], [0.35, 2.05, 0.04], [0.26, 1.9, 0.07]], [0.04, 0.05, 0.045, 0.06, 0.074, 0.06, 0.04, 0.012], { sides: 6, rings: 14, flute: 0.22, twist: 1.2 }), wood, 34));
  // A snapped side branch.
  staff.push(finish(strand([[0.04, 1.62, -0.12], [-0.1, 1.82, -0.2], [-0.12, 2.04, -0.17]], [0.042, 0.032, 0.006], { sides: 4, rings: 2 }), wood, 40));
  const lamp: Vec3 = [0.29, 1.42, 0.08];
  const iron = surface({ base: 0x4c4a44, mottle: 0x35564e, mottleSize: 8, edge: 0.5 });
  const hex = (r: number, y: number, j0 = 0) => around(6, (a, j) => [lamp[0] + Math.cos(a) * r * (j % 2 ? 1 : 1 - j0), y, lamp[2] + Math.sin(a) * r * (j % 2 ? 1 : 1 - j0)]);
  staff.push(finish(loft([[[lamp[0], lamp[1] + 0.44, lamp[2]]], hex(0.03, lamp[1] + 0.3), hex(0.145, lamp[1] + 0.19, 0.2), hex(0.05, lamp[1] + 0.17)], (i) => [0.9, 1.1, 1.4, 0.3][i]), iron, 30));
  staff.push(finish(loft([hex(0.05, lamp[1] - 0.1), hex(0.135, lamp[1] - 0.12, 0.2), hex(0.07, lamp[1] - 0.18), [[lamp[0], lamp[1] - 0.26, lamp[2]]]], (i) => [0.6, 1.4, 0.9, 0.6][i]), iron, 30));
  for (const a of [0.5, 2.1, 3.7, 5.3]) {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const b = (r: number, y: number): Vec3 => [lamp[0] + c * r, lamp[1] + y, lamp[2] + s * r];
    staff.push(finish(strand([b(0.1, -0.13), b(0.15, 0.03), b(0.1, 0.19)], [0.018, 0.015, 0.018], { sides: 3, rings: 2 }), iron, 60));
  }
  // Weed hangs from the hook.
  const kelp = fade(0x3f6b50, 0x1f3f38, (p) => (2.05 - p.y) * 1.8, 5);
  for (const [x, z, l, w] of [[0.08, -0.13, 0.5, 0.08], [0.16, -0.08, 0.32, 0.07], [0.01, -0.16, 0.36, 0.06]]) staff.push(finish(leaf([x, 2.12, z], [x - 0.03, 2.12 - l, z + 0.03], w, [0.3, 0, 1], 0.1), kelp, 30));
  // The arm that holds it: it runs back into the sleeve, so the pole may lean out without letting go.
  staff.push(finish(strand([[-0.62, 0.87, -0.12], [-0.25, 0.88, -0.06], [-0.045, 0.86, 0.02]], [0.034, 0.034, 0.042], { sides: 5, rings: 3, cut: true }), drowned([-0.3, 0.88, 0], 0.7), 60));
  for (let f = 0; f < 4; f++) {
    const y = 0.79 + f * 0.047;
    staff.push(finish(strand([[-0.05, y, 0.01], [0.02, y + 0.01, 0.075], [0.09, y - 0.005, 0.02], [0.05, y - 0.01, -0.06]], [0.024, 0.024, 0.02, 0.008], { sides: 3, rings: 3 }), drowned([-0.05, y, 0], 0.2), 50));
  }

  // The flame in the lamp, and two slits weeping light through the veil.
  const flame = white(loft([[[lamp[0], lamp[1] - 0.13, lamp[2]]], hex(0.08, lamp[1] - 0.06), hex(0.112, lamp[1] + 0.02, 0.15), hex(0.06, lamp[1] + 0.12, 0.2), [[lamp[0] + 0.02, lamp[1] + 0.22, lamp[2]]]]));
  const weep = [
    white(leaf([-0.07, 1.525, 0.47], [-0.085, 1.27, 0.592], 0.055, [0, 0.5, 0.87], 0.05, 0.3)),
    white(leaf([0.085, 1.51, 0.475], [0.095, 1.37, 0.545], 0.05, [0, 0.5, 0.87], 0.03, 0.3)),
  ];
  // The body leans away from its lamp, so the crook stands clear of it.
  const aside: Vec3 = [-0.1, 0, 0];
  return { flesh: put(join(parts), aside), staff: join(staff), flame, weep: put(join(weep), aside) };
}

/**
 * Drowned Lamplighter: an acolyte who never stopped lighting the way. A hunched, soaked shroud with a grey veil where the
 * face should be, dead candles melted onto the back, and a driftwood crook that dangles its lantern like a lure.
 */
export function lamplighter(color: number, accent: number): ModelRig {
  const g = sculpted(`lamplighter ${color}`, () => lamplighterPieces(color));
  const r = rig(2.1);
  const flesh = hide();
  const glow = glowMat(accent, 2.6);
  track(r, flesh, glow);
  r.glow.push(glow);
  r.body.add(mesh(g.flesh, flesh), mesh(g.weep, glow));
  hinge(r, 'staff', [0.42, 0, 0.22], g.staff, flesh);
  r.parts.staff.add(mesh(g.flame, glow));
  return r;
}

// ---------------------------------------------------------------- Bone Carillon

/** A cast bell hanging from the origin: a mottled bronze skin, green where water ran, with a dark mouth. */
function bell(h: number, r: number, sides: number, profile: ReadonlyArray<readonly [number, number, number]>, chip: (a: number) => number, seed: number): THREE.BufferGeometry {
  const bronze = new THREE.Color(0x4d3a22), dark = new THREE.Color(0x1d1a1a), patina = new THREE.Color(0x3f7468), worn = new THREE.Color(0xc2994f);
  const loops = profile.map(([q, y]) => around(sides, (a) => {
    const lip = y < -0.85 ? chip(a) : 0;
    const k = r * q * (1 - lip * 0.12) * (0.95 + 0.1 * noise3(Math.cos(a) * 1.5 + 3, y * 2 + 3, Math.sin(a) * 1.5 + 3, seed));
    return [Math.cos(a) * k, (y + lip * 0.17) * h, Math.sin(a) * k] as Vec3;
  }));
  return finish(loft([[[0, h * 0.03, 0]], ...loops, [[0, -h * 0.5, 0]]], (i) => profile[i - 1]?.[2] ?? (i === 0 ? 1 : 0.1)), (p, _n, out) => {
    const v = -p.y / h;
    out.copy(bronze).lerp(dark, noise3(p.x * 6, p.y * 5, p.z * 6, seed) * 0.75);
    // Verdigris runs down in streaks and gathers above the lip.
    const streak = noise3(Math.atan2(p.x, p.z) * 3.4 + 9, p.y * 1.1, 2, seed);
    out.lerp(patina, Math.min(1, Math.max(0, (streak - 0.52) * 5)) * (0.3 + 0.6 * v));
    if (v > 0.9) out.lerp(worn, 0.55);
  }, 38);
}
/** Radius, height and shade up the wall of a bell, crown first, then back into its mouth. */
const GREAT_BELL = [[0.3, 0.0, 1.3], [0.5, -0.1, 1.1], [0.57, -0.24, 0.9], [0.62, -0.28, 1.5], [0.58, -0.33, 0.7], [0.62, -0.62, 1], [0.76, -0.83, 0.85], [1.06, -0.97, 1.5], [0.98, -1, 0.9], [0.7, -0.88, 0.16]] as const;
const SMALL_BELL = [[0.45, -0.02, 1.2], [0.66, -0.35, 1], [0.76, -0.75, 0.8], [1.05, -1, 1.5], [0.8, -0.9, 0.2]] as const;

function carillonPieces(): Pieces {
  const parts: THREE.BufferGeometry[] = [];
  const cord = 0x4b3f3a;

  // Three stilts: shin bones with swollen heads, ridged like the real thing, each on a splay of three toes.
  const STILT = 0xae9f7e;
  const legs: Array<[Vec3, Vec3, Vec3, number]> = [
    [[-0.42, 1.93, -0.02], [-0.86, 1.05, 0.3], [-0.78, 0.07, 0.5], 1],
    [[0.44, 1.8, -0.02], [0.78, 0.95, 0.24], [0.86, 0.07, 0.36], 1.1],
    [[0.02, 1.85, -0.38], [0.14, 0.95, -0.82], [0.04, 0.07, -0.92], 1],
  ];
  legs.forEach(([hip, mid, foot, k], i) => {
    const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const radii = [0.13, 0.17, 0.085, 0.06, 0.062, 0.058, 0.075, 0.125, 0.1].map((q) => q * k);
    parts.push(finish(strand([hip, lerp(hip, mid, 0.35), mid, lerp(mid, foot, 0.7), foot], radii, { sides: 6, rings: 8, flute: 0.24, twist: 0.1, cut: true }), bone(i + 2, 0.55, STILT), 30));
    // A cuff of bronze where the bone was mended.
    const at = lerp(mid, foot, 0.42), down: Vec3 = [foot[0] - mid[0], foot[1] - mid[1], foot[2] - mid[2]];
    if (i < 2) parts.push(stand(finish(loft([0.075, 0.105, 0.1, 0.07].map((q, n) => around(6, (a) => [Math.cos(a) * q, n * 0.05 + 0.015 * Math.cos(a * 2 + i), Math.sin(a) * q])), (n) => [0.5, 1.4, 0.9, 0.5][n]), surface({ base: 0x6b5230, mottle: 0x3c6a5e, mottleSize: 12 }), 34), at, down, [0, 0, 1]));
    const out = Math.atan2(foot[0], foot[2]);
    for (const s of [-0.75, 0, 0.8]) parts.push(finish(strand([[foot[0], 0.09, foot[2]], [foot[0] + Math.sin(out + s) * 0.12, 0.1, foot[2] + Math.cos(out + s) * 0.12], [foot[0] + Math.sin(out + s) * 0.25, 0, foot[2] + Math.cos(out + s) * 0.25]], [0.06, 0.05, 0.006], { sides: 3, rings: 2 }), fade(BONE_DARK, BONE_LIGHT, near([foot[0], 0.09, foot[2]], 0.24)), 40));
  });

  // The yoke the bells hang from: a hip bone worn thin in the middle, with broken pinnacles still standing on it.
  parts.push(finish(strand([[-0.52, 1.95, 0.04], [-0.3, 2.06, -0.08], [0, 1.99, -0.16], [0.28, 2.0, -0.12], [0.52, 1.84, 0.02]], [0.13, 0.17, 0.1, 0.085, 0.13, 0.08, 0.09, 0.15, 0.12], { sides: 6, rings: 8, flute: 0.2, cut: true }), bone(6, 0, STILT), 30));
  for (const [x, y, z, dx, dz, h, w] of [[-0.46, 2.0, -0.04, -0.2, -0.22, 0.42, 0.1], [-0.3, 2.1, -0.12, -0.08, -0.26, 0.38, 0.085], [-0.6, 1.92, 0.06, -0.24, -0.06, 0.24, 0.075], [0.3, 2.02, -0.14, 0.1, -0.22, 0.32, 0.08], [0.5, 1.9, -0.04, 0.2, -0.12, 0.17, 0.09]]) {
    parts.push(finish(strand([[x, y, z], [x + dx * 0.35, y + h * 0.55, z + dz * 0.65], [x + dx, y + h, z + dz * 0.8]], [w, w * 0.62, 0.008], { sides: 4, rings: 2, flat: 0.7, up: [1, 0, 0.3] }), fade(BONE_DARK, BONE_LIGHT, near([x, y, z], h * 1.05)), 34));
  }

  // The spine climbs behind the bells and bows over them, one long thorn per vertebra.
  const spine: Array<[Vec3, Vec3, number]> = [[[0.01, 1.45, -0.53], [0, 1, 0.0], 0.14], [[0, 1.71, -0.5], [0, 1, 0.25], 0.15], [[-0.01, 1.96, -0.38], [0, 0.85, 0.55], 0.16]];
  spine.forEach(([at, up, s], i) => {
    const seg = [finish(loft([around(6, (a) => [Math.cos(a) * s, -s * 0.75, Math.sin(a) * s * 0.85]), around(6, (a) => [Math.cos(a) * s * 0.72, 0, Math.sin(a) * s * 0.65]), around(6, (a) => [Math.cos(a) * s * 1.05, s * 0.75, Math.sin(a) * s * 0.9]), [[0, s * 0.8, 0]]], (j) => [0.8, 0.5, 1.2, 0.7][j]), bone(i + 9, 0, STILT), 36)];
    seg.push(finish(strand([[0, 0.02, -s * 0.5], [0, s * 0.5, -s * 1.8], [0, s * 0.2, -s * 2.7]], [s * 0.45, s * 0.3, 0.008], { sides: 4, rings: 2, flat: 0.55, up: [1, 0, 0] }), fade(BONE_DARK, BONE_LIGHT, (p) => -p.z / (s * 2.6)), 36));
    parts.push(stand(join(seg), at, up, [0, -up[2], up[1]]));
  });

  // Ribs close around the bells like fingers. The last one on the right is a stump.
  for (const [s, y, w, len] of [[-1, 1.74, 0.6, 1], [1, 1.7, 0.56, 1], [-1, 1.46, 0.56, 1], [1, 1.44, 0.54, 0.62], [-1, 1.2, 0.46, 0.8]]) {
    const full: Vec3[] = [[0.05 * s, y, -0.5], [w * 0.82 * s, y + 0.05, -0.42], [w * 1.08 * s, y - 0.06, -0.02], [w * 0.98 * s, y - 0.24, 0.34], [w * 0.66 * s, y - 0.36, 0.58]];
    const cut = len < 0.7;
    parts.push(finish(strand(cut ? full.slice(0, 3) : full, cut ? [0.05, 0.055, 0.045] : [0.05, 0.055, 0.05, 0.042, 0.01], { sides: 4, rings: cut ? 2 : 5, flat: 0.62, cut }), fade(BONE_DARK, BONE, (p) => (p.z + 0.5) * 2.2, 3), 40));
  }
  // Mourning cloth, wound on the yoke and left to rot.
  const shroud = fade(0x4a3a5e, 0x1f1a30, (p) => (1.95 - p.y) * 1.3, 4);
  parts.push(cloth(3, 3, (u, v) => [0.36 + u * 0.24 + v * 0.1, 1.98 - 0.1 * u - v * [0.8, 0.5, 0.72, 0.45][Math.round(u * 3)], 0.13 - 0.05 * u + 0.1 * v], [0, 0, 0.03], shroud));
  parts.push(cloth(3, 3, (u, v) => [-0.2 + u * 0.36, 2.13 - 0.06 * u - v * [0.3, 0.52, 0.34, 0.24][Math.round(u * 3)], 0.02 + 0.1 * Math.sin(v * 2.2)], [0, 0, 0.03], shroud));

  // The bells, local to the yoke. The great one is cracked, and two holes in it look like sockets.
  const bells: THREE.BufferGeometry[] = [];
  const H = 1.04, W = 0.5, lean = -0.3;
  const great = [bell(H, W, 12, GREAT_BELL, (a) => bump(a, 1.1, 0.42), 3)];
  /** On the great bell's wall, `out` meters above it. */
  const wall = (x: number, y: number, out: number): Vec3 => {
    const v = -y / H, R = W * (v < 0.62 ? 0.61 : 0.61 + (v - 0.62) * 0.75) + out;
    return [x, y, Math.sqrt(Math.max(0.01, R * R - x * x))];
  };
  // A torn hole, and what looks out of it: narrow under a heavy brow, wide below.
  const eyes: THREE.BufferGeometry[] = [];
  const socket = (x: number, y: number, w: number, h: number, slant: number): THREE.BufferGeometry => {
    const at = (k: number, out: number) => around(8, (a, j) => {
      const q = k * (0.7 + 0.65 * noise3(j * 1.9, x * 9 + 3, 1)), up = Math.sin(a);
      return wall(x + Math.cos(a) * w * q, y + up * h * q * (up > 0 ? 0.62 : 1) + Math.cos(a) * w * q * slant, out);
    });
    eyes.push(white(loft([at(0.46, 0.012), [wall(x, y, 0.024)]])));
    return finish(loft([at(1.36, -0.02), at(1.12, 0.045), at(0.98, 0.035), at(0.92, 0.004), [wall(x, y, 0.004)]], (i) => [0.7, 1.8, 1, 0.08, 0.04][i]), surface({ base: 0x6b5230, mottle: 0x3f6a5c, mottleSize: 9 }), 40);
  };
  great.push(socket(-0.145, -0.47, 0.115, 0.15, -0.55), socket(0.145, -0.49, 0.095, 0.115, 0.5));
  // The crack that silenced it, from the broken lip up between the sockets.
  for (const [a, b, w] of [[[0.2, -0.86], [0.03, -0.66], 0.07], [[0.05, -0.68], [0.0, -0.38], 0.05]] as Array<[[number, number], [number, number], number]>) great.push(finish(leaf(wall(a[0], a[1], 0.01), wall(b[0], b[1], 0.012), w, [0, 0, 1], 0, 0.15), 0x120e12, 20));
  // The loop it hangs by.
  great.push(finish(strand([[-0.1, -0.03, 0], [-0.08, 0.14, 0], [0.08, 0.14, 0], [0.1, -0.03, 0]], [0.045, 0.045, 0.045, 0.045], { sides: 4, rings: 4, cut: true }), surface({ base: 0x7a6038, mottle: 0x35584e, mottleSize: 9 }), 50));
  bells.push(...great.map((g) => put(g, [0, 0.0, 0.05], [lean, 0, 0])));
  // The clapper: a finger bone with a swollen knuckle, showing below the lip like a tongue.
  bells.push(finish(strand([[0, -0.6, 0.22], [0.02, -1.0, 0.34], [0.01, -1.18, 0.38]], [0.04, 0.034, 0.055], { sides: 5, rings: 2 }), bone(4), 50));
  const small: Array<[Vec3, number, number, Vec3]> = [[[-0.6, -0.5, 0.3], 0.36, 0.18, [-0.15, 0, -0.1]], [[0.6, -0.28, 0.24], 0.25, 0.13, [-0.1, 0, 0.12]], [[0.62, -0.74, 0.3], 0.2, 0.1, [-0.2, 0, 0.1]]];
  for (const [at, h, r, rot] of small) {
    bells.push(put(bell(h, r, 7, SMALL_BELL, () => 0, at[0] * 10 + 7), at, rot));
    bells.push(finish(strand([[at[0] * 0.95, 0.1, at[2] * 0.3], [at[0], at[1] + 0.02, at[2]]], [0.02, 0.02], { sides: 3, rings: 1, cut: true }), cord, 60));
  }

  const lit = [
    ...eyes.map((g) => put(g, [0, 0, 0.05], [lean, 0, 0])),
    white(put(blob([0.095, 0.12, 0.095], { detail: 0, lump: 0.3, seed: 2 }), [0.01, -1.22, 0.4])),
    ...small.map(([at, h, r]) => white(leaf([at[0], at[1] - h * 0.8, at[2] + 0.02], [at[0], at[1] - h * 1.35, at[2] + 0.03], r * 0.75, [0, 0.3, 1], 0, 0.5))),
  ];
  return { flesh: join(parts), bells: join(bells), lit: join(lit) };
}

/**
 * Bone Carillon: a bell tower that grew a rib cage. Three bone stilts under a snapped yoke, a spine bowed over it, and
 * ribs closed around a cracked bell whose holes look back at you; the clapper hangs out of it like a tongue.
 */
export function carillon(color: number, accent: number): ModelRig {
  const g = sculpted(`carillon ${color}`, () => carillonPieces());
  const r = rig(2.3);
  const flesh = hide();
  const glow = glowMat(accent, 2.4);
  track(r, flesh, glow);
  r.glow.push(glow);
  r.body.add(mesh(g.flesh, flesh));
  hinge(r, 'swing', [0, 1.72, 0], g.bells, flesh);
  r.parts.swing.add(mesh(g.lit, glow));
  return r;
}

// ---------------------------------------------------------------- Vertebra Crawler

/** One link of the crawler's back: where it sits, which way it climbs, and how big it is. */
interface Link { at: Vec3; rise: number; size: number; legs?: readonly [left: number, right: number]; blade?: number }

/** The crawler's own bone is stained dark, so its marrow and its skull stand out. */
const STAINED = 0x9b8560;

/** A vertebra: a dried, sinewy core, a swept thorn above and a wing on each side. */
function vertebra(l: Link, seed: number): THREE.BufferGeometry {
  const s = l.size;
  const core = finish(loft([[[0, 0, -s * 0.72]], around(6, (a) => [Math.cos(a) * s * 0.7, Math.sin(a) * s * 0.72, -s * 0.6]), around(6, (a) => [Math.cos(a) * s * 0.52, Math.sin(a) * s * 0.55, 0]), around(6, (a) => [Math.cos(a) * s * 0.78, Math.sin(a) * s * 0.8, s * 0.6]), [[0, 0, s * 0.7]]], (i) => [0.5, 1.2, 0.6, 1.3, 0.5][i]),
    surface({ base: 0x5a4032, mottle: 0x2c2024, mottleSize: 8, seed }), 40);
  // The arch: seen from above, a chevron of bone whose wings sweep back and whose keel rises into a thorn.
  const w = s * 1.3, top = s * (l.blade ?? 1.9);
  const arch = finish(loft([
    [[0, s * 0.92, s * 0.42]],
    [[-s * 0.6, s * 0.5, s * 0.22], [-s * 0.24, s * 1.0, s * 0.24], [s * 0.24, s * 1.0, s * 0.24], [s * 0.6, s * 0.5, s * 0.22], [0, s * 0.3, s * 0.15]],
    [[-w, s * 0.62, -s * 0.5], [-s * 0.2, s * 1.05, -s * 0.12], [s * 0.2, s * 1.05, -s * 0.12], [w, s * 0.62, -s * 0.5], [0, s * 0.3, -s * 0.2]],
    [[-s * 0.55, s * 0.52, -s * 0.34], [-s * 0.13, top * 0.86, -s * 0.62], [s * 0.13, top * 0.86, -s * 0.62], [s * 0.55, s * 0.52, -s * 0.34], [0, s * 0.3, -s * 0.3]],
    [[0, top * 1.05, -s * 1.15], [0, top * 0.9, -s * 0.95], [0, top * 0.6, -s * 0.72], [0, s * 0.4, -s * 0.4], [0, s * 0.3, -s * 0.3]],
  ], (i, j) => (i === 0 ? 1.2 : i === 4 ? (j < 2 ? 1.5 : 0.3) : j === 4 ? 0.3 : i === 3 ? (j % 3 ? 1.2 : 0.45) : i === 2 ? (j % 3 ? 0.55 : 1.6) : 1)), bone(seed, 0, STAINED), 34);
  return put(join([core, arch]), l.at, [-l.rise, 0, 0]);
}

/** A rib that learned to walk: out and up from its link, then down to a point. `swing` puts the foot forward or back. */
function ribLeg(l: Link, s: number, swing: number, seed: number): THREE.BufferGeometry {
  const [x, y, z] = l.at, k = l.size / 0.17;
  const root: Vec3 = [x + s * l.size * 0.5, y, z];
  return finish(strand([root, [x + s * 0.27 * k, y + 0.1 * k, z + swing * 0.35], [x + s * 0.42 * k, y * 0.62, z + swing * 0.8], [x + s * 0.43 * k, 0, z + swing * 1.25]], [0.05 * k, 0.05 * k, 0.042 * k, 0.008], { sides: 4, rings: 5, flat: 0.62, seed }),
    fade(0x4a3626, BONE, (p) => 1 - p.y / (y + 0.05), seed), 40);
}

/** The marrow burning in the gap between two links, high enough to show from above. */
const marrow = (a: Link, b: Link): THREE.BufferGeometry => {
  const s = Math.min(a.size, b.size);
  const mid = (k: number) => a.at[k] * 0.56 + b.at[k] * 0.44;
  return white(put(blob([s * 0.98, s * 0.95, s * 0.36], { detail: 0, lump: 0.35, seed: 3 }), [mid(0), mid(1) + s * 0.3, mid(2) - s * 0.05], [-(a.rise + b.rise) / 2, 0, 0]));
};

function spinePieces(links: Link[], tail: Vec3[]): { bones: THREE.BufferGeometry[]; lit: THREE.BufferGeometry[] } {
  const bones: THREE.BufferGeometry[] = [], lit: THREE.BufferGeometry[] = [];
  links.forEach((l, i) => {
    bones.push(vertebra(l, i + 2));
    if (l.legs) for (const s of [-1, 1]) bones.push(ribLeg(l, s, l.legs[s < 0 ? 0 : 1], i * 2 + s));
    if (i > 0) lit.push(marrow(links[i - 1], l));
  });
  bones.push(finish(strand(tail, [links[links.length - 1].size * 0.6, 0.05, 0.03, 0.006], { sides: 5, rings: 5, knots: 0.6, seed: 4 }), fade(BONE_DARK, BONE_LIGHT, (p) => p.y * 1.6), 34));
  return { bones, lit };
}

function crawlerPieces(): Pieces {
  const links: Link[] = [
    { at: [0.03, 0.4, 0.56], rise: 0.25, size: 0.15, legs: [0.12, 0.2], blade: 1.8 },
    { at: [0.06, 0.45, 0.32], rise: 0.12, size: 0.175, legs: [-0.02, 0.1], blade: 2.0 },
    { at: [0.05, 0.47, 0.06], rise: -0.02, size: 0.18, legs: [0.1, -0.08], blade: 1.95 },
    { at: [0.0, 0.43, -0.18], rise: -0.22, size: 0.16, legs: [-0.12, 0.04], blade: 1.8 },
    { at: [-0.05, 0.35, -0.38], rise: -0.4, size: 0.13, legs: [-0.02, -0.12], blade: 1.7 },
  ];
  const { bones, lit } = spinePieces(links, [[-0.06, 0.3, -0.47], [-0.12, 0.2, -0.56], [-0.2, 0.26, -0.6], [-0.27, 0.42, -0.54]]);

  // The skull: a long wedge carried low, eyeless under a strip of burial linen. Side 0 is its left, 3 the chin, 9 the brow.
  const S = 12;
  const at = (y: number, z: number, a: number, b: number): Ring => [0.01, y, z, Math.PI / 2 + 0.35, a, b];
  // Per ring: how far the cheek bones, the brow line and the bridge of the nose stand out.
  const skull: Array<[Ring, number[], number[]]> = [
    [at(0.45, 0.66, 0.1, 0.09), [], []],
    [at(0.47, 0.74, 0.18, 0.13), [1, 0.92, 0.9, 0.95, 0.9, 0.92, 1, 1.05, 1.08, 0.92, 1.08, 1.05], [1, 0.6, 0.6, 0.6, 0.6, 0.6, 1, 1.1, 1.15, 0.7, 1.15, 1.1]],
    [at(0.42, 0.88, 0.19, 0.12), [1.06, 0.9, 0.8, 0.8, 0.8, 0.9, 1.06, 0.98, 0.98, 1.0, 0.98, 0.98], []],
    [at(0.38, 0.95, 0.15, 0.1), [1.16, 0.9, 0.8, 0.8, 0.8, 0.9, 1.16, 0.8, 0.88, 1.18, 0.88, 0.8], [1.35, 0.7, 0.5, 0.5, 0.5, 0.7, 1.35, 0.4, 0.75, 1.3, 0.75, 0.4]],
    [at(0.33, 1.04, 0.085, 0.08), [1.02, 0.9, 0.85, 0.85, 0.85, 0.9, 1.02, 0.95, 1.0, 1.15, 1.0, 0.95], [1, 0.6, 0.5, 0.5, 0.5, 0.6, 1, 0.95, 1.1, 1.4, 1.1, 0.95]],
    [at(0.275, 1.14, 0.05, 0.045), [], [1.2, 0.7, 0.5, 0.5, 0.5, 0.7, 1.2, 1.1, 1, 0.9, 1, 1.1]],
  ];
  bones.push(finish(loft([...skull.map(([r, k]) => around(S, (a, j) => on(r, a, k[j] ?? 1))), [[0.01, 0.26, 1.15]]], (i, j) => skull[i]?.[2][j] ?? 0.8), surface({ base: BONE_LIGHT, mottle: BONE, mottleSize: 9, seed: 3 }), 30));
  // Nostrils and an old crack, cut dark into the pale bone.
  for (const s of [-1, 1]) bones.push(finish(leaf([0.01 + 0.04 * s, 0.455, 1.0], [0.01 + 0.022 * s, 0.345, 1.14], 0.05, [0.3 * s, 0.8, 0.6], 0, 0.25), 0x1c1310, 20));
  const band = (r: Ring, k: number) => around(8, (a, j) => on(r, a, k * (j % 2 ? 0.97 : 1.04)));
  bones.push(finish(loft([band(at(0.45, 0.8, 0.18, 0.13), 1.0), band(at(0.45, 0.81, 0.19, 0.135), 1.12), band(at(0.41, 0.91, 0.175, 0.115), 1.16), band(at(0.4, 0.92, 0.16, 0.1), 0.95)], (i, j) => (i === 0 || i === 3 ? 0.4 : j % 2 ? 0.7 : 1.15)), surface({ base: 0x3f3350, mottle: 0x231d30, mottleSize: 9 }), 34));
  // Its loose ends trail off the side of the head.
  bones.push(cloth(2, 3, (u, v) => [0.17 + v * 0.2, 0.46 - v * v * 0.2 - u * 0.07, 0.84 - v * 0.24 - u * 0.02], [0.02, 0.02, 0], fade(0x4a3c5c, 0x231d30, (p) => (p.x - 0.17) * 4)));
  // Horns: one full curl, one broken off.
  const grown = fade(0x4a3a30, 0xc9b48a, near([0, 0.5, 0.76], 0.62), 5), along = near([0, 0.5, 0.76], 1);
  // Growth rings: every second ring of the horn is darker.
  const horn: Paint = (p, n, out) => { grown(p, n, out); out.multiplyScalar(0.85 + 0.4 * Math.sin(along(p) * 52)); };
  bones.push(finish(strand([[-0.1, 0.52, 0.76], [-0.26, 0.68, 0.68], [-0.45, 0.7, 0.58], [-0.55, 0.56, 0.64], [-0.51, 0.42, 0.79], [-0.38, 0.42, 0.88]], [0.092, 0.066, 0.074, 0.052, 0.056, 0.036, 0.034, 0.018, 0.004], { sides: 5, rings: 8, seed: 2 }), horn, 30));
  bones.push(finish(strand([[0.12, 0.52, 0.76], [0.26, 0.63, 0.72], [0.35, 0.66, 0.62]], [0.092, 0.066, 0.074, 0.04], { sides: 5, rings: 3, cut: true, seed: 6 }), horn, 30));
  // A split jaw and a few long teeth.
  for (const s of [-1, 1]) bones.push(finish(strand([[0.13 * s, 0.33, 0.78], [0.13 * s, 0.17, 0.92], [0.05 * s, 0.13, 1.1]], [0.045, 0.035, 0.01], { sides: 4, rings: 3 }), fade(BONE_DARK, BONE_LIGHT, (p) => (p.z - 0.78) * 3), 40));
  for (const [x, z, l] of [[-0.075, 1.07, 0.1], [0.085, 1.06, 0.13], [-0.1, 0.98, 0.08], [0.11, 0.97, 0.07]]) bones.push(finish(strand([[x, 0.28, z], [x * 1.1, 0.28 - l, z + 0.03]], [0.024, 0.004], { sides: 3, rings: 1 }), BONE_LIGHT, 20));
  lit.push(marrow(links[0], { at: [0.02, 0.43, 0.7], rise: 0, size: 0.13 }));
  return { flesh: join(bones), lit: join(lit) };
}

function halfPieces(): Pieces {
  const links: Link[] = [
    { at: [0.02, 0.34, 0.2], rise: 0.3, size: 0.165, legs: [0.14, 0.04], blade: 1.6 },
    { at: [0.0, 0.34, -0.05], rise: -0.05, size: 0.155, legs: [-0.05, 0.08], blade: 1.8 },
    { at: [-0.04, 0.27, -0.27], rise: -0.35, size: 0.125, legs: [0.02, -0.12], blade: 1.7 },
  ];
  const { bones, lit } = spinePieces(links, [[-0.05, 0.22, -0.36], [-0.12, 0.12, -0.46], [-0.2, 0.18, -0.52], [-0.28, 0.32, -0.48]]);
  // The wound: marrow spilling out of the first link between shards of the one that is gone.
  lit.push(white(put(blob([0.125, 0.125, 0.12], { detail: 1, lump: 0.4, grain: 2.6, seed: 7 }), [0.02, 0.365, 0.35])));
  for (const [a, l] of [[0.2, 0.13], [1.1, 0.2], [2.0, 0.12], [2.9, 0.17], [4.0, 0.12], [5.3, 0.15]]) {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    bones.push(finish(strand([[0.02 + c * 0.11, 0.36 + s * 0.11, 0.25], [0.02 + c * 0.17, 0.37 + s * 0.17, 0.26 + l]], [0.05, 0.006], { sides: 4, rings: 1 }), fade(BONE_DARK, BONE_LIGHT, (p) => (p.z - 0.24) * 6), 30));
  }
  for (const [x, y, l] of [[-0.07, 0.06, 0.09], [0.06, 0.07, 0.12]]) bones.push(finish(strand([[0.02 + x * 1.2, 0.38 + y * 1.3, 0.24], [0.02 + x, 0.37 + y * 1.2, 0.4], [0.02 + x * 0.7, 0.3 + y * 0.5, 0.4 + l]], [0.026, 0.016, 0.005], { sides: 3, rings: 3 }), 0x3a2220, 50));
  return { flesh: join(bones), lit: join(lit) };
}

/**
 * Vertebra Crawler: a spine that kept walking. An arched ridge of thorned vertebrae on rib legs, lit marrow in every
 * joint, dragging a horned, blindfolded skull. With fewer than 5 segments it is the torn half: no skull, a raw lit end.
 */
export function crawler(color: number, accent: number, segments: number): ModelRig {
  const full = segments >= 5;
  const g = sculpted(`crawler ${full} ${color}`, full ? crawlerPieces : halfPieces);
  const r = rig(full ? 0.8 : 0.6);
  const flesh = hide();
  const glow = glowMat(accent, full ? 2.6 : 2);
  track(r, flesh, glow);
  r.glow.push(glow);
  r.body.add(mesh(g.flesh, flesh), mesh(g.lit, glow));
  return r;
}

// ---------------------------------------------------------------- Echo Thief

function echoThiefPieces(color: number): Pieces {
  const dark = tone(color, 1.3, 0x2c2850, 0.2), rag = tone(color, 2.2, 0x5a4a88, 0.3);
  const cloak = (seed: number): Paint => surface({ base: rag, mottle: dark, mottleSize: 5, seed, footHeight: 0.35, foot: 0x1c1830 });
  const wrap = surface({ base: 0x6a5f74, mottle: 0x2e2838, mottleSize: 14 });
  const parts: THREE.BufferGeometry[] = [];

  // The sack is the creature: gathered at the shoulder, swollen by what is inside, sagging behind the runner.
  const S = 14;
  const rings: Ring[] = [
    [0.0, 0.97, 0.27, -1.45, 0.12, 0.1], [0.0, 0.98, 0.18, -1.45, 0.06, 0.06], [-0.03, 0.98, 0.08, -1.45, 0.19, 0.17], [-0.06, 0.97, -0.07, -1.5, 0.34, 0.31],
    [-0.09, 0.91, -0.27, -1.7, 0.4, 0.36], [-0.09, 0.8, -0.44, -1.95, 0.33, 0.28], [-0.08, 0.7, -0.55, -2.2, 0.17, 0.14],
  ];
  const skinAt = (u: number, a: number, out = 0): Vec3 => {
    const i = Math.min(rings.length - 2, Math.floor(u)), f = u - i;
    const r = rings[i].map((v, k) => v + (rings[i + 1][k] - v) * f) as unknown as Ring;
    const lump = u > 2 ? 0.8 + 0.4 * noise3(Math.cos(a) * 2 + 4, u * 1.1, Math.sin(a) * 2 + 4, 8) : 1;
    return on(r, a, lump * (1 + out / r[4]));
  };
  const sackLight = new THREE.Color(0x8a6f86), sackDark = new THREE.Color(0x3a2c48);
  const gather = [0.35, 0, 0.25, 0.06, 0, 0.04, 0.1];
  parts.push(finish(loft([...rings.map((_, i) => around(S, (a, j) => skinAt(i, a, -(j % 2) * gather[i] * rings[i][4]))), [[-0.08, 0.66, -0.62]]], (i, j) => (i === 1 ? 0.45 : i === 0 ? 1.2 : i < 4 && j % 2 ? [1, 1, 0.55, 0.86][i] : 1.08)), (p, n, out) => {
    out.copy(sackDark).lerp(sackLight, Math.min(1, Math.max(0, 0.35 + n.y * 0.4 + (p.y - 0.8) * 0.8)));
    out.multiplyScalar(0.72 + noise3(p.x * 9 + 4, p.y * 9, p.z * 9 + 4, 3) * 0.55);
  }, 40));
  parts.push(finish(loft([around(7, (a) => on([0.0, 0.98, 0.2, -1.45, 0.08, 0.08], a)), around(7, (a) => on([0.0, 0.98, 0.17, -1.45, 0.1, 0.1], a)), around(7, (a) => on([0.0, 0.98, 0.14, -1.45, 0.08, 0.08], a))], (i) => [0.5, 1.2, 0.5][i]), 0xb59a6a, 40));
  // The stolen voices have worn mouths through the cloth.
  const lit: THREE.BufferGeometry[] = [];
  for (const [u, a, wu, wa, tilt] of [[3.3, 1.8, 0.8, 0.44, 0.35], [3.35, 0.62, 0.42, 0.24, -0.6], [4.1, 2.95, 0.5, 0.32, 0.3]]) {
    const lip = (k: number, out: number) => around(8, (t, j) => {
      const q = k * (0.85 + 0.3 * noise3(j * 1.7, a * 5 + 9, 2));
      const x = Math.cos(t) * q, y = Math.sin(t) * q;
      return skinAt(u + (y * Math.cos(tilt) + x * Math.sin(tilt)) * wu * 0.62, a + (x * Math.cos(tilt) - y * Math.sin(tilt)) * wa, out);
    });
    parts.push(finish(loft([lip(1.5, -0.03), lip(1.22, 0.04), lip(0.95, 0.028), lip(0.8, -0.01), [skinAt(u, a, -0.03)]], (i) => [0.7, 1.35, 0.7, 0.1, 0.05][i]), surface({ base: 0x9a7a92, mottle: 0x4a3858, mottleSize: 9 }), 45));
    lit.push(white(loft([lip(0.68, 0.0), [skinAt(u, a, 0.03)]])));
  }

  // Someone tried to sew the widest one shut.
  for (const [u, a] of [[3.12, 1.62], [3.42, 1.95]]) parts.push(finish(strand([skinAt(u - 0.42, a + 0.12, 0.02), skinAt(u, a, 0.05), skinAt(u + 0.42, a - 0.12, 0.02)], [0.013, 0.011, 0.013], { sides: 3, rings: 2, cut: true }), 0xd9c08c, 50));

  // The runner: hardly there. A bent back, a hood, and legs caught mid-stride.
  parts.push(finish(loft([[0.05, 0.44, -0.12, 0.25, 0.13, 0.12], [0.05, 0.58, -0.06, 0.6, 0.12, 0.11], [0.05, 0.75, 0.07, 0.8, 0.15, 0.12], [0.05, 0.86, 0.18, 1.0, 0.12, 0.11], [0.05, 0.92, 0.26, 1.1, 0.08, 0.08]].map((r) => around(8, (a, j) => on(r as unknown as Ring, a, j % 2 ? 0.84 : 1.05))), (_, j) => (j % 2 ? 0.6 : 1.1)), cloak(2), 36));
  for (const k of [0, 1, 2, 3]) {
    const a = 0.3 + k * 0.85;
    parts.push(finish(leaf([0.05 + Math.cos(a) * 0.1, 0.52, -0.1 + Math.sin(a) * 0.1], [0.05 + Math.cos(a) * 0.2, 0.24 + (k % 2) * 0.08, -0.1 + Math.sin(a) * 0.2], 0.14, [Math.cos(a), 0, Math.sin(a)]), cloak(3), 30));
  }
  for (const [hip, knee, ankle, toe] of [
    [[0.11, 0.48, -0.08], [0.2, 0.4, 0.2], [0.17, 0.12, 0.1], [0.2, 0.0, 0.32]],
    [[-0.02, 0.48, -0.14], [-0.16, 0.28, 0.0], [-0.17, 0.17, -0.34], [-0.2, 0.0, -0.24]],
  ] as Vec3[][]) {
    parts.push(finish(strand([hip, knee, ankle], [0.075, 0.055, 0.034], { sides: 5, rings: 5, knots: 0.25 }), wrap, 45));
    parts.push(finish(strand([[ankle[0], ankle[1] + 0.03, ankle[2] - 0.02], [(ankle[0] + toe[0]) / 2, toe[1] + 0.07, (ankle[2] + toe[2]) / 2], toe], [0.04, 0.045, 0.012], { sides: 4, rings: 2 }), dark, 50));
  }
  // One hand holds the sack shut, the other is already in your pocket.
  const skin = (at: Vec3, reach: number): Paint => fade(0x8f86a0, 0xe4dcee, near(at, reach));
  parts.push(finish(strand([[0.14, 0.84, 0.16], [0.4, 0.7, 0.16], [0.33, 0.6, 0.46]], [0.075, 0.05, 0.034], { sides: 5, rings: 5 }), wrap, 45));
  parts.push(...fingers([0.33, 0.6, 0.45], [-0.1, -0.35, 0.95], [1, 0.2, 0], [0, -1, -0.1], 0.27, 0.021, skin));
  parts.push(finish(strand([[-0.05, 0.84, 0.16], [-0.36, 0.76, 0.24], [-0.13, 0.96, 0.24]], [0.07, 0.048, 0.034], { sides: 5, rings: 5 }), wrap, 45));
  parts.push(...fingers([-0.13, 0.98, 0.23], [0.7, 0.65, 0.1], [0, 0.1, -1], [0.4, -1, 0], 0.17, 0.021, skin, 3));

  // The hood, and the face it took from someone: too large, tied on crooked, cracked from brow to cheek.
  const H: Vec3 = [0.07, 0.93, 0.36];
  parts.push(finish(loft([[0.05, 0.85, 0.16, 0.9, 0.12, 0.12], [0.06, 0.95, 0.24, 0.95, 0.17, 0.16], [0.07, 0.96, 0.34, 1.0, 0.16, 0.17], [0.07, 0.95, 0.4, 1.0, 0.13, 0.15], [0.07, 0.95, 0.36, 1.0, 0.09, 0.1]].map((r) => around(10, (a, j) => on(r as unknown as Ring, a, j % 2 ? 0.92 : 1.04))), (i, j) => (i === 4 ? 0.2 : j % 2 ? 0.7 : 1.15)), cloak(5), 36));
  const mask: THREE.BufferGeometry[] = [];
  const M = 12;
  const face = (k: number, z: number, jaw = 1) => around(M, (a) => {
    const c = Math.cos(a), s = Math.sin(a);
    return [c * 0.145 * k * (s < 0 ? 1 - 0.28 * jaw * s * s : 1), s * 0.19 * k * (s < 0 ? 1.08 : 0.95), z - 0.05 * c * c * k * k] as Vec3;
  });
  mask.push(finish(loft([face(0.9, -0.03), face(1, 0.0), face(0.82, 0.045), face(0.42, 0.06), [[0, 0.0, 0.095]]], (i, j) => (i === 0 ? 0.45 : i === 1 ? 1.1 : i === 3 && (j === 0 || j === 6) ? 0.8 : 1)), surface({ base: 0xf0e8dc, mottle: 0xb8a8b0, mottleSize: 8 }), 28));
  mask.push(finish(strand([[0.0, 0.1, 0.055], [0.005, 0.0, 0.1], [0.0, -0.045, 0.1]], [0.012, 0.028, 0.02], { sides: 4, rings: 2 }), 0xf2eadf, 50));
  // The slit is carved through; the crack and the closed mouth are only stained.
  mask.push(finish(leaf([-0.125, 0.045, 0.035], [0.12, 0.05, 0.035], 0.085, [0, 0, 1], 0.12, 0.25), 0x1a1424, 30));
  mask.push(finish(leaf([-0.05, -0.1, 0.05], [0.055, -0.095, 0.05], 0.035, [0, 0, 1], 0.1, 0.4), 0x5a3a4c, 30));
  mask.push(finish(leaf([0.05, 0.17, 0.02], [0.085, -0.06, 0.038], 0.022, [0.4, 0, 1], 0.08, 0.6), 0x2a2034, 30));
  const wear = (g: THREE.BufferGeometry) => put(g, [H[0], H[1] + 0.03, H[2] + 0.06], [-0.62, 0.0, 0.2]);
  parts.push(...mask.map(wear));
  lit.push(wear(white(leaf([-0.1, 0.046, 0.055], [0.1, 0.05, 0.055], 0.042, [0, 0, 1], 0.13, 0.5))));

  // The cloak: two torn tails that hang from the right shoulder, clear of the sack. Local to its pivot.
  const tail = fade(tone(rag, 1.3, 0x6a5470, 0.45), 0x352a4e, (p) => -p.y * 1.5, 4);
  const cape = [
    cloth(5, 4, (u, v) => [0.14 + 0.26 * Math.min(1, v * 2.4) + (u - 0.5) * (0.1 + 0.16 * v), 0.02 - v * 0.72 * (v > 0.7 ? [0.72, 1.0, 0.8, 1.08, 0.74, 0.9][Math.round(u * 5)] : 1), 0.26 - 0.2 * v - (u - 0.5) * (0.12 + 0.3 * v) + (Math.round(u * 5) % 2) * 0.035], [0.02, 0, 0.03], tail),
    cloth(4, 3, (u, v) => [-0.32 + u * 0.36, -0.36 - v * [0.3, 0.46, 0.34, 0.5, 0.32][Math.round(u * 4)], -0.06 - v * 0.16 + (Math.round(u * 4) % 2) * 0.035], [0, 0, 0.03], tail),
  ];
  return { flesh: join(parts), cape: join(cape), lit: join(lit) };
}

/**
 * Echo Thief: a runner wearing someone else's face. A thin, wrapped body bent under a swollen sack whose stolen voices
 * have worn glowing mouths through the cloth; one long hand is already reaching.
 */
export function echoThief(color: number, accent: number): ModelRig {
  const g = sculpted(`echoThief ${color}`, () => echoThiefPieces(color));
  const r = rig(1.3);
  const flesh = hide();
  const glow = glowMat(accent, 3.4);
  track(r, flesh, glow);
  r.glow.push(glow);
  r.body.add(mesh(g.flesh, flesh), mesh(g.lit, glow));
  hinge(r, 'cape', [0, 0.95, -0.2], g.cape, flesh);
  return r;
}
