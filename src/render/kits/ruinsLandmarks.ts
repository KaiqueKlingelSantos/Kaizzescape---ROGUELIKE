import * as THREE from 'three';
import { block, blob, Hand, join, limb, put, rock, turned, type Vec3 } from '../sculpt';
import { chain } from './catacombKit';
import { arcBar, bay, BINDINGS, books, box, brass, cloth, COOL, crystal, dark, drum, flat, hoop, lamp, LAMP, letter, lit, marble, openBook, page, paper, tome, walnut } from './ruinsKit';

/**
 * Focal pieces of the Arcane Ruins (docs/visual-overhaul/BIOME_REDESIGN.md §8; sizes in data/surfaces.ts). Origin on
 * the wall line at floor level, facing the room (+z). Everything that broke here still hangs where it broke.
 */
type Geo = THREE.BufferGeometry;

/** The worked ground under a piece that opens the wall. */
const footing = (halfWidth: number, depth: number, seed: number): Geo[] => [marble(block(halfWidth * 2, 0.6, depth, { chamfer: 0.06, wear: 0.02, seed }), seed, { tone: 0.8 }).translate(0, -0.5, -depth / 2 + 0.05)];

/** Rubble that stopped in the air: [x, y, z, radius]. */
const drift = (list: ReadonlyArray<readonly [number, number, number, number]>, seed: number): Geo[] => list.map(([x, y, z, r], i) => marble(rock(r, { cuts: 7, detail: 0, seed: seed + i }), seed + i, { tone: 1.08 }).translate(x, y, z));

/** The wedge stones of a round frame around (0, cy), from angle `a` to `b`; those in `loose` have moved outward. */
function wedges(cy: number, z: number, r: number, n: number, seed: number, o: { depth?: number; thick?: number; skip?: readonly number[]; loose?: readonly number[] } = {}): Geo[] {
  const { depth = 0.55, thick = 0.4, skip = [], loose = [] } = o;
  const hand = new Hand(seed);
  const out: Geo[] = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    const spin = hand.off(0.35), push = hand.range(0.16, 0.3);
    if (skip.includes(i)) continue;
    const away = loose.includes(i);
    const q = r + (away ? push : 0);
    out.push(put(marble(block(((Math.PI * 2 * r) / n) * 1.08, thick, depth, { chamfer: 0.045, wear: 0.015, taper: -0.12, seed: seed + i }), seed + i, { tone: 0.88 + ((i * 5) % 4) * 0.06, dust: 0.25 }), [Math.cos(a) * q, cy + Math.sin(a) * q, z + (away ? spin * 0.3 : 0)], [away ? spin * 0.6 : 0, away ? spin : 0, a - Math.PI / 2 + (away ? spin * 0.5 : 0)]));
  }
  return out;
}

/** A robed scholar in marble, `s` × 3.6 m; their head hovers above the collar. */
function scholar(at: Vec3, s: number, seed: number, reading: boolean): Geo[] {
  const m = (g: Geo, k: number, tone = 1) => marble(g, seed + k, { tone, dust: 0.3, crease: 46 });
  const p: Geo[] = [
    m(limb([[0, 0, 0], [0, 0.7, 0.03], [0, 1.6, 0], [0, 2.25, -0.02], [0, 2.62, 0]], [0.72, 0.6, 0.47, 0.5, 0.24], { sides: 18, rings: 9, ridge: 0.09, ridges: 9, seed }), 0),
    // The mantle over the shoulders, and the empty collar.
    m(turned([[0.66, 1.86], [0.63, 2.1], [0.42, 2.48], [0.27, 2.62]], 14, { wobble: 0.04, seed }), 1, 1.12),
    m(turned([[0.24, 2.58], [0.31, 2.8], [0.27, 2.84], [0.17, 2.64], [0, 2.62]], 12), 2, 1.08),
    lit(turned([[0.17, 2.66], [0, 2.7]], 8), COOL, 0.8),
    m(blob([0.23, 0.31, 0.25], { detail: 2, lump: 0.05, seed }), 3, 1.18).translate(0.05, 3.28, 0.06),
    m(block(0.09, 0.3, 0.12, { chamfer: 0.03 }), 4, 1.25).translate(0.05, 3.12, 0.27),
    // Blindfolded: they were not to see what they copied.
    brass(hoop(0.265, 0.05, 0.12, 14), seed).rotateX(Math.PI / 2 + 0.06).translate(0.05, 3.35, 0.06),
  ];
  for (const k of [-1, 1]) {
    const hand: Vec3 = reading ? [0.3 * k, 1.72, 0.66] : [0.26 * k, 1.5, 0.52];
    p.push(m(limb([[0.5 * k, 2.3, 0], [0.7 * k, 1.8, 0.16], [0.52 * k, 1.62, 0.48], hand], [0.2, 0.23, 0.24, 0.13], { sides: 9, rings: 8, ridge: 0.08, ridges: 4, seed: seed + k }), 5, 1.03));
    p.push(m(limb([[0.52 * k, 1.66, 0.46], [0.54 * k, 1.3, 0.44], [0.5 * k, 0.98, 0.42]], [0.2, 0.17, 0.05], { sides: 7, rings: 4, flat: 0.6 }), 6, 0.95));
  }
  if (reading) p.push(...openBook([0, 1.76, 0.72], 0.52, [0.42, 0, 0], { glow: 0.95, lines: 4, color: BINDINGS[3] }));
  p.push(...drift([[0.3, 2.98, 0.16, 0.06], [-0.2, 3.0, 0.12, 0.05]], seed + 20));
  return p.map((g) => put(g, at, [0, 0, 0], s));
}

