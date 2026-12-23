import * as THREE from 'three';
import { flatSpinner, mesh, rig, track, type ModelRig } from '../models';
import { finish, hide, loft, strand, tone } from './anatomy';
import { addDrift } from './drift';
import { around, level, light, white } from './ruins';
import { join, noise3, sculpted, surface, type Paint, type Pieces, type Vec3 } from '../sculpt';

/**
 * The Hollow Sovereign (docs/visual-overhaul/CREATURE_REDESIGN.md §6): a crown and a mantle woven for a king who was
 * never finished. Neither has a body: the Crown wears the outline of a head drawn in thread, the Mantle stands around a
 * loom. Put together, the Crown would sit where the Mantle has nothing. Models face +z.
 */
type Geo = THREE.BufferGeometry;

const IRON = 0x575468, IRON_DARK = 0x24222e;
const BONE = 0xd8ccc0, BONE_DARK = 0x857a78;
const LINEN = 0xb8aca4;
/** Thread of the Forest, the Catacombs, the Citadel, the Ruins and the Void, as in the room (kits/prisonKit.ts). */
const STOLEN = [0x5d6e5c, 0x988c80, 0x7c5058, 0x566a88, 0x6c6090] as const;

const iron = (seed: number, k = 1): Paint => surface({ base: tone(IRON, k), mottle: tone(IRON_DARK, k), mottleSize: 5, edge: 0.6, seed });
const bone = (seed: number): Paint => surface({ base: BONE, mottle: BONE_DARK, mottleSize: 6, edge: 0.25, seed });
const thread = (color: number, seed: number): Paint => surface({ base: color, mottle: tone(color, 0.55), mottleSize: 9, seed });
const line = (path: readonly Vec3[], r: number, color: number, seed: number, rings = (path.length - 1) * 2, sides = 3): Geo => finish(strand(path, [r, r, r * 0.8], { sides, rings }), thread(color, seed), 70);
const live = (path: readonly Vec3[], r: number, rings = (path.length - 1) * 2): Geo => white(strand(path, [r, r, r * 0.8], { sides: 3, rings }));
/** Point at angle `a` (0 is +x, a quarter turn is +z), `r` from the axis. */
const polar = (a: number, r: number, y: number, rz = r): Vec3 => [Math.cos(a) * r, y, Math.sin(a) * rz];

/** A bobbin along y, `h` tall, centered on the origin. */
const bobbin = (h: number, color: number, seed: number): Geo => {
  const r = h * 0.3, l = (y: number, q: number) => level(7, y * h, q);
  return finish(loft([[[0, -h / 2, 0]], l(-0.5, r), l(-0.4, r), l(-0.38, r * 0.55), l(0, r * 0.85), l(0.38, r * 0.55), l(0.4, r), l(0.5, r), [[0, h / 2, 0]]], (i) => (i > 2 && i < 6 ? new THREE.Color(color).multiplyScalar(i === 4 ? 1.25 : 0.7) : 1)), iron(seed, 1.3), 30);
};

/** A knot of light: `turns` loops of thread around a lump. */
function knot(r: number, turns: number, squash = 1): Geo {
  const p: Geo[] = [loft([[[0, r * 0.8, 0]], level(8, r * 0.5, r * 0.62), level(8, 0, r * 0.8), level(8, -r * 0.5, r * 0.62), [[0, -r * 0.8, 0]]])];
  for (let k = 0; k < turns; k++) {
    const tilt = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(k * 1.1 + 0.3, k * 2.0, k * 0.7));
    p.push(strand(Array.from({ length: 9 }, (_, i): Vec3 => { const a = (i / 8) * Math.PI * 2; return [Math.cos(a) * r * 0.86, Math.sin(a * 2 + k) * r * 0.12, Math.sin(a) * r * 0.86]; }), [r * 0.16, r * 0.16], { sides: 4, rings: 12, cut: true }).applyMatrix4(tilt));
  }
  return join(p.map(white)).scale(1, squash, 1);
}

// ---------------------------------------------------------------- the Crown

