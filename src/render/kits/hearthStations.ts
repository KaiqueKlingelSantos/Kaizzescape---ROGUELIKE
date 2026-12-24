import * as THREE from 'three';
import { HEARTH_LOOK, SEAM_GATES } from '../../data/artDirection';
import { CHARACTERS } from '../../data/characters';
import { block, Hand, limb, paint, plate, put, rock, surface, turned, type Vec3 } from '../sculpt';
import { glowing } from './forestKit';
import { gem } from './hearthGates';

/**
 * The Hearth's furniture (docs/visual-overhaul/HUB_REDESIGN.md §3), sculpted in the house style. Local frame of each
 * piece: origin on the floor at the middle of its footprint, +z its front. Glowing parts carry their light in the
 * vertex color, so a whole piece is one mesh with the walls' material.
 */
type Geo = THREE.BufferGeometry;
const EMBER = 0xff7a2e;
const WINDOW = 0xffb45c;
const LILAC = 0xb49cff;
const ECHO = 0xd8ccff;

const shade = (hex: number, k: number) => new THREE.Color(hex).multiplyScalar(k).getHex();
const stone = (g: Geo, seed: number, tone = 1): Geo => paint(g, surface({ base: shade(0x8c7764, tone), mottle: shade(0x5a4a42, tone), mottleSize: 2.4, moss: 0xa58e6e, mossCover: 0.3, edge: 0.45, foot: 0x2a211f, footHeight: 0.25, seed }));
const wood = (g: Geo, seed: number, tone = 1, crease = 32): Geo => paint(g, surface({ base: shade(0x86603f, tone), mottle: shade(0x4c3222, tone), mottleSize: 3.2, edge: 0.55, foot: 0x231815, footHeight: 0.2, seed }), crease);
const iron = (g: Geo): Geo => paint(g, surface({ base: 0x4c474c, mottle: 0x2b272c, edge: 0.8 }));
const brass = (g: Geo): Geo => paint(g, surface({ base: 0xcf9f56, mottle: 0x7c5528, mottleSize: 4, edge: 0.5 }), 50);
const cloth = (g: Geo, hex: number, seed = 1): Geo => paint(g, surface({ base: hex, mottle: shade(hex, 0.55), mottleSize: 3, seed }), 60);
const ring = (r: number, tube: number, sides = 5, around = 26): Geo => {
  const g = new THREE.TorusGeometry(r, tube, sides, around);
  for (const k of ['uv', 'normal']) g.deleteAttribute(k);
  return g;
};
const rod = (a: Vec3, b: Vec3, r: number, sides = 5): Geo => limb([a, b], [r, r], { sides, rings: 1 });
/** A lamp with a brass cap, hanging from (x, y, z). */
const lamp = (x: number, y: number, z: number, hex = WINDOW, s = 1): Geo[] => [
  put(paint(turned([[0, -0.3], [0.09, -0.27], [0.12, -0.17], [0.08, -0.05], [0, -0.04]], 7), glowing(hex, 1.2)), [x, y, z], [0, 0, 0], s),
  put(brass(turned([[0.14, -0.07], [0.06, 0.02], [0, 0.05]], 7)), [x, y, z], [0, 0, 0], s),
];