/** Start: the academy's round gate. Its dial still knows the hour the lessons stopped. */
function academyGate(): Geo {
  const cy = 2.0;
  const p: Geo[] = [...footing(2.7, 1.6, 501),
    // Three steps, and the dark beyond.
    ...[0, 1].map((i) => marble(block(3.9 - i * 0.7, 0.2, 1.3 - i * 0.35, { chamfer: 0.045, wear: 0.02, seed: 502 + i }), 502 + i, { tone: 0.9 + i * 0.1, foot: 0.12 }).translate(0, i * 0.18, -0.5 - i * 0.14)),
    dark(turned([[1.52, 0], [0, 0.01]], 20)).rotateX(Math.PI / 2).translate(0, cy, -0.95),
    ...wedges(cy, -0.72, 1.74, 18, 510, { depth: 0.7, thick: 0.46, skip: [3], loose: [2, 4, 5] }),
    brass(hoop(1.5, 0.09, 0.3, 28), 530).translate(0, cy, -0.66),
    // The dial: three rings that no longer agree.
    put(brass(hoop(1.24, 0.07, 0.07, 26), 531, 1.15), [0, cy, -0.62], [0.12, 0.16, 0]), put(brass(hoop(0.86, 0.06, 0.06, 20), 532, 1.2), [0.03, cy, -0.56], [-0.3, 0.35, 0]), put(brass(hoop(0.46, 0.05, 0.06, 14), 533, 1.3), [0, cy, -0.52], [0.4, -0.3, 0]),
    lit(turned([[0, -0.06], [0.17, 0], [0, 0.06]], 12), LAMP, 0.95).rotateX(Math.PI / 2).translate(0, cy, -0.5),
  ];
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; p.push(...letter(i, [Math.cos(a) * 1.05, cy + Math.sin(a) * 1.05, -0.6], i % 3 ? 0.17 : 0.25, [0, 0, a - Math.PI / 2], i % 3 ? COOL : LAMP, 0.9)); }
  for (const [a, l] of [[1.15, 1.1], [-0.5, 0.75]]) p.push(put(brass(box(0.05, l, 0.03), 534, 1.5), [0, cy, -0.48], [0, 0, a - Math.PI / 2]));
  for (const s of [-1, 1]) {
    p.push(marble(block(0.9, 0.34, 0.9, { chamfer: 0.06, wear: 0.03, seed: 540 }), 540, { tone: 0.86, foot: 0.25 }).translate(2.2 * s, 0, -0.55), drum(s < 0 ? 1.5 : 0.85, 0.32, 541 + s, true).translate(2.2 * s, 0.32, -0.55));
    if (s < 0) p.push(marble(block(0.92, 0.22, 0.92, { chamfer: 0.06, wear: 0.02, seed: 543 }), 543, { tone: 1.1, dust: 0.4 }).translate(-2.2, 1.8, -0.55), ...lamp(-2.2, 2.02, -0.55, 1.1));
    else p.push(put(drum(0.62, 0.31, 544, true, 1.08), [2.24, 1.42, -0.52], [0.12, 0.3, -0.16]), put(marble(block(0.86, 0.2, 0.86, { chamfer: 0.06, wear: 0.04, seed: 545 }), 545, { tone: 1.12, dust: 0.4 }), [2.2, 2.24, -0.55], [-0.08, 0.4, -0.1]), ...lamp(2.02, 0.0, 0.18, 1.1));
  }
  p.push(...drift([[1.5, 3.75, -0.6, 0.12], [0.9, 4.0, -0.5, 0.09], [2.0, 3.3, -0.4, 0.08]], 550), ...crystal(0.7, 0.13, 5, { light: 0.5 }).map((g) => put(g, [1.5, 0.05, 0.02], [0.2, 0, -0.3])), ...crystal(0.45, 0.1, 5).map((g) => put(g, [1.72, 0.03, 0.14], [0.4, 0, -0.5])));
  return join(p);
}

/** Combat: the orrery. It models a sky with one star too many. */
function orrery(): Geo {
  const cy = 2.2;
  const p: Geo[] = [...footing(2.6, 1.9, 601),
    marble(turned([[1.42, 0], [1.42, 0.2], [1.28, 0.28], [1.1, 0.3], [1.06, 0.62], [1.2, 0.7], [1.2, 0.82], [0, 0.84]], 18), 602, { foot: 0.3, crease: 26 }).translate(0, 0, -0.75),
    brass(turned([[0.4, 0.8], [0.3, 0.94], [0.1, 1.06], [0.08, cy - 0.3], [0.16, cy - 0.26]], 9), 603).translate(0, 0, -0.75),
    lit(blob([0.29, 0.29, 0.29], { detail: 1, lump: 0 }), LAMP, 1.05).translate(0, cy, -0.75),
  ];
  const ring = (r: number, w: number, tilt: Vec3, from: number, to: number, seed: number) => p.push(put(brass(arcBar(r, from, to, w, 26, 4), seed, 1.1), [0, cy, -0.75], tilt));
  ring(0.72, 0.035, [1.25, 0, 0.2], 0, 6.2, 604);
  ring(1.16, 0.045, [1.12, 0, -0.32], 0.2, 5.6, 605);
  ring(1.66, 0.055, [1.36, 0, 0.24], 0.0, 4.7, 606);
  // The meridian: a broken upright hoop, its missing piece still in line.
  p.push(put(brass(arcBar(1.82, -0.9, 1.9, 0.08, 20, 5), 607), [0, cy, -0.82], [0, 0.25, 0]), put(brass(arcBar(1.82, 2.5, 4.1, 0.08, 12, 5), 608), [-0.05, cy, -0.82], [0, 0.25, 0]), put(brass(arcBar(1.98, 2.05, 2.36, 0.07, 4, 5), 609, 1.2), [0, cy, -0.8], [0, 0.25, 0]));
  const world = (tilt: Vec3, r: number, a: number, size: number, color: number, light = false) => {
    const v = new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0).applyEuler(new THREE.Euler(tilt[0], tilt[1], tilt[2], 'ZYX'));
    const g = blob([size, size, size], { detail: 1, lump: 0.03, seed: Math.round(a * 9) });
    p.push((light ? lit(g, color, 0.85) : cloth(g, color)).translate(v.x, cy + v.y, -0.75 + v.z));
  };
  world([1.25, 0, 0.2], 0.72, 5.4, 0.11, 0xb88a5c); world([1.12, 0, -0.32], 1.16, 4.4, 0.17, 0x6f86b8); world([1.12, 0, -0.32], 1.16, 2.2, 0.1, 0xa8a49a);
  world([1.36, 0, 0.24], 1.66, 3.9, 0.22, 0x8a5a4c); world([1.36, 0, 0.24], 1.66, 0.6, 0.14, 0x74806a); world([1.36, 0, 0.24], 1.72, 5.35, 0.13, COOL, true);
  // Letters around the drum, and what the last student left.
  for (let i = 0; i < 9; i++) { const a = -1.15 + i * 0.29; p.push(...letter(i, [Math.sin(a) * 1.085, 0.46, -0.75 + Math.cos(a) * 1.085], 0.22, [0, a, 0])); }
  p.push(...bay(0.95, 2.1, 3, 620, { depth: 0.5, gaps: 0.25 }).map((g) => put(g, [-2.05, 0, -0.95], [0, 0.32, 0])), ...lamp(2.0, 0.62, -0.55, 1.25), marble(block(0.6, 0.62, 0.6, { chamfer: 0.05, wear: 0.02, seed: 630 }), 630, { foot: 0.25 }).translate(2.0, 0, -0.55));
  p.push(...tome([-1.55, 0.0, 0.12], 0.5, 0.38, 0.13, 0.4, BINDINGS[0]), ...tome([-1.5, 0.13, 0.14], 0.42, 0.34, 0.11, -0.2, BINDINGS[2]), ...page([1.35, 0.85, 0.05], 0.36, [-0.6, 0.4, 0.3], 1, true), ...page([1.7, 1.75, 0.0], 0.32, [0.4, -0.5, -0.4], 2, true));
  return join(p);
}