function crownPieces(color: number): Pieces {
  const body: Geo[] = [], lit: Geo[] = [];
  // The band runs from one side of the face, around the back, to the other: the front is open.
  const GAP = 0.52, from = Math.PI / 2 + GAP, span = Math.PI * 2 - GAP * 2, N = 26;
  const on = (u: number, r: number, y: number): Vec3 => polar(from + span * u, r, y);
  const plum = surface({ base: tone(color, 2.2, IRON, 0.6), mottle: tone(color, 1.0), mottleSize: 4, edge: 0.7, seed: 3 });
  body.push(finish(loft([
    [on(-0.035, 0.98, 2.54)],
    ...Array.from({ length: N + 1 }, (_, i): Vec3[] => { const u = i / N, w = 1 + 0.12 * Math.sin(u * Math.PI); return [on(u, 0.72, 2.36), on(u, 0.86, 2.34), on(u, 0.8, 2.44), on(u, 0.82, 2.5 + 0.1 * w), on(u, 0.9, 2.56 + 0.12 * w), on(u, 0.76, 2.58 + 0.12 * w)]; }),
    [on(1.035, 0.98, 2.54)],
  ], (_, j) => [0.4, 1.35, 0.75, 0.9, 1.5, 0.8][j]), plum, 28));
  // Tines: no two alike, taller toward the back, each a needle of bone set in an iron root.
  const tines = [0.42, 0.62, 0.5, 0.74, 0.6, 0.8, 0.55, 0.7, 0.46, 0.6, 0.38];
  tines.forEach((tall, i) => {
    const u = (i + 0.5) / tines.length, lean = 0.07 * Math.sin(i * 2.3), base = 2.62;
    body.push(finish(strand([on(u, 0.82, base - 0.12), on(u, 0.84, base + tall * 0.42)], [0.12, 0.05], { sides: 5, rings: 2, cut: true }), iron(10 + i, 1.15), 30));
    body.push(finish(strand([on(u, 0.84, base + tall * 0.3), on(u + lean * 0.3, 0.9, base + tall * 0.7), on(u + lean, 0.84, base + tall)], [0.05, 0.045, 0.004], { sides: 5, rings: 4 }), bone(30 + i), 34));
    // Thread strung between the tines, some of it still live.
    if (i) { const v = (i - 0.5) / tines.length, m = (u + v) / 2, y = base + Math.min(tall, tines[i - 1]) * 0.42; (i % 4 === 2 ? lit : body).push((i % 4 === 2 ? live : (p: Vec3[], r: number) => line(p, r, STOLEN[i % 5], 50 + i))([on(v, 0.85, y), on(m, 0.8, y - 0.07), on(u, 0.85, y)], 0.016)); }
  });
  // Bindings: where a thread was tied off on the band.
  for (let i = 0; i < 6; i++) { const u = 0.08 + i * 0.168; for (const d of [-0.012, 0.004]) body.push(finish(strand([on(u + d, 0.7, 2.4), on(u + d, 0.92, 2.36), on(u + d, 0.93, 2.68), on(u + d, 0.72, 2.7)], [0.024, 0.024], { sides: 4, rings: 5, cut: true }), thread(STOLEN[i % 5], 70 + i), 50)); }

  // Who is not there: threads fall from the band and draw a head, a neck and shoulders, and come loose below them.
  const M = 15;
  for (let i = 0; i < M; i++) {
    const u = (i + 0.5) / M, k = noise3(i * 2.7 + 1, 1, 2, 5), end = 0.62 + k * 0.45;
    const path = [on(u, 0.76, 2.38), on(u, 0.7, 2.1), on(u, 0.52, 1.78), on(u, 0.27, 1.52), on(u, 0.27, 1.36), on(u, 0.62, 1.2), on(u, 0.92, 1.0), on(u + 0.01, 0.95 + k * 0.08, end)];
    if (i % 5 === 2) lit.push(live(path, 0.018, 15)); else body.push(line(path, 0.026, i % 3 === 1 ? STOLEN[i % 5] : LINEN, 90 + i, 15));
  }
  for (const [y, r, a, b] of [[2.1, 0.7, 0.05, 0.95], [1.78, 0.52, 0, 1], [1.42, 0.26, -0.08, 1.08], [1.08, 0.82, 0.04, 0.96]]) body.push(line(Array.from({ length: 9 }, (_, i) => on(a + ((b - a) * i) / 8, r, y - 0.03 * Math.sin(i * 1.7))), 0.022, LINEN, 120 + r * 10, 16));

  // The ring of bobbins, in the plane its axle turns (flatSpinner): thread paid out from one to the next.
  const halo: Geo[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, b = a + Math.PI / 3, at = (t: number, r: number): Vec3 => [Math.cos(t) * r, Math.sin(t) * r, 0];
    halo.push(bobbin(0.26, STOLEN[i % 5], 140 + i).rotateZ(a - Math.PI / 2).translate(...at(a, 0.42)));
    halo.push(line([at(a, 0.34), at((a + b) / 2, 0.44), at(b, 0.34)], 0.014, LINEN, 150 + i, 4));
  }

  // Gauntlets: a cuff with no wrist in it and five needles held where fingers would be.
  const hand = (s: number): Geo => {
    const p: Geo[] = [];
    p.push(finish(loft([level(9, 0.12, 0.13, 0.1), level(9, 0.2, 0.17, 0.14), level(9, 0.44, 0.24, 0.2), level(9, 0.5, 0.27, 0.23), level(9, 0.5, 0.21, 0.17), level(9, 0.2, 0.1, 0.08), [[0, 0.14, 0]]], (i) => [0.7, 1, 1, 1.5, 0.5, 0.1, 0.1][i]), plum, 30));
    p.push(finish(loft([[[0, 0.1, 0.02]], around(6, (t) => [Math.cos(t) * 0.17, 0.02, 0.03 + Math.sin(t) * 0.07]), around(6, (t) => [Math.cos(t) * 0.19, -0.12, 0.05 + Math.sin(t) * 0.06]), [[0, -0.17, 0.05]]]), iron(160 + s, 1.2), 30));
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.085, thumb = i === (s > 0 ? 0 : 4), l = thumb ? 0.26 : 0.46 - Math.abs(i - 2) * 0.04;
      p.push(finish(strand(thumb ? [[x, -0.02, 0.08], [x * 1.9, -0.12, 0.2], [x * 1.5, -0.3, 0.3]] : [[x, -0.18, 0.06], [x * 1.35, -0.18 - l * 0.45, 0.16], [x * 1.1, -0.18 - l, 0.12 + l * 0.35]], [0.034, 0.03, 0.003], { sides: 5, rings: 5 }), bone(165 + i), 34));
    }
    // A thread still tied to it, trailing.
    p.push(line([[0.1 * s, 0.44, -0.18], [0.16 * s, 0.2, -0.3], [0.05 * s, -0.15, -0.34], [0.14 * s, -0.5, -0.3]], 0.02, STOLEN[s > 0 ? 2 : 3], 175, 8));
    return join(p).rotateZ(s * 0.18).rotateX(-0.25);
  };
  return { body: join(body), lit: join(lit), halo: join(halo), core: knot(0.27, 3, 1.15), handL: hand(-1), handR: hand(1) };
}

