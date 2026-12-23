import type * as THREE from 'three';
import { block, Hand, join, limb, paint, put, rock, turned } from '../sculpt';
import { FOREST_BOUNDARY, glowing, tuft } from './forestKit';
import { masonry } from './masonry';

/**
 * The Weavers' Hearth shell (docs/visual-overhaul/BIOME_REDESIGN.md §5): the last standing court of the Weavers, warm
 * dry stone swept clean by those who live there. Its props, seams and people are render/hearthView.ts.
 */
type Geo = THREE.BufferGeometry;
const WAX = 0xd8c8a8;
const LILAC = 0xb49cff;

const court = masonry({
  stone: 0x86725f, mottle: 0x584a42, crust: 0xa58e6e, crustAmount: 0.45, foot: 0x2a211f,
  cliff: { stone: 0x5e5048, mottle: 0x362e2e, foot: 0x120f14 },
  onBroken: () => candle(0.22, 1.2, 0.2, 0.09, 5),
  // A chip of the fallen course, left on the ledge.
  onCliff: (depth) => [put(paint(rock(0.3, { detail: 0, cuts: 5, squash: 0.7, seed: 31 }), 0x4a3f3a), [0.1, depth * 0.55, 0.46])],
  onLow: () => [put(paint(rock(0.12, { detail: 0, cuts: 5, squash: 0.6, seed: 23 }), 0x86725f), [-0.16, 0.42, 0.22], [0, 0.6, 0.04])],
});
export const { wallHigh, wallLow, cliff } = court;

/** A candle: wax that ran down, and the Weave's lilac flame. */
function candle(x: number, y: number, z: number, r: number, seed: number): Geo[] {
  const h = r * 3.2;
  return [
    put(paint(turned([[0, 0], [r * 1.5, 0], [r * 1.05, r * 0.5], [r * 0.8, h * 0.8], [r * 0.9, h], [r * 0.4, h - r * 0.2], [0, h - r * 0.2]], 7, { wobble: 0.12, seed }), WAX), [x, y, z]),
    put(paint(limb([[0, 0, 0], [r * 0.2, r * 1.0, 0], [0, r * 2.1, 0]], [r * 0.38, r * 0.42, 0.004], { sides: 5, rings: 3 }), glowing(LILAC, 1)), [x, y + h - r * 0.1, z]),
  ];
}

/** Candles gathered at a wall's foot. */
export function candles(fine: boolean): Geo {
  return join([...candle(0, 0, 0, 0.075, 1), ...candle(0.19, 0, 0.06, 0.055, 2), ...(fine ? [...candle(-0.12, 0, 0.15, 0.045, 3), ...candle(0.05, 0, -0.17, 0.06, 4)] : [])]);
}

/** The colonnade beyond the walls: a whole column, or one that broke. */
export function colonnade(kind: 0 | 1, fine: boolean): Geo {
  const hand = new Hand(kind ? 71 : 53);
  const h = kind ? 2.6 : 5;
  const w = 0.62;
  const parts = [put(court.stone(block(w * 1.9, 0.5, w * 1.9, { wear: fine ? 0.05 : 0, seed: 2 }), 2, 0.8, 0.4, 0.5), [0, -0.05, 0])];
  let y = 0.42;
  for (let i = 0; y < h; i++) {
    const drum = fine ? hand.range(0.7, 1) : 1.3;
    parts.push(put(court.stone(turned([[0, 0], [w * 0.62, 0.02], [w * 0.66, drum * 0.1], [w * 0.62, drum * 0.92], [w * 0.58, drum], [0, drum]], fine ? 9 : 7, { wobble: 0.04, seed: i + 5 }), i + 5, hand.range(0.8, 0.98), 0.2), [hand.off(0.03), y, hand.off(0.03)], [kind && y + drum > h ? 0.12 : 0, hand.off(3), 0]));
    y += drum - 0.02;
  }
  if (!kind) {
    parts.push(put(court.stone(turned([[0, 0], [w * 0.6, 0], [w * 0.74, 0.14], [w * 0.98, 0.34], [0, 0.34]], 9, { wobble: 0.04, seed: 9 }), 9, 0.95, 0.2), [0, y, 0]));
    parts.push(put(court.stone(block(w * 2.1, 0.26, w * 2.1, { wear: fine ? 0.04 : 0, seed: 11 }), 11, 1, 0.6), [0, y + 0.32, 0]));
  }
  return join(parts);
}

/** Dry grass between the slabs. */
export const straw = (fine: boolean): Geo => tuft(fine, { root: 0x2e2620, tip: 0x8a7850 });

export const HEARTH_BOUNDARY: Record<string, (fine: boolean) => Geo> = {
  'hearth.elm': FOREST_BOUNDARY['forest.broadcrown'],
  'hearth.cypress': FOREST_BOUNDARY['forest.pine'],
  'hearth.hedge': FOREST_BOUNDARY['forest.bush'],
};
