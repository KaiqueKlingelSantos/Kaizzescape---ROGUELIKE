import * as THREE from 'three';
import { getTrace, TRACE_RULES as R, type TraceDef } from '../data/traces';
import { magicMat, paintedMat, piece, smooth, warp } from './interactables';
import { candle, stone as tomb } from './kits/catacombKit';
import { iron, oak, stone as wall } from './kits/citadelKit';
import { lantern, stone as moss, tuft, wood } from './kits/forestKit';
import { brass, cloth, letter, marble, openBook, page, paper, tome, walnut } from './kits/ruinsKit';
import { ash, obsidian, scrap, tread } from './kits/voidKit';
import { mesh, rig, track, type ModelRig } from './models';
import { blob, block, Hand, join, limb, paint, put, sculpted, turned, type Pieces, type Vec3 } from './sculpt';
import { kit, kits, slab } from './shrines';

/**
 * What was left along the way (data/traces.ts), one small still life each. `ink` is writing that shows to who is near;
 * `ghost`, someone who never got out; `leaf`, the ribbon that marks what has not been read. No part has collision.
 */
type Geo = THREE.BufferGeometry;
const LIGHT: Readonly<Record<string, number>> = {
  'biome.forgotten_forest': 0xffe2a0, 'biome.abyssal_catacombs': 0xbcd0ff, 'biome.crimson_citadel': 0xffb890, 'biome.arcane_ruins': 0x9fb4ff, 'biome.void_dimension': 0xc8b0ff,
};
export const traceLight = (biome: string): number => LIGHT[biome] ?? 0xffe2a0;

/** Strokes of writing on a face at `z`: [x0, y0, x1, y1] each. */
const strokes = (list: ReadonlyArray<readonly [number, number, number, number]>, z: number, w = 0.02): Geo =>
  join(list.map(([x0, y0, x1, y1]) => piece(limb([[x0, y0, z], [x1, y1, z]], [w, w * 0.7], { sides: 4, rings: 1 }), 0xffffff, 1)));
/** Counting: `n` strokes in fives, the fifth across. */
function tally(n: number, x: number, y: number, perRow: number, s: number, z: number): Geo {
  const hand = new Hand(n), out: Array<[number, number, number, number]> = [];
  for (let i = 0; i < n; i++) {
    const five = Math.floor(i / 5), k = i % 5, x0 = x + (five % perRow) * s * 1.35, y0 = y - Math.floor(five / perRow) * s * 1.35;
    if (k < 4) out.push([x0 + k * s * 0.24, y0, x0 + k * s * 0.24 + hand.off(0.01), y0 + s]);
    else out.push([x0 - s * 0.12, y0 + s * 0.2, x0 + s * 0.86, y0 + s * 0.8]);
  }
  return strokes(out, z, s * 0.075);
}
/** Lines of a hand too small to read. */
function script(rows: number, w: number, top: number, gap: number, z: number, seed: number): Geo {
  const hand = new Hand(seed), out: Array<[number, number, number, number]> = [];
  for (let r = 0; r < rows; r++) for (let x = -w / 2; x < w / 2 - 0.04; ) {
    const l = Math.min(hand.range(0.05, 0.13), w / 2 - x), y = top - r * gap;
    out.push([x, y + hand.off(0.008), x + l, y + hand.off(0.012)]);
    x += l + 0.035;
  }
  return strokes(out, z, 0.013);
}

// ---------------------------------------------------------------- the ones who tried to leave

/** Cloth hangs in folds, deeper toward the hem, and a body is wider than it is deep. */
const folded = (g: Geo, hip: number): Geo => warp(g, (p) => {
  const k = 1 + 0.17 * Math.sin(Math.atan2(p.z, p.x) * 7) * Math.max(0, 1 - p.y / hip);
  p.x *= k * 1.08;
  p.z *= k * 0.8;
});

/** A figure in a long garment, feet at the floor, facing +z. Arms go from the shoulder through the points given. */
function figure(o: { left: Vec3[]; right: Vec3[]; hood?: boolean; sit?: boolean; bow?: number; wide?: number }): Geo {
  const { sit = false, bow = 0.1, wide = 0.27 } = o, hip = sit ? 0.5 : 0.8, neck = hip + 0.55;
  const p: Geo[] = [
    folded(sit ? turned([[0.2, hip - 0.12], [0.22, hip], [0.17, hip + 0.22], [0.2, neck - 0.1], [0.08, neck], [0, neck + 0.02]], 28)
      : turned([[wide, 0], [wide * 0.86, 0.3], [0.19, hip], [0.16, hip + 0.18], [0.2, neck - 0.1], [0.08, neck], [0, neck + 0.02]], 28), hip),
    blob([0.105, 0.135, 0.115], { detail: 2, lump: 0.03, seed: 2 }).translate(0, neck + 0.14, bow),
    ...([['left', -1], ['right', 1]] as const).map(([k, s]) => limb([[s * 0.17, neck - 0.09, 0], ...o[k]], [0.065, ...o[k].map((_, i) => 0.055 - i * 0.008)], { sides: 7, rings: 9 })),
  ];
  if (o.hood) p.push(turned([[0.17, neck - 0.04], [0.16, neck + 0.14], [0.1, neck + 0.29], [0, neck + 0.34]], 10).translate(0, 0, -0.03));
  if (sit) for (const s of [-1, 1]) p.push(limb([[s * 0.1, hip, 0.02], [s * 0.13, hip + 0.03, 0.36], [s * 0.13, 0.1, 0.42]], [0.1, 0.085, 0.06], { sides: 7, rings: 9 }));
  return join(p.map((g) => piece(g, 0xffffff, 1, 80)));
}

/** An empty coat: shoulders, and no one between them. */
const coat = (g: Geo): Geo => warp(g, (p) => { p.x *= 1.12; p.z *= 0.62 * (1 + 0.1 * Math.sin(Math.atan2(p.z, p.x) * 8) * Math.max(0, 1 - p.y)); });