/** The forge: a stone maw of coals under a hood and a stack, its bellows at its side. */
export function forge(fine: boolean): Geo[] {
  const out: Geo[] = [
    stone(block(1.12, 0.5, 1.06, { chamfer: 0.06, wear: 0.03, seed: 1 }), 1, 0.85),
    put(stone(block(1.2, 0.14, 1.14, { chamfer: 0.04, wear: 0.02, seed: 2 }), 2, 1.1), [0, 0.48, 0]),
  ];
  for (const s of [-1, 1]) out.push(put(stone(block(0.26, 0.72, 0.9, { chamfer: 0.05, wear: 0.03, seed: 3 + s }), 3 + s), [0.44 * s, 0.6, -0.06]));
  out.push(put(stone(block(1.24, 0.24, 1.06, { chamfer: 0.05, wear: 0.03, seed: 6 }), 6, 1.05), [0, 1.3, -0.04]));
  out.push(put(iron(turned([[0.78, 0], [0.82, 0.08], [0.4, 0.62], [0.38, 0.66]], 4)), [0, 1.5, -0.08], [0, Math.PI / 4, 0]));
  for (let i = 0; i < 4; i++) out.push(put(stone(block(0.56 - i * 0.03, 0.42, 0.56 - i * 0.03, { chamfer: 0.05, wear: 0.03, seed: 10 + i }), 10 + i, 0.86 + (i % 2) * 0.14), [0, 2.1 + i * 0.4, -0.1], [0, i * 0.08, 0]));
  out.push(put(iron(block(0.66, 0.1, 0.66, { chamfer: 0.02 })), [0, 3.7, -0.1]), put(paint(block(0.36, 0.08, 0.36), glowing(EMBER, 0.9)), [0, 3.74, -0.1]));
  const hand = new Hand(4);
  out.push(put(paint(block(0.62, 0.3, 0.12, { chamfer: 0.02 }), 0x120a0a), [0, 0.7, -0.4]));
  for (let i = 0; i < (fine ? 11 : 6); i++) out.push(put(paint(rock(hand.range(0.09, 0.15), { detail: 0, cuts: 6, seed: i }), glowing(i % 3 ? EMBER : 0xffb648, hand.range(0.9, 1.4))), [hand.off(0.24), 0.62, 0.1 + hand.off(0.3)]));
  for (let i = 0; i < 3; i++) out.push(put(paint(limb([[0, 0, 0], [0.03, 0.18, 0], [-0.02, 0.4 + i * 0.05, 0.02]], [0.1, 0.075, 0.004], { sides: 5, rings: 4 }), glowing(i ? EMBER : 0xffc060, 1.25)), [-0.16 + i * 0.16, 0.7, 0.05]));
  // Bellows, and the tools on their rail.
  out.push(put(cloth(turned([[0.02, 0], [0.26, 0.08], [0.24, 0.16], [0.28, 0.24], [0.24, 0.32], [0.27, 0.4], [0.02, 0.48]], 8), 0x7a4a30), [0.82, 0.62, 0.08], [0, 0, 0.35]), wood(rod([0.84, 1.0, 0.1], [0.96, 1.25, 0.52], 0.03), 2));
  out.push(iron(rod([-0.58, 1.16, 0.56], [0.58, 1.16, 0.56], 0.022)));
  for (const [x, l] of [[-0.42, 0.4], [-0.24, 0.32], [0.3, 0.44]] as const) out.push(iron(rod([x, 1.16, 0.58], [x + 0.02, 1.16 - l, 0.6], 0.018)), put(iron(block(0.12, 0.07, 0.05, { chamfer: 0.01 })), [x + 0.02, 1.12 - l, 0.6]));
  return out;
}

/** The anvil on its stump, a coil of prison thread on its face, the quench bucket at its foot. */
export function anvil(): Geo[] {
  return [
    wood(turned([[0.4, 0], [0.34, 0.12], [0.31, 0.42], [0.33, 0.46], [0, 0.46]], 9, { wobble: 0.08, seed: 2 }), 2, 0.8),
    put(iron(ring(0.335, 0.025, 4, 14)), [0, 0.32, 0], [Math.PI / 2, 0, 0]),
    put(iron(turned([[0.22, 0], [0.12, 0.08], [0.1, 0.14], [0.2, 0.2]], 8)), [0, 0.45, 0]),
    put(iron(block(0.52, 0.16, 0.27, { chamfer: 0.025 })), [-0.03, 0.62, 0]),
    put(iron(turned([[0.12, 0], [0.09, 0.14], [0, 0.36]], 7)), [0.22, 0.7, 0], [0, 0, -Math.PI / 2]),
    put(paint(ring(0.1, 0.026, 4, 14), glowing(LILAC, 1.15)), [-0.1, 0.8, 0], [Math.PI / 2, 0, 0]),
    paint(limb([[-0.02, 0.8, 0.02], [0.1, 0.83, 0.08], [0.2, 0.7, 0.18], [0.24, 0.4, 0.26]], [0.013, 0.013, 0.013, 0.013], { sides: 4, rings: 6 }), glowing(LILAC, 1.1)),
    put(wood(turned([[0.15, 0], [0.18, 0.34], [0.15, 0.34], [0.14, 0.26], [0, 0.26]], 9), 5), [0.36, 0, 0.34]),
    put(paint(turned([[0.145, 0.27], [0, 0.275]], 9), glowing(0x4a6a8a, 0.25)), [0.36, 0, 0.34]),
  ];
}

