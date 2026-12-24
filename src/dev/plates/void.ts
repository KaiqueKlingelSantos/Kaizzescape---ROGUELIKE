import * as THREE from 'three';
import { box, brass, cloth, lit, paper, walnut } from '../../render/kits/ruinsKit';
import { ash, VIOLET } from '../../render/kits/voidKit';
import { VOID_LANDMARKS } from '../../render/kits/voidLandmarks';
import { blob, block, join, limb, paint, put, turned, type Vec3 } from '../../render/sculpt';
import { actor, add, bed, BOSS, card, chair, coat, ground, lamplight, person, PIECES, scrawl, seated, sheet, spool, stars, TALL, torus, WIDE, type Geo, type PlateScene, type PlateStage } from './stage';

/** The Void Dimension (LORE_BIBLE §5.5): what fell into the crease, by its own lamplight, with nothing under it. */
const VOID = { ink: 0x100a1e, paper: 0xe6dccf, wash: 0x67588c, light: 0xd2b4ff } as const;
const LAMP = 0xffcf90;
const THREADS = [0x5c9a5a, 0xe0b070, 0xc23a4a, 0x5a78d0, 0x9a6ad8] as const;

/** Deep space with no floor: specks of ash, near and far. */
const nothing = (s: PlateStage, n: number, seed: number): void => {
  const at = (i: number, k: number): number => ((i * k + seed * 0.37) % 1) * 2 - 1;
  stars(s, Array.from({ length: n }, (_, i) => [at(i, 0.6180339) * 8, at(i, 0.3819) * 6 + 1.5, -3 - ((i * 0.754877) % 1) * 9, 0.018 + (i % 4) * 0.009] as const), VIOLET, 1.2);
  add(s, join(Array.from({ length: 14 }, (_, i) => put(ash(block(0.2 + (i % 4) * 0.12, 0.12 + (i % 3) * 0.1, 0.2, { chamfer: 0.05, wear: 0.1, seed: seed + i }), seed + i), [at(i, 0.71) * 6, at(i, 0.29) * 4.5 + 1.2, -2.5 - (i % 5) * 1.3], [i, i * 2, i * 3]))));
};
/** Floorboards that stop as if bitten. */
const boards = (w: number, d: number, seed: number): Geo[] => Array.from({ length: Math.round(w / 0.26) }, (_, i) => { const cut = 0.25 * Math.abs(Math.sin(i * 2.3 + seed)) + 0.18 * ((i * 7) % 3), far = 0.2 * Math.abs(Math.cos(i * 1.7)); return walnut(block(0.245, 0.1, d - cut - far, { chamfer: 0.012, wear: 0.02, seed: seed + i }), seed + i, 0.95 + (i % 3) * 0.12).translate(-w / 2 + (i + 0.5) * 0.26, -0.1, (far - cut) / 2); });
const tableLamp = (at: Vec3): Geo[] => [brass(turned([[0, 0], [0.09, 0], [0.03, 0.05], [0.025, 0.24], [0, 0.24]], 12), 2), cloth(turned([[0.17, 0.22], [0.09, 0.42]], 14), 0xe8d6a8, 3), lit(blob([0.06, 0.09, 0.06], { detail: 1, lump: 0 }), 0xffdc9c, 1.6).translate(0, 0.28, 0)].map((g) => g.translate(...at));