// ---------------------------------------------------------------- the Forest

const MOSS_STONE = { moss: 0.35, foot: 0.2 };
const make: Record<string, () => Pieces> = {
  // A child's count, chalked low on a leaning stone.
  'trace.forest.tally': () => ({
    painted: join(kits([moss(put(block(0.82, 1.12, 0.22, { chamfer: 0.06, wear: 0.05, taper: 0.2, seed: 11 }), [0, -0.06, -0.08], [-0.1, 0, 0.05]), 11, { ...MOSS_STONE, tone: 1.1 }),
      moss(put(slab(0.5, 0.2, 0.3, 12), [-0.36, -0.03, 0.12], [0, 0.4, 0]), 12, MOSS_STONE), tuft(true).translate(0.36, 0, 0.14)])),
    ink: put(tally(91, -0.28, 0.72, 5, 0.092, 0.115), [0, -0.02, -0.06], [-0.1, 0, 0.05]),
  }),
  // The accounts on a chopping block, and what the oven made of that night.
  'trace.forest.ledger': () => ({
    painted: join(kits([
      wood([[0, 0, 0], [0.01, 0.52, 0]], [0.36, 0.33], 21, { sides: 11, rings: 3, ridge: 0.06, moss: 0.25, foot: 0.2 }),
      ...openBook([0.02, 0.56, 0.02], 0.3, [0.1, 0.2, 0], { lines: 5, color: 0x6b4a2e }),
      ...[[-0.42, 0.06, 0.26], [-0.28, 0.06, 0.4], [-0.38, 0.17, 0.33]].map((at, i) => paint(blob([0.12, 0.075, 0.085], { detail: 2, lump: 0.12, seed: i }), i === 1 ? 0x1d1512 : 0x33241b).translate(...at as [number, number, number])),
      wood([[0.4, 0.02, 0.3], [0.44, 0.7, -0.02], [0.45, 1.24, -0.2]], [0.022, 0.02, 0.02], 22, { sides: 5, rings: 4, moss: 0 }),
      paint(put(block(0.24, 0.3, 0.03, { chamfer: 0.012, seed: 3 }), [0.45, 1.18, -0.2], [-0.26, 0, 0]), 0x8a6a45),
    ])),
  }),
  // It hangs from a root as if from a finger. The star is on the tag.
  'trace.forest.lamp': () => ({
    painted: join(kits([
      wood([[-0.3, -0.05, -0.1], [-0.36, 0.6, -0.08], [-0.22, 1.18, -0.02], [0.06, 1.38, 0.06], [0.24, 1.24, 0.12]], [0.13, 0.1, 0.08, 0.055, 0.03], 31, { sides: 7, rings: 14, ridge: 0.16, moss: 0.4, foot: 0.2 }),
      wood([[-0.42, -0.02, 0.16], [-0.3, 0.12, 0], [0.06, -0.03, -0.12]], [0.05, 0.08, 0.03], 32, { sides: 6, rings: 7, moss: 0.5 }),
      ...lantern(0.2, 0.62, 0.12, 1.35),
      wood([[0.2, 1.2, 0.12], [0.2, 1.36, 0.1]], [0.012, 0.012], 33, { sides: 4, rings: 1, moss: 0 }),
      paper(put(block(0.17, 0.22, 0.012, { chamfer: 0.004 }), [0.42, 0.66, 0.2], [0, 0, -0.2]), 4),
    ])),
    mark: put(strokes([0, 1, 2, 3, 4].map((i) => { const a = i * Math.PI * 0.8, b = (i + 1) * Math.PI * 0.8; return [Math.sin(a) * 0.055, Math.cos(a) * 0.055, Math.sin(b) * 0.055, Math.cos(b) * 0.055] as const; }), 0.016, 0.009), [0.45, 0.77, 0.2], [0, 0, -0.2]),
  }),
  'trace.forest.echo': () => ({
    painted: join(kits([wood([[0.36, -0.05, -0.12], [0.34, 0.9, -0.1], [0.38, 1.66, -0.1], [0.24, 1.82, 0.02], [0.12, 1.74, 0.08]], [0.09, 0.07, 0.06, 0.045, 0.025], 41, { sides: 7, rings: 12, ridge: 0.12, moss: 0.35, foot: 0.2 })])),
    ghost: figure({ hood: true, left: [[-0.27, 0.95, 0.1], [-0.2, 0.86, 0.24]], right: [[0.25, 1.4, 0.12], [0.13, 1.66, 0.16]] }).translate(-0.08, 0, 0.08),
  }),
  // The heap was swept, and the broom put back.
  'trace.forest.chips': () => {
    const hand = new Hand(51), chips: Geo[] = [];
    for (let i = 0; i < 46; i++) { const r = 0.34 * Math.sqrt(hand.range(0, 1)), a = hand.range(0, 6.28), h = 0.26 * (1 - r / 0.36); chips.push(paint(put(block(hand.range(0.07, 0.15), 0.02, hand.range(0.04, 0.07), { chamfer: 0.004, seed: i }), [Math.cos(a) * r + 0.18, h, Math.sin(a) * r + 0.14], [hand.off(0.5), hand.range(0, 3), hand.off(0.5)]), i % 3 ? 0xb98a55 : 0xdcb67c)); }
    return { painted: join(kits([
      ...chips, paint(turned([[0.36, 0], [0.22, 0.14], [0, 0.25]], 9, { wobble: 0.1 }).translate(0.18, 0, 0.14), 0x8a6238),
      wood([[-0.3, 0, -0.06], [-0.3, 0.36, -0.06]], [0.27, 0.24], 52, { sides: 10, rings: 3, ridge: 0.08, moss: 0.2, foot: 0.2, pale: 0.4 }),
      // The axe, cleaned, its edge down in the block.
      wood([[-0.28, 0.42, 0], [-0.06, 0.92, 0.1], [0.02, 1.14, 0.14]], [0.026, 0.024, 0.032], 53, { sides: 6, rings: 5, moss: 0 }),
      iron(put(block(0.3, 0.17, 0.05, { chamfer: 0.02, taper: 0.4, seed: 5 }), [-0.31, 0.3, -0.02], [0.2, 0, -0.42]), 5, 1.5),
    ])) };
  },

  // ---------------------------------------------------------------- the Catacombs
  // Two steps going down into nothing; the waterline is on the lower one.
  'trace.crypt.step': () => ({
    painted: join(kits([tomb(put(slab(0.96, 0.6, 0.3, 61), [0, 0, -0.18]), 61, { tone: 1.1, dust: 0.2 }), tomb(put(slab(0.96, 0.26, 0.36, 62), [0, 0, 0.14]), 62, { tone: 0.8 }),
      tomb(put(slab(0.18, 0.92, 0.2, 63), [-0.42, 0, -0.2]), 63), ...candle(0.36, 0.58, -0.2, 0.05, 0.17, 64)])),
    ink: join([script(2, 0.62, 0.49, 0.1, -0.022, 65).translate(0.06, 0, 0), script(1, 0.4, 0.19, 0.1, 0.326, 66)]),
  }),
  'trace.crypt.metal': () => ({
    painted: join(kits([
      tomb(put(slab(0.8, 0.62, 0.46, 71), [0, 0, -0.04]), 71, { foot: 0.15 }), tomb(put(slab(0.94, 0.1, 0.58, 72), [0, 0.6, -0.02]), 72, { tone: 1.15 }),
      ...openBook([-0.18, 0.72, -0.02], 0.23, [0.12, 0.15, 0], { lines: 5, color: 0x3f3a44 }),
      // What was still to be melted: two spoons, a buckle, a key, a whistle.
      ...[0, 1].map((i) => brass(put(join([limb([[0, 0, 0], [0, 0, 0.2]], [0.012, 0.009], { sides: 5, rings: 1 }), blob([0.03, 0.012, 0.045], { detail: 1 }).translate(0, 0, 0.23)].map((g) => { g.deleteAttribute('normal'); return g; })), [0.2 + i * 0.07, 0.72, -0.14 + i * 0.03], [0, 0.3 + i * 0.2, 0]), 7 + i, 1.3)),
      brass(turned([[0.045, -0.01], [0.06, 0], [0.045, 0.01], [0.032, 0], [0.045, -0.01]], 10).translate(0.36, 0.72, 0.1), 9, 1.2),
      iron(limb([[0.12, 0.72, 0.18], [0.28, 0.72, 0.22]], [0.014, 0.012], { sides: 5, rings: 1 }), 10, 1.4), iron(turned([[0.025, -0.01], [0.045, 0], [0.025, 0.01]], 8).translate(0.1, 0.725, 0.175), 10, 1.4),
      brass(limb([[0.34, 0.73, -0.12], [0.42, 0.73, -0.06]], [0.022, 0.018], { sides: 7, rings: 1 }), 11, 1.7),
      ...candle(-0.4, 0.7, -0.18, 0.04, 0.16, 73),
    ])),
  }),
  'trace.crypt.register': () => ({
    painted: join(kits([
      tomb(turned([[0, 0], [0.28, 0], [0.3, 0.08], [0.14, 0.18], [0.12, 0.7], [0.22, 0.84], [0, 0.84]], 8, { wobble: 0.03, seed: 4 }), 81, { foot: 0.15 }),
      oak(put(slab(0.74, 0.06, 0.52, 82, 0.012), [0, 0.86, 0.02], [0.42, 0, 0]), 82, 1.4),
      ...openBook([0, 0.95, 0.04], 0.31, [0.42, 0, 0], { lines: 6, color: 0x2c2a30, tone: 0.95 }),
      // His ring, too big for a hand now, and the keys on it.
      iron(turned([[0.13, -0.012], [0.15, 0], [0.13, 0.012], [0.118, 0], [0.13, -0.012]], 16).rotateX(Math.PI / 2).translate(0.32, 0.6, 0.24), 83, 1.4),
      ...[-0.5, -0.15, 0.2, 0.55].map((a, i) => iron(put(block(0.026, 0.2 + (i % 2) * 0.05, 0.014, { chamfer: 0.003 }), [0.32 + Math.sin(a) * 0.13, 0.6 - Math.cos(a) * 0.13 - 0.21, 0.24], [0, 0, a * 0.3]), 84 + i, 1.6)),
    ])),
  }),
  'trace.crypt.echo': () => ({
    painted: join(kits([tomb(turned([[0, 0], [0.42, 0], [0.42, 0.07], [0.34, 0.1], [0, 0.1]], 9, { wobble: 0.05, seed: 9 }), 91, { tone: 1.05 }), ...candle(-0.42, 0, 0.18, 0.05, 0.3, 92), ...candle(0.42, 0, 0.2, 0.045, 0.18, 93)])),
    ghost: join([figure({ bow: 0.05, wide: 0.3, left: [[-0.26, 1.04, 0.16], [-0.09, 1.1, 0.33]], right: [[0.26, 1.04, 0.16], [0.09, 1.1, 0.33]] }), piece(block(0.34, 0.02, 0.24, { chamfer: 0.004 }).rotateX(0.5).translate(0, 1.1, 0.4), 0xffffff, 1)]).translate(0, 0.08, 0),
  }),
  // A short rope for short arms, and the lessons counted behind it.
  'trace.crypt.rope': () => ({
    painted: join(kits([
      oak(put(block(0.09, 1.72, 0.1, { chamfer: 0.015, seed: 5 }), [-0.4, 0, -0.1]), 101, 1.2), oak(put(block(0.09, 1.72, 0.1, { chamfer: 0.015, seed: 6 }), [0.4, 0, -0.1]), 102, 1.2), oak(put(block(1.02, 0.1, 0.12, { chamfer: 0.015, seed: 7 }), [0, 1.66, -0.1]), 103, 1.3),
      paint(limb([[0.02, 1.68, -0.02], [0.03, 1.3, 0.02], [0, 0.95, 0.03]], [0.03, 0.028, 0.03], { sides: 6, rings: 10, ridge: 0.2, ridges: 3, twist: 5 }), 0xa8916a),
      paint(blob([0.062, 0.07, 0.062], { detail: 1, lump: 0.15 }).translate(0, 0.9, 0.03), 0xc0a87c), paint(limb([[0, 0.86, 0.03], [0.02, 0.66, 0.05]], [0.03, 0.05], { sides: 6, rings: 3, ridge: 0.3, ridges: 4 }), 0xa8916a),
      tomb(put(slab(0.66, 1.1, 0.08, 104), [0, 0.2, -0.16]), 104, { tone: 1.15 }),
      tomb(put(slab(0.4, 0.16, 0.26, 105), [0, 0, 0.12]), 105),
    ])),
    mark: tally(33, -0.27, 0.42, 3, 0.09, -0.105),
  }),

  // ---------------------------------------------------------------- the Citadel
  'trace.citadel.names': () => ({
    painted: join(kits([wall(put(slab(0.92, 1.4, 0.16, 111), [0, 0, -0.14]), 111, { tone: 1.15 }), iron(put(block(1.0, 0.07, 0.22, { chamfer: 0.012 }), [0, 1.36, -0.12]), 112), wall(put(slab(1.0, 0.14, 0.34, 113), [0, 0, -0.06]), 113),
      ...[-0.38, 0.38].map((x) => iron(blob([0.035, 0.035, 0.025], { detail: 1 }).translate(x, 1.26, -0.05), 114, 1.3))])),
    ink: script(9, 0.6, 1.18, 0.112, -0.05, 115),
  }),
  'trace.citadel.lots': () => ({
    painted: join(kits([
      oak(put(slab(0.86, 0.07, 0.56, 121, 0.014), [0, 0.68, 0]), 121, 1.4), ...[[-0.34, -0.2], [0.34, -0.2], [-0.34, 0.2], [0.34, 0.2]].map(([x, z], i) => oak(put(block(0.08, 0.68, 0.08, { chamfer: 0.012, seed: i }), [x, 0, z]), 122 + i, 1.1)),
      iron(turned([[0, 0.75], [0.09, 0.75], [0.07, 0.79], [0.1, 0.86], [0.13, 1.0], [0.115, 1.0], [0.08, 0.86], [0, 0.82]], 10).translate(-0.12, 0, -0.04), 126, 1.5),
      // Three slips still in the cup, six drawn: they all say the same.
      ...[-0.05, 0, 0.05].map((x, i) => paper(put(block(0.05, 0.17, 0.006, { chamfer: 0.001 }), [-0.12 + x, 0.92, -0.04 + i * 0.02], [0.1, i * 0.5, -x * 3]), i, 1.1)),
      ...Array.from({ length: 6 }, (_, i) => paper(put(block(0.13, 0.006, 0.055, { chamfer: 0.001 }), [0.12 + (i % 2) * 0.17, 0.753 + i * 0.001, -0.14 + Math.floor(i / 2) * 0.12], [0, 0.15 * (i % 3) - 0.1, 0]), i, 1.1)),
      ...Array.from({ length: 6 }, (_, i) => paint(put(block(0.085, 0.003, 0.012, { chamfer: 0.0005 }), [0.12 + (i % 2) * 0.17, 0.762 + i * 0.001, -0.14 + Math.floor(i / 2) * 0.12], [0, 0.15 * (i % 3) - 0.1, 0]), 0x3a1c1a)),
    ])),
  }),
  'trace.citadel.bowl': () => ({
    painted: join(kits([
      wall(put(slab(0.62, 0.42, 0.44, 131), [0, 0, -0.02]), 131, { tone: 1.1 }),
      cloth(put(block(0.5, 0.05, 0.36, { chamfer: 0.02, wear: 0.012, seed: 2 }), [0, 0.42, 0]), 0x7a2a32, 2), cloth(put(block(0.16, 0.24, 0.02, { chamfer: 0.008, wear: 0.012, seed: 3 }), [0.12, 0.22, 0.21]), 0x7a2a32, 3),
      // Turned on its side, so that the writing underneath shows.
      brass(put(turned([[0, -0.03], [0.11, -0.03], [0.12, 0], [0.24, 0.12], [0.27, 0.2], [0.25, 0.2], [0.21, 0.13], [0, 0.03]], 16), [-0.02, 0.68, -0.02], [1.25, 0.1, 0]), 5, 1.55),
      wood([[0.24, 0.49, 0.1], [0.34, 0.5, 0.2]], [0.02, 0.018], 132, { sides: 5, rings: 1, moss: 0 }), paint(block(0.09, 0.05, 0.05, { chamfer: 0.01 }).translate(0.23, 0.47, 0.09), 0xcbb68c),
    ])),
    mark: put(script(3, 0.13, 0.04, 0.036, 0, 133), [-0.02, 0.69, 0.02], [-0.32, 0.1, 0]),
  }),
  // His boots stayed under the bed (chapter 1); here they stand by the gate.
  'trace.citadel.echo': () => ({
    painted: join(kits([...[-0.1, 0.1].flatMap((x, i) => [paint(turned([[0.075, 0.05], [0.07, 0.2], [0.085, 0.36], [0.07, 0.36], [0.05, 0.2], [0, 0.18]], 8).translate(0.32 + x, 0, -0.06), 0x4a3028), paint(block(0.14, 0.09, 0.27, { chamfer: 0.035, seed: i }).translate(0.32 + x, 0, 0.02), 0x3a251f)]), wall(put(slab(1.0, 0.05, 0.6, 141), [0, 0, 0]), 141)])),
    ghost: join([figure({ wide: 0.2, bow: 0.03, left: [[-0.27, 1.0, 0.02], [-0.24, 0.88, 0.2]], right: [[0.25, 0.98, 0.04], [0.2, 0.76, 0.1]] }), piece(blob([0.17, 0.13, 0.14], { detail: 2, lump: 0.1 }).translate(-0.3, 0.92, 0.12), 0xffffff, 1, 80)]).translate(-0.1, 0.04, 0),
  }),
  'trace.citadel.cups': () => {
    const cup = (x: number, tone: number): Geo[] => [
      brass(turned([[0, 0.7], [0.055, 0.7], [0.06, 0.72], [0.095, 0.78], [0.105, 0.86], [0.09, 0.86], [0.075, 0.78], [0, 0.73]], 14).translate(x, 0, 0.04), 5, tone),
      brass(limb([[x + 0.09, 0.84, 0.04], [x + 0.16, 0.83, 0.04], [x + 0.15, 0.76, 0.04], [x + 0.08, 0.75, 0.04]], [0.013, 0.015, 0.014, 0.012], { sides: 5, rings: 8 }), 5, tone),
    ];
    return { painted: join(kits([
      oak(turned([[0, 0], [0.24, 0], [0.22, 0.05], [0.06, 0.12], [0.06, 0.58], [0.2, 0.64], [0.42, 0.65], [0.43, 0.7], [0, 0.7]], 14), 151, 1.35),
      ...cup(-0.19, 1.8), ...cup(0.15, 1.15),
      // The ring the first one left, night after night.
      paint(turned([[0.075, 0.703], [0.095, 0.708], [0.125, 0.703]], 16).translate(-0.19, 0, 0.04), 0x170d0b),
      ...candle(0.02, 0.7, -0.2, 0.035, 0.2, 152), cloth(put(block(0.2, 0.02, 0.14, { chamfer: 0.006 }), [0.02, 0.7, 0.25], [0, 0.2, 0]), 0xcabfa8, 3),
    ])) };
  },

  // ---------------------------------------------------------------- the Ruins
  'trace.ruins.margin': () => ({
    painted: join(kits([marble(put(turned([[0, 0], [0.46, 0], [0.47, 0.06], [0.4, 0.12], [0.39, 1.16], [0, 1.2]], 14, { wobble: 0.01 }), [0, 0, -0.04]), 161, { foot: 0.15 }), marble(put(slab(0.34, 0.2, 0.24, 162), [0.42, 0, 0.2], [0, 0.5, 0.1]), 162)])),
    ink: join([...[3, 6, 9, 1].flatMap((n, i) => letter(n, [-0.14 + (i % 2) * 0.13, 0.98 - Math.floor(i / 2) * 0.17, 0.37], 0.12)).map((g) => kit(g)), strokes([[-0.2, 0.7, 0.06, 0.7]], 0.36, 0.012), script(2, 0.3, 0.56, 0.09, 0.365, 163).translate(0.02, 0, 0)]),
  }),
  'trace.ruins.overdue': () => ({
    painted: join(kits([
      walnut(put(slab(0.8, 0.09, 0.54, 171, 0.014), [0, 0.6, 0]), 171, 1.4), walnut(put(slab(0.64, 0.6, 0.4, 172, 0.02), [0, 0, 0]), 172, 1.1),
      ...[0, 1, 2, 3].flatMap((i) => tome([-0.22 + (i % 2) * 0.02, 0.69 + i * 0.075, -0.04], 0.3, 0.22, 0.07, 0.2 - i * 0.13, [0x6b3535, 0x6b3535, 0x6b3535, 0x6b3535][i])),
      ...page([0.2, 0.8, 0.1], 0.36, [-1.15, 0.1, 0.06], 1, true), ...page([0.27, 0.74, 0.14], 0.36, [-1.35, -0.2, 0.1], 2, true),
      brass(turned([[0.045, 0.69], [0.05, 0.73], [0.02, 0.77], [0.02, 0.84], [0, 0.85]], 8).translate(0.32, 0, -0.16), 6, 1.4),
    ])),
  }),
  // One drawer pulled out and empty; whose foot it was is under the shelf above.
  'trace.ruins.drawer': () => ({
    painted: join(kits([
      walnut(put(slab(0.86, 1.24, 0.36, 181, 0.02), [0, 0, -0.16]), 181, 1.2),
      ...[0, 1, 2].flatMap((r) => [-0.2, 0.2].flatMap((x, c) => (r === 1 && c === 1 ? [paint(block(0.34, 0.3, 0.02, { chamfer: 0.003 }).translate(x, 0.1 + r * 0.37, 0.022), 0x0d0908)] : [walnut(put(slab(0.35, 0.31, 0.05, 182 + r * 2 + c, 0.012), [x, 0.1 + r * 0.37, 0.03]), 183 + r, 1.5), brass(put(block(0.13, 0.05, 0.02, { chamfer: 0.004 }), [x, 0.23 + r * 0.37, 0.06]), 5, 1.4)]))),
      // The drawer: a floor, three sides and its front.
      ...[[0, 0, 0.32, 0.02, 0.32], [-0.15, 0, 0.02, 0.2, 0.32], [0.15, 0, 0.02, 0.2, 0.32]].map(([x, y, w, h, d], i) => walnut(block(w, h, d, { chamfer: 0.004, seed: i }).translate(0.2 + x, 0.49 + y, 0.2), 190, 1.7)),
      walnut(put(slab(0.36, 0.3, 0.04, 191, 0.012), [0.2, 0.46, 0.38]), 191, 1.6), brass(put(block(0.17, 0.07, 0.02, { chamfer: 0.005 }), [0.2, 0.58, 0.405]), 7, 1.8),
    ])),
    // Toes up: the print goes on climbing.
    mark: put(join([piece(blob([0.045, 0.085, 0.01], { detail: 1 }), 0xffffff, 1), ...[-0.04, -0.018, 0.004, 0.024, 0.042].map((x, i) => piece(blob([0.012, 0.014, 0.008], { detail: 0 }).translate(x, 0.115 - Math.abs(i - 1) * 0.008, 0), 0xffffff, 1))]), [0.2, 0.94, 0.09], [0, 0, 0.12], 0.9),
  }),
  'trace.ruins.echo': () => ({
    painted: join(kits([walnut(put(slab(0.72, 0.07, 0.42, 201, 0.014), [0.14, 0.72, 0.14], [0, -0.2, 0]), 201, 1.4), ...[-0.16, 0.42].map((x, i) => walnut(put(block(0.07, 0.72, 0.3, { chamfer: 0.012, seed: i }), [x, 0, 0.14]), 202 + i, 1.1)), ...tome([0.34, 0.79, 0.1], 0.2, 0.15, 0.05, 0.4, 0x39466a),
      brass(turned([[0.07, 0.79], [0.075, 0.8], [0.045, 0.86], [0, 0.87]], 10).translate(0.08, 0, 0.16), 5, 1.5)])),
    ghost: figure({ wide: 0.22, bow: 0.06, left: [[-0.22, 0.96, 0.08], [-0.12, 0.84, 0.2]], right: [[0.27, 1.16, 0.12], [0.24, 1.46, 0.16]] }).translate(-0.24, 0, -0.14),
  }),
  'trace.ruins.gloves': () => {
    const glove = (x: number, y: number, s: number, tone: number, worn: boolean): Geo[] => [
      brass(limb([[x, y + 0.16, -0.06], [x, y + 0.17, 0.02], [x, y + 0.13, 0.03]], [0.012, 0.012, 0.01], { sides: 4, rings: 3 }), 3, 1.3),
      ...[paint(block(0.1 * s, 0.13 * s, 0.03, { chamfer: 0.014 }).translate(x, y, 0.02), tone), ...[-0.034, -0.011, 0.012, 0.035].map((fx, i) => paint(limb([[x + fx * s, y + 0.01, 0.035], [x + fx * s * 1.2, y - (0.09 - Math.abs(i - 1.4) * 0.012) * s, 0.04]], [0.012 * s, worn ? 0.006 : 0.011 * s], { sides: 5, rings: 1 }), tone))],
    ];
    return { painted: join(kits([
      walnut(put(slab(0.98, 1.06, 0.07, 211, 0.014), [0, 0.46, -0.12]), 211, 1.15), ...[-0.4, 0.4].map((x, i) => walnut(put(block(0.08, 0.5, 0.1, { chamfer: 0.012, seed: i }), [x, 0, -0.12]), 212, 1)),
      ...[-0.36, -0.18, 0, 0.18, 0.36].flatMap((x) => [1.28, 0.6].flatMap((y) => glove(x, y, 0.95, 0x7f8294, false))), ...[-0.36, 0.36].flatMap((x) => glove(x, 0.94, 0.95, 0x7f8294, false)),
      ...glove(-0.08, 0.92, 1.35, 0xf0ead8, true), ...glove(0.09, 0.92, 1.35, 0xe4dcc6, true),
    ])) };
  },

  // ---------------------------------------------------------------- the Void
  'trace.void.arrows': () => ({
    painted: join(kits([ash(put(block(0.98, 0.98, 0.14, { chamfer: 0.04, wear: 0.06, seed: 221 }), [0, 0.24, -0.1], [-0.22, 0, 0.1]), 221, { tone: 1.2 }), obsidian(put(block(0.2, 0.26, 0.16, { chamfer: 0.05, wear: 0.03, seed: 2 }), [-0.46, 0.02, 0.12], [0.3, 0.2, 0.4]), 222)])),
    ink: put(join([[-0.26, 0.26, 0.2], [0.2, 0.3, 2.4], [-0.02, 0, -1.1], [0.28, -0.12, 0.9], [-0.28, -0.2, 3.5]].map(([x, y, a], i) => {
      const l = 0.12, c = Math.cos(a), s = Math.sin(a), at = (u: number, v: number): [number, number] => [x + u * c - v * s, y + u * s + v * c];
      const [t, h, p, q] = [at(0, l), at(0, -l), at(-0.06, -l + 0.07), at(0.06, -l + 0.07)];
      return strokes([[...t, ...h], [...h, ...p], [...h, ...q]], 0.085, 0.018 - i * 0.002);
    })), [0, 0.73, -0.1], [-0.22, 0, 0.1]),
  }),
  // The coat, still on its stand, and the slip pinned where the sleeve tore.
  'trace.void.slip': () => ({
    painted: join(kits([
      ash(turned([[0, 0], [0.24, 0], [0.22, 0.06], [0.04, 0.12], [0.035, 0.6], [0, 0.6]], 9), 231, { tone: 1.1 }),
      scrap(coat(turned([[0.27, 0.3], [0.24, 0.6], [0.17, 0.92], [0.22, 1.2], [0.2, 1.29], [0.06, 1.35], [0, 1.35]], 24, { seed: 3 })), 0x3f5278, 3),
      ash(turned([[0, 1.3], [0.025, 1.3], [0.025, 1.42], [0.05, 1.45], [0.03, 1.5], [0, 1.5]], 7), 232, { tone: 1.2 }),
      // Its collar turned up, and the front it closes by.
      ...[-1, 1].map((s) => scrap(put(block(0.13, 0.24, 0.03, { chamfer: 0.01, seed: 3 }), [s * 0.075, 1.13, 0.125], [-0.18, s * 0.3, s * 0.36]), 0x5a7099, 3)),
      paint(put(block(0.022, 0.8, 0.02, { chamfer: 0.004 }), [0, 0.32, 0.17], [-0.06, 0, 0]), 0x17203a),
      scrap(limb([[-0.21, 1.22, 0], [-0.3, 0.95, 0.02], [-0.29, 0.62, 0.05]], [0.075, 0.07, 0.08], { sides: 8, rings: 8 }), 0x3f5278, 4),
      // Torn short, with the lining out.
      scrap(limb([[0.21, 1.22, 0], [0.3, 0.98, 0.02], [0.3, 0.8, 0.05]], [0.075, 0.07, 0.085], { sides: 8, rings: 8 }), 0x3f5278, 5), scrap(put(block(0.1, 0.13, 0.02, { chamfer: 0.006, wear: 0.02, seed: 4 }), [0.31, 0.66, 0.08], [0, 0, 0.3]), 0xb7a78a, 6),
      ...[0.74, 0.88, 1.02].map((y) => brass(blob([0.02, 0.02, 0.012], { detail: 0 }).translate(0.05, y, 0.2 - (y - 0.74) * 0.12), 7, 1.8)),
      paper(put(block(0.17, 0.24, 0.008, { chamfer: 0.002 }), [0.15, 0.7, 0.22], [-0.1, 0.25, 0.08]), 8, 1.15), ...[0, 1, 2].map((i) => paint(put(block(0.11, 0.012, 0.004, { chamfer: 0.001 }), [0.153, 0.87 - i * 0.05, 0.226 + i * 0.004], [-0.1, 0.25, 0.08]), 0x4a4048)),
    ])),
  }),
  'trace.void.spool': () => ({
    painted: join(kits([ash(put(block(0.66, 0.2, 0.5, { chamfer: 0.06, wear: 0.05, seed: 241 }), [0, 0.02, 0], [0.04, 0.3, -0.05]), 241), obsidian(put(block(0.18, 0.3, 0.18, { chamfer: 0.05, seed: 3 }), [-0.3, 0.05, -0.12], [0.2, 0.4, 0.2]), 242)])),
    turn: join(kits([
      ...[-0.19, 0.17].map((y) => scrap(turned([[0, y], [0.2, y], [0.21, y + 0.015], [0.2, y + 0.04], [0, y + 0.04]], 14), 0xa88458, 5)),
      scrap(turned([[0.13, -0.16], [0.165, -0.12], [0.17, 0], [0.165, 0.13], [0.13, 0.17]], 14), 0x2f63d8, 6), ...[-0.09, -0.02, 0.05, 0.11].map((y) => scrap(turned([[0.165, y - 0.01], [0.176, y], [0.165, y + 0.01]], 14), 0x5a8cf0, 7)),
      paper(put(block(0.13, 0.2, 0.01, { chamfer: 0.002 }), [0, -0.1, 0.176]), 8, 1.1), paint(block(0.08, 0.014, 0.004, { chamfer: 0.001 }).translate(0, 0.03, 0.188), 0x2f63d8), paint(block(0.09, 0.012, 0.004, { chamfer: 0.001 }).translate(0, -0.04, 0.188), 0x4a2a30),
    ])),
  }),
  'trace.void.echo': () => ({
    painted: join(kits([tread(0.96, 0.4, 251, 1.1).translate(0, 0, 0.26), tread(0.96, 0.4, 252, 1.2).translate(0.03, 0.2, 0.02), tread(0.9, 0.36, 253, 1.1).translate(-0.02, 0.4, -0.22)])),
    ghost: figure({ sit: true, bow: 0.08, left: [[-0.26, 0.82, 0.14], [-0.14, 0.62, 0.3]], right: [[0.28, 1.0, 0.24], [0.26, 1.06, 0.5]] }).translate(-0.12, 0.12, -0.06),
  }),
  'trace.void.buttons': () => {
    const hand = new Hand(261), tones = [0xc05a5a, 0x5a8cc0, 0xd8b45a, 0x6aa878, 0xb0a8c8, 0xd88a5a], out: Geo[] = [];
    for (let i = 0; i < 8; i++) { if (i === 7) continue; const x = -0.24 + (i % 4) * 0.16, z = -0.09 + Math.floor(i / 4) * 0.18; for (let k = 0; k < 5; k++) out.push(scrap(put(turned([[0.028, 0], [0.032, 0.006], [0.028, 0.012], [0, 0.009]], 8), [x + hand.off(0.035), 0.69 + k * 0.006, z + hand.off(0.045)], [hand.off(0.3), 0, hand.off(0.3)]), tones[(i * 5 + k * (i % 2)) % 6], k)); }
    return {
      painted: join(kits([
        ash(put(block(0.88, 0.16, 0.6, { chamfer: 0.05, wear: 0.04, seed: 262 }), [0, 0.44, 0], [0.03, 0, -0.04]), 262, { tone: 1.2 }), obsidian(put(block(0.34, 0.34, 0.3, { chamfer: 0.09, wear: 0.05, taper: 0.5, seed: 4 }), [0, 0.46, 0], [Math.PI, 0.3, 0]), 263),
        brass(put(slab(0.72, 0.05, 0.42, 264, 0.01), [0, 0.62, 0]), 8, 1.1), ...[[-0.35, 0, 0.02, 0.42], [0.35, 0, 0.02, 0.42], [0, -0.2, 0.72, 0.02], [0, 0.2, 0.72, 0.02], [0, 0, 0.7, 0.012], [-0.16, 0, 0.012, 0.4], [0, 0, 0.012, 0.4], [0.16, 0, 0.012, 0.4]].map(([x, z, w, d], i) => brass(block(w, 0.09, d, { chamfer: 0.002, seed: i }).translate(x, 0.65, z), 9, 1.35)),
        // The lid, leaning, its labels in one hand.
        brass(put(slab(0.72, 0.44, 0.02, 265, 0.008), [0, 0.7, -0.24], [-0.3, 0, 0]), 10, 1.15), ...[-0.22, 0, 0.22].map((x, i) => paper(put(block(0.15, 0.08, 0.006, { chamfer: 0.001 }), [x, 0.88 + (i % 2) * 0.05, -0.27], [-0.3, 0, 0]), i, 1.1)),
        ...out,
      ])),
      // Yours.
      mark: put(piece(turned([[0.032, 0], [0.038, 0.008], [0.032, 0.016], [0, 0.011]], 10), 0xffffff, 1), [0.24, 0.7, 0.09], [0.4, 0, 0]),
    };
  },
};
export const TRACE_FORMS: ReadonlySet<string> = new Set(Object.keys(make));