/** Garrow Vane's house: logs on a stone foot under a deep shingled roof, lamps lit. */
export function cabin(fine: boolean): Geo[] {
  const hand = new Hand(12);
  const out: Geo[] = [stone(block(2.86, 0.4, 2.76, { chamfer: 0.06, wear: 0.04, seed: 1 }), 1)];
  for (let i = 0; i < 5; i++) {
    const y = 0.38 + i * 0.3;
    out.push(put(wood(block(2.62 + hand.off(0.05), 0.31, 2.5 + hand.off(0.04), { chamfer: 0.09, wear: 0.015, seed: 3 + i }), 3 + i, hand.range(0.82, 1.05)), [0, y, 0]));
  }
  for (const [x, z] of [[1.31, 1.25], [-1.31, 1.25], [1.31, -1.25]] as const) out.push(put(wood(block(0.24, 1.56, 0.24, { chamfer: 0.04, seed: 9 }), 9, 0.72), [x, 0.36, z]));
  // Gable and roof: the ridge runs along z, the eaves over ±x.
  out.push(put(wood(limb([[0, 0, -1.2], [0, 0, 1.2]], [0.86, 0.86], { sides: 3, rings: 1 }), 10, 0.85), [0, 2.12, 0], [0, 0, Math.PI / 2 + Math.PI]));
  const rows = 6;
  for (const s of [-1, 1]) for (let i = 0; i < rows; i++) {
    const u = (i + 0.5) / rows;
    const x = (1.72 - u * 1.66) * s, y = 1.72 + u * 1.6;
    const split = fine ? 4 : 1;
    for (let k = 0; k < split; k++) {
      const len = 3.12 / split;
      out.push(put(wood(block(0.5, 0.09, len * 0.985, { chamfer: 0.025, wear: fine ? 0.025 : 0, seed: i * 9 + k }), i * 9 + k, hand.range(0.62, 0.9)), [x + hand.off(0.02) * (fine ? 1 : 0), y + hand.off(0.012), -1.56 + len * (k + 0.5)], [0, 0, -0.77 * s]));
    }
  }
  out.push(wood(rod([0, 3.4, -1.66], [0, 3.4, 1.66], 0.1, 6), 20, 0.8));
  for (const s of [-1, 1]) out.push(wood(rod([1.8 * s, 1.62, 1.6], [0, 3.42, 1.62], 0.075, 5), 21, 0.75), wood(rod([0.06 * s, 3.36, 1.62], [-0.3 * s, 3.78, 1.64], 0.06, 5), 22, 0.75));
  // Chimney.
  for (let i = 0; i < 4; i++) out.push(put(stone(block(0.52, 0.36, 0.52, { chamfer: 0.05, wear: 0.03, seed: 30 + i }), 30 + i, 0.86 + (i % 2) * 0.14), [-0.82, 2.5 + i * 0.34, -0.75], [0, i * 0.06, 0]));
  out.push(put(paint(block(0.3, 0.06, 0.3), glowing(EMBER, 0.7)), [-0.82, 3.86, -0.75]));
  // Door toward the forge yard, windows on the two faces the camera sees.
  out.push(put(wood(block(0.78, 1.36, 0.1, { chamfer: 0.03, seed: 40 }), 40, 0.62), [0.5, 0.38, 1.3]), put(brass(ring(0.07, 0.016, 4, 10)), [0.74, 1.0, 1.38]));
  for (const x of [0.08, 0.92]) out.push(put(wood(block(0.12, 1.5, 0.16, { chamfer: 0.03, seed: 41 }), 41, 0.9), [x, 0.36, 1.32]));
  out.push(put(wood(block(1.06, 0.14, 0.2, { chamfer: 0.03, seed: 42 }), 42, 0.95), [0.5, 1.82, 1.32]), put(stone(block(1.0, 0.18, 0.5, { chamfer: 0.04, seed: 43 }), 43), [0.5, 0, 1.55]));
  const window = (at: Vec3, turn: number) => {
    const cos = Math.cos(turn), sin = Math.sin(turn);
    const part = (g: Geo, x: number, y: number, z: number) => out.push(put(g, [at[0] + x * cos + z * sin, at[1] + y, at[2] - x * sin + z * cos], [0, turn, 0]));
    part(paint(block(0.56, 0.56, 0.05, { chamfer: 0.01 }), glowing(WINDOW, 1.15)), 0, 0, 0);
    for (const x of [-0.31, 0, 0.31]) part(wood(block(x ? 0.09 : 0.04, 0.66, 0.1, { chamfer: 0.015 }), 44, 0.7), x, -0.05, 0.02);
    for (const y of [-0.08, 0.27, 0.56]) part(wood(block(0.7, y === 0.27 ? 0.04 : 0.09, 0.11, { chamfer: 0.015 }), 45, 0.75), 0, y, 0.02);
  };
  window([-0.62, 0.86, 1.28], 0);
  window([1.33, 0.86, 0.5], Math.PI / 2);
  window([1.33, 0.86, -0.55], Math.PI / 2);
  out.push(...lamp(1.18, 1.72, 1.5), ...lamp(-1.32, 1.72, 1.46));
  // The smith's sign: a hammer on a hanging board.
  out.push(wood(rod([1.3, 2.0, 1.2], [1.95, 2.05, 1.32], 0.035), 50, 0.7), put(brass(plate(0.42, [0.2, 0.24, 0.24, 0.2], 0.05)), [1.72, 1.56, 1.28], [0, 0.5, 0]));
  return out;
}