/** Combat: a bookcase that began to fall the day the academy ended, and has not landed. */
function fallenLibrary(): Geo {
  const p: Geo[] = [...footing(2.9, 1.5, 701),
    ...bay(1.35, 2.9, 4, 702, { gaps: 0.1 }).map((g) => g.translate(-2.1, 0, -0.75)), ...bay(1.35, 2.35, 3, 712, { gaps: 0.35 }).map((g) => g.translate(2.15, 0, -0.75)),
    marble(block(3.0, 1.0, 0.36, { chamfer: 0.06, wear: 0.04, seed: 720 }), 720, { tone: 0.82, foot: 0.4 }).translate(0, 0, -1.15),
    // The one that fell.
    ...bay(1.35, 2.7, 4, 722, { wood: true, gaps: 0.45, depth: 0.42 }).map((g) => put(g, [-0.75, 0.75, -0.35], [-0.42, 0.0, -0.72])),
    ...drift([[-0.75, 0.42, -0.3, 0.13], [-0.45, 0.2, -0.1, 0.1], [0.1, 0.5, -0.4, 0.08]], 735),
  ];
  // Its books, in the order they left the shelf.
  const hand = new Hand(740);
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    p.push(...tome([0.55 + t * 1.55 + hand.off(0.14), 3.05 - t * t * 2.5 + hand.off(0.16), -0.3 + hand.off(0.22)], hand.range(0.3, 0.46), hand.range(0.24, 0.34), hand.range(0.08, 0.13), hand.range(0, 3), BINDINGS[i % 6], [hand.off(0.9), 0, hand.off(1.1)]));
  }
  p.push(...openBook([1.05, 2.15, 0.02], 0.4, [0.75, 0.3, -0.3], { glow: 0.9, color: BINDINGS[1] }));
  for (const [x, y, z, k] of [[0.35, 2.55, 0.1, 1], [1.55, 1.1, 0.2, 2], [0.75, 1.35, 0.18, 3], [1.95, 1.75, 0.05, 4], [-0.2, 3.35, -0.2, 5]]) p.push(...page([x, y, z], 0.33, [hand.off(0.9), hand.off(0.9), hand.off(1.4)], k, true));
  // The reader's ladder, and the lamp nobody put out.
  for (const s of [-1, 1]) p.push(walnut(limb([[-2.5 + s * 0.22, 0, 0.12], [-2.42 + s * 0.2, 2.75, -0.62]], [0.045, 0.04], { sides: 4, rings: 1 }), 750, 1.3));
  for (let i = 0; i < 7; i++) p.push(walnut(limb([[-2.72 + i * 0.012, 0.3 + i * 0.36, 0.04 - i * 0.097], [-2.28 + i * 0.01, 0.3 + i * 0.36, 0.04 - i * 0.097]], [0.028, 0.028], { sides: 4, rings: 1 }), 751, 1.4));
  p.push(...tome([-1.4, 0, -0.1], 0.5, 0.38, 0.13, 0.2, BINDINGS[3]), ...tome([-1.38, 0.13, -0.1], 0.44, 0.34, 0.12, -0.3, BINDINGS[4]), ...lamp(-1.4, 0.25, -0.1, 1.2), ...lamp(2.45, 0, 0.12, 1.2), ...crystal(0.62, 0.12, 5, { light: 0.5 }).map((g) => put(g, [0.35, 0.03, -0.35], [0.2, 0, 0.25])), ...crystal(0.4, 0.09, 5).map((g) => put(g, [0.55, 0.02, -0.25], [0.35, 0, -0.3])));
  return join(p);
}

/** Combat and event: a scholar in marble. The head was struck off; nobody told it. */
function scholarStatue(): Geo {
  const p: Geo[] = [...footing(1.9, 1.8, 801),
    marble(block(2.4, 0.34, 1.7, { chamfer: 0.06, wear: 0.03, seed: 802 }), 802, { tone: 0.84, foot: 0.25 }).translate(0, 0, -0.75), marble(block(1.7, 0.42, 1.3, { chamfer: 0.06, wear: 0.02, seed: 803 }), 803, { tone: 0.98 }).translate(0, 0.32, -0.78),
    ...scholar([0, 0.72, -0.8], 0.96, 810, true),
  ];
  for (let i = 0; i < 5; i++) p.push(...letter(i + 1, [-0.6 + i * 0.3, 0.53, -0.115], 0.22));
  // An alcove of broken ring behind it.
  p.push(...wedges(2.3, -1.45, 1.55, 16, 830, { depth: 0.4, thick: 0.34, skip: [10, 11, 12, 13], loose: [2, 3, 7] }));
  for (const s of [-1, 1]) p.push(...lamp(1.45 * s, 0, -0.05, 1.35), marble(block(0.5, 1.5, 0.45, { chamfer: 0.05, wear: 0.02, seed: 840 + s }), 840, { tone: 0.9, foot: 0.4 }).translate(1.55 * s, 0, -1.35));
  p.push(...tome([-0.86, 0.34, -0.12], 0.4, 0.3, 0.11, 0.5, BINDINGS[2]), ...tome([-0.84, 0.45, -0.12], 0.34, 0.28, 0.09, 0.1, BINDINGS[0]), ...page([0.85, 1.5, 0.05], 0.32, [0.3, -0.4, 0.5], 1, true), ...page([-0.95, 2.2, -0.1], 0.3, [-0.3, 0.6, -0.4], 2, true));
  return join(p);
}

