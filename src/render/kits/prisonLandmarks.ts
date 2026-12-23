import * as THREE from 'three';
import { block, Hand, join, limb, noise3, paint, put, turned, type Vec3 } from '../sculpt';
import { mul } from './catacombKit';
import { box, lit } from './ruinsKit';
import { cageLamp, cord, deep, flange, gear, iron, LINEN, liveCord, STOLEN, timber, warp, WEAVE, winding, wool } from './prisonKit';

/**
 * Focal pieces of the Prison Heart (docs/visual-overhaul/BIOME_REDESIGN.md §10; sizes in data/surfaces.ts). Origin on
 * the wall line at floor level, facing the room (+z). The machines that were to weave a king.
 */
type Geo = THREE.BufferGeometry;

/** The machine's bed under a piece that opens the wall: iron sleepers over the dark. */
function bed(halfWidth: number, depth: number, seed: number): Geo[] {
  const p: Geo[] = [deep(box(halfWidth * 1.96, 0.5, depth * 0.96)).translate(0, -0.58, -depth / 2 + 0.02)];
  const n = Math.max(2, Math.round(halfWidth * 1.2));
  for (let i = 0; i < n; i++) { const w = (halfWidth * 2) / n; p.push(iron(block(w - 0.06, 0.6, depth, { chamfer: 0.06, wear: 0.015, seed: seed + i }), seed + i, { tone: 0.7 + 0.08 * (i % 2) }).translate((i + 0.5) * w - halfWidth, -0.52, -depth / 2 + 0.04)); }
  return p;
}
/** A squared post with a foot and a head. */
const post = (x: number, z: number, h: number, w: number, seed: number, tone = 1): Geo[] => [
  iron(block(w * 1.5, 0.34, w * 1.5, { chamfer: 0.07, wear: 0.015, seed }), seed, { tone: tone * 0.85, foot: 0.3 }).translate(x, 0, z),
  iron(block(w, h - 0.34, w, { chamfer: 0.06, wear: 0.02, taper: 0.12, seed: seed + 1 }), seed + 1, { tone }).translate(x, 0.3, z),
];
/** A bobbin standing on `y`, `h` tall. */
const bobbin = (x: number, y: number, z: number, h: number, color: number, seed: number, sides = 8): Geo[] => [
  flange(h * 0.34, 0, h * 0.09, sides, seed), winding(h * 0.25, h * 0.08, h * 0.8, 3, sides, color, { seed: seed + 1, belly: 0.16 }), flange(h * 0.3, h * 0.8, h * 0.08, sides, seed + 2, 1.2), iron(turned([[h * 0.05, h * 0.86], [h * 0.04, h * 0.98], [0, h]], 5), seed + 3),
].map((g) => g.translate(x, y, z));

