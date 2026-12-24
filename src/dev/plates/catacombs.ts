import { bell, candle, CATACOMB_LANDMARKS, chain, femur, pier, ring, skull, stone } from '../../render/kits/catacombKit';
import { openBook, brass, cloth, paper, walnut } from '../../render/kits/ruinsKit';
import { block, blob, join, limb, put, type Vec3 } from '../../render/sculpt';
import { actor, add, BOSS, card, ground, hooded, lamplight, ripples, stars, TALL, water, WIDE, type Geo, type PlateScene, type PlateStage } from './stage';

/** The Abyssal Catacombs (LORE_BIBLE §5.2): warm limestone, candle flame, and a bell that never finished ringing. */
const CATA = { ink: 0x0a141d, paper: 0xe4dabf, wash: 0x56707c, light: 0xffcf86 } as const;
const TEAL = 0x9fffe0, FLAME = 0xffb45c, BLACK_WATER = 0x10212b;

const candles = (s: PlateStage, list: ReadonlyArray<readonly [number, number, number, number, number]>): void => {
  add(s, join(list.flatMap(([x, y, z, r, h], i) => candle(x, y, z, r, h, 40 + i))));
};
/** Steps going down and away from the reader, `n` of them, the first at z0. */
const steps = (n: number, w: number, z0: number, y0: number, rise: number, run: number, seed: number): Geo[] =>
  Array.from({ length: n }, (_, i) => stone(block(w, 0.6, run + 0.04, { chamfer: 0.05, wear: 0.05, seed: seed + i }), seed + i, { dust: 0.3 }).translate(0, y0 - i * rise - 0.6, z0 - i * run));
/** One of the Choir, buried standing. */
const standing = (at: Vec3, turn: number, k: number, seed: number): Geo[] => hooded(at, turn, k, seed, 0xa79c86, skull([0, 1.58, 0.1], 0.14, [0.25, 0, 0], seed));