/** Small piece: a lectern whose book waits open at the page where somebody stopped. */
function lectern(): Geo {
  const p: Geo[] = [...footing(1.1, 1.1, 901),
    marble(block(1.5, 0.22, 1.0, { chamfer: 0.05, wear: 0.02, seed: 902 }), 902, { tone: 0.88, foot: 0.2 }).translate(0, 0, -0.5),
    marble(turned([[0.36, 0.2], [0.3, 0.32], [0.15, 0.42], [0.13, 0.86], [0.24, 0.98]], 10), 903).translate(0, 0, -0.5),
    // The desk floats a hand above its stem.
    put(walnut(block(0.98, 0.09, 0.66, { chamfer: 0.025, seed: 904 }), 904, 1.2), [0, 1.14, -0.48], [0.42, 0, 0]), ...openBook([0, 1.32, -0.44], 0.4, [0.5, 0, 0], { glow: 1.0, lines: 4, color: BINDINGS[0] }),
    lit(turned([[0.1, 1.0], [0.06, 1.1], [0, 1.12]], 8), COOL, 0.7).translate(0, 0, -0.5),
    ...lamp(0.62, 0.2, -0.3, 1.15), ...tome([-0.62, 0.22, -0.3], 0.36, 0.28, 0.1, 0.4, BINDINGS[3]), ...tome([-0.6, 0.32, -0.3], 0.32, 0.26, 0.09, 0.0, BINDINGS[2]),
    ...page([-0.5, 1.75, -0.4], 0.28, [0.2, 0.4, 0.4], 1, true), ...page([0.5, 2.1, -0.5], 0.26, [-0.3, -0.4, -0.3], 2, true),
    put(brass(arcBar(0.62, 0.3, 2.85, 0.04, 14, 4), 905), [0, 1.4, -0.78]),
  ];
  for (let i = 0; i < 3; i++) p.push(...letter(i + 2, [-0.28 + i * 0.28, 2.06 + (i === 1 ? 0.12 : 0), -0.74], 0.19));
  return join(p);
}

/** Elite: the great telescope. Its last reader saw something look back. */
function telescope(): Geo {
  const p: Geo[] = [...footing(2.7, 2.0, 1001),
    marble(turned([[1.62, 0], [1.62, 0.22], [1.45, 0.3], [1.45, 0.42], [0, 0.44]], 20), 1002, { foot: 0.25, crease: 26 }).translate(0, 0, -0.9),
    brass(hoop(1.3, 0.12, 0.06, 26), 1003).rotateX(Math.PI / 2).translate(0, 0.45, -0.9),
  ];
  // The yoke.
  for (const s of [-1, 1]) p.push(walnut(limb([[0.2, 0.42, -0.9 + s * 0.62], [0.1, 1.2, -0.9 + s * 0.54], [0, 1.95, -0.9 + s * 0.46]], [0.2, 0.15, 0.13], { sides: 6, rings: 4 }), 1005, 1.15), brass(turned([[0.23, -0.05], [0.23, 0.05], [0.1, 0.1], [0, 0.1]], 10), 1006, 1.2).rotateX(Math.PI / 2).translate(0, 1.95, -0.9 + s * 0.52 + 0.06));
  // The tube, aimed over the far wall.
  const tube: Geo[] = [
    brass(turned([[0, -1.7], [0.13, -1.7], [0.15, -1.5], [0.12, -1.46], [0.13, -1.2], [0.24, -1.1], [0.25, -0.3], [0.31, -0.24], [0.31, 0.5], [0.37, 0.56], [0.38, 1.6], [0.47, 1.68], [0.47, 1.86], [0.4, 1.86], [0.38, 1.7]], 14), 1010, 0.92, 24),
    lit(turned([[0.38, 1.72], [0.2, 1.8], [0, 1.82]], 14), COOL, 0.95),
    ...[-0.62, 0.12, 1.1].map((y, i) => brass(turned([[0.27 + i * 0.045, y - 0.05], [0.34 + i * 0.045, y - 0.05], [0.34 + i * 0.045, y + 0.05], [0.27 + i * 0.045, y + 0.05]], 14), 1012, 1.35)),
    lit(turned([[0.0, -1.73], [0.09, -1.71]], 8), LAMP, 0.8),
  ];
  p.push(...tube.map((g) => put(g, [0, 1.98, -0.88], [0.24, 0, 0.86])));
  // Setting circle and counterweight.
  p.push(put(brass(hoop(0.72, 0.08, 0.05, 24), 1015, 1.15), [0.02, 1.95, -0.3], [0, 0, 0]));
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; p.push(put(brass(box(0.03, 0.12, 0.05), 1016, 1.5), [Math.cos(a) * 0.56, 1.95 + Math.sin(a) * 0.56, -0.29], [0, 0, a - Math.PI / 2])); }
  for (let i = 0; i < 4; i++) p.push(...letter(i, [Math.cos(i * 1.57 + 0.8) * 0.42, 1.95 + Math.sin(i * 1.57 + 0.8) * 0.42, -0.27], 0.17, [0, 0, 0], i % 2 ? COOL : LAMP));
  // The observer's steps and chair of books.
  for (let i = 0; i < 3; i++) p.push(walnut(block(0.72, 0.09, 0.34, { chamfer: 0.02, seed: 1020 + i }), 1020 + i, 1.25).translate(1.6 + i * 0.28, 0.28 + i * 0.26, -0.55), walnut(box(0.08, 0.28 + i * 0.26, 0.3), 1023, 0.9).translate(1.84 + i * 0.28, 0, -0.55));
  p.push(...bay(1.05, 1.9, 3, 1030, { gaps: 0.2 }).map((g) => put(g, [-2.12, 0, -1.0], [0, 0.35, 0])), ...lamp(2.2, 0.9, -0.55, 1.15), ...lamp(-1.55, 0, 0.1, 1.3));
  // A chart that will not lie flat, its stars still burning.
  const chart = put(paper(block(0.95, 0.03, 0.7, { chamfer: 0.01 }), 1040, 0.85), [1.0, 1.0, 0.0], [0.7, -0.2, 0.1]);
  p.push(chart, ...[[-0.3, 0.1], [-0.1, -0.15], [0.1, 0.12], [0.32, -0.05]].map(([x, y]) => put(lit(flat([[-0.035, 0], [0, -0.035], [0.035, 0], [0, 0.035]]), LAMP, 0.9), [1.0 + x, 1.07 - y * 0.68, 0.04 + y * 0.75], [-0.85, 0, 0])));
  p.push(...crystal(0.8, 0.15, 6, { light: 0.55 }).map((g) => put(g, [-0.75, 0.4, 0.05], [0.12, 0, 0.18])), ...crystal(0.5, 0.11, 5).map((g) => put(g, [-0.52, 0.4, 0.16], [0.3, 0, -0.25])));
  return join(p);
}