/** Sel Marrow's stall: a swelling striped awning over jars that glow with other people's echoes. */
export function stall(fine: boolean): Geo[] {
  const out: Geo[] = [
    put(wood(block(1.86, 0.84, 0.62, { chamfer: 0.05, wear: 0.02, seed: 1 }), 1, 0.85), [0, 0, 0.1]),
    put(wood(block(2.04, 0.1, 0.8, { chamfer: 0.03, wear: 0.015, seed: 2 }), 2, 1.1), [0, 0.84, 0.12]),
    // The counter's cloth, a Weaver's knot on it.
    put(cloth(plate(0.62, [0.02, 0.5, 0.56, 0.58, 0.58], 0.03, { bow: 0.02 }), 0x7a3a5a), [0, 0.3, 0.45]),
    put(paint(ring(0.13, 0.02, 4, 16), glowing(LILAC, 1.0)), [0, 0.66, 0.49]),
  ];
  for (const sx of [-1, 1]) {
    out.push(wood(rod([0.96 * sx, 0, 0.42], [0.98 * sx, 2.1, 0.46], 0.05, 6), 3, 0.8), wood(rod([0.96 * sx, 0, -0.34], [0.98 * sx, 2.55, -0.38], 0.05, 6), 4, 0.8));
    out.push(...lamp(0.98 * sx, 2.02, 0.7, sx < 0 ? ECHO : WINDOW));
  }
  for (let i = 0; i < 7; i++) {
    const g = plate(1.42, [0.165, 0.16, 0.16, 0.16, 0.165], 0.035, { bow: -0.035, curl: 0.16, cols: 2 });
    out.push(put(cloth(g, i % 2 ? 0xd8c4a0 : 0x8a3f5e, i), [-0.99 + i * 0.33, 2.02, 0.78], [-1.12, 0, 0]));
    // Scalloped edge.
    out.push(put(cloth(plate(0.22, [0.02, 0.12, 0.16], 0.03, { cols: 2 }), i % 2 ? 0xc8b490 : 0x7a3552, i), [-0.99 + i * 0.33, 1.84, 0.8]));
  }
  const hand = new Hand(8);
  const jars: ReadonlyArray<readonly [number, number, number, number]> = [[-0.8, 0.2, 0.3, ECHO], [-0.6, 0.0, 0.22, 0x7cf3ff], [-0.46, 0.26, 0.34, ECHO], [-0.28, 0.06, 0.2, 0xffb45c], [0.84, 0.0, 0.32, ECHO], [0.66, 0.24, 0.2, 0xff9ac0]];
  for (const [x, z, h, hex] of fine ? jars : jars.slice(0, 4)) {
    out.push(put(paint(turned([[0, 0], [0.075, 0.01], [0.085, h * 0.5], [0.05, h * 0.82], [0, h * 0.84]], 7), glowing(hex, 0.95)), [x, 0.94, z]), put(brass(turned([[0.06, h * 0.8], [0.06, h], [0, h + 0.03]], 7)), [x, 0.94, z]));
  }
  // Scales, scrolls, a hanging row of charms.
  out.push(put(brass(turned([[0.1, 0], [0.03, 0.05], [0.02, 0.44], [0, 0.48]], 7)), [0.34, 0.94, 0.06]), brass(rod([0.12, 1.34, 0.06], [0.56, 1.38, 0.06], 0.014)));
  for (const x of [0.13, 0.55]) out.push(put(brass(turned([[0.02, 0], [0.09, 0.05], [0.09, 0.06], [0, 0.03]], 8)), [x, 1.1, 0.06]), brass(rod([x, 1.14, 0.06], [x, 1.35, 0.06], 0.006, 3)));
  if (fine) for (let i = 0; i < 6; i++) {
    const x = -0.75 + i * 0.3, l = hand.range(0.14, 0.34);
    out.push(brass(rod([x, 2.0, 0.5], [x, 2.0 - l, 0.5], 0.006, 3)), put(gem(0.05, [ECHO, 0xffb45c, 0x7cf3ff][i % 3], 1.1), [x, 1.95 - l, 0.5]));
  }
  // Baskets behind.
  out.push(put(wood(block(0.62, 0.5, 0.44, { chamfer: 0.03, seed: 20 }), 20, 0.75), [-0.5, 0, -0.42]), put(cloth(rock(0.28, { detail: 1, cuts: 9, seed: 5 }), 0xa58a66), [0.4, 0, -0.42]));
  return out;
}

