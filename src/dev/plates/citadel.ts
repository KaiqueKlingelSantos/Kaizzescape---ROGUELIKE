import { CITADEL_LANDMARKS, parapet, wallHigh, wardFire } from '../../render/kits/citadelKit';
import { mul } from '../../render/kits/catacombKit';
import { iron } from '../../render/kits/prisonKit';
import { box, cloth, lit, paper, walnut } from '../../render/kits/ruinsKit';
import { blob, block, join, limb, paint, put, surface, turned, type Vec3 } from '../../render/sculpt';
import { actor, add, bed, BOSS, card, circlet, ground, lamplight, person, scrawl, seated, stars, surround, table, TALL, WIDE, type Geo, type PlateScene, type PlateStage } from './stage';

/** The Crimson Citadel (LORE_BIBLE §5.3): ash stone, iron, faded red, and watchfires that burn the wrong blue. */
const CITADEL = { ink: 0x170c10, paper: 0xe8dabf, wash: 0x82585a, light: 0xffc49a } as const;
const WARD = 0x8fb4ff, EMBER = 0xffa060, RED = 0x9c2436;

const granite = (g: Geo, seed: number, tone = 1): Geo => paint(g, surface({ base: mul(0x8a7a7a, tone), mottle: mul(0x5b4d52, tone), mottleSize: 2, edge: 0.4, seed }));
const spear = (h: number, seed = 1): Geo[] => [walnut(limb([[0, 0, 0], [0, h, 0]], [0.022, 0.02], { sides: 6, rings: 1 }), seed), iron(turned([[0.03, h], [0.06, h + 0.09], [0, h + 0.36]], 4), seed, { tone: 1.7 })];
/** A suit of armour with nobody in it, at attention. */
const armor = (at: Vec3, turn: number, k: number, seed: number): Geo[] => [
  ...[-0.11, 0.11].map((x) => iron(limb([[x, 0, 0.05], [x, 0.4, 0], [x * 0.95, 0.85, 0]], [0.075, 0.07, 0.1], { sides: 8, rings: 5 }), seed, { tone: 1.3 })),
  iron(turned([[0, 0.7], [0.25, 0.72], [0.19, 0.98], [0.25, 1.28], [0.12, 1.46], [0, 1.46]], 12), seed, { tone: 1.45 }),
  ...[-1, 1].flatMap((q) => [put(iron(blob([0.13, 0.1, 0.13], { detail: 2, lump: 0 }), seed, { tone: 1.6 }), [q * 0.27, 1.34, 0]), iron(limb([[q * 0.29, 1.28, 0], [q * 0.33, 1.02, 0.05], [q * 0.3, 0.84, 0.12]], [0.06, 0.055, 0.06], { sides: 7, rings: 5 }), seed, { tone: 1.3 })]),
  iron(turned([[0.12, 1.48], [0.15, 1.56], [0.14, 1.72], [0.06, 1.84], [0, 1.86]], 10), seed, { tone: 1.6 }),
  put(paint(box(0.2, 0.035, 0.05), 0x08070a), [0, 1.62, 0.115]),
  ...spear(2.3, seed).map((g) => g.translate(-0.36, 0, 0.14)),
].map((g) => put(g, at, [0, turn, 0], k));
const fires = (s: PlateStage, list: ReadonlyArray<readonly [number, number, number, number]>, power = 9): void => {
  for (const [x, y, z, k] of list) { add(s, wardFire(true), [x, y, z], 0, k); lamplight(s, [x, y + 0.9 * k, z + 0.4], WARD, power, 6); }
};

/** One name in blood: a capital, a hurried rest, and a stroke under it. */
const signature = (seed: number, i: number): Geo[] => [
  ...scrawl(0.13, 0.085, seed, 0xf03044, { slant: 0.3, weight: 0.011 }), ...scrawl(0.17, 0.05, seed + 2, 0xf03044, { slant: 0.2 + (i % 4) * 0.2, weight: 0.008 }).map((g) => g.translate(0.13, 0, 0)),
  paint(limb([[0, -0.03, 0], [0.16, -0.045 - (i % 3) * 0.01, 0], [0.32, -0.02, 0]], [0.003, 0.008, 0.002], { sides: 4, rings: 6 }), 0xf03044),
];