/** Treasure: the collector's cabinet. Glass, brass, and one thing worth all the locks. */
function cabinet(): Geo {
  const p: Geo[] = [...footing(2.2, 1.8, 1101),
    marble(turned([[1.05, 0], [1.05, 0.2], [0.9, 0.28], [0.86, 0.85], [1.0, 0.95], [1.0, 1.06], [0, 1.08]], 16), 1102, { foot: 0.3, crease: 26 }).translate(0, 0, -0.75),
    cloth(turned([[0.78, 1.07], [0.6, 1.13], [0, 1.15]], 14), 0x5a3040, 1103).translate(0, 0, -0.75),
  ];
  // The dome is its ribs: glass this clean cannot be seen.
  for (let i = 0; i < 6; i++) p.push(brass(limb([[0.86, 1.06, 0], [0.88, 1.6, 0], [0.62, 2.2, 0], [0.06, 2.5, 0]], [0.035, 0.03, 0.03, 0.03], { sides: 4, rings: 7 }), 1110, 1.2).rotateY((i / 6) * Math.PI * 2 + 0.26).translate(0, 0, -0.75));
  p.push(brass(hoop(0.92, 0.07, 0.08, 22), 1111, 1.1).rotateX(Math.PI / 2).translate(0, 1.1, -0.75), brass(hoop(0.86, 0.05, 0.06, 20), 1112, 1.1).rotateX(Math.PI / 2).translate(0, 1.72, -0.75), brass(turned([[0.12, 2.44], [0.08, 2.56], [0.13, 2.68], [0, 2.95]], 8), 1113, 1.3).translate(0, 0, -0.75));
  // What is kept: a heart of crystal, turning over its cushion.
  p.push(put(lit(turned([[0, -0.36], [0.2, 0.02], [0, 0.36]], 6), LAMP, 0.95), [0, 1.62, -0.75], [0, 0.3, 0.12]), put(brass(hoop(0.4, 0.03, 0.03, 16), 1114, 1.4), [0, 1.62, -0.75], [1.2, 0, 0.3]), put(brass(hoop(0.5, 0.03, 0.03, 18), 1115, 1.4), [0, 1.62, -0.75], [0.5, 0.5, 0]));
  for (let i = 0; i < 7; i++) { const a = -0.95 + i * 0.316; p.push(...letter(i, [Math.sin(a) * 0.885, 0.55, -0.75 + Math.cos(a) * 0.885], 0.24, [0, a, 0], LAMP, 0.85)); }
  for (const s of [-1, 1]) {
    p.push(...bay(1.05, 2.6, 4, 1120 + s * 9, { gaps: 0.3, per: 6 }).map((g) => put(g, [1.72 * s, 0, -0.95], [0, -0.3 * s, 0])));
    p.push(marble(block(0.5, 0.75, 0.5, { chamfer: 0.05, wear: 0.02, seed: 1130 }), 1130, { foot: 0.3 }).translate(1.42 * s, 0, 0.02));
  }
  // Two lesser finds: a globe, and a jar that holds a small storm.
  p.push(cloth(blob([0.2, 0.2, 0.2], { detail: 1, lump: 0.02 }), 0x5b7796, 1131).translate(-1.42, 1.06, 0.02), put(brass(arcBar(0.25, -1.4, 1.7, 0.025, 12, 4), 1132, 1.3), [-1.42, 1.06, 0.02], [0, 0.4, 0]), brass(turned([[0.14, 0.75], [0.04, 0.8], [0.04, 0.86]], 7), 1133).translate(-1.42, 0, 0.02));
  p.push(brass(turned([[0.17, 0.75], [0.17, 0.82]], 8), 1134).translate(1.42, 0, 0.02), lit(turned([[0.12, 0.82], [0.16, 0.95], [0.13, 1.18], [0.07, 1.26]], 8), COOL, 0.75).translate(1.42, 0, 0.02), brass(turned([[0.1, 1.24], [0.1, 1.32], [0, 1.34]], 7), 1135).translate(1.42, 0, 0.02));
  p.push(...lamp(-1.7, 2.76, -0.95, 0.9), ...lamp(1.7, 2.76, -0.95, 0.9));
  return join(p);
}