/** The Hollow Crown: the boss's own half. Its knot swells while the Mantle lies open (entities.ts). */
export function sovereignCrown(color: number, accent: number): ModelRig {
  const g = sculpted(`sovereignCrown ${color}`, () => crownPieces(color));
  const r = rig(3.4);
  const flesh = hide(), glow = light(accent, 1.9), heart = light(accent, 2.5);
  // The light and the small bobbins get no outline: a two-sided material has none (models.ts outlineScale).
  heart.side = THREE.DoubleSide;
  const small = hide();
  small.side = THREE.DoubleSide;
  track(r, flesh, glow, heart, small);
  r.glow.push(glow);
  r.body.add(mesh(g.body, flesh), mesh(g.lit, glow));
  const core = mesh(g.core, heart, 0, 2.45, 0);
  r.body.add(core);
  r.parts.core = core;
  flatSpinner(r, 3.25).add(mesh(g.halo, small));
  addDrift(r, [-1.16, 1.62, 0.42], g.handL, flesh);
  addDrift(r, [1.16, 1.62, 0.42], g.handR, flesh);
  return r;
}

// ---------------------------------------------------------------- the Mantle

/** Heavy cloth standing by itself, from angle `a0` to `a1`, lined: rows of [y, half-width, half-depth, fold depth, shift back]. */
function shell(rows: readonly number[][], a0: number, a1: number, n: number, thick: number, how: Paint, o: { folds?: number; seed?: number; lining?: number; bands?: boolean } = {}): Geo {
  const { folds = 7, seed = 1, lining = 0x3a2c42, bands = false } = o;
  const inner = new THREE.Color(lining);
  const m = Math.ceil(n / 2);
  const loop = (row: readonly number[], q: number, y: number): Vec3[] => {
    const [, rx, rz, f, back = 0] = row, out: Vec3[] = [];
    for (let j = 0; j <= n; j++) { const u = j / n, a = a0 + (a1 - a0) * u, w = 1 + f * Math.cos(u * folds * Math.PI * 2 + noise3(u * 3, y * 0.6, 0, seed) * 2.2); out.push([Math.cos(a) * rx * w * q, y, Math.sin(a) * rz * w * q - back]); }
    for (let j = m; j >= 0; j--) { const a = a0 + (a1 - a0) * (j / m); out.push([Math.cos(a) * (rx - thick) * q, y + 0.015, Math.sin(a) * (rz - thick) * q - back]); }
    return out;
  };
  const loops = rows.map((r) => loop(r, 1, r[0]));
  // Closed above and at the hem by a line through the middle of the cloth.
  const last = rows.length - 1;
  const g = loft(loops, (i, j) => {
    if (j > n) return inner.clone().multiplyScalar(i === last ? 1.3 : 0.55 + 0.6 * (i / last));
    const fold = Math.cos((j / n) * folds * Math.PI * 2 + noise3((j / n) * 3, rows[i][0] * 0.6, 0, seed) * 2.2);
    const k = 1 + 0.34 * fold;
    // A woven hem: the five worlds' thread in bands over the cable.
    if (bands && i >= last - 3) return new THREE.Color(i === last ? LINEN : STOLEN[[4, 2, 3][last - i - 1]]).multiplyScalar(0.55 * k + 0.15);
    return k;
  });
  return finish(g, how, 46);
}

