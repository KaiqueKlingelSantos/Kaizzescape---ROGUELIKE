import * as THREE from 'three';
import { SEAM_GATES } from '../../data/artDirection';
import { block, Hand, limb, paint, plate, put, rock, surface, turned, type Vec3 } from '../sculpt';
import { bell, candle, chain, femur, pier, run, skull, stone as cryptStone } from './catacombKit';
import { caps, crown, glowing, lantern, stone as mossStone, tuft, wood } from './forestKit';

/**
 * The seams' gates (docs/visual-overhaul/HUB_REDESIGN.md §2): each stands in the material of the world it opens, so a
 * seam is known by its silhouette before its color. Local frame: x across, y up, +z toward the player, the opening
 * centered on the origin. The footing stays within the gate's three solid tiles (data/hearth.ts); above head height
 * it may reach further.
 */
type Geo = THREE.BufferGeometry;
type Pt = readonly [number, number];
export type GateId = keyof typeof SEAM_GATES;

// ---------------------------------------------------------------- openings

/** The right half of each opening, bottom center to top center; `soft` rounds it. */
const OPENINGS: Record<GateId, { half: readonly Pt[]; soft: boolean }> = {
  'biome.forgotten_forest': { half: [[0, 0.16], [0.56, 0.22], [0.84, 0.75], [0.9, 1.45], [0.76, 2.15], [0.42, 2.62], [0, 2.78]], soft: true },
  'biome.abyssal_catacombs': { half: [[0, 0.16], [0.82, 0.16], [0.82, 0.9], [0.82, 1.62], [0.72, 2.08], [0.45, 2.56], [0, 3.0]], soft: false },
  'biome.crimson_citadel': { half: [[0, 0.16], [0.86, 0.16], [0.86, 1.1], [0.86, 2.05], [0.5, 2.5], [0, 2.86]], soft: false },
  'biome.arcane_ruins': { half: circle(1.12, 1.62), soft: true },
  'biome.void_dimension': { half: [[0, 0.2], [0.42, 0.62], [0.8, 1.3], [0.86, 1.85], [0.55, 2.6], [0, 3.3]], soft: false },
  'biome.prison_heart': { half: [[0, 0.16], [0.62, 0.16], [0.66, 0.95], [0.94, 1.6], [0.9, 2.1], [0.5, 2.62], [0, 2.95]], soft: true },
  'seam.traversal': { half: circle(1.16, 1.68), soft: true },
};

function circle(r: number, y: number): Pt[] {
  return Array.from({ length: 9 }, (_, i) => { const a = -Math.PI / 2 + (i / 8) * Math.PI; return [Math.cos(a) * r, y + Math.sin(a) * r] as const; });
}

/** The closed rim of an opening, counterclockwise from its foot. */
export function opening(id: GateId): Pt[] {
  const { half, soft } = OPENINGS[id];
  let right: Pt[] = [...half];
  if (soft) {
    const c = new THREE.CatmullRomCurve3(half.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'centripetal');
    right = c.getPoints(18).map((p) => [Math.max(0, p.x), p.y] as const);
  }
  return [...right, ...right.slice(1, -1).reverse().map(([x, y]) => [-x, y] as const)];
}

/**
 * The window that fills an opening. `gate` per corner: across (−1…1), up (0…1), depth from the rim (0 at the rim, 1 in
 * the middle), and the gate's cell in the atlas (render/seamWindow.ts).
 */