/** Antechamber: a spindle three men tall, held between iron jaws. Its thread has parted on what it was wound around. */
function spindleCore(): Geo {
  const p: Geo[] = [...bed(2.5, 1.8, 3001)];
  const cz = -0.8;
  // Its seat: a stepped iron drum with teeth around it.
  p.push(iron(turned([[1.28, 0], [1.22, 0.2], [0.96, 0.24], [0.9, 0.44], [0.62, 0.5]], 14), 3010, { tone: 0.9, crease: 24 }).translate(0, 0, cz), ...gear(1.06, 16, 0.24, 0.13, 3011, { spokes: 0, tone: 1.15 }).map((g) => put(g, [0, 0.33, cz], [-Math.PI / 2, 0, 0])));
  // The spindle: whorl, shaft, point.
  p.push(iron(turned([[0.18, 0.44], [0.2, 0.7], [0.62, 0.84], [0.66, 0.96], [0.3, 1.1]], 12), 3020, { tone: 1.15, crease: 26 }).translate(0, 0, cz), iron(turned([[0.3, 3.3], [0.5, 3.42], [0.46, 3.56], [0.16, 3.7], [0.1, 4.2], [0, 4.75]], 10), 3021, { tone: 1.2, crease: 28 }).translate(0, 0, cz));
  // Thread below and above the parting; the halves lean away from the light.
  p.push(winding(0.62, 1.05, 1.78, 5, 13, LINEN, { seed: 3022, belly: 0.3 }).translate(0, 0, cz), winding(0.62, 2.66, 3.36, 5, 13, STOLEN[4], { seed: 3023, belly: 0.3 }).translate(0, 0, cz));
  p.push(lit(turned([[0.2, 1.72], [0.32, 1.95], [0.36, 2.22], [0.32, 2.5], [0.2, 2.72]], 9), WEAVE, 0.95).translate(0, 0, cz));
  // Threads that still hold across the gap, dark against the light.
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + 0.2, q = 0.6 + 0.12 * (i % 3), c = Math.cos(a), s = Math.sin(a); p.push(cord([[c * 0.66, 1.7, cz + s * 0.66], [c * q, 2.2, cz + s * q], [c * 0.66, 2.74, cz + s * 0.66]], 0.032, STOLEN[i % 5], { rings: 4, seed: 3030 + i })); }
  // The jaws: two bent arms from the floor to the spindle's head, a claw at the waist of each.
  for (const s of [-1, 1]) {
    p.push(iron(block(0.8, 0.62, 1.0, { chamfer: 0.1, wear: 0.02, seed: 3040 + s }), 3040, { tone: 0.82, foot: 0.35 }).translate(s * 1.86, 0, cz));
    p.push(iron(limb([[s * 1.86, 0.5, cz], [s * 1.98, 1.6, cz], [s * 1.8, 2.9, cz], [s * 1.12, 3.75, cz], [s * 0.42, 3.98, cz]], [0.27, 0.24, 0.22, 0.17, 0.12], { sides: 6, rings: 12, flat: 1.15 }), 3042 + s, { crease: 30 }));
    for (const y of [1.15, 2.98]) p.push(iron(limb([[s * 1.9, y, cz], [s * 1.35, y + 0.1, cz + 0.2], [s * 0.82, y, cz + 0.3]], [0.12, 0.1, 0.03], { sides: 5, rings: 5 }), 3044 + s, { tone: 1.25 }));
    for (const y of [1.7, 2.5]) p.push(put(iron(turned([[0.24, -0.09], [0.32, -0.06], [0.32, 0.06], [0.24, 0.09]], 8), 3046, { tone: 1.3 }), [s * (y < 2 ? 1.98 : 1.9), y, cz]));
    p.push(...bobbin(s * 1.2, 0.0, 0.08, 0.72, STOLEN[s > 0 ? 2 : 0], 3050 + s), ...cageLamp(s * 2.1, 0.6, cz + 0.44, 1.15));
    // Feeds: the thread comes in from the bobbins, live.
    p.push(liveCord([[s * 1.2, 0.5, 0.05], [s * 1.0, 1.0, -0.12], [s * 0.6, 1.4, -0.3]], 0.02, 0.85, { rings: 5 }), cord([[s * 1.98, 1.7, cz + 0.3], [s * 1.4, 1.45, cz + 0.6], [s * 0.7, 1.5, cz + 0.42]], 0.028, LINEN, { rings: 5 }));
  }
  p.push(...bobbin(0.42, 0.0, 0.28, 0.5, STOLEN[3], 3060, 7), cord([[-0.7, 0.05, 0.3], [-0.2, 0.04, 0.5], [0.42, 0.2, 0.3]], 0.024, STOLEN[3], { rings: 6 }));
  return join(p);
}