export const CATACOMB_PLATES: readonly PlateScene[] = [
  {
    // The stair goes down to water that is not moving, and a bell's light comes up through it.
    id: 'catacombs/discovery', size: TALL, camera: { at: [0.25, 3.7, 8.6], to: [0, 0.75, -1.2], fov: 45 },
    key: { from: [-3, 9, 6], color: 0xffe0b4, power: 2.2 }, fill: { sky: 0xa8b8c8, ground: 0x24303a, power: 0.8 },
    ...CATA, light: 0xa6ffe6, from: [0, -0.12], haze: 1.1, shafts: 1.4, seed: 203, exposure: 1.35,
    build(s) {
      add(s, join(steps(12, 4.6, 6.6, 1.9, 0.27, 0.62, 210)));
      water(s, -0.42, BLACK_WATER, 60, [[-1.3, -1.6, 0.5], [1.5, -2.3, 0.6], [0.2, -3.4, 0.5], [-1.9, -4.4, 0.7]]);
      add(s, ripples([0, -0.4, -3.6], [0.7, 1.35, 2.1, 3.0, 4.1], TEAL, 1.0));
      // The great bell below: only its crown clears the water.
      add(s, join(bell([0, -1.7, -3.6], 1.35, [0.1, 0.3, 0.2], 220, true)));
      lamplight(s, [0, 0.35, -3.0], 0x8fffe2, 26, 8);
      for (const q of [-1, 1]) {
        add(s, join([...pier(q * 3.0, 3.4, 5.4, 1.1, 230), ...pier(q * 3.15, -0.6, 5.6, 1.1, 231), ...pier(q * 3.4, -5.2, 5.6, 1.1, 232)].map((g) => g)));
        add(s, join(standing([q * 2.75, 0, -8.6], -q * 0.25, 1.35, 236)));
      }
      add(s, CATACOMB_LANDMARKS['cata.choirStalls'](), [0, 0.2, -10.6], 0, 1.7);
      candles(s, [[-1.9, 1.64, 5.9, 0.07, 0.34], [-1.62, 1.64, 5.95, 0.05, 0.2], [1.8, 1.1, 4.7, 0.07, 0.3], [-1.85, 0.83, 4.1, 0.06, 0.26], [1.6, 0.83, 4.05, 0.05, 0.18], [1.85, 0.29, 2.8, 0.07, 0.36], [-1.7, 0.02, 2.2, 0.06, 0.24]]);
      for (const [x, y, z] of [[-1.7, 2.3, 5.7], [1.7, 1.7, 4.5], [-1.6, 1.5, 3.9], [1.7, 1.0, 2.6]] as const) lamplight(s, [x, y, z], FLAME, 5, 4);
    },
  },
  {
    // Three nights of singing: the sleeper in the middle, the stalls full, the great bell over all of them.
    id: 'catacombs/past', size: WIDE, camera: { at: [0, 2.4, 13.2], to: [0, 3.05, 0], fov: 40 },
    key: { from: [-5, 8, 9], color: 0xffdca6, power: 2.6 }, fill: { sky: 0xc0b8b0, ground: 0x33302e, power: 1.0 },
    ...CATA, wash: 0x8a7d64, from: [0, 0.35], haze: 0.8, shafts: 1.1, seed: 207, exposure: 1.3,
    build(s) {
      ground(s, 0x8a8070, 0.02);
      add(s, CATACOMB_LANDMARKS['cata.bellFrame'](), [0, 0, -4.2], 0, 1.02);
      add(s, CATACOMB_LANDMARKS['cata.choirStalls'](), [-6.0, 0, -1.8], 0.62, 1.12); add(s, CATACOMB_LANDMARKS['cata.choirStalls'](), [6.0, 0, -1.8], -0.62, 1.12);
      for (let i = 0; i < 9; i++) { const a = -1.15 + i * 0.29; if (Math.abs(a) > 0.2) add(s, join(standing([Math.sin(a) * 4.6, 0, 1.2 - Math.cos(a) * 2.9], -a * 0.7, 1.08 + (i % 3) * 0.05, 250 + i))); }
      // The bier, the blanket from home, and a row of spoons waiting for the crucible.
      add(s, join([
        stone(block(2.7, 0.75, 1.15, { chamfer: 0.07, wear: 0.05, seed: 4 }), 4), stone(block(3.0, 0.16, 1.4, { chamfer: 0.05, wear: 0.03, seed: 5 }), 5, { tone: 1.1 }).translate(0, 0.72, 0),
        put(cloth(blob([1.0, 0.24, 0.42], { detail: 3, lump: 0.05, seed: 3 }), 0x6b7c8c, 3), [0.12, 1.02, 0]), put(paper(blob([0.3, 0.1, 0.26], { detail: 2, lump: 0.04 }), 2), [-1.12, 0.98, 0]),
        put(cloth(blob([0.17, 0.2, 0.17], { detail: 2, lump: 0.03 }), 0xc9ad92, 6), [-1.05, 1.16, 0.02]),
      ]), [0, 0, 1.9]);
      add(s, join([-0.9, -0.55, -0.2, 0.15, 0.5].flatMap((x, i) => [put(brass(blob([0.075, 0.02, 0.05], { detail: 1, lump: 0 }), i), [x, 0.03, 0]), brass(limb([[x + 0.06, 0.03, 0], [x + 0.2, 0.05, 0.02], [x + 0.32, 0.03, 0.05]], [0.014, 0.012, 0.022], { sides: 5, rings: 4 }), i)])), [0.2, 0.88, 2.38], 0, 0.9);
      candles(s, [[-1.7, 0, 2.9, 0.09, 0.5], [-1.95, 0, 2.7, 0.07, 0.34], [1.75, 0, 2.9, 0.09, 0.55], [2.0, 0, 2.75, 0.06, 0.3], [-2.6, 0, 1.3, 0.08, 0.42], [2.7, 0, 1.3, 0.08, 0.46], [-3.6, 0, 2.8, 0.07, 0.34], [3.7, 0, 2.9, 0.07, 0.4]]);
      for (const x of [-1.8, 1.8]) lamplight(s, [x, 1.3, 3.4], FLAME, 7, 7);
      lamplight(s, [0, 5.2, -1.6], 0xffe2b0, 22, 8);
    },
  },
  {
    // The hymnal is still open on its stand, and the water has come up to the page.
    id: 'catacombs/corruption', size: TALL, camera: { at: [-1.05, 2.75, 5.2], to: [0.1, 1.35, -0.4], fov: 45, roll: -0.02 },
    key: { from: [5, 6, 3], color: 0xdff2ff, power: 3.0 }, fill: { sky: 0x8fb0bc, ground: 0x16242c, power: 0.8 },
    ...CATA, wash: 0x47626e, light: 0xa6ffe6, from: [0.42, 0.52], haze: 1.3, shafts: 1.5, seed: 214, exposure: 1.3,
    build(s) {
      water(s, 0.95, BLACK_WATER, 60, [[-1.4, 1.7, 0.4], [1.5, 1.3, 0.5], [-0.2, 2.6, 0.45], [2.3, -1.2, 0.7], [-2.6, -0.8, 0.6]]);
      add(s, join([
        ...openBook([0, 1.42, 0], 1.15, [0.42, 0.12, 0], { lines: 9 }), walnut(limb([[0, -0.2, -0.05], [0, 1.3, -0.1]], [0.16, 0.1], { sides: 8, rings: 3 }), 4), walnut(block(1.5, 0.08, 1.0, { chamfer: 0.03, wear: 0.02, seed: 5 }), 5).rotateX(0.42).translate(0, 1.24, 0),
      ]), [0.15, 0, 0.5], -0.12);
      add(s, ripples([0.15, 0.96, 0.45], [0.5, 0.85, 1.3, 1.9], TEAL, 0.5));
      // The Choir at their places, water at their ribs, all looking up at the same moment.
      for (const [x, z, k, t] of [[-1.75, -1.9, 1.25, 0.35], [-0.65, -2.5, 1.3, 0.12], [0.6, -2.6, 1.28, -0.08], [1.8, -2.0, 1.25, -0.32], [-2.7, -3.6, 1.3, 0.3], [2.75, -3.8, 1.3, -0.3]] as const) add(s, join(standing([x, 0, z], t, k, Math.round(260 + x * 7))));
      add(s, join([...pier(-3.3, -4.4, 6, 1.2, 270), ...pier(3.4, -4.6, 6, 1.2, 271)]));
      add(s, CATACOMB_LANDMARKS['cata.reliquaryTomb'](), [0, 0.6, -6.6], 0, 1.6);
      candles(s, [[-0.98, 1.35, 0.55, 0.055, 0.2]]);
      lamplight(s, [-1.0, 2.1, 1.1], FLAME, 1.6, 4); lamplight(s, [1.8, 3.6, -1.0], 0xb8fff0, 9, 7);
    },
  },
  {
    id: 'catacombs/inhabitants', size: WIDE, camera: { at: [-0.4, 1.75, 10.8], to: [0.1, 1.5, 0], fov: 33 },
    key: { from: [-6, 8, 6], color: 0xffe6c0, power: 3.2 }, fill: { sky: 0xb8c8d0, ground: 0x26303a, power: 1.05 },
    ...CATA, from: [-0.4, 0.2], haze: 0.75, shafts: 0.8, seed: 223, tint: 0.5, exposure: 1.3,
    build(s) {
      ground(s, 0x7c7468, 0.03);
      actor(s, 'enemy.carillon', [2.0, 0, -1.7], -0.36, 1.3);
      actor(s, 'enemy.lamplighter', [-2.5, 0, 0.3], 0.55, 1.3);
      actor(s, 'enemy.crawler', [0.35, 0, 1.9], -0.7, 1.3);
      actor(s, 'enemy.echo_thief', [3.05, 0, 2.1], -0.95, 1.2);
      candles(s, [[-3.7, 0, 1.6, 0.08, 0.36], [-3.4, 0, 1.9, 0.06, 0.22], [-1.5, 0, 2.7, 0.07, 0.3], [-4.6, 0, 0.6, 0.07, 0.3], [-0.9, 0, -1.6, 0.07, 0.34]]);
      lamplight(s, [-2.7, 1.9, 1.5], TEAL, 9, 6); lamplight(s, [-3.5, 1.2, 2.5], FLAME, 4, 5);
      add(s, CATACOMB_LANDMARKS['cata.ossuary'](), [-4.9, 0, -4.4], 0.3, 1.25); add(s, CATACOMB_LANDMARKS['cata.mourner'](), [0.7, 0, -5.2], 0, 1.3); add(s, CATACOMB_LANDMARKS['cata.chandlery'](), [6.0, 0, -4.2], -0.35, 1.25);
      add(s, join([femur(0.6, 0.05, 3), put(femur(0.45, 0.04, 4), [0.3, 0.02, 0.25], [0, 0.8, 0]), skull([-0.35, 0.13, 0.2], 0.15, [0, 0.5, 0.2], 5)]), [-0.7, 0.05, 3.3]);
    },
  },
  {
    // From where the bellringer stands: down along the rope, to the front row.
    id: 'catacombs/guardian', size: TALL, camera: { at: [1.0, 8.4, 4.6], to: [-0.1, 1.2, -0.6], fov: 45, roll: 0.05 },
    key: { from: [-4, 9, 3], color: 0xffe0b0, power: 2.8 }, fill: { sky: 0xa8bcc8, ground: 0x1c2832, power: 0.9 },
    ...CATA, wash: 0x4c6570, from: [-0.1, -0.2], haze: 0.55, shafts: 1.0, seed: 231, exposure: 1.35,
    build(s) {
      water(s, 0.3, BLACK_WATER, 60, [[-1.5, 2.0, 0.4], [1.8, 1.3, 0.5], [2.3, -1.4, 0.4]]);
      add(s, ripples([-0.15, 0.31, -0.5], [0.5, 0.95, 1.5, 2.2, 3.1], TEAL, 0.8));
      // Worn thin at two heights.
      add(s, join([paper(limb([[0.35, 9.5, 1.5], [0.2, 7, 0.95], [0.05, 5, 0.4], [-0.05, 3, 0], [-0.12, 1.6, -0.35], [-0.15, 0.25, -0.5]], [0.075, 0.075, 0.034, 0.075, 0.03, 0.08], { sides: 9, rings: 60, ridge: 0.22, ridges: 3, twist: 16 }), 5, 0.82), put(paper(blob([0.13, 0.16, 0.13], { detail: 2, lump: 0.12 }), 6, 0.8), [-0.14, 0.5, -0.47])]));
      // The front row are small.
      for (let i = 0; i < 6; i++) { const a = -0.95 + i * 0.38; add(s, join(standing([Math.sin(a) * 2.35 - 0.1, -0.25, -0.7 - Math.cos(a) * 1.9], -a * 0.8, 0.72, 280 + i))); }
      for (let i = 0; i < 8; i++) { const a = -1.15 + i * 0.33; add(s, join(standing([Math.sin(a) * 3.9 - 0.1, -0.1, -0.7 - Math.cos(a) * 3.3], -a * 0.8, 1.12, 290 + i))); }
      candles(s, [[-1.35, 0.3, 0.35, 0.07, 0.22], [1.1, 0.3, 0.45, 0.07, 0.22], [-2.3, 0.3, -0.6, 0.07, 0.24], [2.1, 0.3, -0.5, 0.07, 0.24]]);
      for (const x of [-1.8, 1.6]) lamplight(s, [x, 1.5, 0.3], FLAME, 5, 5);
      lamplight(s, [-0.1, 1.3, 0.4], 0x8fffe2, 4, 5); lamplight(s, [0.7, 5.4, 2.0], 0xffe0b0, 9, 5);
    },
  },
  {
    id: 'catacombs/boss', size: BOSS, camera: { at: [1.1, 1.15, 8.6], to: [-0.85, 2.7, 0], fov: 46, roll: -0.015 },
    key: { from: [-5, 8, 5], color: 0xe8f2ff, power: 2.8 }, fill: { sky: 0x7f9aa8, ground: 0x101a22, power: 0.65 },
    ...CATA, wash: 0x41606c, light: 0x9fffe0, from: [0.32, 0.15], haze: 1.0, shafts: 1.7, seed: 242, tint: 0.5, exposure: 1.25,
    build(s) {
      water(s, 0.02, BLACK_WATER, 60, [[-2.6, 2.6, 0.7], [2.8, 2.4, 0.6], [-4.5, 0.5, 0.8], [4.9, 0.2, 0.7]]);
      actor(s, 'enemy.morvane', [0.7, 0, 0], -0.18, 1.12);
      add(s, ripples([0.7, 0.03, 0.2], [2.2, 2.9, 3.8, 5.0], TEAL, 0.9));
      lamplight(s, [0.4, 2.3, 2.0], 0x9fffe0, 16, 7);
      for (const [x, z, t] of [[-5.0, -3.4, 0.5], [-3.2, -4.6, 0.3], [4.6, -4.2, -0.4], [6.3, -3.0, -0.5]] as const) add(s, join(standing([x, 0, z], t, 1.35, Math.round(300 + x))));
      add(s, CATACOMB_LANDMARKS['cata.bellFrame'](), [0.6, 0, -8.5], 0, 1.35);
      candles(s, [[-3.6, 0, 1.7, 0.09, 0.46], [-3.3, 0, 2.0, 0.06, 0.26], [4.0, 0, 1.5, 0.09, 0.5]]);
      lamplight(s, [-3.4, 1.3, 2.6], FLAME, 5, 5);
    },
  },
  {
    // The vigil: two of them, back to back almost, and the prints of two people who never crossed the room.
    id: 'catacombs/vigil', size: TALL, camera: { at: [-0.7, 2.1, 7.6], to: [0.05, 1.45, 0], fov: 40 },
    key: { from: [-4, 7, 4], color: 0xffdfb0, power: 2.0 }, fill: { sky: 0xb8a898, ground: 0x2c2420, power: 0.75 },
    ...CATA, wash: 0x86705a, light: 0xffc070, from: [-0.05, 0.3], haze: 0.7, shafts: 1.4, seed: 251, exposure: 1.3,
    build(s) {
      ground(s, 0x9a8a72, 0.03);
      actor(s, 'enemy.wax_ember', [-1.25, 0, 0.1], 0.5, 1.1); actor(s, 'enemy.wax_tallow', [1.3, 0, -0.3], -0.45, 1.08);
      lamplight(s, [-1.5, 3.2, 1.6], 0xffa860, 7, 7); lamplight(s, [1.5, 3.0, 1.4], 0xffe8b0, 6, 7);
      add(s, CATACOMB_LANDMARKS['cata.waxAltar'](), [0, 0, -4.2], 0, 1.5);
      add(s, join([-2.3, 2.35].flatMap((x, i) => Array.from({ length: 5 }, (_, k) => put(cloth(blob([0.1, 0.012, 0.2], { detail: 1, lump: 0 }), 0x54463a, k), [x * (0.42 + 0.1 * (k % 2)), 0.05, 1.2 + k * 0.62], [0, i ? 0.1 : -0.1, 0])))));
      candles(s, [[-2.4, 0, 1.4, 0.08, 0.3], [2.5, 0, 1.1, 0.08, 0.34]]);
    },
  },
  {
    // Silence: the bell set down at last, its clapper still, the front row asleep.
    id: 'catacombs/last_line', size: TALL, camera: { at: [1.4, 1.55, 6.9], to: [0, 1.45, -0.3], fov: 43 },
    key: { from: [4, 8, 4], color: 0xf4ecd8, power: 3.0 }, fill: { sky: 0xb4c4cc, ground: 0x2c3438, power: 1.0 },
    ...CATA, light: 0xfff0c4, from: [0.25, 0.62], haze: 0.9, shafts: 1.6, seed: 262, exposure: 1.3,
    build(s) {
      ground(s, 0x8c8474, 0.02);
      add(s, join(bell([0.1, 0.1, 0], 1.25, [0.1, 0.5, -0.16], 311, true)));
      add(s, join(chain([0.5, 2.3, -0.1], [0.9, 9, -0.6], 0.09)));
      for (const [x, z, t] of [[-2.0, 1.4, 1.3], [-1.55, 2.2, 1.0], [2.15, 1.5, -1.1]] as const) add(s, join([
        cloth(blob([0.62, 0.2, 0.3], { detail: 3, lump: 0.06, seed: 7 }), 0xa79c86, 7).translate(0, 0.18, 0), put(cloth(blob([0.17, 0.17, 0.17], { detail: 2, lump: 0.03 }), 0xa79c86, 8), [-0.62, 0.18, 0.05]),
      ]), [x, 0, z], t, 0.85);
      for (const [x, z] of [[-1.7, -2.6], [-0.4, -3.0], [1.0, -3.0], [2.3, -2.5]] as const) add(s, join(standing([x, 0, z], -x * 0.16, 1.25, Math.round(320 + x * 3))));
      add(s, ring(0, true), [-3.2, 0, -1.2], 0, 2.0); add(s, CATACOMB_LANDMARKS['cata.ossuary'](), [0, 0, -5.4], 0, 1.5);
      stars(s, [[0.4, 3.4, 0.6, 0.02], [-0.6, 3.0, 0.9, 0.018], [0.9, 2.7, 1.1, 0.02], [-1.2, 2.2, 0.8, 0.018], [0.2, 4.3, 0.2, 0.02]], 0xffe6b0, 1.2);
      lamplight(s, [0.8, 3.4, 1.6], 0xffe8c0, 12, 7);
    },
  },
  card('catacombs/crawler', 'enemy.crawler', [0.05, 0.5, 0], 4.9, CATA, 0x7c7468, { turn: 0.7 }),
  card('catacombs/lamplighter', 'enemy.lamplighter', [0, 1.05, 0], 5.6, CATA, 0x7c7468),
  card('catacombs/echo_thief', 'enemy.echo_thief', [0, 0.75, 0], 4.4, CATA, 0x7c7468),
  card('catacombs/carillon', 'enemy.carillon', [0, 1.15, 0], 6.2, CATA, 0x7c7468),
];