export function windowPane(id: GateId): Geo {
  const rim = opening(id);
  const top = Math.max(...rim.map((p) => p[1])), bottom = Math.min(...rim.map((p) => p[1]));
  const wide = Math.max(...rim.map((p) => p[0]));
  const cy = (top + bottom) / 2;
  const { cell } = SEAM_GATES[id];
  const pos: number[] = [], gate: number[] = [];
  const push = ([x, y]: Pt, k: number) => {
    const px = x * (1 - k), py = cy + (y - cy) * (1 - k);
    pos.push(px, py * GATE_STRETCH, 0);
    gate.push(px / wide, (py - bottom) / (top - bottom), k, cell);
  };
  const rings = [0, 0.22, 0.55, 1];
  rim.forEach((a, i) => {
    const b = rim[(i + 1) % rim.length];
    for (let r = 0; r < rings.length - 1; r++) {
      const [k0, k1] = [rings[r], rings[r + 1]];
      push(a, k0); push(b, k0); push(b, k1);
      if (k1 < 1) { push(a, k0); push(b, k1); push(a, k1); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('gate', new THREE.Float32BufferAttribute(gate, 4));
  return g;
}

/** Walks the rim outward from its foot on both sides, `step` m at a time: `fn` gets a point, the outward direction and the run's length. */
function along(id: GateId, step: number, fn: (x: number, y: number, turn: number, len: number, i: number) => void, from = 0, to = 1): void {
  const rim = opening(id);
  const half = rim.slice(0, Math.floor(rim.length / 2) + 1);
  const at: number[] = [0];
  for (let i = 1; i < half.length; i++) at.push(at[i - 1] + Math.hypot(half[i][0] - half[i - 1][0], half[i][1] - half[i - 1][1]));
  const total = at[at.length - 1];
  const point = (d: number): Pt => {
    let i = 1;
    while (i < at.length - 1 && at[i] < d) i++;
    const k = Math.min(1, Math.max(0, (d - at[i - 1]) / (at[i] - at[i - 1])));
    return [half[i - 1][0] + (half[i][0] - half[i - 1][0]) * k, half[i - 1][1] + (half[i][1] - half[i - 1][1]) * k];
  };
  const n = Math.round((total * (to - from)) / step);
  for (let i = 0; i < n; i++) {
    const a = point(total * (from + ((to - from) * i) / n)), b = point(total * (from + ((to - from) * (i + 1)) / n));
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const turn = Math.atan2(-(b[1] - a[1]), -(b[0] - a[0]));
    for (const s of [1, -1]) fn(((a[0] + b[0]) / 2) * s, (a[1] + b[1]) / 2, turn * s, len, i * 2 + (s < 0 ? 1 : 0));
  }
}

const shade = (hex: number, k: number) => new THREE.Color(hex).multiplyScalar(k).getHex();
const ring = (r: number, tube: number, sides = 5, around = 28): Geo => {
  const g = new THREE.TorusGeometry(r, tube, sides, around);
  for (const k of ['uv', 'normal']) g.deleteAttribute(k);
  return g;
};
/** How much of a cut stone's light one facet shows (0.35–1.5). */
const facet = (n: THREE.Vector3): number => 0.35 + 1.15 * Math.max(0, Math.min(1, 0.45 + 0.4 * n.x + 0.45 * n.y + 0.2 * n.z)) ** 1.6;
/** A crystal standing on its foot. */
const crystal = (h: number, r: number, hex: number, strength: number, seed: number): Geo =>
  paint(turned([[r * 0.8, 0], [r, h * 0.22], [r * 0.78, h * 0.66], [r * 0.12, h * 0.98], [0, h]], 5, { wobble: 0.16, seed }), (p, n, out) => {
    // Each facet holds its own share of the light; the foot is dark, the edge toward the sky is bright.
    out.setHex(hex).multiplyScalar(strength * (0.18 + 0.5 * (p.y / h)) * facet(n));
    out.setRGB(out.r + 2, out.g + 2, out.b + 2);
  }, 10);
export const gem = (r: number, hex: number, strength: number): Geo => paint(turned([[0, -r * 1.35], [r, -r * 0.1], [r * 0.6, r * 0.7], [0, r]], 6), (_p, n, out) => {
  out.setHex(hex).multiplyScalar(strength * (0.35 + 0.65 * facet(n)));
  out.setRGB(out.r + 2, out.g + 2, out.b + 2);
}, 10);
const glowLine = (path: Vec3[], r: number, hex: number, strength: number, rings = path.length * 3): Geo =>
  paint(limb(path, path.map(() => r), { sides: 4, rings }), glowing(hex, strength));

// ---------------------------------------------------------------- the seven gates

/** Two living trunks that grew into an arch and out again as antlers. */
function forest(fine: boolean): Geo[] {
  const { color } = SEAM_GATES['biome.forgotten_forest'];
  const out: Geo[] = [
    put(mossStone(block(2.1, 0.16, 0.95, { chamfer: 0.05, wear: 0.04, seed: 3 }), 3, { moss: 0.8 }), [0, 0, 0.02]),
    ...caps(fine ? [[-1.28, 0.1, 0.42, 0.11], [-1.08, 0.08, 0.56, 0.07], [1.24, 0.1, 0.46, 0.09], [-1.2, 1.32, 0.2, 0.09], [1.16, 1.0, 0.22, 0.07]] : [[-1.28, 0.1, 0.42, 0.11], [1.24, 0.1, 0.46, 0.09]], 5),
  ];
  for (const s of [-1, 1]) {
    const z = 0.06 * s;
    out.push(wood([[1.3 * s, -0.15, 0.12], [1.12 * s, 0.6, 0.02], [1.13 * s, 1.45, 0], [0.98 * s, 2.25, z], [0.46 * s, 2.96, z], [-0.28 * s, 3.3, z * 2], [-0.95 * s, 3.72, z * 2], [-1.32 * s, 4.3, 0]], [0.36, 0.25, 0.21, 0.2, 0.17, 0.12, 0.075, 0.015], 11 + s, { sides: fine ? 8 : 6, rings: fine ? 24 : 14, moss: 0.5, foot: 0.4 }));
    // A younger root climbing the trunk.
    out.push(wood([[1.5 * s, -0.1, 0.4], [1.0 * s, 0.7, 0.3], [1.32 * s, 1.5, 0.16], [0.92 * s, 2.2, 0.26], [0.7 * s, 2.72, 0.12], [1.05 * s, 3.2, 0.1]], [0.13, 0.1, 0.09, 0.075, 0.06, 0.012], 21 + s, { sides: 5, rings: fine ? 18 : 10, moss: 0.3 }));
    // Tines.
    out.push(wood([[-0.62 * s, 3.5, z * 2], [-0.72 * s, 3.95, 0.05], [-0.58 * s, 4.42, 0]], [0.075, 0.05, 0.008], 31 + s, { sides: 5, rings: 6, moss: 0 }));
    out.push(wood([[-1.05 * s, 3.86, z * 2], [-1.45 * s, 3.98, 0.08], [-1.72 * s, 4.28, 0.04]], [0.06, 0.04, 0.008], 33 + s, { sides: 5, rings: 6, moss: 0 }));
    for (const [x, z2, w] of [[1.42, 0.38, 0.26], [1.02, 0.5, 0.2], [1.5, -0.3, 0.32]] as const) out.push(put(paint(rock(w, { detail: 1, cuts: 8, seed: 40 + s + x * 10 }), surface({ base: 0x6d7562, mottle: 0x474f40, moss: 0x4e6638, mossCover: 0.6, edge: 0.4 })), [x * s, 0, z2]));
    if (fine) {
      out.push(put(tuft(true), [1.3 * s, 0, 0.62]), put(tuft(true), [0.72 * s, 0.1, -0.38]));
      out.push(...crown([1.12 * s, 2.72, -0.1], [0.42, 0.3, 0.36], 2, 26, 0.24, 51 + s));
    }
    out.push(...chain([0.98 * s, 2.3, 0.36], [0.98 * s, 2.02, 0.4], 0.03), ...lantern(0.98 * s, 1.56, 0.4, 0.92));
  }
  out.push(...crown([0, 3.2, -0.12], [0.55, 0.26, 0.4], fine ? 3 : 1, 26, 0.24, 61));
  out.push(put(gem(0.13, color, 0.75), [0, 3.06, 0.24]));
  return out;
}

/** A pointed crypt door kept by a skull, its wax still running. */
function catacombs(fine: boolean): Geo[] {
  const id = 'biome.abyssal_catacombs';
  const { color } = SEAM_GATES[id];
  const out: Geo[] = [put(cryptStone(block(2.5, 0.16, 1.05, { chamfer: 0.04, wear: 0.03, seed: 2 }), 2, { foot: 0.1 }), [0, 0, 0.02])];
  along(id, 0.36, (x, y, turn, len, i) => {
    out.push(put(cryptStone(block(len * 1.08, 0.3, 0.56, { chamfer: 0.045, wear: 0.02, seed: i }), i, { tone: 0.9 + ((i * 7) % 5) * 0.06, dust: 0.4 }), [x, y, 0], [0, 0, turn]));
  }, 0.4);
  for (const s of [-1, 1]) {
    out.push(...pier(1.16 * s, 0, 1.5, 0.36, 7 + s, { shafts: fine }));
    out.push(skull([1.16 * s, 2.36, 0.12], 0.19, [0, 0.16 * s, 0], 12 + s, fine));
    out.push(...run(1.16 * s, 2.14, 0.32, 0.5, 0.75, fine ? 5 : 3, 20 + s));
    out.push(...candle(0.98 * s, 2.17, 0.24, 0.045, 0.2, 31, fine), ...candle(1.36 * s, 2.17, 0.18, 0.05, 0.3, 32 + s, fine));
    for (const [x, z, h] of [[1.05, 0.62, 0.3], [1.24, 0.56, 0.44], [1.38, 0.68, 0.2]] as const) out.push(...candle(x * s, 0, z, 0.06, h, 40 + x * 10 + s, fine));
    out.push(...chain([0.68 * s, 3.05, 0.36], [0.98 * s, 3.55, 0.02], 0.035), ...bell([0.66 * s, 2.82, 0.36], 0.17, [0, 0, 0.08 * s], 50, false, fine ? 10 : 7));
    out.push(put(femur(0.85, 0.055, 60 + s, fine), [0.02 * s, 3.36, 0.3], [0, 0, 0.62 * s]));
    // Spires on the shoulders.
    out.push(put(cryptStone(turned([[0.2, 0], [0.24, 0.1], [0.13, 0.2], [0.1, 0.55], [0, 1.05]], 6, { wobble: 0.05, seed: 70 }), 70, { tone: 1.05 }), [1.16 * s, 2.52, -0.18]));
  }
  out.push(skull([0, 3.3, 0.24], 0.33, [0.12, 0, 0], 4, true));
  out.push(put(cryptStone(turned([[0.3, 0], [0.34, 0.12], [0.16, 0.26], [0.12, 0.6], [0, 1.15]], 6, { wobble: 0.05, seed: 71 }), 71, { tone: 1.05 }), [0, 3.5, -0.08]));
  out.push(put(gem(0.1, color, 0.75), [0, 3.78, 0.16]));
  return out;
}

/** A keep's gate: two towers, a raised portcullis, banners. */
function citadel(fine: boolean): Geo[] {
  const id = 'biome.crimson_citadel';
  const { color } = SEAM_GATES[id];
  const brick = (g: Geo, seed: number, tone = 1): Geo => paint(g, surface({ base: shade(0x6e5a58, tone), mottle: shade(0x453638, tone), mottleSize: 2.4, moss: 0x7a2630, mossCover: 0.12, edge: 0.45, foot: 0x20161a, footHeight: 0.4, seed }));
  const iron = (g: Geo): Geo => paint(g, surface({ base: 0x4a4550, mottle: 0x2a262e, edge: 0.8 }));
  const brass = (g: Geo): Geo => paint(g, surface({ base: 0xb98a4a, mottle: 0x6d4a28, edge: 0.5 }));
  const out: Geo[] = [brick(block(2.6, 0.16, 1.05, { chamfer: 0.04, wear: 0.03, seed: 2 }), 2)];
  along(id, 0.42, (x, y, turn, len, i) => out.push(put(brick(block(len * 1.06, 0.32, 0.62, { chamfer: 0.04, wear: 0.015, seed: i }), i, 0.86 + ((i * 3) % 4) * 0.07), [x, y, 0], [0, 0, turn])), 0.62);
  for (const s of [-1, 1]) {
    const hand = new Hand(5 + s);
    let y = 0.1;
    for (let i = 0; i < 6; i++) {
      const h = 0.46;
      out.push(put(brick(block(0.6 - i * 0.012, h + 0.02, 0.74 - i * 0.012, { chamfer: 0.045, wear: 0.02, seed: i + 9 * s + 20 }), i + 20, hand.range(0.86, 1.08)), [1.18 * s, y, 0], [0, hand.off(0.03), 0]));
      y += h;
    }
    out.push(put(brick(block(0.84, 0.18, 0.96, { chamfer: 0.05, wear: 0.02, seed: 60 }), 60, 1.1), [1.18 * s, y, 0]));
    // Merlons, and a spire of iron.
    for (const [mx, mz] of [[-0.3, 0.34], [0.3, 0.34], [-0.3, -0.34], [0.3, -0.34]] as const) out.push(put(brick(block(0.2, 0.26, 0.2, { chamfer: 0.03, seed: 61 }), 61, 1.05), [1.18 * s + mx, y + 0.17, mz]));
    out.push(put(iron(turned([[0.26, 0], [0.3, 0.06], [0.09, 0.5], [0.05, 0.9], [0, 1.25]], 6)), [1.18 * s, y + 0.16, 0]));
    // The banner: cloth over a bar, a pale thread down its middle.
    out.push(put(iron(turned([[0.028, 0], [0.028, 0.6]], 5)), [1.18 * s - 0.3, y - 0.2, 0.46], [0, 0, -Math.PI / 2]));
    out.push(put(paint(plate(1.62, [0.02, 0.2, 0.23, 0.235, 0.24, 0.24], 0.03, { bow: 0.04, curl: -0.05 }), (p, _n, c) => { c.setHex(0xa01c2e).lerp(new THREE.Color(0x3a0a14), 0.75 * (1 - p.y / 1.62)); if (Math.abs(p.x) < 0.05) c.setHex(0xd6a45a); }, 60), [1.18 * s, y - 1.82, 0.46]));
    out.push(put(gem(0.07, color, 0.75), [1.18 * s, y - 0.78, 0.53]));
    for (let i = 0; i < 2; i++) out.push(put(iron(turned([[0.06, 0], [0.045, 0.1], [0, 0.42]], 5)), [1.52 * s, 1.0 + i * 0.9, 0.1], [0, 0, -1.15 * s]));
  }
  // The portcullis, drawn up into the arch.
  for (let i = -3; i <= 3; i++) out.push(put(iron(turned([[0, -0.52 - (i % 2 ? 0 : 0.14)], [0.045, -0.36], [0.036, 0], [0.036, 0.62]], 4)), [i * 0.24, 2.16 + 0.22 * (1 - Math.abs(i) / 3), 0.14]));
  for (const y of [2.22, 2.46]) out.push(put(iron(block(y > 2.3 ? 1.1 : 1.6, 0.05, 0.06, { chamfer: 0.01 })), [0, y, 0.14]));
  // Keystone: a crowned shield around a blood gem.
  out.push(put(brass(plate(0.78, [0.03, 0.22, 0.3, 0.32, 0.3], 0.14, { bow: 0.08 })), [0, 2.86, 0.32]));
  out.push(put(gem(0.17, color, 0.75), [0, 3.3, 0.44]));
  for (let i = -2; i <= 2; i++) out.push(put(iron(turned([[0.085, 0], [0.06, 0.2], [0, 0.85 - Math.abs(i) * 0.18]], 5)), [i * 0.2, 3.36 - Math.abs(i) * 0.12, 0], [0, 0, -i * 0.2]));
  if (fine) for (const s of [-1, 1]) out.push(...chain([0.34 * s, 3.05, 0.34], [0.92 * s, 2.92, 0.3], 0.04));
  return out;
}

/** An astronomer's ring: broken stone held by brass, its missing stones still in orbit. */
function ruins(fine: boolean): Geo[] {
  const id = 'biome.arcane_ruins';
  const { color } = SEAM_GATES[id];
  const pale = (g: Geo, seed: number, tone = 1): Geo => paint(g, surface({ base: shade(0x9a9184, tone), mottle: shade(0x5f6078, tone), mottleSize: 2.2, moss: 0xc8bfa6, mossCover: 0.4, edge: 0.45, foot: 0x2a2a38, footHeight: 0.3, seed }));
  const brass = (g: Geo): Geo => paint(g, surface({ base: 0xc99a4e, mottle: 0x7a5426, mottleSize: 4, edge: 0.5 }), 50);
  const blue = 0x86a8ff;
  const out: Geo[] = [
    pale(block(2.5, 0.18, 1.05, { chamfer: 0.05, wear: 0.04, seed: 1 }), 1),
    put(pale(block(1.5, 0.3, 0.8, { chamfer: 0.06, wear: 0.04, seed: 2 }), 2, 1.05), [0, 0.12, 0]),
    put(brass(ring(1.13, 0.05, 5, fine ? 36 : 22)), [0, 1.62, 0.2]),
    put(brass(ring(1.56, 0.03, 4, fine ? 36 : 22)), [0, 1.62, 0], [0.16, 0.3, 0]),
  ];
  along(id, 0.4, (x, y, turn, len, i) => {
    const gone = i === 9 || i === 12 || i === 13;
    const r = Math.atan2(y - 1.62, x);
    const lift = gone ? 0.5 : 0;
    out.push(put(pale(block(len * 1.02, 0.34, 0.5, { chamfer: 0.05, wear: 0.03, taper: -0.1, seed: i }), i, 0.9 + ((i * 5) % 4) * 0.06), [x + Math.cos(r) * lift, y + Math.sin(r) * lift, 0], [gone ? 0.3 : 0, gone ? 0.4 : 0, turn + (gone ? 0.35 : 0)]));
    // A rune cut into each stone's face.
    if (!gone && i % 2 === 0) out.push(put(paint(block(0.05, 0.16, 0.03, { chamfer: 0.008 }), glowing(i % 4 ? blue : color, 1.0)), [x + Math.cos(r) * 0.1, y + Math.sin(r) * 0.1, 0.25], [0, 0, turn + (i % 3) * 0.4]));
  }, 0.07);
  for (const s of [-1, 1]) {
    out.push(...[[1.18, 0.34, 0.75, 0.14, 0.12], [1.36, 0.16, 0.5, 0.1, 0.3], [1.0, 0.5, 0.4, 0.09, -0.25]].map(([x, z, h, r, lean], i) => put(crystal(h, r, blue, 0.75, i + 3 + s), [x * s, 0, z], [0.1, 0, -lean * s])));
    out.push(put(pale(rock(0.24, { detail: 1, cuts: 7, seed: 9 + s }), 9), [1.3 * s, 0, -0.25]));
    // Pages that never came down.
    if (fine) out.push(put(paint(plate(0.34, [0.13, 0.13, 0.13], 0.02, { curl: 0.12, bow: 0.05 }), 0xd8ceb0, 60), [1.72 * s, 2.5 + 0.5 * s, 0.3], [0.5, 0.5 * s, 0.4 * s]), put(paint(plate(0.28, [0.11, 0.11, 0.11], 0.02, { curl: 0.1, bow: 0.05 }), 0xc8bda0, 60), [1.55 * s, 3.05 - 0.3 * s, 0.1], [-0.3, 0.9, -0.5 * s]));
  }
  // The star at the crown and the pointer that finds it.
  out.push(put(gem(0.18, color, 0.75), [0, 3.32, 0.2]), put(brass(ring(0.3, 0.028, 4, 18)), [0, 3.3, 0.2], [0, 0.4, 0]));
  out.push(put(brass(turned([[0.05, 0], [0.03, 0.2], [0, 0.62]], 5)), [0, 3.58, 0.2]));
  return out;
}

/** Slabs that agree on the shape of a door without touching. */
function voidGate(fine: boolean): Geo[] {
  const id = 'biome.void_dimension';
  const { color } = SEAM_GATES[id];
  const slab = (g: Geo, seed: number): Geo => paint(g, surface({ base: 0x57507a, mottle: 0x2a2546, mottleSize: 1.8, moss: 0x8a7fc0, mossCover: 0.5, edge: 0.9, seed }), 20);
  const out: Geo[] = [];
  const hand = new Hand(77);
  along(id, 0.56, (x, y, turn, len, i) => {
    const w = hand.range(0.26, 0.48);
    const off = 0.1 + hand.range(0, 0.1);
    out.push(put(slab(block(len * 0.84, w, hand.range(0.34, 0.6), { chamfer: 0.07, wear: 0.07, taper: 0.35, seed: i + 3 }), i), [x + Math.sign(x) * off, y, hand.off(0.06)], [hand.off(0.14), hand.off(0.2), turn + hand.off(0.1)]));
  }, 0.12);
  for (const s of [-1, 1]) {
    out.push(put(slab(rock(0.42, { detail: 1, cuts: 7, squash: 0.6, seed: 5 + s }), 5), [1.0 * s, 0, 0.02]));
    out.push(...[[1.02, 0.36, 1.05, 0.15, 0.1], [1.28, 0.2, 0.7, 0.11, 0.35], [0.78, 0.42, 0.42, 0.09, -0.3], [1.36, -0.22, 0.95, 0.13, 0.2]].map(([x, z, h, r, lean], i) => put(crystal(h, r, color, 0.8, i + 8 + s), [x * s, 0.08, z], [0.08, 0, -lean * s])));
    // The sky's threads hold it up.
    out.push(glowLine([[1.4 * s, 0.5, 0.1], [1.62 * s, 1.7, 0.24], [1.1 * s, 2.8, 0.1], [0.35 * s, 4.1, 0]], 0.014, color, 1.0, fine ? 14 : 7));
    for (const [x, y, w] of [[1.7, 2.5, 0.16], [1.5, 3.25, 0.11], [0.8, 3.7, 0.2]] as const) out.push(put(slab(rock(w, { detail: 0, cuts: 6, seed: x * 20 + s }), 7), [x * s, y + 0.12 * s, -0.1], [0.4, x, 0.3 * s]));
  }
  out.push(put(crystal(0.78, 0.16, color, 1.0, 40), [0, 3.62, 0]), put(crystal(0.42, 0.14, color, 0.8, 41), [0, 3.62, 0], [Math.PI, 0, 0]));
  return out;
}

/** The prison's own door: cables of thread drawn tight under a crown, a red heart above. */
function heart(fine: boolean): Geo[] {
  const id = 'biome.prison_heart';
  const { color } = SEAM_GATES[id];
  const steel = (g: Geo, crease = 40): Geo => paint(g, surface({ base: 0x3f6258, mottle: 0x1c2f2c, mottleSize: 3, edge: 0.8, foot: 0x101a1a, footHeight: 0.5 }), crease);
  const red = 0xff3148;
  const out: Geo[] = [steel(block(2.5, 0.18, 1.05, { chamfer: 0.06, seed: 1 }))];
  for (const s of [-1, 1]) {
    // Five cables from the floor to the crown, bound twice.
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const dx = Math.cos(a) * 0.17, dz = Math.sin(a) * 0.2;
      out.push(steel(limb([[(1.16 + dx * 1.3) * s, 0, dz * 1.3], [(0.98 + dx) * s, 0.95, dz], [(1.2 + dx * 0.9) * s, 1.75, dz], [(0.95 + dx * 0.8) * s, 2.5, dz], [(0.36 + dx * 0.5) * s, 3.05, dz * 0.7]], [0.12, 0.085, 0.09, 0.08, 0.06], { sides: 5, rings: fine ? 16 : 9, ridge: 0.12, ridges: 2, twist: 3 }), 60));
    }
    out.push(glowLine([[1.32 * s, 0.1, 0.2], [0.84 * s, 0.7, 0.3], [1.22 * s, 1.2, 0.3], [1.0 * s, 1.75, 0.34], [1.3 * s, 2.2, 0.2], [0.72 * s, 2.75, 0.26]], 0.018, color, 1.05, fine ? 20 : 10));
    for (const [x, y, w] of [[0.98, 0.9, 0.3], [0.99, 2.36, 0.27]] as const) out.push(put(steel(turned([[w * 0.92, 0], [w, 0.03], [w, 0.13], [w * 0.92, 0.16]], 9)), [x * s, y, 0]));
    // Ribs of the cage.
    for (let i = 0; i < 3; i++) out.push(steel(limb([[1.16 * s, 1.15 + i * 0.5, -0.1], [1.52 * s, 1.35 + i * 0.52, 0.08], [1.6 * s, 1.72 + i * 0.54, 0.24]], [0.08, 0.06, 0.008], { sides: 5, rings: 6 })));
  }
  // The crown.
  for (let i = -4; i <= 4; i++) {
    const h = 1.15 - Math.abs(i) * 0.12 + (i % 2 ? -0.22 : 0);
    out.push(put(steel(turned([[0.1, 0], [0.085, h * 0.3], [0.05, h * 0.62], [0, h]], 5)), [i * 0.19, 3.08 - Math.abs(i) * 0.07, 0.04], [0, 0, -i * 0.13]));
  }
  out.push(put(steel(limb([[-0.95, 2.86, 0.14], [-0.5, 3.1, 0.2], [0, 3.2, 0.24], [0.5, 3.1, 0.2], [0.95, 2.86, 0.14]], [0.09, 0.12, 0.15, 0.12, 0.09], { sides: 6, rings: 12 })), [0, 0, 0]));
  out.push(put(gem(0.21, red, 0.75), [0, 3.22, 0.4]));
  return out;
}

/** The great wheel every thread of the road was spun on: seven pegs, one for each world. */
function traversal(fine: boolean): Geo[] {
  const id = 'seam.traversal';
  const oak = (g: Geo, seed: number, tone = 1): Geo => paint(g, surface({ base: shade(0x8a6242, tone), mottle: shade(0x50341f, tone), mottleSize: 3.4, edge: 0.5, foot: 0x241a16, footHeight: 0.4, seed }));
  const brass = (g: Geo): Geo => paint(g, surface({ base: 0xcf9f56, mottle: 0x7c5528, mottleSize: 4, edge: 0.5 }), 50);
  const out: Geo[] = [
    paint(block(2.5, 0.18, 1.05, { chamfer: 0.05, wear: 0.03, seed: 1 }), surface({ base: 0x86725f, mottle: 0x584a42, edge: 0.45, foot: 0x2a211f, footHeight: 0.15 })),
    put(brass(ring(1.17, 0.045, 5, fine ? 36 : 22)), [0, 1.68, 0.18]),
    put(brass(ring(1.52, 0.04, 5, fine ? 36 : 22)), [0, 1.68, 0.16]),
  ];
  along(id, 0.6, (x, y, turn, len, i) => out.push(put(oak(block(len * 1.03, 0.36, 0.34, { chamfer: 0.05, wear: 0.01, taper: -0.12, seed: i }), i, 0.9 + (i % 3) * 0.08), [x, y, 0], [0, 0, turn])), 0);
  const worlds = Object.values(SEAM_GATES);
  worlds.forEach(({ color }, i) => {
    const a = -0.35 + ((Math.PI + 0.7) * i) / (worlds.length - 1);
    const at: Vec3 = [Math.cos(a) * 1.72, 1.68 + Math.sin(a) * 1.72, 0.08];
    out.push(put(oak(turned([[0.07, -0.26], [0.06, 0], [0.09, 0.06], [0.05, 0.14]], 6), i), at, [0, 0, a - Math.PI / 2]), put(gem(0.13, color, 0.75), [Math.cos(a) * 1.95, 1.68 + Math.sin(a) * 1.95, 0.08]));
    // Its thread, wound to the rim.
    out.push(glowLine([[Math.cos(a) * 1.86, 1.68 + Math.sin(a) * 1.86, 0.12], [Math.cos(a + 0.12) * 1.5, 1.68 + Math.sin(a + 0.12) * 1.5, 0.24], [Math.cos(a + 0.26) * 1.18, 1.68 + Math.sin(a + 0.26) * 1.18, 0.24]], 0.016, color, 1.0, 5));
  });
  for (const s of [-1, 1]) {
    out.push(oak(limb([[1.42 * s, 0, 0.36], [1.3 * s, 0.7, 0.22], [1.12 * s, 1.35, 0.1]], [0.13, 0.11, 0.09], { sides: 6, rings: 4 }), 3), oak(limb([[1.42 * s, 0, -0.36], [1.3 * s, 0.7, -0.22], [1.12 * s, 1.35, -0.1]], [0.13, 0.11, 0.09], { sides: 6, rings: 4 }), 4));
    out.push(put(brass(turned([[0.16, 0], [0.18, 0.05], [0.12, 0.12]], 7)), [1.42 * s, 0, 0.36]));
  }
  return out;
}

const BUILD: Record<GateId, (fine: boolean) => Geo[]> = {
  'biome.forgotten_forest': forest, 'biome.abyssal_catacombs': catacombs, 'biome.crimson_citadel': citadel,
  'biome.arcane_ruins': ruins, 'biome.void_dimension': voidGate, 'biome.prison_heart': heart, 'seam.traversal': traversal,
};
/** The camera looks down at 52°, which flattens anything upright: the gates are drawn out to read tall from there. */
export const GATE_STRETCH = 1.36;
export const gatePieces = (id: GateId, fine: boolean): Geo[] => BUILD[id](fine).map((g) => g.scale(1, GATE_STRETCH, 1));