/** Arena: the great wheel, half of it above the wall, and the gears it still drives. */
function greatWheel(): Geo {
  const p: Geo[] = [...bed(4.5, 2.6, 3101)];
  const cy = 3.05, z = -1.35, R = 3.4;
  // The pit it turns in, seen through the frame.
  p.push(deep(box(6.6, 2.5, 0.2)).translate(0, 0, -2.4));
  // Rim in two courses: teeth outside, a wound channel inside.
  p.push(...gear(R, 34, 0.34, 0.42, 3110, { spokes: 0, tooth: 0.055 }).map((g) => g.translate(0, cy, z)));
  p.push(put(paint(turned([[R - 0.72, -0.2], [R - 0.36, -0.24], [R - 0.36, 0.24], [R - 0.72, 0.2], [R - 0.72, -0.2]], 40), (q, n, out) => { const a = Math.atan2(q.z, q.x), k = Math.floor((a / (Math.PI * 2) + 0.5) * 10); wool([LINEN, STOLEN[0], LINEN, STOLEN[1], STOLEN[2], LINEN, STOLEN[3], LINEN, STOLEN[4], LINEN][Math.min(9, k)], 3120)(q, n, out); }, 30), [0, cy, z], [Math.PI / 2, 0, 0]));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    p.push(put(iron(block(0.3, R - 1.2, 0.26, { chamfer: 0.05, taper: 0.3, seed: 3130 + i }), 3130 + i, { tone: 0.95 }), [-Math.sin(a) * 0.55, cy + Math.cos(a) * 0.55, z], [0, 0, a]));
    // Eyes in the spokes, thread strung from one to the next.
    const b = a + (Math.PI * 2 * 3) / 8, q = 2.0;
    p.push(cord([[-Math.sin(a) * q, cy + Math.cos(a) * q, z + 0.18], [-Math.sin((a + b) / 2) * q * 0.4, cy + Math.cos((a + b) / 2) * q * 0.4, z + 0.2], [-Math.sin(b) * q, cy + Math.cos(b) * q, z + 0.18]], 0.024, i % 2 ? LINEN : STOLEN[i % 5], { rings: 4 }));
  }
  // The hub, with the light of the thread it is winding.
  p.push(iron(turned([[0, -0.4], [0.74, -0.4], [0.78, 0.22], [0.6, 0.4], [0.42, 0.42]], 14).rotateX(Math.PI / 2), 3140, { tone: 1.1, crease: 26 }).translate(0, cy, z), lit(turned([[0.4, 0.38], [0, 0.44]], 12).rotateX(Math.PI / 2), WEAVE, 0.75).translate(0, cy, z), ...[0, 1, 2].map((i) => put(iron(box(0.1, 0.92, 0.08), 3142 + i, { tone: 1.3 }), [0, cy, z + 0.46], [0, 0, i * 1.047]).translate(Math.sin(i * 1.047) * 0.46, -Math.cos(i * 1.047) * 0.46, 0)));
  // The frame: two leaning legs a side, and a breast beam in front of the lower half.
  for (const s of [-1, 1]) {
    p.push(iron(limb([[s * 2.5, 0, -0.42], [s * 1.35, 1.7, -0.6], [s * 0.36, cy + 0.1, -0.74]], [0.32, 0.27, 0.22], { sides: 6, rings: 6 }), 3150 + s, { tone: 1.12, foot: 0.4, crease: 34 }));
    p.push(iron(block(1.1, 0.4, 0.9, { chamfer: 0.09, wear: 0.02, seed: 3152 + s }), 3152, { tone: 0.88, foot: 0.3 }).translate(s * 2.6, 0, -0.5));
    // Driven gears at the sides, on their own posts.
    p.push(...post(s * 3.95, -1.2, s > 0 ? 2.6 : 3.7, 0.5, 3156 + s, 0.95), ...gear(s > 0 ? 0.92 : 0.72, s > 0 ? 15 : 12, 0.24, 0.24, 3160 + s * 20, { spokes: 4, tone: 1.15, tooth: 0.12 }).map((g) => put(g, [s * 3.95, s > 0 ? 2.5 : 3.6, -0.78], [0, 0, 0.12 * s])));
    p.push(...cageLamp(s * 3.95, s > 0 ? 2.72 : 3.8, -1.2, 1.0), ...cageLamp(s * 3.3, 0.02, -0.12, 1.2));
    // Threads run from the rim to bobbins on the bed.
    [2.9, 2.55, 2.2].forEach((r0, i) => {
      const x = s * (1.95 - i * 0.6), a = s * (0.98 - i * 0.24);
      p.push(...bobbin(x, 0.42, -0.02, 0.62, STOLEN[(i + (s > 0 ? 2 : 0)) % 5], 3200 + i * 5 + s, 7));
      p.push(cord([[x, 0.95, -0.02], [x + s * 0.14, 1.5, -0.5], [Math.sin(a) * r0, cy - Math.cos(a) * r0 * 0.75, z + 0.3]], 0.022, STOLEN[(i + (s > 0 ? 2 : 0)) % 5], { rings: 3 }));
    });
  }
  p.push(iron(block(5.0, 0.42, 0.62, { chamfer: 0.08, wear: 0.02, seed: 3170 }), 3170, { tone: 1.05, foot: 0.2 }).translate(0, 0, -0.02));
  // The thread everything else is wound for, going up into the dark.
  for (const x of [-0.5, 0.35]) p.push(liveCord([[x * 5.2, cy + 2.0, z + 0.3], [x * 5.0, 6.2, z + 0.1], [x * 4.9, 7.0, z]], 0.024, 0.8, { rings: 2 }));
  return join(p);
}

/** What the cloth shows, on a grid of -1…1 across and 0…1 up: 0 ground, 1 border, 2 throne, 3 its shadow, 4 rays. */
function picture(u: number, v: number): number {
  const a = Math.abs(u);
  if (a > 0.93 || v < 0.05) return 1;
  // A dais of two steps, a seat, a tall back with five tines, and nobody.
  if (v < 0.13) return a < 0.52 ? 2 : 0;
  if (v < 0.2) return a < 0.4 ? 2 : 0;
  if (v < 0.42) return a < 0.29 ? (a < 0.2 ? 3 : 2) : 0;
  if (v < 0.5) return a < 0.33 ? 2 : 0;
  if (v < 0.86) return a < 0.25 ? (a < 0.17 ? 3 : 2) : (Math.floor((Math.atan2(u, v - 0.62) + Math.PI) * 4) % 2 ? 4 : 0);
  return 0;
}