/** Crates, a sack and a rolled rug. */
export function crates(): Geo[] {
  const crate = (w: number, h: number, seed: number, at: Vec3, turn: number): Geo[] => {
    const frame = [wood(block(w * 0.94, h, w * 0.94, { chamfer: 0.02, seed }), seed, 0.85)];
    for (const y of [0, h - 0.09]) frame.push(put(wood(block(w, 0.1, w, { chamfer: 0.02, seed: seed + 1 }), seed + 1, 1.1), [0, y, 0]));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) frame.push(put(wood(block(0.1, h, 0.1, { chamfer: 0.02 }), seed + 2, 1.05), [sx * (w / 2 - 0.04), 0, sz * (w / 2 - 0.04)]));
    return frame.map((g) => put(g, at, [0, turn, 0]));
  };
  return [
    ...crate(0.72, 0.62, 1, [-0.05, 0, -0.05], 0), ...crate(0.5, 0.44, 5, [0, 0.62, -0.06], 0.45),
    put(cloth(rock(0.3, { detail: 1, cuts: 9, squash: 1, seed: 7 }), 0xb09470), [0.46, 0, 0.3]),
    put(cloth(limb([[-0.4, 0, 0], [0.4, 0, 0]], [0.11, 0.11], { sides: 8, rings: 2 }), 0x8a3f5e), [-0.1, 0.11, 0.5], [0, 0.2, 0]),
  ];
}

/** The Hall of Weavers: an open rotunda, a pillar and a flame for each hero, a great spindle hung at its heart. */
export function hall(fine: boolean): Geo[] {
  const out: Geo[] = [];
  [[1.46, 0.16], [1.3, 0.16], [1.12, 0.12]].forEach(([r, h], i) => out.push(put(stone(turned([[0, 0], [r, 0], [r + 0.02, h * 0.2], [r, h * 0.85], [r - 0.05, h], [0, h]], 12), 1 + i, 0.92 + i * 0.09), [0, i * 0.16, 0], [0, i * 0.2, 0])));
  out.push(put(paint(ring(0.78, 0.022, 4, 30), glowing(LILAC, 0.95)), [0, 0.46, 0], [Math.PI / 2, 0, 0]));
  CHARACTERS.forEach((hero, i) => {
    const a = (i / CHARACTERS.length) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(a) * 1.2, z = Math.sin(a) * 1.2;
    out.push(put(stone(block(0.36, 0.2, 0.36, { chamfer: 0.04, seed: 10 + i }), 10 + i, 1.05), [x, 0.3, z], [0, -a, 0]));
    out.push(put(stone(turned([[0.15, 0], [0.17, 0.06], [0.12, 0.16], [0.11, 1.2], [0.125, 1.24], [0.11, 1.3], [0.1, 2.3], [0.16, 2.44], [0.18, 2.5]], fine ? 9 : 6, { wobble: 0.03, seed: i }), 20 + i, 1.08), [x, 0.48, z]));
    // The hero's own light, held in a ring of brass.
    out.push(put(gem(0.1, hero.accent, 1.3), [x * 1.1, 2.0, z * 1.1]), put(brass(ring(0.16, 0.018, 4, 14)), [x * 1.1, 1.98, z * 1.1], [0, Math.PI / 2 - a, 0]));
    // Pennant.
    out.push(put(cloth(plate(0.86, [0.02, 0.1, 0.12, 0.12], 0.025, { bow: 0.02, cols: 2 }), 0x6a3a68, i), [Math.cos(a) * 1.36, 0.92, Math.sin(a) * 1.36], [0, Math.PI / 2 - a, 0]));
    // Rib of the open dome.
    out.push(brass(limb([[x, 3.1, z], [x * 0.92, 3.62, z * 0.92], [x * 0.55, 4.1, z * 0.55], [0, 4.34, 0]], [0.05, 0.045, 0.04, 0.035], { sides: 5, rings: fine ? 8 : 5 })));
  });
  out.push(put(stone(turned([[1.08, 0], [1.38, 0], [1.42, 0.08], [1.38, 0.2], [1.08, 0.2], [1.08, 0]], 24), 40, 1.1), [0, 2.96, 0]), put(brass(ring(1.4, 0.03, 4, 30)), [0, 3.06, 0], [Math.PI / 2, 0, 0]));
  out.push(put(brass(turned([[0.12, 0], [0.16, 0.1], [0.05, 0.26], [0, 0.8]], 7)), [0, 4.28, 0]));
  // The spindle, wound with every thread.
  out.push(put(brass(turned([[0, -0.9], [0.04, -0.7], [0.03, 0.7], [0.05, 0.75], [0, 0.95]], 6)), [0, 2.1, 0]));
  out.push(put(paint(turned([[0.05, -0.5], [0.3, -0.1], [0.32, 0.06], [0.05, 0.5]], 12), (p, _n, c) => {
    const k = Math.sin(p.y * 40 + Math.atan2(p.z, p.x)) * 0.5 + 0.5;
    c.setHex(LILAC).multiplyScalar(0.7 + 0.5 * k);
    c.setRGB(c.r + 2, c.g + 2, c.b + 2);
  }), [0, 2.1, 0]));
  return out;
}