/** Event: the standing circle. Its stones were set by hand; the air holds them now. */
function runeCircle(): Geo {
  const cy = 1.95;
  const p: Geo[] = [...footing(2.4, 1.7, 1201),
    marble(turned([[1.75, 0], [1.75, 0.16], [1.6, 0.24], [0, 0.25]], 22), 1202, { tone: 0.88, foot: 0.18, crease: 26 }).translate(0, 0, -0.8), marble(turned([[1.05, 0.24], [1.05, 0.38], [0.95, 0.42], [0, 0.42]], 18), 1203, { crease: 26 }).translate(0, 0, -0.8),
  ];
  // Eleven standing stones, bottom ones seated, the upper ones adrift.
  const hand = new Hand(1210);
  for (let i = 0; i < 11; i++) {
    const a = -Math.PI / 2 + ((i + 0.5) / 11) * Math.PI * 2;
    const high = Math.sin(a) > -0.3;
    const r = 1.42 + (high ? hand.range(0.0, 0.14) : 0);
    const at: Vec3 = [Math.cos(a) * r, cy + Math.sin(a) * r, -0.8 + (high ? hand.off(0.12) : 0)];
    const rot: Vec3 = [high ? hand.off(0.2) : 0, high ? hand.off(0.25) : 0, a - Math.PI / 2 + (high ? hand.off(0.12) : 0)];
    const stone: Geo[] = [marble(block(0.62, 0.42, 0.36, { chamfer: 0.05, wear: 0.03, taper: -0.12, seed: 1211 + i }), 1211 + i, { tone: 0.92 + (i % 3) * 0.08 }).translate(0, -0.21, 0), ...letter(i, [0, 0, 0.2], 0.28, [0, 0, 0], i % 4 === 1 ? LAMP : COOL, 1.0)];
    p.push(...stone.map((g) => put(g, at, rot)));
  }
  // The eye of the circle: a small bright word nobody has finished.
  p.push(put(lit(hoop(0.42, 0.045, 0.02, 20), COOL, 0.9), [0, cy, -0.8]), put(lit(hoop(0.62, 0.02, 0.02, 24), COOL, 0.6), [0, cy, -0.8], [0.35, 0.3, 0]), ...letter(1, [0, cy, -0.78], 0.46, [0, 0, 0], LAMP, 1.0));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; p.push(put(lit(box(0.03, 0.14, 0.02), COOL, 0.8), [Math.cos(a) * 0.5, cy + Math.sin(a) * 0.5, -0.8], [0, 0, a - Math.PI / 2])); }
  for (const s of [-1, 1]) p.push(marble(block(0.55, 0.5, 0.55, { chamfer: 0.05, wear: 0.03, seed: 1230 }), 1230, { foot: 0.25 }).translate(1.95 * s, 0, -0.35), ...lamp(1.95 * s, 0.5, -0.35, 1.2), drum(s > 0 ? 2.2 : 1.3, 0.24, 1232 + s, true).translate(2.05 * s, 0, -1.25), marble(block(0.66, 0.18, 0.66, { chamfer: 0.05, wear: 0.02, seed: 1234 }), 1234, { tone: 1.1, dust: 0.4 }).translate(2.05 * s, s > 0 ? 2.2 : 1.3, -1.25));
  p.push(...drift([[0.7, 3.6, -0.7, 0.09], [-0.5, 3.72, -0.8, 0.07], [1.3, 3.3, -0.6, 0.06]], 1240));
  return join(p);
}

/** Shop: the bookbinder's bench. They mend what others tore, and charge by the page. */
function bindery(): Geo {
  const p: Geo[] = [...footing(2.4, 1.7, 1301),
    ...[-1.55, 0, 1.55].flatMap((x, i) => bay(1.45, 2.7, 4, 1302 + i * 11, { gaps: 0.15, per: 7 }).map((g) => g.translate(x, 0, -0.95))),
    walnut(block(3.1, 0.14, 0.86, { chamfer: 0.035, wear: 0.01, seed: 1340 }), 1340, 1.35).translate(0, 0.88, -0.05), walnut(block(2.8, 0.86, 0.52, { chamfer: 0.03, seed: 1341 }), 1341, 0.95).translate(0, 0, -0.1),
    ...[-0.95, 0, 0.95].map((x) => walnut(block(0.8, 0.56, 0.06, { chamfer: 0.03, seed: 1342 }), 1342, 1.3).translate(x, 0.16, 0.17)),
  ];
  // The press.
  p.push(...[-0.34, 0.34].map((x) => brass(turned([[0.07, 1.02], [0.05, 1.08], [0.05, 1.95], [0.09, 2.0]], 7), 1350).translate(-1.0 + x, 0, -0.1)), walnut(block(0.92, 0.14, 0.32, { chamfer: 0.03 }), 1351, 1.4).translate(-1.0, 1.92, -0.1), brass(turned([[0.06, 1.35], [0.06, 2.3], [0.1, 2.34], [0, 2.4]], 8), 1352, 1.2).translate(-1.0, 0, -0.1), put(brass(limb([[-0.36, 0, 0], [0.36, 0, 0]], [0.035, 0.035], { sides: 5, rings: 1 }), 1353, 1.4), [-1.0, 2.2, -0.1], [0, 0.6, 0]), walnut(block(0.62, 0.09, 0.4, { chamfer: 0.02 }), 1354, 1.2).translate(-1.0, 1.28, -0.1), ...tome([-1.0, 1.02, -0.1], 0.56, 0.4, 0.25, 0, BINDINGS[0]));
  // Work in hand.
  p.push(...openBook([0.1, 1.03, 0.0], 0.36, [0.12, 0, 0], { color: BINDINGS[3], lines: 4 }), ...tome([0.85, 1.02, 0.02], 0.44, 0.34, 0.12, 0.2, BINDINGS[2]), ...tome([0.86, 1.14, 0.0], 0.4, 0.3, 0.1, -0.15, BINDINGS[4]), ...tome([0.84, 1.24, 0.02], 0.34, 0.28, 0.1, 0.3, BINDINGS[1]), ...lamp(1.32, 1.02, -0.05, 1.15), ...lamp(-0.45, 1.02, -0.18, 1.05));
  // Pages hung to dry on a line, held by nothing at the far end.
  p.push(brass(limb([[-2.15, 2.72, -0.35], [0, 2.52, -0.25], [2.15, 2.72, -0.35]], [0.014, 0.014, 0.014], { sides: 3, rings: 8 }), 1360, 1.2));
  for (let i = 0; i < 6; i++) { const x = -0.35 + i * 0.42; p.push(...page([x, 2.3 + 0.045 * x * x, -0.24], 0.36, [0.06, 0, (i % 2 ? 0.08 : -0.06)], i, true)); }
  // The sign: a needle through a leaf.
  p.push(...chain([1.95, 3.1, -0.5], [1.95, 2.62, -0.3], 0.035));
  p.push(walnut(block(0.42, 0.5, 0.42, { chamfer: 0.03, seed: 1370 }), 1370).translate(-1.95, 0, 0.3), ...[0, 1, 2, 3].map((i) => put(paper(limb([[0, 0, 0], [0, 0.62 + (i % 2) * 0.12, 0]], [0.055, 0.055], { sides: 6, rings: 1 }), 1371 + i, 0.9 + i * 0.05), [-2.05 + (i % 2) * 0.18, 0.3, 0.2 + Math.floor(i / 2) * 0.18], [0.1, 0, (i % 2 ? -0.14 : 0.1)])));
  return join(p);
}