/** Arena: a warp nine meters wide, woven as far as an empty throne; the crown over it is only drawn in live thread. */
function threadWall(): Geo {
  const p: Geo[] = [...bed(4.5, 2.2, 3301)];
  const z = -0.85;
  p.push(deep(box(8.2, 5.6, 0.16)).translate(0, 0.3, z - 0.5));
  for (const s of [-1, 1]) {
    p.push(...post(s * 4.1, z, 5.7, 0.62, 3310 + s * 4), iron(limb([[s * 4.1, 3.6, z + 0.25], [s * 3.7, 4.7, z + 0.42], [s * 3.0, 5.5, z + 0.3]], [0.13, 0.12, 0.1], { sides: 5, rings: 5 }), 3318, { tone: 1.2 }));
    p.push(...gear(0.78, 13, 0.22, 0.2, 3320 + s, { spokes: 4, tone: 1.2, tooth: 0.12 }).map((g) => put(g, [s * 4.1, 0.95, z + 0.48], [0, 0, 0.2 * s])), ...cageLamp(s * 4.12, 2.55, z + 0.52, 1.1), iron(block(0.42, 0.12, 0.5, { chamfer: 0.03, seed: 3325 }), 3325, { tone: 1.2 }).translate(s * 4.12, 2.42, z + 0.44));
  }
  // The beam, and the roller the warp comes off.
  p.push(iron(block(9.0, 0.66, 0.86, { chamfer: 0.12, wear: 0.03, seed: 3330 }), 3330, { tone: 1.05 }).translate(0, 5.72, z), put(winding(0.32, -3.6, 3.6, 12, 9, LINEN, { seed: 3331, belly: 0 }), [0, 5.5, z + 0.34], [0, 0, Math.PI / 2]));
  for (const x of [-3.0, -1.0, 1.0, 3.0]) p.push(iron(block(0.3, 0.78, 0.98, { chamfer: 0.05, seed: 3332 }), 3332, { tone: 1.2 }).translate(x, 5.66, z));
  // The cloth beam below, with what was already woven rolled on it.
  p.push(put(winding(0.4, -3.6, 3.6, 7, 10, 0x5c4468, { seed: 3340, belly: 0 }), [0, 0.52, z + 0.42], [0, 0, Math.PI / 2]), iron(block(8.0, 0.24, 1.1, { chamfer: 0.05, seed: 3341 }), 3341, { tone: 0.85 }).translate(0, 0, z + 0.4));
  // The cloth: a grid of stitches, to an edge that rises where the weaver was working last.
  const W = 7.2, H = 3.7, cols = 44, rows = 23, y0 = 0.82;
  const inks = [0x3f3450, 0x75606a, 0xa2949c, 0x1b1422, 0x5a4a6c].map((c) => new THREE.Color(c));
  const edge = (u: number) => 0.8 + 0.12 * Math.sin(u * 2.4 + 0.7) + 0.05 * (noise3(u * 9 + 4, 1, 1, 3350) - 0.5) * 2;
  const pos: number[] = [], col: number[] = [], nor: number[] = [];
  const hand = new Hand(3351), c = new THREE.Color();
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
    const u = ((k + 0.5) / cols) * 2 - 1, v = (r + 0.5) / rows;
    if (v > edge(u)) continue;
    const x0 = (k / cols - 0.5) * W, x1 = ((k + 1) / cols - 0.5) * W, a = y0 + (r / rows) * H, b = y0 + ((r + 1) / rows) * H;
    c.copy(inks[picture(u, v)]).multiplyScalar(((r + k) % 2 ? 0.86 : 1.08) * hand.range(0.86, 1.1));
    for (const [x, y] of [[x0, a], [x1, a], [x1, b], [x0, a], [x1, b], [x0, b]]) { pos.push(x, y, z + 0.4 - 0.1 * v); nor.push(0, 0, 1); col.push(c.r, c.g, c.b); }
  }
  const cloth = new THREE.BufferGeometry();
  cloth.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  cloth.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  cloth.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  p.push(cloth);
  // The warp above it, every seventh thread stolen.
  const n = 54;
  for (let i = 0; i < n; i++) { const u = ((i + 0.5) / n) * 2 - 1; p.push(...warp(u * W / 2 - 0.05, u * W / 2 + 0.05, y0 + Math.min(1, edge(u)) * H - 0.03, 5.5, z + 0.3, 1, 0.045, () => (i % 7 === 3 ? STOLEN[(i / 7 | 0) % 5] : LINEN), 3360 + i)); }
  // The crown that was to go over the throne, sketched on the warp in live thread.
  const crown: Vec3[] = [[-0.62, 4.62, 0], [-0.8, 5.22, 0], [-0.42, 4.9, 0], [-0.28, 5.36, 0], [0, 4.94, 0], [0.28, 5.36, 0], [0.42, 4.9, 0], [0.8, 5.22, 0], [0.62, 4.62, 0]];
  for (let i = 0; i < crown.length; i++) { const a = crown[i], b = crown[(i + 1) % crown.length]; p.push(liveCord([[a[0] * 1.15, a[1], z + 0.36], [(a[0] + b[0]) * 0.575, (a[1] + b[1]) / 2, z + 0.38], [b[0] * 1.15, b[1], z + 0.36]], 0.03, 0.95, { rings: 1 })); }
  for (const x of [-0.55, 0.0, 0.55]) p.push(liveCord([[x, 3.72, z + 0.36], [x, 4.2, z + 0.37], [x, 4.64, z + 0.36]], 0.016, 0.6, { rings: 1 }));
  // The shuttle, left where it was; thread still in it.
  p.push(put(timber(turned([[0, -0.52], [0.13, -0.28], [0.16, 0], [0.13, 0.28], [0, 0.52]], 7), 3420, 1.8), [2.3, 4.36, z + 0.5], [0, 0, 1.35]), liveCord([[2.3, 4.36, z + 0.62], [1.6, 4.1, z + 0.6], [0.9, 4.02, z + 0.42]], 0.02, 0.8, { rings: 4 }));
  // Slack ends over the bed.
  for (const [x, k] of [[-2.9, 0], [-1.6, 2], [1.9, 4], [3.1, 3]] as const) p.push(cord([[x, 0.8, z + 0.82], [x + 0.12, 0.42, z + 0.98], [x - 0.1, 0.24, z + 1.05], [x + 0.25, 0.1, z + 1.35]], 0.026, STOLEN[k], { rings: 7 }));
  return join(p);
}

