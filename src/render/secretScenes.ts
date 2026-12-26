import type { ScenePiece } from '../data/secrets';
import * as crypt from './kits/catacombKit';
import * as citadel from './kits/citadelKit';
import { glowCaps, lantern, stone as moss, wood } from './kits/forestKit';
import * as ruins from './kits/ruinsKit';
import { loose, scrap, tread } from './kits/voidKit';
import { block, Hand, join, limb, paint, put, turned } from './sculpt';
import type * as THREE from 'three';

/**
 * What stands in a staged secret room (data/secrets.ts `SECRET_SCENES`): one tile each, facing +z, in the paint of the
 * world that owns the room.
 */
type Geo = THREE.BufferGeometry;

/** Osmery's lamps: whoever slept there hung one and said where they were going. */
function lampStand(lit: boolean): Geo {
  const p: Geo[] = [
    moss(turned([[0, 0], [0.4, 0], [0.42, 0.12], [0.28, 0.2], [0.24, 0.3], [0, 0.3]], 8, { wobble: 0.08, seed: 301 }), 301, { moss: lit ? 0.2 : 0.7, foot: 0.2 }),
    wood([[0, 0.2, 0], [0.04, 0.7, 0], [-0.02, 1.2, 0.02], [0.05, 1.62, 0.08], [0.02, 1.72, 0.3], [0, 1.64, 0.44]], [0.1, 0.08, 0.075, 0.07, 0.055, 0.035], 302, { sides: 6, rings: 11, moss: lit ? 0.1 : 0.5 }),
  ];
  // Its arm points along the ring, so the light is never behind its own post.
  if (lit) p.push(...lantern(0, 0.92, 0.46, 1.7), glowCaps(true).translate(-0.3, 0.06, 0.3));
  else {
    // The same cage gone dark and leafed over.
    p.push(put(paint(turned([[0, 0], [0.12, 0.02], [0.17, 0.16], [0.11, 0.33], [0.2, 0.33], [0.07, 0.48], [0, 0.55]], 7, { wobble: 0.05 }), 0x2f3432), [0, 1.08, 0.44], [0.1, 0, 0.16]));
    p.push(wood([[0.2, 0, 0.1], [0.12, 0.6, 0.12], [-0.12, 1.1, 0.04], [0.02, 1.5, 0.2]], [0.05, 0.045, 0.04, 0.02], 303, { sides: 5, rings: 7, moss: 0.8 }));
  }
  return lit ? join(p).rotateY(-Math.PI / 2) : join(p);
}

/** Roots that closed over something and stayed: three fingers bent toward it, lights at the wrist. */
function rootClaw(): Geo {
  const p: Geo[] = [];
  for (const [x, h, reach, r, k] of [[-0.34, 1.1, 0.72, 0.15, 311], [0.02, 1.5, 0.86, 0.19, 312], [0.36, 0.96, 0.66, 0.14, 313]] as const) {
    p.push(wood([[x * 1.2, -0.08, -0.36], [x * 1.1, h * 0.5, -0.34], [x, h * 0.94, -0.08], [x * 0.8, h * 0.96, reach * 0.55], [x * 0.6, h * 0.72, reach]], [r, r * 0.92, r * 0.8, r * 0.55, r * 0.12], k, { sides: 7, rings: 12, ridge: 0.18, moss: 0.35, foot: 0.3 }));
  }
  p.push(wood([[-0.5, 0.02, -0.1], [0, 0.12, -0.2], [0.5, 0, -0.05]], [0.12, 0.18, 0.1], 314, { sides: 6, rings: 6, moss: 0.6 }), glowCaps(true).translate(0.18, 0.04, 0.12));
  return join(p);
}

/** A weapon rack nobody signed back in: pikes in a frame, a shield against it. */
function rack(): Geo {
  const p: Geo[] = [
    citadel.oak(block(1.0, 0.14, 0.46, { chamfer: 0.03, seed: 321 }), 321),
    ...[-0.44, 0.44].map((x) => citadel.oak(block(0.11, 1.16, 0.13, { chamfer: 0.02, seed: 322 }), 322, 1.1).translate(x, 0.1, -0.1)),
    citadel.iron(block(1.02, 0.08, 0.16, { chamfer: 0.015 }), 323).translate(0, 1.08, -0.1),
    ...[-0.27, -0.02, 0.24].flatMap((x, i) => citadel.pike([x, 0.12, 0.04], 1.62 + (i % 2) * 0.12, [-0.1, 0, (i - 1) * 0.03], 324 + i)),
    ...citadel.shield([0.2, 0.1, 0.3], 0.78, [-0.24, -0.16, 0.05], 327),
  ];
  return join(p);
}

/** The watch's fire on a tall iron stand, a cloak-weight of chain hung from it. */
function standard(): Geo {
  return join([
    citadel.stone(block(0.72, 0.2, 0.72, { chamfer: 0.05, wear: 0.02, seed: 331 }), 331, { foot: 0.2 }),
    ...citadel.brazier(0, 0.16, 0, 1.14, 0.36, 0x8fb4ff),
    ...crypt.chain([0.3, 1.2, 0.2], [0.36, 0.42, 0.28], 0.04),
  ]);
}