/** The ribbon of a book: it hangs over what has not been read yet. */
const ribbon = (): Geo => piece(limb([[0, 0.16, 0], [0.012, 0.05, 0.02], [-0.01, -0.06, -0.01], [0.004, -0.16, 0.015]], [0.05, 0.055, 0.055, 0.045], { sides: 4, rings: 8, flat: 0.16 }), 0xffffff, 1);

// ---------------------------------------------------------------- rigs

const GHOST_VERT = `
uniform float uTime; uniform float uAlpha;
varying vec3 vN; varying float vY;
void main() {
  vec3 p = position;
  float loose = (1.0 - uAlpha) * 0.12 + 0.012;
  p.x += sin(uTime * 1.3 + p.y * 5.0) * loose; p.z += sin(uTime * 1.1 + p.y * 7.0 + 2.0) * loose;
  vN = normalMatrix * normal; vY = position.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
/** Brightest where the cloth turns away, and never quite reaching the ground. */
const GHOST_FRAG = `
uniform vec3 uColor; uniform float uTime; uniform float uAlpha;
varying vec3 vN; varying float vY;
void main() {
  float rim = 1.0 - abs(normalize(vN).z);
  float a = uAlpha * (0.13 + 0.87 * pow(rim, 2.2)) * smoothstep(0.05, 0.75, vY) * (0.9 + 0.1 * sin(vY * 3.0 - uTime * 1.6));
  gl_FragColor = vec4(uColor * a * 1.15, a * 0.6);
}`;

export function buildTrace(id: string): ModelRig {
  const def = getTrace(id), light = traceLight(def.biome), r = rig(1.7), painted = paintedMat();
  track(r, painted);
  const g = sculpted(id, make[id]);
  const set = new THREE.Group();
  // A little off its wall, toward whoever reads it.
  set.position.z = 0.12;
  r.body.add(set);
  for (const name of Object.keys(g)) {
    let m: THREE.Mesh;
    if (name === 'ghost') {
      m = new THREE.Mesh(g.ghost, new THREE.ShaderMaterial({
        vertexShader: GHOST_VERT, fragmentShader: GHOST_FRAG, uniforms: { uColor: { value: new THREE.Color(light).lerp(new THREE.Color(0xffffff), 0.25) }, uTime: { value: 0 }, uAlpha: { value: 0 } },
        transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      }));
      m.renderOrder = 1;
    } else if (name === 'ink' || name === 'mark') {
      const mat = magicMat(light, name === 'ink' ? 1.9 : 1.1);
      mat.transparent = name === 'ink';
      track(r, mat);
      m = mesh(g[name], mat);
      m.castShadow = false;
    } else m = mesh(g[name], painted);
    r.parts[name] = m;
    set.add(m);
  }
  const lit = magicMat(light, 0.95);
  track(r, lit);
  r.parts.leaf = mesh(sculpted('trace.leaf', () => ({ leaf: ribbon() })).leaf, lit);
  r.parts.leaf.castShadow = false;
  r.body.add(r.parts.leaf);
  poseTrace(r, def, 0, false, null, 0, 0);
  return r;
}

/** Where its ribbon hangs: over the thing, clear of an echo's raised hand. */
const HANG: Partial<Record<TraceDef['kind'], number>> = { echo: 2.05 };

/**
 * `near` 0..1 how close the hero is, `gone` seconds since it was read or answered (0 while it waits), `away` when a
 * fight holds the room: an echo is not there then, and nothing calls for the eye.
 */
export function poseTrace(r: ModelRig, def: TraceDef, near: number, away: boolean, answer: string | null, gone: number, time: number): void {
  const p = r.parts, waits = gone === 0 && !away;
  p.leaf.visible = waits && (def.kind !== 'message' || near > 0.05);
  p.leaf.position.set(0, (HANG[def.kind] ?? 1.75) + Math.sin(time * 1.6) * 0.04, 0.12);
  p.leaf.rotation.y = Math.sin(time * 0.9) * 0.5;
  if (p.ink) {
    const show = away ? 0 : gone > 0 ? Math.max(0.45, near) : near;
    p.ink.visible = show > 0.01;
    ((p.ink as THREE.Mesh).material as THREE.MeshStandardMaterial).opacity = show;
  }
  if (p.turn) { p.turn.position.y = 0.92 + Math.sin(time * 0.8) * 0.05; p.turn.rotation.set(0.12, time * 0.5, 0.14); }
  if (p.ghost) {
    const u = ((p.ghost as THREE.Mesh).material as THREE.ShaderMaterial).uniforms, k = smooth(gone / R.leaving);
    // Faint from afar, there when one comes close; it goes the way its answer sent it.
    const alpha = away ? 0 : (0.5 + 0.5 * near) * (1 - k);
    p.ghost.visible = alpha > 0.01;
    u.uAlpha.value = alpha;
    u.uTime.value = time;
    const first = answer === def.answers?.[0];
    p.ghost.position.set(first ? k * 0.75 : 0, first ? 0 : k * 0.14, first ? k * 0.5 : 0);
    p.ghost.rotation.y = first ? k * 0.9 : 0;
  }
}

/** How near the hero is, as `poseTrace` reads it. */
export const nearness = (d: number): number => smooth((R.fades - d) / (R.fades - R.shows));