/** The Star Table: the night in dark glass on a stone foot. Its rings turn (`armillary`). */
export function starTable(fine: boolean): Geo[] {
  const out: Geo[] = [
    stone(turned([[0, 0], [0.98, 0], [0.98, 0.12], [0.84, 0.16], [0, 0.16]], 10, { wobble: 0.03, seed: 1 }), 1),
    put(stone(turned([[0.5, 0], [0.32, 0.14], [0.26, 0.42], [0.42, 0.62], [0.8, 0.7], [0.94, 0.78], [0.92, 0.86], [0.8, 0.88]], 14, { seed: 2 }), 2, 1.08), [0, 0.12, 0]),
    put(paint(turned([[0.82, 0], [0, 0.012]], 18), (p, _n, c) => { c.setHex(0x1a2552).lerp(new THREE.Color(0x4a3a8a), Math.min(1, Math.hypot(p.x - 0.2, p.z) * 1.1)); c.setRGB(c.r * 0.7 + 2, c.g * 0.7 + 2, c.b * 0.7 + 2); }), [0, 0.985, 0]),
    put(brass(ring(0.84, 0.035, 5, fine ? 30 : 18)), [0, 0.99, 0], [Math.PI / 2, 0, 0]),
  ];
  const stars: ReadonlyArray<readonly [number, number]> = [[-0.42, -0.2], [-0.2, -0.38], [0.05, -0.22], [0.3, -0.35], [0.46, -0.05], [0.22, 0.12], [-0.05, 0.3], [-0.35, 0.22], [0.12, 0.48], [-0.52, 0.02]];
  stars.forEach(([x, z], i) => out.push(put(gem(i % 3 === 0 ? 0.06 : 0.04, i % 3 ? ECHO : 0xffe2a0, 1.3), [x, 1.03, z])));
  for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 4], [2, 5], [5, 6], [6, 7], [6, 8]] as const) out.push(paint(rod([stars[a][0], 1.02, stars[a][1]], [stars[b][0], 1.02, stars[b][1]], 0.008, 3), glowing(ECHO, 0.8)));
  for (const s of [-1, 1]) out.push(brass(limb([[0.86 * s, 0.98, 0], [1.0 * s, 1.3, 0], [0.94 * s, 1.72, 0]], [0.04, 0.035, 0.03], { sides: 5, rings: 5 })));
  return out;
}

/** The rings above the Star Table, around their own center (one slow turn). */
export function armillary(): Geo[] {
  return [
    brass(ring(0.92, 0.026, 5, 34)), put(brass(ring(0.78, 0.022, 4, 30)), [0, 0, 0], [1.15, 0, 0]), put(brass(ring(0.64, 0.02, 4, 26)), [0, 0, 0], [0.4, 0.9, 0]),
    gem(0.17, 0xffe2a0, 1.35), put(gem(0.07, 0x7cf3ff, 1.2), [0.78, 0, 0]), put(gem(0.055, 0xff9ac0, 1.2), [0, 0.64, 0]), put(gem(0.06, LILAC, 1.2), [-0.4, -0.5, 0.45]),
  ];
}