/** A lectern, its book still open, one line lit; letters that got away hang over the page. */
function lectern(): Geo {
  return join([
    ruins.marble(turned([[0, 0], [0.34, 0], [0.36, 0.1], [0.2, 0.2], [0.15, 0.3], [0, 0.3]], 8, { wobble: 0.02 }), 341, { foot: 0.2 }),
    ruins.brass(limb([[0, 0.24, 0], [0, 0.94, 0]], [0.075, 0.06], { sides: 6, rings: 2 }), 342),
    put(ruins.walnut(block(0.72, 0.07, 0.52, { chamfer: 0.02, seed: 343 }), 343, 1.3), [0, 0.95, 0], [0.42, 0, 0]),
    ...ruins.openBook([0, 1.06, 0.02], 0.62, [0.42, 0, 0], { glow: 0.5, color: 0x5a2338, lines: 4 }),
    ...ruins.letter(3, [-0.14, 1.42, 0.06], 0.13, [0.2, 0.3, 0.1]), ...ruins.letter(6, [0.16, 1.58, 0.02], 0.11, [0.1, -0.3, -0.2]), ...ruins.letter(9, [0.02, 1.78, 0.08], 0.09, [0, 0.2, 0.3]),
  ]);
}

/** A crystal held in brass while someone cut it. */
function vice(): Geo {
  const p: Geo[] = [
    ruins.walnut(block(0.9, 0.1, 0.7, { chamfer: 0.02, seed: 351 }), 351, 1.2).translate(0, 0.52, 0),
    ...[[-0.36, -0.26], [0.36, -0.26], [0.36, 0.26], [-0.36, 0.26]].map(([x, z]) => ruins.walnut(block(0.09, 0.54, 0.09, { chamfer: 0.015, seed: 352 }), 352).translate(x, 0, z)),
    ...ruins.crystal(0.66, 0.17, 6, { light: 0.6, seed: 353 }).map((g) => put(g, [-0.08, 0.66, 0], [0.12, 0, -0.1])),
    ...ruins.crystal(0.24, 0.07, 5, { light: 0.4, seed: 354 }).map((g) => put(g, [0.3, 0.62, 0.16], [0, 0, 1.3])),
    put(ruins.brass(ruins.hoop(0.25, 0.05, 0.07, 14), 355, 1.2), [-0.08, 0.86, 0], [Math.PI / 2, 0, 0]),
    ruins.brass(limb([[-0.4, 0.6, 0], [-0.4, 0.86, 0], [-0.3, 0.86, 0]], [0.035, 0.035, 0.03], { sides: 5, rings: 4 }), 356),
    ruins.brass(limb([[0.24, 0.6, 0], [0.24, 0.86, 0], [0.14, 0.86, 0]], [0.035, 0.035, 0.03], { sides: 5, rings: 4 }), 357),
  ];
  return join(p);
}

/** Something from another world, on a piece of floor that came along with it. */
const fallen = (seed: number, what: Geo[], lean: number): Geo => {
  const hand = new Hand(seed);
  return join([
    put(tread(0.92, 0.86, seed), [0, 0.12, 0], [hand.off(0.05), hand.off(0.3), lean]),
    ...what.map((g) => g.rotateZ(lean).translate(0, 0.28, 0)),
    ...loose([[-0.42, 0.06, 0.4, 0.09], [0.44, 0.5, -0.3, 0.07], [0.3, 0.05, 0.42, 0.06]], seed + 1),
  ]);
};

const BUILD: Readonly<Record<ScenePiece, () => Geo>> = {
  lampDark: () => lampStand(false),
  lampLit: () => lampStand(true),
  rootClaw, rack, standard, lectern, vice,
  fromForest: () => fallen(361, [lampStand(true).scale(0.78, 0.78, 0.78)], 0.07),
  fromCrypt: () => fallen(362, [...crypt.bell([0, 0.42, 0], 0.36, [0.3, 0.4, 0.5], 363, true), ...crypt.candle(-0.32, 0, 0.26, 0.05, 0.2, 364)], -0.06),
  fromCitadel: () => fallen(365, [...citadel.shield([0, 0, 0.04], 0.95, [-0.16, 0, 0.12], 366), ...citadel.pike([-0.2, 0, -0.14], 1.35, [0, 0, 0.14], 367)], 0.05),
  fromRuins: () => fallen(368, [...ruins.tome([-0.06, 0, 0], 0.6, 0.42, 0.13, 0.3, 0x6b3535), ...ruins.tome([0.02, 0.13, 0.02], 0.52, 0.38, 0.12, -0.2, 0x39466a), ...ruins.openBook([0, 0.32, 0], 0.5, [0.15, 0.3, 0], { glow: 0.4 }), scrap(block(0.1, 0.02, 0.4, { chamfer: 0 }), 0xffcf8a).translate(0.2, 0.26, 0.2)], -0.05),
};

export const buildScenePiece = (kind: ScenePiece): Geo => BUILD[kind]();