export const VOID_PLATES: readonly PlateScene[] = [
  {
    // The lamp is on, and the pillow still holds the shape of a head.
    id: 'void/discovery', size: WIDE, camera: { at: [-2.0, 2.4, 7.4], to: [0.05, 0.85, 0], fov: 36, roll: 0.045 },
    key: { from: [-5, 8, 5], color: 0xe6dcff, power: 2.6 }, fill: { sky: 0xa89cc8, ground: 0x2a1e48, power: 1.1 },
    ...VOID, from: [0.45, 0.35], haze: 0.35, shafts: 0.9, seed: 503, exposure: 1.4, tint: 0.55,
    build(s) {
      nothing(s, 60, 3);
      const room: Geo[] = [
        ...boards(4.6, 3.6, 5), ...bed(7, 0x6c5a9a, true).map((g) => put(g, [-0.9, 0, -0.35], [0, 0.0, 0])),
        put(cloth(blob([1.05, 0.02, 0.62], { detail: 3, lump: 0.03 }), 0x8a4a5e, 4), [0.75, 0.01, 0.65]),
        ...table1([0.05, 0, -1.2]), ...tableLamp([0.05, 0.55, -1.2]), ...[-0.12, 0.1].map((x) => put(cloth(blob([0.06, 0.045, 0.13], { detail: 1, lump: 0 }), 0x6c5a4a), [0.1 + x, 0.05, 0.45], [0, 0.2, 0])),
        // One wall, its paper torn, and a coat on its hook.
        ...Array.from({ length: 12 }, (_, i) => { const h = 2.5 - 0.7 * Math.abs(Math.sin(i * 1.3)) - (i > 8 ? (i - 8) * 0.45 : 0); return paint(block(0.36, h, 0.12, { chamfer: 0.01, wear: 0.03, seed: 20 + i }), i % 2 ? 0x9a8cae : 0x85789c).translate(-2.1 + i * 0.36, 0, -1.72); }),
        walnut(box(1.2, 0.09, 0.05), 3).translate(1.15, 1.72, -1.62), ...coat(0x5a6470, 0.95, 8).map((g) => g.translate(1.2, 1.68, -1.45)),
      ];
      add(s, put(join(room), [0, 0, 0], [0.05, 0, -0.07]));
      lamplight(s, [0.25, 1.35, -0.6], LAMP, 9, 6);
      add(s, VOID_LANDMARKS['void.tornDoor'](), [6.0, 0.9, -4.5], -0.6, 0.8); add(s, put(VOID_LANDMARKS['void.invertedStair'](), [0, 0, 0], [0.3, 0, 0.6]), [-5.2, 2.4, -5.5], 0.4, 0.8);
      add(s, put(join(chair(5)), [0, 0, 0], [0.4, 0.5, 0.9]), [3.0, 0.3, 0.6]);
    },
  },
  {
    // Every fold has a place inside it that belongs to neither side.
    id: 'void/past', size: TALL, camera: { at: [0.7, 4.4, 8.6], to: [0.05, 1.0, -1.5], fov: 44 },
    key: { from: [-6, 5, 3], color: 0xfff0dc, power: 3.4 }, fill: { sky: 0xc4bcd4, ground: 0x3a2f54, power: 1.0 },
    ...VOID, wash: 0x7d7296, light: 0xe8d4ff, from: [0, 0.55], haze: 0.8, shafts: 1.3, seed: 509, exposure: 1.3, tint: 0.55,
    build(s) {
      // The world as one cloth, and a crease running across it to the horizon. Its lips do not meet.
      const slit = (v: number): number => 0.2 + 0.34 * (1 - v) * (0.7 + 0.5 * Math.sin(v * 9)), bend = (v: number): number => 0.5 * Math.sin(v * 6 + 0.4) * v;
      const lay = (q: number, u: number, v: number): Vec3 => { const w = Math.pow(u, 1.8); return [bend(v) + q * (slit(v) + w * 9), 1.15 * Math.exp(-u * 6) + 0.28 * Math.sin(w * 12 + v * 5) * Math.min(1, u * 2) + 0.16 * Math.sin(v * 17 + q + u * 5) * Math.min(1, u * 3), 5.6 - v * 17]; };
      for (const q of [-1, 1]) {
        add(s, cloth(q > 0 ? sheet(60, 70, (u, v) => lay(q, u, v)) : sheet(60, 70, (u, v) => lay(q, 1 - u, v)), q < 0 ? 0xc8bca8 : 0xbcb2ac, 7 + q));
        // Fields, a road of stitches and small houses, each still on its own side.
        for (const [u, v, k] of [[0.52, 0.24, 0.8], [0.62, 0.3, 0.95], [0.5, 0.38, 0.75], [0.68, 0.2, 0.9], [0.56, 0.5, 0.8], [0.66, 0.46, 0.85]] as const) add(s, join(PIECES.house(q < 0 ? 0x8a5548 : 0x55608a)), lay(q, u + q * 0.02, v), q * -0.5 + u, k * 1.35);
        add(s, join(Array.from({ length: 30 }, (_, i) => { const p = lay(q, 0.4 + 0.03 * Math.sin(i * 0.5), 0.06 + i * 0.027); return put(paint(box(0.06, 0.03, 0.24), 0x7a3040), [p[0], p[1] + 0.02, p[2]]); })));
      }
      add(s, paint(sheet(2, 2, (u, v) => [(u - 0.5) * 5, -1.4, 6 - v * 18]), 0x07040f));
      stars(s, Array.from({ length: 60 }, (_, i) => { const v = ((i * 0.618) % 1) * 0.9; return [bend(v) + Math.sin(i * 2.4) * slit(v) * 0.75, -0.3 + ((i * 0.37) % 1) * 1.1, 5.6 - v * 17, 0.022 + (i % 3) * 0.012] as const; }), VIOLET, 1.6);
      for (const z of [3.4, 0.4, -3]) lamplight(s, [0, 0.9, z], VIOLET, 5, 4);
    },
  },
  {
    id: 'void/corruption', size: TALL, camera: { at: [0.6, 0.7, 7.6], to: [0, 1.9, 0], fov: 48, roll: -0.07 },
    key: { from: [5, 9, 5], color: 0xf0e4ff, power: 3.1 }, fill: { sky: 0xa89cd0, ground: 0x241a40, power: 0.95 },
    ...VOID, from: [-0.15, 0.95], haze: 0.45, shafts: 1.4, seed: 513, exposure: 1.35,
    build(s) {
      nothing(s, 50, 8);
      // The rip they came through, far above.
      add(s, lit(turned([[0, -2.0], [0.2, -0.8], [0.34, 0.1], [0.16, 1.2], [0, 2.1]], 5), 0xf4ecff, 1.5), [-0.5, 7.2, -5], 0.2, 0.9);
      add(s, put(VOID_LANDMARKS['void.invertedStair'](), [0, 0, 0], [0.15, 0, 0.5]), [-1.7, 2.7, -2.6], 0.5, 0.75);
      add(s, put(VOID_LANDMARKS['void.tornDoor'](), [0, 0, 0], [-0.2, 0, -0.35]), [2.1, 3.0, -2.8], -0.5, 0.72);
      add(s, put(join(chair(3, 1.5)), [0, 0, 0], [0.25, 0, 0.3]), [-0.95, 0.35, 1.4], 1.35, 1.35);
      add(s, put(join(chair(4, 1.5)), [0, 0, 0], [0.2, 0, -0.22]), [0.95, 0.15, 1.3], -1.4, 1.35);
      for (const [x, y, z, k] of [[-0.15, 1.9, 0.8, 0.9], [0.35, 1.2, 1.8, 0.7]] as const) add(s, put(join(PIECES.cup(0xd8cfc0)), [0, 0, 0], [0.8, 0, x * 3]), [x, y, z], 0, k * 1.4);
      add(s, put(paper(turned([[0, 0], [0.16, 0.01], [0.22, 0.04], [0.2, 0.045], [0, 0.025]], 20), 4, 1.2), [0, 0, 0], [0.9, 0, 0.5]), [-0.5, -0.1, 2.0], 0, 1.3);
      add(s, put(join(tableLamp([0, 0, 0])), [0, 0, 0], [0.4, 0, -0.7]), [1.5, 1.95, 0.3], 0, 1.3); lamplight(s, [1.3, 1.9, 1.2], LAMP, 6, 5);
    },
  },
  {
    id: 'void/inhabitants', size: WIDE, camera: { at: [0, 1.75, 11.4], to: [0, 1.75, 0], fov: 33 },
    key: { from: [-6, 8, 6], color: 0xf0e8ff, power: 3.4 }, fill: { sky: 0xb4a8d8, ground: 0x30245a, power: 1.3 },
    ...VOID, from: [-0.1, 0.3], haze: 0.55, shafts: 0.9, seed: 521, tint: 0.55, exposure: 1.35,
    build(s) {
      nothing(s, 40, 12);
      add(s, join([-2, -1, 0, 1, 2].map((i) => ash(block(2.2 - (Math.abs(i) % 2) * 0.3, 0.5, 2.6 + (i % 2) * 0.4, { chamfer: 0.12, wear: 0.12, seed: 30 + i }), 30 + i).translate(i * 2.35, -0.5 - Math.abs(i) * 0.06, 0.3 * i))));
      actor(s, 'enemy.unthreaded_weaver', [-2.5, 0, 0.2], 0.4, 1.3);
      actor(s, 'enemy.broken_hourglass', [2.7, 0, -0.4], -0.35, 1.3);
      actor(s, 'enemy.light_devourer', [0.15, 0.1, -0.9], 0, 1.3);
      actor(s, 'enemy.inverse_shard', [0.7, 0.1, 2.0], -0.4, 1.15);
      add(s, VOID_LANDMARKS['void.splitArch'](), [0.2, -0.4, -6], 0, 1.4); add(s, VOID_LANDMARKS['void.brokenHour'](), [-6.0, 0, -4.5], 0.4, 1.2); add(s, VOID_LANDMARKS['void.mirror'](), [6.0, 0.4, -4.5], -0.4, 1.2);
    },
  },
  {
    // In the Loomkeepers' halls there was somebody who mended the coats.
    id: 'void/guardian', size: TALL, camera: { at: [-0.9, 1.75, 5.7], to: [0.05, 1.35, 0], fov: 42 },
    key: { from: [-4, 7, 4], color: 0xffeacc, power: 2.9 }, fill: { sky: 0xc0b0c8, ground: 0x30263e, power: 1.0 },
    ...VOID, wash: 0x7c6a84, light: 0xffdca4, from: [0.4, 0.2], haze: 0.35, shafts: 0.7, seed: 527, exposure: 1.4, tint: 0.55,
    build(s) {
      ground(s, 0x8a7c8c, 0.01);
      add(s, join([walnut(block(6.4, 4.4, 0.2, { chamfer: 0.02, wear: 0.01, seed: 3 }), 3, 1.25).translate(0, 0, -1.7), walnut(box(5.6, 0.12, 0.1), 4, 0.8).translate(0, 2.35, -1.55)]));
      // Numbered hooks: a coat, its two sleeves, a collar, a back. In order.
      const bits: Geo[][] = [coat(0x5a6c94, 0.95, 5), [cloth(limb([[0, 0, 0], [0.04, -0.4, 0.02], [0, -0.85, 0.05]], [0.12, 0.1, 0.09], { sides: 8, rings: 8, flat: 0.7 }), 0x8a4a5a, 6)], [cloth(limb([[0, 0, 0], [-0.04, -0.4, 0.02], [0, -0.85, 0.05]], [0.12, 0.1, 0.09], { sides: 8, rings: 8, flat: 0.7 }), 0x8a4a5a, 7)], [cloth(sheet(8, 10, (u, v) => [(u - 0.5) * (0.44 + v * 0.2), -v * 0.95, 0.05 * Math.sin(u * 9 + v * 3)]), 0x8a4a5a, 8)], coat(0x6a7a5c, 0.9, 9)];
      bits.forEach((b, i) => { const x = -1.9 + i * 0.86; add(s, join([...b, brass(torus(0.05, 0.014, 5, 12).translate(0, 0.05, 0), i), put(paper(box(0.19, 0.24, 0.01), i, 1.25), [0, 0.13, -0.02]), ...scrawl(0.09, 0.09, 40 + i * 3, 0x140e20, { weight: 0.012 }).map((g) => g.translate(-0.045, 0.2, 0))]), [x, 2.24, -1.36]); });
      add(s, walnut(block(0.62, 0.38, 0.5, { chamfer: 0.03, wear: 0.02, seed: 8 }), 8), [0.15, 0, -0.35], -0.25);
      add(s, join(seated([0.15, 0, -0.05], -0.28, 1.12, 730, 0x6b5a86, { hair: 0xb8b0b8 })));
      // The seam in hand, and the thread going up from it.
      add(s, cloth(blob([0.36, 0.11, 0.3], { detail: 3, lump: 0.18, seed: 5 }), 0x8a4a5a, 5), [0.0, 0.62, 0.55]);
      add(s, join([paint(limb([[-0.02, 0.76, 0.6], [-0.2, 1.05, 0.72], [-0.42, 1.25, 0.6]], [0.006, 0.006, 0.006], { sides: 4, rings: 12 }), 0xf0e4d0), brass(limb([[-0.42, 1.25, 0.6], [-0.47, 1.4, 0.58]], [0.009, 0.002], { sides: 5, rings: 1 }), 2, 1.6)]));
      add(s, join([...PIECES.stool(), ...tableLamp([0, 0.52, 0])]), [1.25, 0, 0.15], 0, 1.1); lamplight(s, [1.15, 1.45, 0.75], LAMP, 9, 5);
      for (const [i, x, z] of [[0, -1.25, 0.7], [1, -1.5, 0.4], [2, -0.95, 0.95]] as const) add(s, join(spool(0.1, 0.22, THREADS[i + 1], i)), [x, 0, z]);
    },
  },
  {
    id: 'void/boss', size: BOSS, camera: { at: [1.0, 1.0, 9.2], to: [-1.15, 2.5, 0], fov: 44, roll: -0.02 },
    key: { from: [5, 8, 5], color: 0xf0e6ff, power: 3.2 }, fill: { sky: 0x9c8cc8, ground: 0x1a1034, power: 0.85 },
    ...VOID, wash: 0x55458a, from: [0.32, 0.26], haze: 0.8, shafts: 1.7, seed: 541, tint: 0.55, exposure: 1.3,
    build(s) {
      nothing(s, 60, 21);
      add(s, join([-3, -2, -1, 0, 1, 2, 3].map((i) => ash(block(2.1, 0.5, 3.0 + (i % 2) * 0.6, { chamfer: 0.14, wear: 0.14, seed: 50 + i }), 50 + i).translate(i * 2.2, -0.5 - Math.abs(i) * 0.12, -0.2 * Math.abs(i)))));
      actor(s, 'enemy.unraveler', [-0.75, 0, 0], 0.18, 1.12);
      lamplight(s, [0.5, 2.8, 2.6], 0xc8a8ff, 10, 7);
      add(s, VOID_LANDMARKS['void.worldTapestry'](), [-0.6, 0.6, -7.5], 0, 1.35);
      // The next hook.
      add(s, join([brass(limb([[0, 6, 0], [0, 0.3, 0], [0.02, 0.05, 0], [0.12, -0.02, 0], [0.18, 0.1, 0]], [0.012, 0.014, 0.018, 0.018, 0.006], { sides: 5, rings: 16 }), 3), put(paper(box(0.24, 0.3, 0.012), 4, 1.2), [0.0, 0.42, 0.02], [0, 0, 0.1])]), [3.7, 2.1, 0.8], -0.2, 1.5);
    },
  },
  {
    // The kitchen chairs, one hand closer.
    id: 'void/two_chairs', size: TALL, camera: { at: [-0.3, 1.75, 4.9], to: [0.02, 0.85, 0], fov: 40 },
    key: { from: [-3, 8, 4], color: 0xf4e8ff, power: 3.1 }, fill: { sky: 0xb8a8d8, ground: 0x2c2048, power: 1.05 },
    ...VOID, light: 0xffe0b0, from: [0.02, 0.62], haze: 0.4, shafts: 1.3, seed: 547, exposure: 1.4, tint: 0.5,
    build(s) {
      nothing(s, 40, 31);
      add(s, join(boards(3.7, 2.6, 9)), [0, 0, 0], 0.03);
      const marks: Geo[] = [];
      for (let i = 0; i < 24; i++) { const x = -0.16 + (i % 8) * 0.045, z = 0.12 - Math.floor(i / 8) * 0.1; marks.push(paint(i < 16 ? box(0.007, 0.004, 0.06) : box(0.012, 0.004, 0.012), 0xf0dcb8).translate(x, 0.492, z)); }
      add(s, join([...chair(11, 1.45), ...marks]), [-0.72, 0, 0.1], 1.12, 1.3);
      add(s, join([...chair(12, 1.45), put(paper(sheet(6, 6, (u, v) => [(u - 0.5) * 0.24, 0.502 + 0.02 * Math.abs(Math.sin(u * 6)), (v - 0.5) * 0.24]), 3, 1.35), [0, 0, 0.02], [0, 0.4, 0]), ...scrawl(0.13, 0.03, 7, 0x140e20, { weight: 0.005 }).map((g) => put(g, [-0.07, 0.535, 0.04], [-Math.PI / 2, 0, 0.4]))]), [0.74, 0, 0.05], -1.18, 1.3);
      for (const q of [-1, 1]) add(s, join(Array.from({ length: 6 }, (_, i) => paint(block(0.4, 3.3 - 0.8 * Math.abs(Math.sin(i * 1.7 + q)) - i * 0.34, 0.12, { chamfer: 0.01, wear: 0.04, seed: 60 + i }), i % 2 ? 0x8c7e9e : 0x9c8eae).translate(-i * 0.4 * q, 0, 0))), [q * 2.5, -0.1, -1.6], q * -0.35);
      add(s, join([paint(limb([[0, 3, 0], [0, 0.3, 0]], [0.008, 0.008], { sides: 4, rings: 1 }), 0x1a1428), cloth(turned([[0.26, 0], [0.12, 0.24], [0.04, 0.3]], 16), 0xd8b878, 4), lit(blob([0.08, 0.09, 0.08], { detail: 1, lump: 0 }), 0xffe0a8, 1.6).translate(0, 0.03, 0)]), [0.02, 2.25, 0.1]);
      lamplight(s, [0.02, 2.0, 0.5], LAMP, 10, 6);
    },
  },
  {
    // It is not a cuff. It is a chart.
    id: 'void/cuff', size: TALL, camera: { at: [0.05, 3.2, 1.0], to: [0, 0, 0.0], fov: 38, roll: -0.06 },
    key: { from: [-4, 5, 2], color: 0xfff0dc, power: 3.3 }, fill: { sky: 0xb8acc8, ground: 0x2a2038, power: 0.85 },
    ...VOID, wash: 0x75688e, from: [-0.6, 0.8], haze: 0.05, shafts: 0.1, seed: 557, exposure: 1.25, tint: 0.85,
    build(s) {
      add(s, walnut(block(6, 0.4, 5, { chamfer: 0.02, wear: 0.01, seed: 4 }), 4, 0.75), [0, -0.44, 0]);
      const y = (u: number, v: number): number => 0.03 + 0.028 * Math.sin(u * 5 + v * 3) * Math.sin(v * 4);
      const at = (u: number, v: number): Vec3 => [(u - 0.5) * 2.05 + 0.05 * Math.sin(v * 7), y(u, v), (v - 0.5) * 2.0 + 0.04 * Math.sin(u * 8)];
      add(s, cloth(sheet(48, 48, at, true), 0xd8cdb8, 5));
      const thread = (pts: ReadonlyArray<readonly [number, number]>, color: number): Geo[] => {
        const c = new THREE.CatmullRomCurve3(pts.map(([u, v]) => new THREE.Vector3(...at(u, v)))), n = 26;
        return Array.from({ length: n }, (_, i) => { const a = c.getPoint(i / n), b = c.getPoint((i + 0.62) / n); a.y += 0.012; b.y += 0.012; const m = a.clone().lerp(b, 0.5); m.y += 0.016; return lit(limb([[a.x, a.y, a.z], [m.x, m.y, m.z], [b.x, b.y, b.z]], [0.01, 0.02, 0.01], { sides: 5, rings: 3 }), color, 0.95); });
      };
      const knot: readonly [number, number] = [0.52, 0.46];
      ([[[0.05, 0.12], [0.22, 0.3], [0.36, 0.33]], [[0.5, 0.03], [0.44, 0.18], [0.55, 0.32]], [[0.96, 0.2], [0.78, 0.26], [0.66, 0.42]], [[0.9, 0.86], [0.76, 0.72], [0.68, 0.55]], [[0.1, 0.85], [0.25, 0.66], [0.4, 0.58]]] as const).forEach((p, i) => add(s, join(thread([...p, knot], [0x3f8f45, 0xd89030, 0xd02840, 0x3a62d8, 0x8a4ae0][i]))));
      add(s, join(Array.from({ length: 5 }, (_, i) => lit(torus(0.045 + (i % 2) * 0.015, 0.018, 5, 14), [0x3f8f45, 0xd89030, 0xd02840, 0x3a62d8, 0x8a4ae0][i], 0.95).rotateX(1 + i).rotateY(i * 1.3))), at(...knot).map((v, i) => i === 1 ? v + 0.05 : v) as unknown as Vec3);
      const chalk = (w: number, h: number, seed: number, u: number, v: number): void => { add(s, join(scrawl(w, h, seed, 0xffffff, { weight: h * 0.1 })), [0, 0, 0]); s.scene.children[s.scene.children.length - 1].rotation.x = -Math.PI / 2; s.scene.children[s.scene.children.length - 1].position.set(...at(u, v)); s.scene.children[s.scene.children.length - 1].position.y += 0.06; };
      add(s, cloth(blob([0.36, 0.02, 0.17], { detail: 2, lump: 0 }), 0x4a3c6c, 3), [-0.05, 0.04, 0.72]); chalk(0.42, 0.075, 6, 0.38, 0.85); chalk(0.14, 0.045, 12, 0.44, 0.91);
      add(s, join([brass(limb([[0, 0.02, 0], [0.42, 0.03, 0.1]], [0.012, 0.003], { sides: 6, rings: 1 }), 2, 1.5)]), [-0.95, 0.06, 1.1]);
      THREADS.forEach((c, i) => add(s, join(spool(0.12, 0.26, c, i)), [-1.25 + (i % 3) * 0.02, 0, -0.95 + i * 0.36]));
      add(s, join([put(brass(torus(0.13, 0.02, 6, 18).rotateX(Math.PI / 2)), [0, 0.02, 0]), put(brass(torus(0.13, 0.02, 6, 18).rotateX(Math.PI / 2)), [0.3, 0.02, 0]), brass(limb([[0.08, 0.03, -0.1], [0.4, 0.05, -0.85]], [0.03, 0.005], { sides: 5, rings: 2, flat: 0.4 }), 3), brass(limb([[0.22, 0.05, -0.1], [-0.1, 0.05, -0.85]], [0.03, 0.005], { sides: 5, rings: 2, flat: 0.4 }), 4)]), [1.08, 0, 0.9], 0.3);
    },
  },
  {
    // Behind it, for as long as the fight lasted, there was daylight.
    id: 'void/echo', size: WIDE, camera: { at: [-1.4, 1.15, 9.0], to: [0.1, 1.9, 0], fov: 38 },
    key: { from: [2, 6, -7], color: 0xfff2d0, power: 4.2 }, fill: { sky: 0xb0a0d0, ground: 0x241a40, power: 1.2 },
    ...VOID, light: 0xfff0c8, from: [0.05, 0.15], haze: 0.6, shafts: 2.2, seed: 563, exposure: 1.35, tint: 0.45,
    build(s) {
      nothing(s, 40, 41);
      add(s, join([-3, -2, -1, 0, 1, 2, 3].map((i) => ash(block(2.1, 0.5, 3.4 + (i % 2) * 0.6, { chamfer: 0.14, wear: 0.14, seed: 70 + i }), 70 + i).translate(i * 2.2, -0.5 - Math.abs(i) * 0.1, -0.2 * Math.abs(i)))));
      // The opening: a field, a tree, a sky, all of it light.
      add(s, join([lit(sheet(12, 24, (u, v) => { const w = 1.5 * Math.pow(Math.sin(Math.min(1, v * 1.02) * Math.PI), 0.7) + 0.05 * Math.sin(v * 31); return [(u - 0.5) * 2 * w + 0.18 * Math.sin(v * 5), v * 5.4 - 0.3, 0]; }), 0xfff0cc, 1.5)]), [0.35, 0, -3.4]);
      add(s, join([paint(limb([[0.9, 0.9, 0], [0.92, 1.6, 0], [0.84, 2.1, 0]], [0.07, 0.05, 0.03], { sides: 6, rings: 5 }), 0xcfb27a), put(paint(blob([0.5, 0.42, 0.05], { detail: 2, lump: 0.12 }), 0xd8c088), [0.86, 2.35, 0]), paint(sheet(16, 2, (u, v) => [(u - 0.5) * 2.2, v * (0.75 + 0.12 * Math.sin(u * 7)), 0.02]), 0xdcc890)]), [0.35, 0.1, -3.3]);
      actor(s, 'enemy.echo', [0.2, 0, -0.3], -0.12, 1.35);
      for (let i = 0; i < 9; i++) add(s, lit(limb([[0, 0, 0], [0.5, 0.25 * Math.sin(i), 0.2], [1.1, 0.3 * Math.cos(i * 2), 0.3]], [0.01, 0.014, 0.004], { sides: 4, rings: 12 }), VIOLET, 1.1), [(i % 2 ? 0.6 : -0.6), 1.0 + (i % 5) * 0.32, 0.1], i % 2 ? 0.2 * i : Math.PI - 0.2 * i);
      add(s, join(person([-3.3, 0, 1.3], 1.9, 1.05, 760, 0x3c3458, { hand: [-0.3, 1.1, 0.28] })));
    },
  },
  card('void/inverse_shard', 'enemy.inverse_shard', [0, 0.9, 0], 5.2, VOID, 0x6a6080),
  card('void/light_devourer', 'enemy.light_devourer', [0, 1.1, 0], 6.2, VOID, 0x6a6080),
  card('void/unthreaded_weaver', 'enemy.unthreaded_weaver', [0, 1.2, 0], 6.4, VOID, 0x6a6080),
  card('void/broken_hourglass', 'enemy.broken_hourglass', [0, 1.3, 0], 6.8, VOID, 0x6a6080),
];
function table1(at: Vec3): Geo[] { return PIECES.stool().map((g) => put(g, at, [0, 0.3, 0], [1.15, 1.06, 1.15])); }
