import type * as THREE from 'three';
import { block, Hand, join, paint, put, surface } from '../sculpt';

/**
 * Rough masonry shared by every biome (docs/visual-overhaul/BIOME_REDESIGN.md §3): the same courses of worn blocks,
 * in the biome's stone and with the biome's own growth or damage on top.
 */
type Geo = THREE.BufferGeometry;

export interface Masonry {
  stone: number;
  mottle: number;
  /** What settles on ledges and joints: moss, dust, soot, wax. */
  crust: number;
  /** How much of it (1 = the Forest). */
  crustAmount: number;
  foot: number;
  cliff: { stone: number; mottle: number; foot: number };
  /** Extra pieces of the fine version: what broke the wall, what covers the low wall and what hangs from the cliff. */
  onBroken?: () => Geo[];
  onLow?: () => Geo[];
  onCliff?: (depth: number) => Geo[];
}

export function masonry(m: Masonry) {
  const stone = (g: Geo, seed: number, tone: number, crust: number, foot = 0): Geo => paint(g, surface({
    base: shade(m.stone, tone), mottle: shade(m.mottle, tone), moss: m.crust, mossCover: crust * m.crustAmount, edge: 0.45, foot: m.foot, footHeight: foot, seed,
  }));

  /** A wall over one tile, 1.5 m high. `broken`: the top course fell. */
  function wallHigh(broken: boolean, fine: boolean): Geo {
    const hand = new Hand(broken ? 31 : 17);
    const parts: Geo[] = [];
    const heights = broken ? [0.62, 0.54] : [0.58, 0.5, 0.42];
    let y = -0.02;
    heights.forEach((h, i) => {
      const split = hand.range(0.36, 0.64);
      for (const [from, to] of fine ? [[0, split], [split, 1]] : [[0, 1]]) {
        const w = to - from;
        const g = fine ? block(w * 1.03, h + 0.015, 1.04 + hand.off(0.05), { chamfer: 0.05, wear: 0.03, seed: i * 7 + (from ? 3 : 1) }) : block(w * 1.02, h, 1.02, { chamfer: 0.04, seed: i });
        const tone = hand.range(0.66, 0.92);
        const course = put(stone(g, i * 5 + (from ? 2 : 0), tone, i === heights.length - 1 ? 0.55 : 0.12, i === 0 ? 0.4 : 0), [0, y, 0], [0, i % 2 ? Math.PI / 2 : 0, 0]);
        const mid = (from + to) / 2 - 0.5;
        parts.push(course.translate(i % 2 ? 0 : mid, 0, i % 2 ? mid : 0));
      }
      y += h;
    });
    if (broken) {
      parts.push(put(stone(block(0.55, 0.3, 0.6, { chamfer: 0.05, wear: 0.05, seed: 91 }), 91, 1, 0.9), [-0.16, y - 0.02, -0.12], [0, 0.4, 0.06]));
      if (fine && m.onBroken) parts.push(...m.onBroken());
    }
    return join(parts);
  }

  /** The camera-side wall: one low course, so it never hides the fight. */
  function wallLow(fine: boolean): Geo {
    const parts = [
      put(stone(block(0.62, 0.44, 1.03, { chamfer: 0.05, wear: fine ? 0.035 : 0, seed: 5 }), 5, 0.82, 0.6, 0.25), [-0.2, 0, 0]),
      put(stone(block(0.44, 0.36, 1.0, { chamfer: 0.05, wear: fine ? 0.04 : 0, seed: 6 }), 6, 0.72, 0.45, 0.25), [0.3, 0, 0.01]),
    ];
    if (fine && m.onLow) parts.push(...m.onLow());
    return join(parts);
  }

  /** The rock under a room's edge, `depth` m down from the floor. */
  function cliff(depth: number, fine: boolean): Geo {
    const rockFace = (g: Geo, seed: number) => paint(g, surface({ base: m.cliff.stone, mottle: m.cliff.mottle, foot: m.cliff.foot, footHeight: depth * 0.9, edge: 0.35, seed }));
    const parts = [
      rockFace(block(1.05, depth * 0.62, 1.05, { chamfer: 0.12, wear: fine ? 0.08 : 0, seed: 3 }), 3),
      rockFace(block(1.0, depth * 0.5, 1.0, { chamfer: 0.09, wear: fine ? 0.07 : 0, seed: 8 }), 8).translate(0, depth * 0.54, 0),
    ];
    if (fine && m.onCliff) parts.push(...m.onCliff(depth));
    return join(parts).translate(0, -depth, 0);
  }

  return { wallHigh, wallLow, cliff, stone };
}

function shade(hex: number, k: number): number {
  const c = (n: number) => Math.min(255, Math.round(n * k));
  return (c(hex >> 16) << 16) | (c((hex >> 8) & 255) << 8) | c(hex & 255);
}