function mantlePieces(color: number): Pieces {
  const brocade = surface({ base: tone(color, 2.5, 0x6a4470, 0.55), mottle: tone(color, 1.2), mottleSize: 3.4, edge: 0.3, seed: 201 });
  const H = Math.PI / 2;
  // Robe rows, local to the hinge at (±0.04, 2.85, 0.1).
  const rows = [[0.02, 0.62, 0.42, 0.02], [-0.5, 0.68, 0.52, 0.04], [-1.0, 0.68, 0.56, 0.06], [-1.6, 0.84, 0.74, 0.08], [-2.1, 1.02, 0.92, 0.09], [-2.4, 1.13, 1.02, 0.09], [-2.55, 1.18, 1.07, 0.09], [-2.68, 1.21, 1.1, 0.085], [-2.8, 1.22, 1.11, 0.08]].map((r) => [...r, 0.1]);
  const edge = (s: number, z = 0): Vec3[] => rows.map(([y, , rz, f]) => [s * -0.005, y, rz * (1 + f) - 0.08 + z] as Vec3);
  const half = (s: 1 | -1): Geo => {
    const p = [shell(rows, H, s > 0 ? -H : H * 3, 26, 0.09, brocade, { folds: 6, seed: 210 + s, bands: true })];
    // The front edge is bound in iron eyelets and a pale cord; the hem carries a cable.
    p.push(finish(strand(edge(s), [0.045, 0.05, 0.055, 0.06], { sides: 5, rings: 12, cut: true }), thread(LINEN, 212 + s), 50));
    for (let i = 0; i < 7; i++) p.push(finish(strand([[s * 0.1, -0.18 - i * 0.3, zAt(-0.18 - i * 0.3) - 0.02], [s * 0.1, -0.18 - i * 0.3, zAt(-0.18 - i * 0.3) + 0.07]], [0.05, 0.045], { sides: 6, rings: 1, cut: true }), iron(214 + i, 1.4), 30));
    p.push(finish(strand(Array.from({ length: 11 }, (_, i): Vec3 => { const a = H - s * (0.04 + (i / 10) * (Math.PI - 0.08)); return [Math.cos(a) * 1.24, -2.77, Math.sin(a) * 1.13 - 0.1]; }), [0.06, 0.06], { sides: 6, rings: 20, cut: true, twist: 6, flute: 0.25 }), thread(LINEN, 230 + s), 40));
    return join(p);
  };
  function zAt(y: number): number { const i = Math.max(1, rows.findIndex((r) => r[0] <= y)); const a = rows[i - 1], b = rows[i], t = (y - a[0]) / (b[0] - a[0]); return (a[2] + (b[2] - a[2]) * t) * (1 + a[3]) - 0.06; }
  // The lacing: it crosses from eyelet to eyelet and goes with the left half when the front gives way.
  const lace: Geo[] = [];
  for (let i = 0; i < 6; i++) {
    const a = -0.18 - i * 0.3, b = a - 0.3;
    for (const s of [-1, 1]) lace.push(live([[s * 0.11 + 0.04, a, zAt(a) + 0.08], [0.04, (a + b) / 2, zAt((a + b) / 2) + 0.12], [-s * 0.11 + 0.04, b, zAt(b) + 0.08]], 0.024, 2));
  }
  lace.push(live([[0.12, -1.98, zAt(-1.98) + 0.1], [0.2, -2.2, zAt(-2.2) + 0.14], [0.12, -2.5, zAt(-2.5) + 0.1]], 0.02), live([[-0.05, -1.98, zAt(-1.98) + 0.1], [-0.12, -2.25, zAt(-2.25) + 0.14], [-0.02, -2.42, zAt(-2.42) + 0.12]], 0.02));

  const body: Geo[] = [], lit: Geo[] = [];
  // Shoulders: a yoke wider than a person's, drawn up into points; the neck is a hole.
  const S = 18, peak = (t: number, y: number, k: number): number => y + k * Math.abs(Math.cos(t)) ** 5;
  const yoke = (y: number, rx: number, rz: number, k: number): Vec3[] => around(S, (t) => [Math.cos(t) * rx, peak(t, y, k), Math.sin(t) * rz]);
  body.push(finish(loft([yoke(3.2, 0.27, 0.24, 0), yoke(3.1, 0.42, 0.34, 0.02), yoke(2.99, 0.78, 0.46, 0.08), yoke(2.88, 1.08, 0.56, 0.16), yoke(2.74, 1.12, 0.6, 0.06), yoke(2.66, 1.06, 0.57, 0), yoke(2.72, 0.66, 0.44, 0), [[0, 2.76, 0]]],
    (i, j) => (i === 0 ? 0.7 : i === 4 ? new THREE.Color(LINEN).multiplyScalar(0.8) : i > 5 ? 0.2 : 1 + 0.2 * Math.cos(j * 2.1))), brocade, 40));
  body.push(finish(loft([[[0, 3.21, 0]], yoke(3.2, 0.27, 0.24, 0)]), 0x0a070d, 40));
  // Fringe of bobbins on the yoke's edge.
  for (let i = 0; i < 12; i++) { const a = H + 0.32 + ((Math.PI * 2 - 0.64) * i) / 11, y = 2.55 - 0.04 * (i % 2); body.push(bobbin(0.2, STOLEN[i % 5], 240 + i).translate(Math.cos(a) * 1.07, y, Math.sin(a) * 0.6)); }
  // Iron on the points of the shoulders.
  for (const s of [-1, 1]) for (const [x, y, z, h] of [[1.0, 3.0, 0.1, 0.34], [1.06, 2.98, -0.12, 0.42], [0.86, 3.02, -0.02, 0.26]]) body.push(finish(strand([[s * x, y - 0.1, z], [s * (x + h * 0.35), y + h * 0.5, z * 1.2], [s * (x + h * 0.45), y + h, z * 1.6]], [0.07, 0.045, 0.004], { sides: 5, rings: 4 }), iron(260 + h * 100, 1.35), 30));

  // The collar: a fan that stands around a head nobody has, its lining pale so the emptiness reads from above.
  const C = 16, pale = new THREE.Color(0x857394);
  const fan = (i: number): { a: number; r: number; y: number } => { const u = i / C, a = 0.32 - (Math.PI + 0.64) * u, h = Math.sin(u * Math.PI); return { a, r: 0.44 + 0.2 * h, y: 3.3 + 0.48 * h - (i % 2) * 0.05 }; };
  body.push(finish(loft(Array.from({ length: C + 1 }, (_, i): Vec3[] => { const f = fan(i), p = (r: number, y: number) => polar(f.a, r, y); const mid = (3.08 + f.y) / 2; return [p(0.3, 3.04), p(0.36 + (f.r - 0.36) * 0.45, mid), p(f.r, f.y), p(0.3 + (f.r - 0.36) * 0.45, mid), p(0.24, 3.06)]; }),
    (i, j) => (j < 2 ? 1 - 0.25 * (i % 2) : pale.clone().multiplyScalar([1.35, 0.95, 0.3][j - 2] * (1 - 0.28 * (i % 2))))), brocade, 36));
  for (let i = 0; i <= C; i += 2) { const f = fan(i); body.push(finish(strand([polar(f.a, 0.3, 3.06), polar(f.a, 0.37 + (f.r - 0.36) * 0.45, (3.08 + f.y) / 2), polar(f.a, f.r + 0.03, f.y + 0.05)], [0.03, 0.026, 0.004], { sides: 4, rings: 4 }), i % 4 ? bone(280 + i) : iron(280 + i, 1.4), 34)); }
  // One live stitch holds it shut in front, where a throat would be.
  lit.push(live([[-0.3, 3.1, 0.3], [0, 3.04, 0.4], [0.3, 3.1, 0.3]], 0.024, 6));

  // The train: it stays when the halves swing out.
  body.push(shell([[2.8, 0.7, 0.6, 0.02], [2.2, 0.76, 0.68, 0.04, 0.02], [1.4, 0.9, 0.88, 0.06, 0.06], [0.7, 1.06, 1.12, 0.07, 0.1], [0.36, 1.14, 1.24, 0.07, 0.12], [0.24, 1.16, 1.28, 0.07, 0.13], [0.14, 1.18, 1.31, 0.07, 0.14], [0.04, 1.2, 1.35, 0.07, 0.15]], -H - 0.62, -H + 0.62, 14, 0.06, brocade, { folds: 4, seed: 290, bands: true }));

  // Inside: the loom it was woven on, never taken out.
  for (const s of [-1, 1]) body.push(finish(strand([[s * 0.42, 0.03, -0.24], [s * 0.42, 1.4, -0.24], [s * 0.42, 2.72, -0.22]], [0.075, 0.06, 0.055], { sides: 4, rings: 3, cut: true }), iron(300 + s, 1.2), 30), finish(strand([[s * 0.44, 0.06, -0.5], [s * 0.44, 0.06, 0.5]], [0.06, 0.06], { sides: 4, rings: 1, cut: true }), iron(302 + s), 30));
  for (const y of [0.42, 2.5]) body.push(finish(strand([[-0.5, y, -0.24], [0.5, y, -0.24]], [0.06, 0.06], { sides: 6, rings: 1, cut: true }), iron(305, 1.3), 30));
  for (let i = 0; i < 9; i++) { const x = -0.34 + i * 0.085, pt: Vec3[] = [[x, 0.42, -0.2], [x * 0.75, 1.6, -0.17], [x, 2.5, -0.2]]; if (i % 4 === 2) lit.push(live(pt, 0.016)); else body.push(line(pt, 0.018, i % 2 ? STOLEN[i % 5] : LINEN, 310 + i, 2)); }

  // Sleeves, local to the shoulder: wide at the mouth, dark inside, ending in loose thread.
  const sleeve = (s: 1 | -1): Geo => {
    const ring = (y: number, x: number, a: number, b: number, z: number, f = 0): Vec3[] => around(14, (t, j) => { const w = 1 + f * (j % 2 ? -1 : 1); return [s * x + Math.cos(t) * a * w, y - 0.1 * Math.max(0, -Math.sin(t)) * (b / 0.4), z + Math.sin(t) * b * w]; });
    const p = [finish(loft([[[s * -0.06, 0.1, 0]], ring(0.02, 0, 0.22, 0.26, 0), ring(-0.34, 0.1, 0.24, 0.27, 0.03, 0.04), ring(-0.75, 0.17, 0.3, 0.33, 0.08, 0.07), ring(-1.1, 0.22, 0.38, 0.42, 0.14, 0.08), ring(-1.2, 0.23, 0.42, 0.46, 0.16, 0.07), ring(-1.3, 0.24, 0.44, 0.48, 0.17, 0.06), ring(-1.29, 0.24, 0.36, 0.4, 0.17, 0), ring(-0.7, 0.17, 0.16, 0.18, 0.08, 0), [[s * 0.15, -0.6, 0.06]]],
      (i, j) => (i === 5 ? new THREE.Color(STOLEN[2]).multiplyScalar(0.9) : i === 6 ? new THREE.Color(LINEN).multiplyScalar(0.85) : i > 6 ? 0.12 : j % 2 ? 0.66 : 1.2)), brocade, 44)];
    for (let i = 0; i < 9; i++) { const a = i * 0.7, r = 0.1 + 0.18 * (i % 3) / 2, k = noise3(i * 2.1, 1, 1, 320 + s); p.push(line([[s * 0.2 + Math.cos(a) * r * 0.6, -0.8, 0.1 + Math.sin(a) * r * 0.6], [s * 0.24 + Math.cos(a) * r, -1.4, 0.17 + Math.sin(a) * r], [s * 0.26 + Math.cos(a) * r * 1.25, -1.72 - k * 0.45, 0.2 + Math.sin(a) * r * 1.25]], 0.026, i % 3 ? LINEN : STOLEN[i % 5], 330 + i, 5)); }
    return join(p);
  };
  return { body: join(body), lit: join(lit), lace: join(lace), robeL: half(-1), robeR: half(1), armL: sleeve(-1), armR: sleeve(1), hollow: knot(0.42, 4, 1.5) };
}

