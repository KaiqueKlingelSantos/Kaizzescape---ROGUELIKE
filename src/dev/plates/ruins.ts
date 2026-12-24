import * as THREE from 'three';
import { bay, BINDINGS, books, box, brass, COOL, lit, marble, openBook, page, paper, tome, walnut } from '../../render/kits/ruinsKit';
import { RUINS_LANDMARKS } from '../../render/kits/ruinsLandmarks';
import { block, join, limb, paint, put, turned, type Vec3 } from '../../render/sculpt';
import { actor, add, bare, BOSS, card, cushion, doorLeaf, ground, lamplight, paperHand, person, scrawl, stars, surround, table, TALL, torus, WIDE, type Geo, type PlateScene } from './stage';

/** The Arcane Ruins (LORE_BIBLE §5.4): blue marble, walnut and brass, held up by sentences. */
const RUINS = { ink: 0x0d1226, paper: 0xe9dfc6, wash: 0x616d9a, light: 0xc4d0ff } as const;
const HONEY = 0xffcf8a;

const cage = (seed: number, open: boolean): Geo[] => [
  ...Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return open && Math.abs(a - Math.PI / 2 + 0.25) < 0.36 ? [] : [brass(limb([[Math.cos(a) * 0.72, 0.06, Math.sin(a) * 0.72], [Math.cos(a) * 0.78, 0.9, Math.sin(a) * 0.78], [Math.cos(a) * 0.55, 1.6, Math.sin(a) * 0.55], [0, 1.95, 0]], [0.022, 0.02, 0.02, 0.018], { sides: 5, rings: 10 }), seed + i, 1.7)]; }).flat(),
  brass(torus(0.73, 0.04, 6, 32).rotateX(Math.PI / 2).translate(0, 0.05, 0), seed), brass(torus(0.79, 0.026, 5, 32).rotateX(Math.PI / 2).translate(0, 0.95, 0), seed), walnut(turned([[0, 0], [0.7, 0], [0.7, 0.06], [0, 0.06]], 20), seed),
  brass(torus(0.1, 0.025, 5, 14).translate(0, 2.05, 0), seed), brass(limb([[0, 2.14, 0], [0, 12, 0]], [0.02, 0.02], { sides: 5, rings: 1 }), seed, 0.7),
  ...cushion([0, 0.07, 0], 0.42, BINDINGS[seed % BINDINGS.length], seed),
  put(brass(box(0.42, 0.16, 0.02), seed, 1.2), [0, -0.12, 0.76]), ...scrawl(0.26, 0.045, seed, 0x14101c, { weight: 0.006 }).map((g) => put(g, [-0.13, -0.065, 0.775])),
];
/** A paper hand, open palm up or, with `pen`, writing. Fingers toward the reader. */
const hand = (at: Vec3, rot: Vec3, k: number, seed: number, pen = false, curl = 0): Geo[] => [
  ...paperHand(seed, pen ? 1.6 : curl).map((g) => pen ? put(g, [0, 0, 0], [0, 0, Math.PI]) : g),
  ...(pen ? [paper(limb([[0.03, -0.26, 0.24], [-0.02, 0.0, 0.2], [-0.1, 0.42, 0.02]], [0.006, 0.02, 0.05], { sides: 5, rings: 10, flat: 0.3 }), seed + 3, 1.15), paint(limb([[0.03, -0.26, 0.24], [0.036, -0.31, 0.25]], [0.01, 0.002], { sides: 5, rings: 1 }), 0x10101c)] : []),
].map((g) => put(g, at, rot, k));
const shelf = (seed: number, w = 2.4, h = 5.2, rows = 9): Geo[] => bay(w, h, rows, seed, { wood: true, gaps: 0.12 });
const foot = (x: number, z: number, turn: number, left: number): Geo => put(paint(join([put(bare(new THREE.CircleGeometry(0.05)), [0, 0, 0.09], [Math.PI / 2, 0, 0], [0.95, 1.25, 1]), put(bare(new THREE.CircleGeometry(0.038)), [0.006 * left, 0, -0.07], [Math.PI / 2, 0, 0]), put(bare(new THREE.CircleGeometry(0.03)), [0.015 * left, 0, 0.01], [Math.PI / 2, 0, 0], [0.95, 2.4, 1]),
  ...[-0.056, -0.028, 0, 0.028, 0.056].map((o, i) => put(bare(new THREE.CircleGeometry(0.01 + (left > 0 ? 4 - i : i) * 0.0022)), [o, 0, 0.176 + (left > 0 ? 4 - i : i) * 0.007], [Math.PI / 2, 0, 0]))]), 0x20243c), [x, 0, z], [0, turn, 0], 2.9);

