import type * as THREE from 'three';
import { bones, candle, chain, skull, stone as tomb } from './kits/catacombKit';
import { iron, pike, shield } from './kits/citadelKit';
import { caps, lantern, stone as moss, wood } from './kits/forestKit';
import { lamp, openBook, page, tome } from './kits/ruinsKit';
import { ash, blade, kernel, loose, obsidian } from './kits/voidKit';
import { block, join, put, turned } from './sculpt';

/**
 * What whoever hid the room left on the way to it (docs/world-interaction/BIOME_INTERACTIONS.md §3). Two things to a
 * world, taken in turn along the wall; built with their back to it at z = −0.5 and kept in the shallow half of the tile,
 * where the hero cannot stand. In the paint of the world.
 */
type Geo = THREE.BufferGeometry;

const TRAILS: Readonly<Record<string, readonly [() => Geo, () => Geo]>> = {
  // Roots that came looking, with lights at the joints; a lantern someone set down.
  'biome.forgotten_forest': [
    () => join([
      wood([[-0.72, 0.02, -0.3], [-0.34, 0.2, -0.42], [0.06, 0.12, -0.3], [0.4, 0.34, -0.44], [0.62, 0.94, -0.46]], [0.05, 0.1, 0.11, 0.085, 0.03], 401, { sides: 6, rings: 12, moss: 0.5, foot: 0.2 }),
      wood([[0.1, 0.1, -0.32], [0.3, 0.08, -0.16], [0.66, 0.01, -0.2]], [0.07, 0.05, 0.015], 402, { sides: 5, rings: 6, moss: 0.4 }),
      ...caps([[-0.2, 0.02, -0.16, 0.1], [-0.04, 0.02, -0.12, 0.065], [0.24, 0.28, -0.32, 0.07]], 403),
    ]),
    () => join([
      moss(put(block(0.5, 0.24, 0.34, { chamfer: 0.06, wear: 0.03, seed: 404 }), [0, 0, -0.3], [0, 0.14, 0]), 404, { moss: 0.6, foot: 0.2 }),
      ...lantern(0.02, 0.32, -0.28, 1.15),
      wood([[-0.34, 0, -0.18], [-0.36, 0.7, -0.4], [-0.3, 1.24, -0.46]], [0.035, 0.03, 0.025], 405, { sides: 5, rings: 5, pale: 0.4 }),
    ]),
  ],
  // The dead who were carried this way: a skull with its light, and the bones that did not make it.
  'biome.abyssal_catacombs': [
    () => join([
      tomb(put(block(0.72, 0.3, 0.32, { chamfer: 0.05, wear: 0.03, seed: 411 }), [0, 0, -0.32]), 411, { foot: 0.2, dust: 0.3 }),
      skull([0.02, 0.43, -0.28], 0.15, [-0.1, 0.3, 0], 412, true),
      ...candle(-0.24, 0.3, -0.28, 0.05, 0.2, 413), ...candle(0.26, 0.3, -0.32, 0.045, 0.12, 414),
    ]),
    () => join([
      put(bones(true), [0, 0, -0.24], [0, 0.4, 0], 0.8),
      skull([-0.2, 0.16, -0.3], 0.16, [0.2, 0.7, 0.3], 415, true),
      ...candle(0.3, 0, -0.32, 0.055, 0.16, 416),
    ]),
  ],
  // The way out the garrison kept to itself: arms leaned and left, and a ring for whoever was led through.
  'biome.crimson_citadel': [
    () => join([
      ...shield([-0.2, 0.02, -0.26], 0.74, [-0.24, 0.12, 0.08], 421),
      ...pike([0.2, 0, -0.2], 1.5, [-0.17, 0, -0.06], 422), ...pike([0.38, 0, -0.22], 1.36, [-0.18, 0, 0.1], 423),
    ]),
    () => join([
      iron(put(block(0.3, 0.3, 0.07, { chamfer: 0.03, seed: 424 }), [0, 0.92, -0.45]), 424, 1.2),
      ...chain([0, 1.06, -0.38], [0.03, 0.2, -0.32], 0.05), ...chain([0.03, 0.14, -0.3], [0.42, 0.04, -0.2], 0.05),
      iron(put(turned([[0.13, -0.03], [0.17, -0.03], [0.17, 0.03], [0.13, 0.03], [0.13, -0.03]], 10), [0.5, 0.05, -0.18], [0.12, 0, 0.1]), 425, 1.4),
    ]),
  ],
  // Someone carried books out of the fire a few at a time, and read on the way.
  'biome.arcane_ruins': [
    () => join([
      ...tome([-0.12, 0, -0.28], 0.46, 0.34, 0.11, 0.2, 0x6b3535), ...tome([-0.09, 0.11, -0.29], 0.42, 0.3, 0.09, -0.15, 0x39466a), ...tome([-0.14, 0.2, -0.27], 0.38, 0.28, 0.1, 0.35, 0x7c6536),
      ...tome([0.32, 0, -0.36], 0.36, 0.26, 0.08, 1.2, 0x4f5636, [0, 0, 1.2]),
      ...lamp(-0.1, 0.3, -0.28, 0.72),
    ]),
    () => join([
      ...openBook([-0.12, 0.05, -0.24], 0.3, [0.12, 0.35, 0], { glow: 0.45, color: 0x54405e, lines: 3 }),
      ...page([0.32, 0.05, -0.18], 0.24, [-Math.PI / 2 + 0.1, 0, 0.6], 431, true), ...page([0.42, 0.4, -0.4], 0.24, [-0.3, 0.2, 0.4], 432, true),
      ...tome([0.24, 0, -0.38], 0.34, 0.24, 0.09, -0.5, 0x7a7262),
    ]),
  ],
  // The way itself is coming apart: splinters that lean after something, and a piece of it that already left.
  'biome.void_dimension': [
    () => join([
      ...[[-0.3, 0.7, -0.34, 0.24], [-0.06, 1.02, -0.4, 0.12], [0.2, 0.6, -0.34, -0.06], [0.4, 0.38, -0.3, -0.22]].map(([x, h, z, lean], i) => put(obsidian(blade(h, 0.1, 441 + i, { sides: 5 }), 441 + i, { tone: 1.3, h }), [x, 0, z], [0.1, 0, lean])),
      ...loose([[-0.44, 0.9, -0.34, 0.05], [0.34, 0.74, -0.36, 0.06], [0.14, 1.12, -0.4, 0.04]], 445),
    ]),
    () => join([
      put(ash(block(0.62, 0.14, 0.4, { chamfer: 0.05, wear: 0.03, seed: 446 }), 446, { tone: 1.3 }), [0, 0.36, -0.28], [0.12, 0.2, -0.14]),
      kernel(0.05, 0.22).translate(0.02, 0.68, -0.28),
      ...loose([[-0.3, 0.14, -0.26, 0.07], [0.26, 0.2, -0.24, 0.05], [0.08, 0.08, -0.34, 0.06]], 447),
    ]),
  ],
};

/** The two things found along this world's hidden way; none where no world was given any. */
export const buildTrail = (biome: string): Geo[] => (TRAILS[biome] ?? []).map((make) => make());