/** The Hollow Mantle: a robe with a loom in it. At 0 health it falls open and lies so until it knits (entities.ts). */
export function sovereignMantle(color: number, accent: number): ModelRig {
  const g = sculpted(`sovereignMantle ${color}`, () => mantlePieces(color));
  const r = rig(3.8);
  const flesh = hide(), glow = light(accent, 1.9), heart = light(accent, 3.0);
  // Two-sided, so the light inside gets no outline shell.
  heart.side = THREE.DoubleSide;
  track(r, flesh, glow, heart);
  r.glow.push(glow);
  r.body.add(mesh(g.body, flesh), mesh(g.lit, glow));
  for (const [s, robe, arm] of [[-1, 'robeL', 'armL'], [1, 'robeR', 'armR']] as const) {
    const half = new THREE.Group();
    half.position.set(0.04 * s, 2.85, 0.1);
    half.add(mesh(g[robe], flesh));
    if (s < 0) half.add(mesh(g.lace, glow));
    const sleeve = new THREE.Group();
    sleeve.position.set(s, 2.95, 0);
    sleeve.add(mesh(g[arm], flesh));
    r.body.add(half, sleeve);
    r.parts[robe] = half;
    r.parts[arm] = sleeve;
  }
  const hollow = mesh(g.hollow, heart, 0, 1.5, 0.12);
  hollow.visible = false;
  r.body.add(hollow);
  r.parts.hollow = hollow;
  return r;
}