export const RUINS_PLATES: readonly PlateScene[] = [
  {
    // The third stair is written.
    id: 'ruins/discovery', size: TALL, camera: { at: [-0.5, 1.25, 7.6], to: [0.1, 2.7, 0], fov: 46 },
    key: { from: [-5, 9, 6], color: 0xeaf0ff, power: 3.0 }, fill: { sky: 0xb4bcdc, ground: 0x20243c, power: 1.0 },
    ...RUINS, from: [0.15, 0.55], haze: 0.7, shafts: 1.2, seed: 403, exposure: 1.3,
    build(s) {
      ground(s, 0x787c90, 0.02, 14);
      for (let i = 0; i < 9; i++) {
        const y = i * 0.46, z = 3.0 - i * 0.92, x = Math.sin(i * 0.5) * 0.45;
        if (i === 2) { add(s, join([...scrawl(2.0, 0.24, 5, COOL, { weight: 0.026, glow: 1.25 }).map((g) => put(g, [-1.0, 0, 0.36], [-Math.PI / 2 + 0.25, 0, 0])), ...scrawl(1.9, 0.24, 11, COOL, { weight: 0.026, glow: 1.2 }).map((g) => put(g, [-0.95, 0.03, 0.02], [-Math.PI / 2 + 0.25, 0, 0])), ...scrawl(1.95, 0.22, 17, COOL, { weight: 0.024, glow: 1.1 }).map((g) => put(g, [-0.98, 0.06, -0.3], [-Math.PI / 2 + 0.25, 0, 0]))]), [x, y + 0.2, z]); lamplight(s, [x, y + 0.7, z + 0.4], COOL, 7, 5); continue; }
        add(s, marble(block(2.3, 0.24, 0.9, { chamfer: 0.05, wear: 0.06, seed: 600 + i }), 600 + i, { dust: 0.3 }), [x, y, z], (i % 3 - 1) * 0.05);
      }
      // A column in four pieces, in order.
      for (const [i, y, tx, tz, dx] of [[0, 0, 0, 0, 0], [1, 1.35, 0.06, -0.05, 0.06], [2, 2.85, -0.07, 0.08, -0.1], [3, 4.4, 0.1, 0.1, 0.12]] as const) add(s, put(marble(turned([[0.42, 0], [0.4, 0.06], [0.38, 1.0], [0.4, 1.06], [0, 1.06]], 14, { wobble: 0.04, seed: i }), 610 + i), [0, 0, 0], [tx, i, tz]), [1.85 + dx, y, -0.2]);
      add(s, marble(block(1.2, 0.3, 1.2, { chamfer: 0.06, wear: 0.05, seed: 8 }), 8), [1.95, 5.8, -0.2], 0.1);
      add(s, RUINS_LANDMARKS['arc.academyGate'](), [0.3, 4.0, -6.6], 0, 1.35);
      add(s, join([...shelf(4), ...shelf(5).map((g) => g.translate(2.45, 0, 0))]), [-5.4, 0, -1.8], 0.55); 
      for (const [x, y, z, a] of [[-1.9, 3.1, 1.2, 0.6], [1.35, 1.6, 2.6, -0.7], [-1.5, 4.6, -0.6, 0.3], [0.9, 4.9, -0.4, -0.4]] as const) add(s, join(page([0, 0, 0], 0.32, [0.7, a, 0.3], Math.round(x * 9), true)), [x, y, z]);
      stars(s, [[-1.1, 2.4, 1.6, 0.018], [1.0, 3.3, 1.2, 0.02], [-0.6, 5.3, 0, 0.02], [1.6, 3.9, 0.9, 0.018]], COOL, 1.2);
    },
  },
  {
    // Second year: write a door. You pass if you can walk through it.
    id: 'ruins/past', size: TALL, camera: { at: [0.6, 1.75, 6.9], to: [0.12, 1.45, 0], fov: 42 },
    key: { from: [-5, 8, 4], color: 0xffefd0, power: 3.3 }, fill: { sky: 0xd0ccd0, ground: 0x34303c, power: 1.1 },
    ...RUINS, wash: 0x84809c, light: 0xffe6b0, from: [-0.05, 0.15], haze: 0.8, shafts: 1.3, seed: 409, exposure: 1.3, tint: 0.55,
    build(s) {
      ground(s, 0x9c94a0, 0.01);
      add(s, join(surround(1.15, 2.2, 620, (g, k) => marble(g, k, { tone: 1.15 }))), [-0.1, 0, 0]);
      add(s, join(doorLeaf(1.15, 2.2, 630, 1.15)), [-0.68, 0, 0.1], -1.2);
      add(s, lit(box(1.14, 2.3, 0.02), 0xffe8b8, 1.12), [-0.1, 0, -0.4]);
      lamplight(s, [-0.1, 1.3, 0.9], 0xffe2a8, 7, 5);
      // The ink the door was made of, still wet on the floor.
      add(s, join([...scrawl(1.5, 0.2, 7, 0x1a1830, { weight: 0.02 }).map((g) => put(g, [-0.85, 0.015, 1.0], [-Math.PI / 2, 0, 0])), ...scrawl(1.2, 0.2, 12, 0x1a1830, { weight: 0.02 }).map((g) => put(g, [-0.75, 0.015, 1.35], [-Math.PI / 2, 0, 0]))]));
      add(s, join(person([0.1, 0, 0.42], Math.PI - 0.1, 0.78, 640, 0x51608c, { hand: [-0.34, 1.12, 0.2], long: true })));
      // The teacher, very old even then.
      add(s, join([...person([1.32, 0, 0.7], -1.25, 1.0, 650, 0x7a6a58, { hair: 0xd8d4cc, long: true, bow: 0.5, hand: [-0.2, 0.98, 0.3] }), walnut(limb([[0.98, 0, 0.82], [1.0, 1.05, 0.8]], [0.018, 0.022], { sides: 6, rings: 2 }), 2)]));
      add(s, join([...person([-1.75, 0, 0.5], 0.9, 0.76, 660, 0x6d5a66, { legs: true, hand: [-0.1, 1.05, 0.22] }), ...person([-2.15, 0, -0.35], 0.8, 0.8, 661, 0x5a6a62, { hair: 0x8a5a34 })]));
      add(s, join([...shelf(6), ...shelf(7).map((g) => g.translate(2.45, 0, 0)), ...shelf(8).map((g) => g.translate(-2.45, 0, 0))]), [-0.1, 0, -4.0]);
      add(s, join([...table(1.1, 0.6, 0.72, 4), ...openBook([0, 0.72, 0], 0.4, [0, 0.2, 0], { lines: 5 }), ...tome([-0.4, 0.72, 0.05], 0.24, 0.3, 0.06, 0.3, BINDINGS[3])]), [2.4, 0, -0.9], -0.4);
    },
  },
  {
    // Pending.
    id: 'ruins/corruption', size: WIDE, camera: { at: [0.3, 1.4, 9.6], to: [0.1, 2.35, 0], fov: 42 },
    key: { from: [-5, 9, 5], color: 0xeaf0ff, power: 3.1 }, fill: { sky: 0xa8b0d0, ground: 0x1c2038, power: 0.95 },
    ...RUINS, from: [0.12, 0.35], haze: 1.7, shafts: 1.3, seed: 415, exposure: 1.3,
    build(s) {
      ground(s, 0x747890, 0.015);
      for (const [x, y, z, k, open] of [[-3.1, 1.0, 1.2, 1.1, 0], [-1.15, 2.3, -1.6, 1.05, 0], [1.55, 0.55, 1.6, 1.2, 1], [3.7, 1.7, -0.4, 1.1, 0], [-5.1, 2.4, -2.6, 1.05, 0], [5.9, 2.8, -3.0, 1.05, 0], [0.8, 3.7, -4.6, 1.0, 0]] as const) add(s, join(cage(Math.round(10 + x * 3 + 40), !!open)), [x, y, z], x * 0.15, k);
      // The bars of one have been written into a door.
      add(s, join([...scrawl(1.0, 0.2, 9, COOL, { weight: 0.02, glow: 1.25 }).map((g) => put(g, [-0.5, 0, 0])), ...scrawl(0.8, 0.18, 14, COOL, { weight: 0.018, glow: 1.15 }).map((g) => put(g, [-0.4, -0.3, 0]))]), [1.45, 1.75, 2.62], 0); lamplight(s, [1.5, 1.7, 3.1], COOL, 6, 5);
      add(s, join(person([-1.6, 0, 2.6], 2.6, 0.95, 670, 0x5c6488, { bow: -0.4, long: true })));
      for (let i = -3; i <= 3; i++) add(s, join(shelf(30 + i, 2.6, 7.6, 12)), [i * 2.68, 0, -9.4]);
      add(s, RUINS_LANDMARKS['arc.lectern'](), [-0.2, 0, -2.4], 0, 1.2);
      for (const [x, z, a] of [[0.7, 3.4, 0.4], [-0.5, 3.7, 1.2], [3.1, 3.1, 2.0], [-3.8, 3.2, 0.2]] as const) add(s, join(page([0, 0, 0], 0.3, [-Math.PI / 2, 0, a], Math.round(x * 5), true)), [x, 0.03, z]);
    },
  },
  {
    id: 'ruins/inhabitants', size: WIDE, camera: { at: [-0.2, 1.8, 11], to: [0.05, 1.65, 0], fov: 33 },
    key: { from: [-6, 8, 6], color: 0xf4f2ff, power: 3.2 }, fill: { sky: 0xb4bcdc, ground: 0x242844, power: 1.05 },
    ...RUINS, from: [0.3, 0.35], haze: 0.75, shafts: 0.9, seed: 421, tint: 0.55, exposure: 1.3,
    build(s) {
      ground(s, 0x787c90, 0.02);
      actor(s, 'enemy.prism_sentinel', [-2.7, 0, -0.4], 0.5, 1.3);
      actor(s, 'enemy.scribe', [2.6, 0, -0.5], -0.45, 1.3);
      actor(s, 'enemy.bibliophage', [0.0, 0, 1.7], -0.45, 1.3);
      actor(s, 'enemy.wandering_glyph', [0.35, 1.45, -1.0], -0.05, 1.15);
      add(s, join([-4, -3, -2, -1, 0, 1, 2, 3, 4].flatMap((i) => shelf(50 + i, 2.4, 5.6, 9).map((g) => g.translate(i * 2.45, 0, 0)))), [0, 0, -5.4]);
      add(s, RUINS_LANDMARKS['arc.bindery'](), [5.6, 0, -2.8], -0.45, 1.15);
      for (const [x, z, a] of [[1.4, 3.0, 0.5], [-1.5, 2.8, 1.4], [0.6, 3.5, 2.2], [-3.6, 2.2, 0.9]] as const) add(s, join(page([0, 0, 0], 0.3, [-Math.PI / 2, 0, a], Math.round(x * 5), true)), [x, 0.03, z]);
      lamplight(s, [-2.6, 2.4, 1.4], HONEY, 5, 5);
    },
  },
  {
    // "Something about birds, please."
    id: 'ruins/guardian', size: TALL, camera: { at: [0.55, 1.15, 6.2], to: [0, 2.35, -0.6], fov: 48 },
    key: { from: [-4, 9, 5], color: 0xf6f0ff, power: 3.1 }, fill: { sky: 0xb0b6d4, ground: 0x20243c, power: 0.95 },
    ...RUINS, light: 0xffe2b0, from: [0, 0.35], haze: 0.75, shafts: 1.2, seed: 427, exposure: 1.3,
    build(s) {
      ground(s, 0x7c8094, 0.01);
      add(s, join([walnut(block(3.4, 1.7, 1.0, { chamfer: 0.05, wear: 0.02, seed: 3 }), 3), walnut(block(3.8, 0.14, 1.35, { chamfer: 0.04, wear: 0.02, seed: 4 }), 4, 1.2).translate(0, 1.7, 0.05), ...[-1.15, 0, 1.15].map((x) => walnut(box(0.95, 1.2, 0.06), 6, 1.25).translate(x, 0.25, 0.5))]), [0, 0, -0.9]);
      add(s, join(person([0.1, 0, 0.85], Math.PI, 0.86, 680, 0x5a6ea0, { long: true, hair: 0x8a4f2a, hand: [-0.26, 1.28, 0.24], bow: -0.5 })));
      add(s, join(page([0, 0, 0], 0.16, [0.2, 0, 0.1], 4, true)), [-0.13, 1.18, 0.55]);
      // Every one of them is writing.
      let n = 0;
      for (const [r, count, y0, k] of [[1.25, 6, 2.0, 0.95], [2.05, 9, 2.15, 1.1], [2.95, 11, 2.35, 1.3], [3.9, 13, 2.5, 1.5]] as const) for (let i = 0; i < count; i++) {
        const a = -0.08 + (i / (count - 1)) * (Math.PI + 0.16);
        n++; add(s, join(hand([0, 0, 0], [0.55 + (n % 3) * 0.12, 0, 0], k, 700 + n, true)), [Math.cos(a) * r, y0 + Math.sin(a) * r * 0.86, -0.9 - r * 0.45], (Math.PI / 2 - a) * 0.35);
      }
      for (const [x, c] of [[-1.45, 0], [1.4, 3]] as const) add(s, join([0, 1, 2, 3, 4].flatMap((i) => tome([(i % 2) * 0.04, 1.84 + i * 0.1, 0], 0.5, 0.36, 0.09, i * 0.4 + c, BINDINGS[(i + c) % 6]))), [x, 0, -0.75]);
      for (const x of [-2.75, 2.75]) add(s, join(shelf(Math.round(60 + x), 2.4, 7.2, 12)), [x * 1.05, 0, -4.2], -x * 0.1);
      lamplight(s, [0, 3.2, 0.8], HONEY, 10, 7);
    },
  },
  {
    id: 'ruins/boss', size: BOSS, camera: { at: [1.0, 1.3, 9.2], to: [-0.85, 2.75, 0], fov: 44, roll: -0.01 },
    key: { from: [-5, 8, 5], color: 0xf0f0ff, power: 3.2 }, fill: { sky: 0x98a4d0, ground: 0x12162c, power: 0.75 },
    ...RUINS, wash: 0x4c5890, from: [0.3, 0.24], haze: 0.95, shafts: 1.6, seed: 433, tint: 0.55, exposure: 1.3,
    build(s) {
      ground(s, 0x70748c, 0.015);
      actor(s, 'enemy.archivist', [0.75, 0, 0], -0.15, 1.15);
      lamplight(s, [0.2, 2.8, 2.6], COOL, 9, 7);
      add(s, RUINS_LANDMARKS['arc.greatIndex'](), [0.7, 0, -7], 0, 1.35);
      for (const [x, z] of [[-5.4, -4.2], [-7.6, -3.2]] as const) add(s, join(shelf(Math.round(70 + x), 2.4, 6.2, 10)), [x, 0, z], 0.4);
      // One page still loose.
      add(s, join(page([0, 0, 0], 0.55, [0.25, 0.35, 0.18], 9, true)), [-2.9, 2.0, 2.0]); lamplight(s, [-2.6, 2.3, 3.0], HONEY, 3, 3);
      for (const [x, y, z, a] of [[-4.2, 3.4, -0.6, 0.6], [3.9, 3.8, -0.8, 1.4], [4.6, 1.8, 0.6, 2.2], [-2.0, 4.6, -1.8, 0.9]] as const) add(s, join(page([0, 0, 0], 0.34, [0.6, a, 0.4], Math.round(x * 5), true)), [x, y, z]);
    },
  },
  {
    // Bare feet, unhurried, on the ceiling.
    id: 'ruins/footprints', size: TALL, camera: { at: [0.1, 1.05, 4.6], to: [-0.05, 3.3, -0.6], fov: 50 },
    key: { from: [-2, 1.5, 6], color: 0xffeccc, power: 2.6 }, fill: { sky: 0x9aa0c0, ground: 0xb8a890, power: 1.2 },
    ...RUINS, wash: 0x6c7098, light: 0xffdca0, from: [0, -0.15], haze: 0.5, shafts: 0.6, seed: 439, exposure: 1.3,
    build(s) {
      ground(s, 0x787c90, 0.01);
      for (const q of [-1, 1]) for (let i = 0; i < 4; i++) add(s, join(shelf(80 + i * 2 + q, 1.9, 4.5, 8)), [q * 1.95, 0, 1.9 - i * 1.95], -q * Math.PI / 2);
      add(s, join(shelf(90, 2.6, 4.5, 8)), [0, 0, -6.2]);
      add(s, paper(block(4.4, 0.2, 10, { chamfer: 0.02, wear: 0.01, seed: 3 }), 3, 0.95), [0, 4.55, -2]);
      for (let i = 0; i < 9; i++) { const z = 1.5 - i * 0.8, x = Math.sin(i * 0.55) * 0.7, turn = Math.PI + Math.cos(i * 0.55) * 0.5; add(s, put(foot(0, 0, 0, i % 2 ? 1 : -1), [0, 0, 0], [0, 0, 0]), [x + (i % 2 ? 0.22 : -0.22), 4.54, z], turn); }
      add(s, join([...table(1.3, 0.8, 0.74, 4), ...openBook([0.1, 0.74, 0], 0.5, [0, 0.15, 0], { lines: 6 }), ...tome([-0.42, 0.74, 0], 0.3, 0.24, 0.07, 0.4, BINDINGS[2])]), [0.1, 0, -1.6], 0.1);
      add(s, join(books(-0.5, 0.5, 0, 0, 0.3, 8, 4)), [0.7, 0, 1.6], 0.5);
      lamplight(s, [0, 2.2, -0.8], HONEY, 10, 7);
    },
  },
  {
    // The pens go down, and one hand holds out the right book.
    id: 'ruins/open_hands', size: TALL, camera: { at: [-0.35, 2.9, 5.7], to: [0.05, 1.75, 0], fov: 44 },
    key: { from: [-4, 9, 5], color: 0xfff4e0, power: 3.3 }, fill: { sky: 0xc8c8dc, ground: 0x2c3048, power: 1.1 },
    ...RUINS, light: 0xffeac0, from: [0.0, 0.62], haze: 0.75, shafts: 1.5, seed: 445, exposure: 1.3,
    build(s) {
      ground(s, 0x84889c, 0.01);
      let n = 0;
      for (const [r, count, y0, z, k] of [[1.5, 7, 0.9, -1.0, 1.15], [2.3, 9, 1.1, -2.0, 1.35], [3.2, 11, 1.3, -3.2, 1.6], [4.2, 13, 1.5, -4.6, 1.9]] as const) for (let i = 0; i < count; i++) {
        const a = -0.05 + (i / (count - 1)) * (Math.PI + 0.1); n++;
        add(s, join(hand([0, 0, 0], [0.5 + (n % 3) * 0.12, 0, 0], k, 800 + n, false, 0.5)), [Math.cos(a) * r, y0 + Math.sin(a) * r, z], (Math.PI / 2 - a) * 0.3);
      }
      add(s, join(hand([0, 0, 0], [0.32, 0, 0], 3.0, 850, false, 0.5)), [0.05, 1.05, 0.9], -0.08);
      add(s, join(tome([0, 0, 0], 0.5, 0.66, 0.14, 0, BINDINGS[3], [0.2, 0, 0])), [0.06, 1.16, 1.5], 0.12);
      add(s, join([brass(limb([[-0.1, 0, 0], [0, 0.05, 0], [0.1, 0, 0.02]], [0.012, 0.02, 0.01], { sides: 5, rings: 5 }), 2), brass(limb([[0, 0.03, 0], [0.1, 0.09, -0.06]], [0.016, 0.004], { sides: 5, rings: 3, flat: 0.3 }), 2), brass(limb([[0, 0.03, 0], [-0.09, 0.09, 0.06]], [0.016, 0.004], { sides: 5, rings: 3, flat: 0.3 }), 2)]), [0.08, 1.33, 1.55], 0.3, 1.5);
      for (let i = 0; i < 16; i++) add(s, paper(limb([[0, 0.03, 0], [0.18, 0.05, 0], [0.42, 0.04, 0.02]], [0.006, 0.045, 0.01], { sides: 5, rings: 8, flat: 0.3 }), i, 1.1), [((i * 0.618) % 1 - 0.5) * 4.2, 0, 2.7 - ((i * 0.377) % 1) * 3], i * 1.7, 1.2);
      for (const x of [-2.9, 2.9]) add(s, join(shelf(Math.round(90 + x), 2.4, 7.2, 12)), [x * 1.3, 0, -6.6]);
      lamplight(s, [0, 3.0, 2.6], 0xffe8c0, 7, 6);
    },
  },
  card('ruins/wandering_glyph', 'enemy.wandering_glyph', [0, 1.0, 0], 5.0, RUINS, 0x787c90),
  card('ruins/prism_sentinel', 'enemy.prism_sentinel', [0, 1.15, 0], 6.2, RUINS, 0x787c90),
  card('ruins/bibliophage', 'enemy.bibliophage', [0, 0.65, 0], 4.8, RUINS, 0x787c90),
  card('ruins/scribe', 'enemy.scribe', [0, 1.2, 0], 6.4, RUINS, 0x787c90),
];