/** Secret: the cage the first Weavers were kept in, and the one thing they were allowed to keep. */
function weaverCage(): Geo {
  const p: Geo[] = [...footing(1.8, 1.7, 1401),
    marble(turned([[1.35, 0], [1.35, 0.2], [1.22, 0.27], [0, 0.28]], 18), 1402, { tone: 0.84, foot: 0.2, crease: 26 }).translate(0, 0, -0.78),
    marble(rock(1.2, { seed: 1403, cuts: 12, detail: 2, squash: 0.95 }), 1403, { tone: 0.72, crease: 18, foot: 0.5 }).scale(1.35, 1.0, 0.45).translate(0, 0.1, -1.4),
    brass(hoop(1.06, 0.1, 0.1, 22), 1404).rotateX(Math.PI / 2).translate(0, 0.32, -0.78), brass(hoop(1.06, 0.07, 0.07, 22), 1405).rotateX(Math.PI / 2).translate(0, 1.55, -0.78),
    brass(turned([[0.16, 2.42], [0.1, 2.5], [0.14, 2.6], [0, 2.75]], 8), 1406, 1.3).translate(0, 0, -0.78),
  ];
  // Bars; two on the near side are bent apart, from inside.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
    const near = i === 2 || i === 3, side = i === 2 ? 1 : -1;
    const x = Math.cos(a) * 1.02, z = Math.sin(a) * 1.02, b = near ? 0.3 * side : 0;
    p.push(brass(limb([[x, 0.3, z], [x + b, 0.95, z * (near ? 1.08 : 1)], [x, 1.56, z], [x * 0.7, 2.18, z * 0.7], [0.05 * Math.cos(a), 2.48, 0.05 * Math.sin(a)]], [0.04, 0.04, 0.04, 0.035, 0.03], { sides: 4, rings: 8 }), 1410 + i, 1.05).translate(0, 0, -0.78));
  }
  // Inside: a cot, a stool, and a thread wound round nothing.
  p.push(walnut(block(1.1, 0.1, 0.46, { chamfer: 0.02 }), 1430).translate(-0.12, 0.5, -1.2), cloth(block(1.02, 0.12, 0.44, { chamfer: 0.05, wear: 0.03, seed: 1431 }), 0x6d6a80, 1431).translate(-0.12, 0.58, -1.2), ...[-0.5, 0.3].map((x) => walnut(box(0.08, 0.24, 0.4), 1432).translate(x, 0.28, -1.2)));
  p.push(lit(limb(Array.from({ length: 15 }, (_, i): Vec3 => { const t = i / 14, r = 0.3 * Math.sin(t * Math.PI) + 0.03; return [Math.cos(t * 19) * r, 0.78 + t * 0.72, -0.62 + Math.sin(t * 19) * r]; }), Array(15).fill(0.022), { sides: 4, rings: 60 }), LAMP, 1.05), lit(blob([0.08, 0.08, 0.08], { detail: 0, lump: 0 }), LAMP, 1.1).translate(0, 1.12, -0.62));
  // Tallies on the plinth, the lock on the floor.
  for (let i = 0; i < 9; i++) p.push(put(lit(box(0.03, 0.13, 0.02), COOL, 0.9), [-0.5 + i * 0.125, 0.045, 0.585 - Math.abs(i - 4) * 0.022], [0, (i - 4) * 0.1, i % 5 === 4 ? 0.9 : 0.05]));
  p.push(brass(block(0.2, 0.2, 0.09, { chamfer: 0.03 }), 1440, 1.4).rotateX(-1.4).translate(0.62, 0.02, 0.62), ...chain([0.95, 0.3, 0.02], [0.72, 0.03, 0.5], 0.05), ...crystal(0.72, 0.14, 5, { light: 0.6 }).map((g) => put(g, [1.42, 0, -0.1], [0.1, 0, -0.22])), ...crystal(0.5, 0.11, 5).map((g) => put(g, [-1.42, 0, -0.1], [0.15, 0, 0.3])), ...crystal(0.34, 0.08, 5).map((g) => put(g, [1.58, 0, 0.1], [0.3, 0, -0.45])));
  return join(p);
}