/** The hearth: a stepped bowl of stone, embers, and three arms that hold the spinning wheel above the fire. */
export function hearthFire(fine: boolean): Geo[] {
  const out: Geo[] = [
    stone(turned([[0, 0], [1.0, 0], [1.02, 0.04], [1.0, 0.16], [0.95, 0.2], [0, 0.2]], 14, { wobble: 0.02, seed: 1 }), 1),
    put(stone(turned([[0.82, 0], [0.86, 0.06], [0.84, 0.3], [0.9, 0.36], [0.88, 0.44], [0.66, 0.44], [0.6, 0.24], [0, 0.2]], 14, { wobble: 0.03, seed: 2 }), 2, 1.1), [0, 0.18, 0]),
    put(brass(ring(0.88, 0.03, 4, fine ? 30 : 18)), [0, 0.54, 0], [Math.PI / 2, 0, 0]),
  ];
  const hand = new Hand(3);
  for (let i = 0; i < (fine ? 16 : 9); i++) {
    const a = i * 2.4, r = 0.55 * Math.sqrt((i + 0.5) / 16);
    out.push(put(paint(rock(hand.range(0.1, 0.17), { detail: 0, cuts: 6, seed: i }), glowing(i % 4 ? EMBER : 0xffb648, hand.range(0.7, 1.2))), [Math.cos(a) * r, 0.4, Math.sin(a) * r]));
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    out.push(paint(limb([[Math.cos(a) * 0.62, 0.52, Math.sin(a) * 0.62], [Math.cos(a) * 0.1, 0.86, Math.sin(a) * 0.1]], [0.09, 0.07], { sides: 6, rings: 3, knots: 0.2, seed: i }), surface({ base: 0x3a2a22, mottle: 0x171010, mottleSize: 5, seed: i })));
  }
  // Seven inlaid lights around the rim, one for each thread that leaves for a gate.
  Object.values(SEAM_GATES).forEach(({ color }, i) => { const a = (i / 7) * Math.PI * 2; out.push(put(gem(0.055, color, 1.15), [Math.cos(a) * 0.91, 0.4, Math.sin(a) * 0.91])); });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 4 + Math.PI / 3;
    const c = Math.cos(a), s = Math.sin(a);
    out.push(brass(limb([[c * 0.92, 0.12, s * 0.92], [c * 1.08, 0.9, s * 1.08], [c * 1.0, 1.9, s * 1.0], [c * 0.74, 2.62, s * 0.74], [c * 0.86, 2.95, s * 0.86]], [0.08, 0.06, 0.05, 0.04, 0.012], { sides: 6, rings: fine ? 14 : 8 })));
    out.push(put(brass(turned([[0.12, 0], [0.14, 0.05], [0.07, 0.14]], 7)), [c * 0.92, 0.16, s * 0.92]));
  }
  return out;
}

/** The wheel over the fire, around its own center: seven spools whose threads run down into the flame. */
export function fireWheel(fine: boolean): Geo[] {
  const out: Geo[] = [
    put(brass(ring(0.7, 0.045, 6, fine ? 36 : 22)), [0, 0, 0], [Math.PI / 2, 0, 0]),
    put(brass(ring(0.42, 0.025, 4, fine ? 28 : 18)), [0, 0.1, 0], [Math.PI / 2, 0, 0]),
  ];
  Object.values(SEAM_GATES).forEach(({ color }, i) => {
    const a = (i / 7) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    out.push(brass(rod([c * 0.7, 0, s * 0.7], [c * 0.42, 0.1, s * 0.42], 0.018, 4)));
    out.push(put(gem(0.095, color, 1.3), [c * 0.7, 0.1, s * 0.7]));
    out.push(paint(limb([[c * 0.7, -0.02, s * 0.7], [c * 0.42, -0.7, s * 0.42], [c * 0.12, -1.45, s * 0.12]], [0.012, 0.011, 0.009], { sides: 3, rings: 6 }), glowing(color, 0.95)));
  });
  return out;
}