/** Either room, when nothing larger fits: a rack of bobbins, one of them live. */
function bobbinStand(): Geo {
  const p: Geo[] = [...bed(1.1, 1.1, 3501)];
  const z = -0.6;
  for (const s of [-1, 1]) p.push(iron(block(0.17, 2.3, 0.3, { chamfer: 0.035, taper: 0.1, seed: 3510 + s }), 3510 + s, { foot: 0.3 }).translate(s * 0.88, 0, z));
  p.push(iron(block(2.1, 0.2, 0.5, { chamfer: 0.05, seed: 3514 }), 3514, { tone: 1.15 }).translate(0, 2.24, z), deep(box(1.7, 2.1, 0.06)).translate(0, 0.1, z - 0.2));
  [0.06, 0.84, 1.56].forEach((y, r) => {
    p.push(timber(box(1.66, 0.09, 0.46), 3516 + r, 1.2).translate(0, y, z));
    [-0.55, 0, 0.55].forEach((x, i) => { if (r === 1 && i === 1) return; p.push(...bobbin(x, y + 0.09, z, 0.52 + 0.08 * ((i + r) % 2), [LINEN, ...STOLEN][(r * 3 + i) % 6], 3520 + r * 12 + i * 4, 7)); });
  });
  // The live one, taken down a moment ago.
  p.push(iron(turned([[0.14, 0.93], [0.14, 0.97], [0.05, 1.0]], 7), 3560).translate(0, 0, z + 0.04), lit(turned([[0.1, 0.99], [0.13, 1.18], [0.1, 1.36]], 8), WEAVE, 0.9).translate(0, 0, z + 0.04), iron(turned([[0.13, 1.36], [0.13, 1.41], [0, 1.46]], 7), 3561).translate(0, 0, z + 0.04));
  p.push(liveCord([[0.08, 1.1, z + 0.14], [0.2, 0.7, z + 0.42], [0.05, 0.2, z + 0.62], [-0.2, 0.05, z + 0.85]], 0.017, 0.8, { rings: 8 }), cord([[-0.55, 1.9, z + 0.14], [-0.5, 1.4, z + 0.36], [-0.62, 1.0, z + 0.3]], 0.022, mul(STOLEN[2], 1.1), { rings: 5 }), ...cageLamp(0.62, 2.42, z, 0.72));
  return join(p);
}

export const PRISON_LANDMARKS = {
  'heart.spindleCore': spindleCore, 'heart.greatWheel': greatWheel, 'heart.threadWall': threadWall, 'heart.bobbinStand': bobbinStand,
};