export const CITADEL_PLATES: readonly PlateScene[] = [
  {
    // Nobody in any of them, and the dust in the boots.
    id: 'citadel/discovery', size: WIDE, camera: { at: [0, 2.5, 6.7], to: [0, 1.0, -4], fov: 46 },
    key: { from: [-6, 9, 3], color: 0xdfe6ff, power: 2.7 }, fill: { sky: 0xb8bcd4, ground: 0x4a3c42, power: 1.7 },
    ...CITADEL, light: 0xb8ccff, from: [0, 0.22], haze: 1.15, shafts: 1.1, seed: 303, exposure: 1.55,
    build(s) {
      ground(s, 0x807074, 0.015);
      for (let i = 0; i < 9; i++) for (const q of [-1, 1]) add(s, join(bed(400 + i * 2 + q, mul(RED, 1.15 + ((i * 7) % 5) * 0.08), false, true)), [q * 2.35, 0, 4.0 - i * 1.55], -q * Math.PI / 2);
      for (let i = 0; i < 6; i++) for (const q of [-1, 1]) {
        add(s, join([granite(block(0.55, 3.6, 0.6, { chamfer: 0.08, wear: 0.05, seed: i }), i), granite(block(0.8, 0.3, 0.8, { chamfer: 0.06, wear: 0.03, seed: i + 9 }), i).translate(0, 3.6, 0)]), [q * 4.0, 0, 3.2 - i * 3.1]);
        add(s, granite(limb([[q * 4.0, 3.8, 0], [q * 2.7, 5.3, 0], [0, 6.1, 0]], [0.3, 0.26, 0.26], { sides: 6, rings: 14 }), i), [0, 0, 3.2 - i * 3.1]);
      }
      add(s, CITADEL_LANDMARKS['cit.gatehouse'](), [0, 0, -13.2], 0, 1.35);
      fires(s, [[-1.0, 0, -9.6, 1.2], [1.0, 0, -9.6, 1.2]], 12);
      add(s, join(armor([-1.7, 0, -10.6], 0.2, 1.15, 410))); add(s, join(armor([1.7, 0, -10.6], -0.2, 1.15, 411)));
    },
  },
  {
    // The ninth hour: a Regent with a spear, a cold moon, and the baker's boy.
    id: 'citadel/past', size: TALL, camera: { at: [-0.6, 1.5, 6.4], to: [0.1, 1.85, 0], fov: 40 },
    key: { from: [5, 8, 1.5], color: 0xffecd0, power: 3.6 }, fill: { sky: 0xb0a8b8, ground: 0x2c2226, power: 1.0 },
    ...CITADEL, wash: 0x7c6066, light: 0xfff0d0, from: [0.34, 0.52], haze: 0.7, shafts: 0.9, disc: 0.2, seed: 309, exposure: 1.35, tint: 0.5,
    build(s) {
      ground(s, 0x8a7a78, 0.01, 30);
      for (let i = -4; i <= 4; i++) add(s, parapet(true), [i * 1.12, 0, -1.4], 0, 1.12);
      add(s, join([...person([0.35, 0, -0.1], -0.7, 1.08, 420, RED, { hair: 0x6a6460, hand: [-0.36, 1.15, 0.2], long: false }), ...circlet([0.35, 1.84, -0.1], 0.125)]));
      add(s, join(spear(2.5, 4)), [0.0, 0, 0.3], 0, 1.05);
      add(s, join([cloth(turned([[0.2, 1.45], [0.3, 1.28], [0.42, 0.5], [0.52, 0.03], [0.4, 0.02]], 12, { wobble: 0.1, seed: 7 }), mul(RED, 0.62), 7)]), [0.38, 0, -0.18], 0, 1.05);
      // A boy with a basket of loaves, doubled up with laughing.
      add(s, join([...person([-1.05, 0, 0.75], 1.15, 0.72, 430, 0x9a8468, { legs: true, hand: [-0.08, 1.02, 0.24], left: [0.12, 0.98, 0.22], bow: 0.8 }),
        put(walnut(turned([[0.2, 0], [0.3, 0.25], [0.27, 0.25], [0.17, 0.04]], 12), 3), [-1.55, 0, 1.15]), ...[0, 1, 2].map((i) => put(paper(blob([0.13, 0.07, 0.08], { detail: 2, lump: 0.05, seed: i }), i, 0.85), [-1.62 + i * 0.09, 0.25 + (i % 2) * 0.07, 1.1 + (i % 2) * 0.08], [0, i, 0.2]))]));
      add(s, CITADEL_LANDMARKS['cit.watchPost'](), [-4.6, -1.5, -10], 0.3, 1.5);
      stars(s, [[-2.4, 5.2, -4, 0.035], [-1.2, 4.4, -4, 0.025], [-3.0, 3.8, -4, 0.03], [0.2, 5.4, -4, 0.03], [3.4, 5.3, -4, 0.03], [-1.9, 3.1, -4, 0.02]], 0xffe8c8, 1.3);
      add(s, join([iron(turned([[0.18, 0], [0.28, 0.5], [0.24, 0.5]], 10), 3), ...[0, 1, 2].map((i) => lit(turned([[0, 0], [0.09, 0.14], [0.05, 0.32], [0, 0.55]], 6), 0xffb060, 1.25).translate((i - 1) * 0.1, 0.42, (i % 2) * 0.08))]), [1.4, 0, 0.5]);
      lamplight(s, [1.4, 1.1, 0.9], EMBER, 6, 5);
    },
  },
  {
    // The contract: the terms, an empty line, and nine names in red.
    id: 'citadel/corruption', size: TALL, camera: { at: [0.12, 3.5, 1.9], to: [0.02, 0.8, 0.02], fov: 40, roll: 0.05 },
    key: { from: [-4, 6, 1], color: 0xfff0d8, power: 3.3 }, fill: { sky: 0xc0b0a8, ground: 0x281c1c, power: 0.9 },
    ...CITADEL, from: [-0.5, 0.8], haze: 0.1, shafts: 0.2, seed: 317, exposure: 1.2, tint: 0.75,
    build(s) {
      add(s, join(table(4.2, 3.4, 0.8, 5, 0.8)));
      add(s, join([
        paper(block(1.5, 0.012, 2.05, { chamfer: 0.004, wear: 0.02, seed: 2 }), 2, 1.12).translate(0, 0.8, 0), paper(limb([[-0.78, 0.84, -1.03], [0.78, 0.84, -1.03]], [0.055, 0.055], { sides: 10, rings: 2 }), 3), paper(limb([[-0.78, 0.84, 1.03], [0.78, 0.84, 1.03]], [0.05, 0.05], { sides: 10, rings: 2 }), 4),
        ...Array.from({ length: 5 }, (_, i) => scrawl(1.12 - (i === 4 ? 0.5 : 0), 0.07, 20 + i * 3, 0x1a1216, { slant: 0.15, weight: 0.007 }).map((g) => put(g, [-0.56, 0.822, -0.78 + i * 0.125], [-Math.PI / 2, 0, 0]))).flat(),
        paint(box(1.1, 0.004, 0.008), 0x1a1216).translate(0, 0.815, 0.02),
        ...Array.from({ length: 9 }, (_, i) => signature(60 + i * 5, i).map((g) => put(g, [-0.62 + (i % 3) * 0.45, 0.822, 0.3 + Math.floor(i / 3) * 0.23 + (i ? (i % 2) * 0.02 : 0)], [-Math.PI / 2, 0, i ? ((i * 7) % 5 - 2) * 0.04 : 0]))).flat(),
        put(cloth(turned([[0, 0], [0.13, 0], [0.14, 0.03], [0.1, 0.045], [0, 0.04]], 14, { wobble: 0.12, seed: 3 }), 0xd82438, 3), [0.52, 0.81, 0.86]),
      ]));
      add(s, join([iron(turned([[0.12, 0], [0.2, 0.09], [0.17, 0.09], [0.1, 0.03]], 14), 5, { tone: 1.6 }), paint(turned([[0, 0.065], [0.155, 0.065]], 14), 0x7a0d1a)]), [1.12, 0.8, 0.35]);
      add(s, join([paper(limb([[0, 0, 0], [0.2, 0.16, -0.2], [0.42, 0.3, -0.52]], [0.008, 0.05, 0.012], { sides: 5, rings: 12, flat: 0.25 }), 6, 1.1), paint(limb([[0, 0, 0], [-0.03, -0.03, 0.03]], [0.008, 0.003], { sides: 5, rings: 1 }), 0x7a0d1a)]), [1.0, 0.9, 0.42]);
      add(s, join([cloth(turned([[0, 0], [0.09, 0], [0.07, 0.04], [0.055, 0.42], [0, 0.42]], 10, { wobble: 0.08, seed: 1 }), 0xe0d4b8, 1), lit(turned([[0, 0], [0.035, 0.05], [0.02, 0.12], [0, 0.2]], 6), 0xffc070, 1.3).translate(0, 0.42, 0)]), [-1.15, 0.8, -0.75]);
      lamplight(s, [-1.1, 1.6, -0.6], EMBER, 3, 4);
      add(s, join([iron(limb([[-0.35, 0.05, 0], [0, 0.07, 0], [0.25, 0.06, 0.03]], [0.09, 0.1, 0.05], { sides: 8, rings: 6 }), 4, { tone: 1.5 }), ...[-0.05, 0, 0.05].map((z) => iron(limb([[0.22, 0.06, z], [0.36, 0.05, z * 1.4], [0.44, 0.02, z * 1.5]], [0.026, 0.024, 0.018], { sides: 6, rings: 4 }), 4, { tone: 1.5 }))]), [-1.55, 0.8, 0.75], 0.5, 1.2);
    },
  },
  {
    id: 'citadel/inhabitants', size: WIDE, camera: { at: [0.3, 1.5, 11], to: [0, 1.65, 0], fov: 34 },
    key: { from: [-6, 8, 6], color: 0xffeedd, power: 4.0 }, fill: { sky: 0xc4c0d0, ground: 0x443840, power: 1.8 },
    ...CITADEL, from: [0.1, 0.3], haze: 0.7, shafts: 0.9, seed: 325, tint: 0.55, exposure: 1.3,
    build(s) {
      ground(s, 0x807074, 0.02);
      actor(s, 'enemy.executioner', [2.6, 0, -0.4], -0.45, 1.25);
      actor(s, 'enemy.standard_bearer', [-0.7, 0, -1.1], 0.1, 1.3);
      actor(s, 'enemy.shieldbearer', [-2.6, 0, 0.9], 0.55, 1.25);
      actor(s, 'enemy.gargoyle', [0.75, 0, 2.3], -0.35, 1.05);
      add(s, CITADEL_LANDMARKS['cit.gatehouse'](), [0.2, 0, -6], 0, 1.35); add(s, CITADEL_LANDMARKS['cit.bannerWall'](), [-6.6, 0, -4.6], 0.35, 1.25); add(s, CITADEL_LANDMARKS['cit.armory'](), [6.6, 0, -4.4], -0.35, 1.25);
      fires(s, [[-4.4, 0, 0.2, 1.1], [4.7, 0, 0.8, 1.1]], 7);
    },
  },
  {
    // Eight go down. One stays where she is.
    id: 'citadel/guardian', size: TALL, camera: { at: [-1.7, 6.6, 7.2], to: [0.25, 0.9, -1.4], fov: 42 },
    key: { from: [5, 8, 4], color: 0xffe8d8, power: 3.0 }, fill: { sky: 0xb0b0c8, ground: 0x241a1e, power: 0.9 },
    ...CITADEL, light: 0xc0d0ff, from: [-0.25, 0.6], haze: 0.95, shafts: 0.9, seed: 331, exposure: 1.3,
    build(s) {
      add(s, join(Array.from({ length: 16 }, (_, i) => granite(block(3.4, 3, 0.62, { chamfer: 0.05, wear: 0.05, seed: 500 + i }), 500 + i).translate(0.5, 0.6 - 3 - i * 0.24, 0.6 - i * 0.6))));
      add(s, granite(block(5.4, 3, 3.4, { chamfer: 0.06, wear: 0.03, seed: 6 }), 6), [0, -2.16, 2.6]);
      for (const [i, x, z] of [[0, 0.1, -0.7], [1, 1.1, -1.4], [2, 0.3, -2.4], [3, 1.3, -3.2], [4, 0.0, -4.1], [5, 0.9, -5.0], [6, 0.1, -6.0], [7, 1.2, -6.9]] as const)
        add(s, join([...person([0, 0, 0], Math.PI + (i % 3 - 1) * 0.12, 0.98 + (i % 3) * 0.05, 440 + i, [0x6d5a5c, 0x5c5466, 0x74625a][i % 3], { hair: i % 2 ? 0x7a7470 : 0x2c211e, bow: 0.5 })]), [x, 0.6 - Math.round((0.6 - z) / 0.6) * 0.24, z]);
      // Eight spears left leaning.
      for (let i = 0; i < 8; i++) add(s, put(join(spear(2.0, i)), [0, 0, 0], [0.12, 0, -0.3 - i * 0.01]), [2.05 + i * 0.09, 0.84, 1.0 + i * 0.32]);
      add(s, join([...person([-0.75, 0.84, 1.7], Math.PI * 0.86, 1.15, 450, RED, { hair: 0x1c1416, long: true, hand: [-0.34, 1.2, 0.16] })]));
      add(s, join(spear(2.5, 9)), [-0.36, 0.84, 1.62], 0, 1.05);
      for (let i = 0; i < 9; i++) add(s, parapet(true), [-1.75, 0.84 - i * 0.5, 2.6 - i * 1.15], Math.PI / 2, 1.1);
      fires(s, [[-1.6, 1.9, 2.1, 1.1]], 10);
      add(s, CITADEL_LANDMARKS['cit.gatehouse'](), [0.6, -3.6, -12], 0, 1.5);
    },
  },
  {
    id: 'citadel/boss', size: BOSS, camera: { at: [1.0, 1.0, 8.4], to: [-1.0, 2.2, 0], fov: 44, roll: -0.012 },
    key: { from: [5, 8, 5], color: 0xffe6da, power: 3.3 }, fill: { sky: 0xa898a8, ground: 0x1c1014, power: 0.75 },
    ...CITADEL, wash: 0x7a3e48, light: 0xff9a90, from: [0.3, 0.26], haze: 0.95, shafts: 1.7, seed: 347, tint: 0.6, exposure: 1.3,
    build(s) {
      ground(s, 0x74646a, 0.015);
      actor(s, 'enemy.hemora', [-0.7, 0, 0], 0.18, 1.22);
      lamplight(s, [0.6, 2.6, 2.6], 0xff6a70, 9, 7);
      add(s, CITADEL_LANDMARKS['cit.regentSeat'](), [-0.5, 0, -6.4], 0, 1.25);
      add(s, join([...armor([-4.3, 0, -2.4], 0.4, 1.25, 460), ...armor([3.4, 0, -2.6], -0.4, 1.25, 461), ...armor([5.4, 0, -1.6], -0.6, 1.25, 462), ...armor([-6.2, 0, -1.4], 0.6, 1.25, 463)]));
      fires(s, [[-5.2, 0, 0.6, 1.2], [4.5, 0, 0.4, 1.2]], 8);
    },
  },
  {
    // One brick out. What shines through is their own courtyard.
    id: 'citadel/outside', size: TALL, camera: { at: [0.75, 1.55, 4.7], to: [-0.02, 1.35, 0], fov: 42 },
    key: { from: [3, 6, 7], color: 0xe8e4ff, power: 1.5 }, fill: { sky: 0xa0a0b4, ground: 0x241c22, power: 0.7 },
    ...CITADEL, light: 0xfff0d0, from: [0.0, 0.2], haze: 0.3, shafts: 0.6, seed: 353, exposure: 1.45, tint: 0.6,
    build(s) {
      ground(s, 0x7a6c70, 0.01);
      add(s, join(surround(1.35, 2.35, 470, (g, k) => granite(g, k, 1.1))));
      const bricks: Geo[] = [];
      for (let r = 0; r < 14; r++) for (let c = -1; c < 4; c++) {
        const x = -0.52 + c * 0.35 + (r % 2 ? 0.17 : 0), y = r * 0.185;
        if (Math.abs(x) > 0.72 || (r === 9 && c === 1)) continue;
        bricks.push(put(paint(block(0.32, 0.16, 0.2, { chamfer: 0.018, wear: 0.025, seed: r * 9 + c }), surface({ base: mul(0x8a5a4c, 0.8 + ((r * 5 + c * 3) % 5) * 0.08), mottle: 0x4a2e2a, mottleSize: 5, seed: r + c })), [x, y, -0.05 + ((r * 3 + c) % 4) * 0.012], [0, 0, ((r + c * 2) % 5 - 2) * 0.012]));
      }
      add(s, join(bricks));
      for (const q of [-1, 1]) for (let i = 0; i < 2; i++) add(s, wallHigh(i === 0, true), [q * (1.75 + i * 1.5), 0, -0.55], 0, 1.75);
      add(s, granite(block(8, 2, 1, { chamfer: 0.05, wear: 0.03, seed: 3 }), 3), [0, 3.1, -0.6]);
      // Daylight in the gap, and on the floor in front of it.
      const y = 9 * 0.185;
      add(s, join([lit(box(0.36, 0.2, 0.02), 0xfff0cc, 1.5).translate(0, y - 0.02, -0.2), paint(box(0.02, 0.2, 0.02), 0x3a2a2a).translate(0.06, y - 0.02, -0.17), paint(limb([[0.0, y + 0.02, -0.17], [0.06, y + 0.08, -0.17], [0.13, y + 0.02, -0.17]], [0.012, 0.012, 0.012], { sides: 4, rings: 4 }), 0x3a2a2a)]));
      lamplight(s, [0, y, 0.7], 0xffe8c0, 7, 5);
      add(s, put(paint(block(0.32, 0.16, 0.2, { chamfer: 0.018, wear: 0.025, seed: 1 }), 0x8a5a4c), [0.55, 0, 0.95], [0, 0.5, 0]));
      add(s, join([...armor([-1.75, 0, 1.0], 0.0, 1.1, 480)])); add(s, join([...armor([1.95, 0, 0.6], 0.0, 1.1, 481)]));
    },
  },
  {
    // Relieved: she has sat down on the lowest step.
    id: 'citadel/relieved', size: TALL, camera: { at: [-1.5, 1.35, 5.6], to: [0.05, 1.15, 0], fov: 40 },
    key: { from: [-5, 6, 4], color: 0xfff2dc, power: 3.4 }, fill: { sky: 0xc8b8b8, ground: 0x30242a, power: 1.05 },
    ...CITADEL, wash: 0x8a686a, light: 0xffe6c4, from: [-0.42, 0.55], haze: 0.8, shafts: 1.5, seed: 361, exposure: 1.35, tint: 0.55,
    build(s) {
      ground(s, 0x84767a, 0.01);
      add(s, join(Array.from({ length: 9 }, (_, i) => granite(block(5.2, 0.4 + i * 0.28, 0.72, { chamfer: 0.05, wear: 0.05, seed: 520 + i }), 520 + i).translate(0, 0, -0.35 - i * 0.6))));
      add(s, join([...seated([0.15, 0, -0.05], -0.25, 1.15, 530, RED, { hair: 0x1c1416, long: true }), ...put1(circlet([0, 0, 0], 0.17), [-0.78, 0.43, -0.2], [0.1, 0, 0.12])]));
      add(s, put(join(spear(2.4, 5)), [0, 0, 0], [0, 0.2, Math.PI / 2 - 0.02]), [1.5, 0.05, 0.85]);
      add(s, join([paper(box(0.42, 0.05, 0.56), 3), ...scrawl(0.28, 0.05, 4, 0x1a1216, { weight: 0.006 }).map((g) => put(g, [-0.14, 0.056, -0.1], [-Math.PI / 2, 0, 0])), ...scrawl(0.2, 0.05, 9, 0x1a1216, { weight: 0.007 }).map((g) => put(g, [-0.14, 0.056, 0.06], [-Math.PI / 2, 0, 0])), paint(box(0.2, 0.004, 0.008), 0x1a1216).translate(-0.04, 0.052, 0.09)]), [0.95, 0.0, 0.55], -0.3);
      add(s, CITADEL_LANDMARKS['cit.regentSeat'](), [0, 2.5, -8], 0, 1.0);
      add(s, wardFire(true), [2.05, 0.4, -0.35], 0, 1.0);
      add(s, join([...armor([-2.2, 0.68, -0.95], 0.2, 1.05, 540), ...armor([2.3, 1.24, -2.1], -0.2, 1.05, 541)]));
      lamplight(s, [-0.9, 2.2, 2.2], 0xffe6c0, 5, 6);
    },
  },
  card('citadel/shieldbearer', 'enemy.shieldbearer', [0, 1.0, 0], 5.8, CITADEL, 0x807074),
  card('citadel/gargoyle', 'enemy.gargoyle', [0, 0.7, 0], 4.7, CITADEL, 0x807074),
  card('citadel/standard_bearer', 'enemy.standard_bearer', [0, 1.35, 0], 7.0, CITADEL, 0x807074),
  card('citadel/executioner', 'enemy.executioner', [0, 1.2, 0], 6.6, CITADEL, 0x807074),
];
function put1(list: Geo[], at: Vec3, rot: Vec3): Geo[] { return list.map((g) => put(g, at, rot)); }