/** Flame tongues around the origin, hot at the foot (unlit: the Hearth's fire material carries the pulse). */
export function flames(fine: boolean): Geo[] {
  const hand = new Hand(9);
  const hot = new THREE.Color(0xffd890), mid = new THREE.Color(0xff8a30), tip = new THREE.Color(0xd8341a);
  return Array.from({ length: fine ? 11 : 7 }, (_, i) => {
    const a = i * 2.4, r = i === 0 ? 0 : 0.1 + 0.26 * Math.sqrt(i / 11);
    const h = (i === 0 ? 1.35 : hand.range(0.55, 1.05)) * (1 - r * 0.5);
    const w = i === 0 ? 0.24 : hand.range(0.12, 0.18);
    const g = limb([[0, 0, 0], [hand.off(0.05), h * 0.3, hand.off(0.05)], [hand.off(0.12), h * 0.66, hand.off(0.12)], [hand.off(0.16), h, hand.off(0.16)]], [w * 0.7, w, w * 0.55, 0.004], { sides: 6, rings: 8, seed: i });
    return put(paint(g, (p, _n, c) => { const k = p.y / h; c.copy(hot).lerp(mid, Math.min(1, k * 1.7)).lerp(tip, Math.max(0, k * 1.6 - 0.6)).multiplyScalar(HEARTH_LOOK.fire.flameIntensity * (1 - 0.35 * k)); }, 70), [Math.cos(a) * r, 0, Math.sin(a) * r]);
  });
}

/** A line of lanterns slung between two high points, sagging in the middle. */
export function festoon(from: Vec3, to: Vec3, colors: readonly [number, number]): Geo[] {
  const at = (u: number): Vec3 => [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u - Math.sin(u * Math.PI) * 0.75, from[2] + (to[2] - from[2]) * u];
  const out = [cloth(limb([at(0), at(0.25), at(0.5), at(0.75), at(1)], [0.02, 0.02, 0.02, 0.02, 0.02], { sides: 4, rings: 10 }), 0x9a7a54)];
  const n = Math.max(3, Math.round(Math.hypot(to[0] - from[0], to[2] - from[2]) / 1.1));
  for (let i = 1; i < n; i++) {
    const p = at(i / n);
    out.push(...lamp(p[0], p[1], p[2], i % 2 ? WINDOW : colors[i < n / 2 ? 0 : 1], 0.85));
  }
  return out;
}

/** The codex on its lectern: a root-carved post, a sloping desk, the open book and the lamp that is always left on. */
export function lectern(): Geo[] {
  const tilt: Vec3 = [0.52, 0, 0];
  const page = (s: number): Geo => put(paint(block(0.33, 0.035, 0.44, { seed: 4 + s }), surface({ base: 0xd9c08c, mottle: 0xa88a57, mottleSize: 5, edge: 0.3, seed: 6 })), [0.17 * s, 1.265, 0.03], [0.52, 0, -0.1 * s]);
  const pieces = [
    stone(turned([[0, 0], [0.46, 0], [0.46, 0.09], [0.34, 0.15], [0, 0.15]], 9, { wobble: 0.03, seed: 8 }), 5),
    wood(limb([[0, 0.12, 0], [0.05, 0.5, -0.03], [-0.03, 0.82, 0.02], [0, 1.12, 0]], [0.15, 0.09, 0.1, 0.17], { sides: 7, rings: 9 }), 9),
    ...[0.4, 2.5, 4.6].map((a, i) => wood(limb([[0.05 * Math.cos(a), 0.5, 0.05 * Math.sin(a)], [0.17 * Math.cos(a), 0.3, 0.17 * Math.sin(a)], [0.36 * Math.cos(a), 0.13, 0.36 * Math.sin(a)]], [0.05, 0.05, 0.02], { sides: 5, rings: 5 }), 10 + i)),
    put(wood(block(0.92, 0.06, 0.66, { seed: 3 }), 3, 0.9), [0, 1.17, 0], tilt),
    put(wood(block(0.92, 0.07, 0.05, { seed: 5 }), 5), [0, 1.05, 0.31], tilt),
    put(paint(block(0.74, 0.03, 0.5, { seed: 2 }), surface({ base: 0x5a3324, mottle: 0x2c1812, edge: 0.6, seed: 2 })), [0, 1.225, 0.01], tilt),
    page(-1), page(1),
    brass(limb([[0.42, 1.2, -0.2], [0.56, 1.5, -0.3], [0.5, 1.86, -0.24], [0.3, 1.92, -0.12]], [0.026, 0.022, 0.02, 0.018], { sides: 5, rings: 8 })),
    ...lamp(0.3, 1.93, -0.12, WINDOW, 1.3),
  ];
  // A little larger than life: it is found by its lamp and its open pages from across the plaza.
  return pieces.map((g) => g.scale(1.28, 1.2, 1.28));
}