/** Boss: the Great Index. Every name ever written has a drawer; some of them are open. */
function greatIndex(): Geo {
  const p: Geo[] = [...footing(4.5, 2.6, 1501)];
  const hand = new Hand(1502);
  // Seven bays on a shallow curve.
  const card = (x: number, y: number, z: number, turn: number, k: number) => p.push(...page([x, y, z], 0.3, [hand.off(0.7), turn + hand.off(0.6), hand.off(1.2)], k, true));
  for (let b = -3; b <= 3; b++) {
    const turn = -b * 0.17, w = 1.06, tall = 4.1 - Math.abs(b) * 0.42, x = b * 1.05, z = -1.95 + b * b * 0.092;
    const face: Geo[] = [walnut(box(w, tall, 0.55), 1510 + b, 0.55).translate(0, 0.4, -0.3), marble(box(w * 1.08, 0.42, 0.8), 1520 + b, { tone: 0.86, foot: 0.3 }).translate(0, 0, -0.25), marble(block(w * 1.1, 0.24, 0.85, { chamfer: 0.06, wear: 0.02, seed: 1530 + b }), 1530 + b, { tone: 1.06, dust: 0.45 }).translate(0, tall + 0.38, -0.25)];
    const rows = Math.round(tall / 0.46), dh = (tall - 0.1) / rows;
    for (let r = 0; r < rows; r++) for (let c = 0; c < 3; c++) {
      const cx = (c - 1) * 0.335, y = 0.46 + r * dh;
      const open = hand.range(0, 1) < 0.13 ? hand.range(0.12, 0.34) : 0;
      const front = new THREE.BoxGeometry(0.3, dh - 0.06, 0.04 + open).translate(cx, y + dh / 2 - 0.02, (0.04 + open) / 2);
      front.deleteAttribute('uv'); front.deleteAttribute('normal');
      // Only the three faces the camera sees: right, top and front.
      front.setIndex(Array.from(front.index!.array).filter((_, i) => [0, 2, 4].includes(Math.floor(i / 6))));
      face.push(walnut(front, 1540 + r * 3 + c + b * 40, hand.range(0.95, 1.45)));
      face.push(brass(flat([[-0.05, -0.03], [0.05, -0.03], [0.05, 0.03], [-0.05, 0.03]]), 1541, 1.5).translate(cx, y + dh * 0.5, 0.047 + open));
      if (open) {
        const v = put(lit(flat([[-0.1, 0], [0.1, 0], [0.09, 0.16], [-0.09, 0.16]]), r % 2 ? LAMP : COOL, 0.8), [cx, y + dh - 0.12, open * 0.6]);
        face.push(v);
        const q = new THREE.Vector3(cx, y + dh + 0.15, open + 0.2).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn);
        card(x + q.x, q.y, z + q.z, turn, r + c);
      }
    }
    p.push(...face.map((g) => put(g, [x, 0, z], [0, turn, 0])));
    for (const s of b === 3 ? [-1, 1] : [-1]) { const q = new THREE.Vector3(s * 0.54, 0, 0.02).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn); p.push(drum(tall, 0.1, 1560 + b, false, 1.08).translate(x + q.x, 0.4, z + q.z)); }
  }
  // Over it, the star ring. It broke in three and kept its shape.
  const cy = 4.55, cz = -1.55;
  for (const [a, b, off, spin] of [[-0.35, 1.05, 0, 0], [1.22, 2.05, 0.14, 0.1], [2.25, 3.55, 0, -0.04]]) {
    const m = (a + b) / 2;
    p.push(put(brass(arcBar(1.95, a, b, 0.15, 14, 5), 1570, 1.1), [Math.cos(m) * off, cy + Math.sin(m) * off, cz + off], [0, spin * 2, spin]), put(brass(arcBar(1.62, a + 0.05, b - 0.05, 0.05, 12, 4), 1571, 1.35), [Math.cos(m) * off, cy + Math.sin(m) * off, cz + 0.06 + off], [0, spin * 2, spin]));
  }
  for (let i = 0; i < 13; i++) { const a = -0.25 + (i / 12) * 3.64; p.push(...letter(i, [Math.cos(a) * 1.79, cy + Math.sin(a) * 1.79, cz + 0.12], i % 3 ? 0.22 : 0.32, [0, 0, a - Math.PI / 2], i % 3 ? COOL : LAMP, 1.0)); }
  for (let i = 0; i < 7; i++) { const a = 0.05 + (i / 6) * 3.04; p.push(put(lit(turned([[0, -0.15], [0.05, 0], [0, 0.15]], 4), LAMP, 0.9), [Math.cos(a) * 2.2, cy + Math.sin(a) * 2.02, cz], [0, 0, a - Math.PI / 2])); }
  // Before it, the desk, and the book that lists the others.
  p.push(marble(turned([[1.5, 0], [1.5, 0.18], [1.34, 0.26], [0, 0.27]], 20), 1580, { foot: 0.2, crease: 26 }).translate(0, 0, -0.75), marble(turned([[0.52, 0.26], [0.4, 0.4], [0.24, 0.52], [0.24, 1.0], [0.44, 1.16]], 12), 1581).translate(0, 0, -0.75));
  p.push(lit(turned([[0.26, 1.2], [0.14, 1.36], [0, 1.4]], 10), LAMP, 0.7).translate(0, 0, -0.75), ...openBook([0, 1.72, -0.7], 0.78, [0.62, 0, 0], { glow: 1.0, lines: 5, color: BINDINGS[0] }));
  for (const s of [-1, 1]) {
    p.push(marble(block(1.3, 0.5, 1.2, { chamfer: 0.06, wear: 0.03, seed: 1590 }), 1590, { tone: 0.88, foot: 0.3 }).translate(3.75 * s, 0, -0.65), ...scholar([3.75 * s, 0.48, -0.7], 0.95, 1600 + s * 30, false));
    p.push(...lamp(1.75 * s, 0, -0.15, 1.7), ...lamp(2.75 * s, 0, 0.05, 1.5), ...tome([2.25 * s, 0, -0.1], 0.55, 0.42, 0.14, 0.3 * s, BINDINGS[2]), ...tome([2.23 * s, 0.14, -0.1], 0.5, 0.38, 0.13, -0.2, BINDINGS[3]), ...tome([2.27 * s, 0.27, -0.1], 0.42, 0.34, 0.12, 0.5, BINDINGS[1]));
  }
  p.push(...books(-0.4, 0.4, 0.27, -0.2, 0.42, 6, 1650, { gaps: 0.2 }), ...drift([[1.55, 6.2, -1.5, 0.12], [0.35, 6.45, -1.5, 0.1], [-1.35, 6.25, -1.4, 0.09]], 1660));
  return join(p);
}

export const RUINS_LANDMARKS = {
  'arc.academyGate': academyGate,
  'arc.orrery': orrery,
  'arc.fallenLibrary': fallenLibrary,
  'arc.scholar': scholarStatue,
  'arc.lectern': lectern,
  'arc.telescope': telescope,
  'arc.cabinet': cabinet,
  'arc.runeCircle': runeCircle,
  'arc.bindery': bindery,
  'arc.weaverCage': weaverCage,
  'arc.greatIndex': greatIndex,
} as const;
