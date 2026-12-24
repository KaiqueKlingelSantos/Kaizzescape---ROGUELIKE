import * as THREE from 'three';
import { CATACOMB_LANDMARKS } from '../../render/kits/catacombKit';
import { CITADEL_LANDMARKS } from '../../render/kits/citadelKit';
import { FOREST_LANDMARKS } from '../../render/kits/forestKit';
import { cord, iron, LINEN, PRISON_BOUNDARY, reel, warp, WEAVE } from '../../render/kits/prisonKit';
import { PRISON_LANDMARKS } from '../../render/kits/prisonLandmarks';
import { box, brass, cloth, lit, marble, paper, walnut } from '../../render/kits/ruinsKit';
import { RUINS_LANDMARKS } from '../../render/kits/ruinsLandmarks';
import { VOID_LANDMARKS } from '../../render/kits/voidLandmarks';
import { blob, block, join, limb, paint, put, turned, type Vec3 } from '../../render/sculpt';
import { actor, add, BOSS, chair, doorLeaf, ground, lamplight, person, PIECES, scrawl, sheet, spool, surround, TALL, torus, WIDE, type Geo, type PlateScene, type PlateStage } from './stage';

/** The Prison Heart (LORE_BIBLE §5.6): iron, linen, and thread arriving in five colors. */
const HEART = { ink: 0x0e0b14, paper: 0xe9e1cd, wash: 0x6f6a74, light: 0xccffd8 } as const;
/** Forest, Catacombs, Citadel, Ruins, Void. */
const STOLEN = [0x4f9a55, 0xe0b878, 0xc83248, 0x4c74d8, 0x9a62e0] as const;
const HEARTH = 0xffb468;

const thread = (pts: Vec3[], color: number, r: number): Geo => lit(limb(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))).getPoints(30).map((v): Vec3 => [v.x, v.y, v.z]), Array(31).fill(r), { sides: 5, rings: 60 }), color, 0.95);
const five = (s: PlateStage, from: (i: number) => Vec3, mid: (i: number) => Vec3, to: (i: number) => Vec3, r: number): void => { add(s, join(STOLEN.map((c, i) => thread([from(i), mid(i), to(i)], c, r)))); };
const fire = (s: PlateStage, at: Vec3, k: number, power: number): void => {
  add(s, join([...[0, 1, 2].map((i) => walnut(limb([[-0.3, 0.06 + (i % 2) * 0.08, (i - 1) * 0.1], [0.3, 0.08, (1 - i) * 0.1]], [0.05, 0.05], { sides: 6, rings: 2 }), i)), ...[0, 1, 2, 3].map((i) => lit(turned([[0, 0], [0.11, 0.12], [0.07, 0.34], [0, 0.62 + (i % 2) * 0.16]], 7), i % 2 ? 0xffc878 : 0xff9a48, 1.4).translate((i - 1.5) * 0.12, 0.08, (i % 2) * 0.08))]), at, 0, k);
  lamplight(s, [at[0], at[1] + 0.8 * k, at[2] + 0.7 * k], HEARTH, power, 7);
};
/** Crown number `n` of nine: paper first, then tin, then iron that grows teeth. */
const crown = (n: number): Geo[] => {
  if (n === 0) return [paper(sheet(40, 3, (u, v) => { const a = u * Math.PI * 2, h = 0.08 + 0.085 * (1 - Math.abs(((u * 7) % 1) * 2 - 1)); return [Math.sin(a) * (0.13 + v * 0.01), v * h, Math.cos(a) * (0.12 + v * 0.01) + 0.006 * Math.sin(u * 40)]; }), 3, 1.5)];
  const r = 0.12 + n * 0.028, h = 0.1 + n * 0.055, teeth = 5 + (n % 3) * 2, how = (g: Geo): Geo => n < 4 ? brass(g, n, 0.9 + n * 0.1) : iron(g, n, { tone: 1.5 });
  return [how(turned([[r, 0], [r * 1.06, 0], [r * 1.1, h * 0.35], [r * 1.04, h * 0.35], [r, 0]], 20)), ...Array.from({ length: teeth }, (_, i) => { const a = (i / teeth) * Math.PI * 2; return how(limb([[Math.sin(a) * r * 1.07, h * 0.3, Math.cos(a) * r * 1.07], [Math.sin(a) * r * 1.2, h * 0.75, Math.cos(a) * r * 1.2], [Math.sin(a) * r * (n > 5 ? 1.05 : 1.25), h * (1.1 + (i % 2) * 0.25), Math.cos(a) * r * (n > 5 ? 1.05 : 1.25)]], [r * 0.16, r * 0.1, r * 0.02], { sides: 5, rings: 6 })); })];
};

export const HEART_PLATES: readonly PlateScene[] = [
  {
    // Thread arrives through the walls. It all goes the same way.
    id: 'heart/discovery', size: TALL, camera: { at: [-0.7, 1.35, 8.6], to: [0.15, 3.3, -1], fov: 48 },
    key: { from: [-5, 9, 6], color: 0xfff4e4, power: 3.2 }, fill: { sky: 0xb4b0c0, ground: 0x24202c, power: 1.0 },
    ...HEART, from: [0.08, 0.05], haze: 0.75, shafts: 1.4, seed: 603, exposure: 1.35, tint: 0.7,
    build(s) {
      ground(s, 0x6a6470, 0.02);
      add(s, PRISON_LANDMARKS['heart.greatWheel'](), [0.3, 0, -4.8], 0, 1.15);
      add(s, PRISON_BOUNDARY['heart.loomframe'](true), [-4.4, 0, -1.6], 0.7, 0.85); add(s, PRISON_BOUNDARY['heart.loomframe'](true), [5.0, 0, -2.2], -0.75, 0.85);
      five(s, (i) => [i % 2 ? 6 : -6, 6.6 - i * 0.75, 5 - i * 0.6], (i) => [(i - 2) * 0.55, 4.7 - i * 0.12, 0.8], (i) => [0.3 + (i - 2) * 0.1, 4.0, -4.0], 0.028);
      add(s, join(person([-0.55, 0, 3.1], Math.PI - 0.2, 0.92, 810, 0x4a4656, { hand: [-0.32, 1.25, 0.25] })));
      add(s, reel(true), [1.9, 0, 1.6], 0.3, 0.95); add(s, reel(true), [-2.2, 0, 0.6], 0.8, 0.9);
      lamplight(s, [0.3, 3.8, -2.6], WEAVE, 14, 8);
    },
  },
  {
    // A room for one, with a fire that could not go out.
    id: 'heart/past', size: TALL, camera: { at: [0.5, 2.2, 6.6], to: [0, 1.5, 0], fov: 42 },
    key: { from: [3, 7, 6], color: 0xffeccc, power: 2.4 }, fill: { sky: 0xc8b8a8, ground: 0x382c28, power: 0.95 },
    ...HEART, wash: 0x8c7866, light: 0xffd8a0, from: [-0.02, 0.1], haze: 0.35, shafts: 0.8, seed: 609, exposure: 1.4, tint: 0.55,
    build(s) {
      ground(s, 0x9a8874, 0.01, 12);
      for (let r = 0; r < 11; r++) for (let i = 0; i < 13; i++) { const a = -1.5 + (i + (r % 2) * 0.5) * 0.25; if (Math.abs(a) < 0.27 && r < 6) continue; add(s, marble(block(0.72, 0.34, 0.3, { chamfer: 0.04, wear: 0.03, seed: r * 13 + i }), r + i, { tone: 1.05 + ((r * 3 + i) % 4) * 0.05, dust: 0.05 }), [Math.sin(a) * 3.0, r * 0.36, -Math.cos(a) * 3.0 + 0.6], -a); }
      add(s, join([marble(block(2.0, 0.22, 0.6, { chamfer: 0.04, wear: 0.02, seed: 4 }), 4, { tone: 1.2 }).translate(0, 2.1, 0), ...[-1, 1].map((q) => marble(block(0.34, 2.1, 0.5, { chamfer: 0.04, wear: 0.02, seed: 5 + q }), 5, { tone: 1.15 }).translate(q * 0.82, 0, 0)), paint(box(1.35, 2.1, 0.05), 0x120c0e).translate(0, 0, -0.2)]), [0, 0, -2.05]);
      fire(s, [0, 0, -1.95], 1.25, 26);
      add(s, join(chair(7, 1.5)), [-1.0, 0, -0.3], 1.3, 1.25);
      // He holds a blanket round himself; she has just tied the last corner.
      add(s, join([...person([-0.95, 0, -0.1], 1.0, 0.98, 820, 0x6a4a56, { hand: [-0.02, 1.12, 0.22], left: [0.05, 1.04, 0.24], bow: 0.7 }), ...[cloth(turned([[0.2, 1.42], [0.31, 1.26], [0.33, 0.95], [0.4, 0.62], [0.36, 0.6]], 14, { wobble: 0.13, seed: 3 }), 0x8a7452, 3)].map((g) => put(g, [-0.95, 0, -0.1], [0, 1.0, 0]))]));
      add(s, join(person([1.05, 0, 0.35], -1.05, 1.02, 830, 0xb0a48c, { hair: 0xd8d2c8, long: true, hand: [-0.24, 1.32, 0.36], left: [0.18, 1.2, 0.34] })));
      add(s, join([thread([[0.7, 1.35, 0.5], [0.1, 1.9, 0.2], [-0.4, 2.8, -0.6], [0.1, 4.2, -1.2]], 0xfff0d0, 0.014)]));
      add(s, join([put(cloth(blob([1.15, 0.02, 0.75], { detail: 3, lump: 0.03 }), 0x7c5a48, 5), [0, 0.02, 0])]));
    },
  },
  {
    // Everything that had been outside was now in, and he was standing at the only door.
    id: 'heart/corruption', size: TALL, camera: { at: [0, 0, 15.4], to: [0, 0, 0], fov: 46 },
    key: { from: [3, 5, 9], color: 0xf6f0ff, power: 3.0 }, fill: { sky: 0xb0acc4, ground: 0x3a3444, power: 1.3 },
    ...HEART, light: 0xf0ffe8, from: [0, 0], haze: 0.35, shafts: 2.0, seed: 615, exposure: 1.35, tint: 0.55,
    build(s) {
      // The land runs round the inside of the wall: every roof points at the middle.
      const put2 = (g: Geo, a: number, k: number, r = 6.0, x = 0): void => { const m = put(g, [x, 0, 0], [0, 0, 0], k); add(s, put(m, [Math.sin(a) * r, -Math.cos(a) * r, 0], [0, 0, a])); };
      add(s, paint(sheet(120, 6, (u, v) => { const a = u * Math.PI * 2; const r = 6.05 + 0.1 * Math.sin(u * 60) + v * 3.6; return [Math.sin(a) * r, -Math.cos(a) * r, 1.4 + 0.2 * Math.sin(u * 44)]; }), 0x4a4048));
      add(s, cloth(sheet(120, 6, (u, v) => { const a = -u * Math.PI * 2; const r = 6.05 + 0.1 * Math.sin(-u * 60); return [Math.sin(a) * r, -Math.cos(a) * r, 1.4 - v * 5]; }), 0x84787c, 5));
      put2(FOREST_LANDMARKS['forest.elder'](), 0.35, 0.62); put2(FOREST_LANDMARKS['forest.gate'](), -0.42, 0.6); put2(join(PIECES.house(0x8a5548)), -0.02, 1.5);
      put2(CATACOMB_LANDMARKS['cata.bellFrame'](), 1.35, 0.42); put2(CATACOMB_LANDMARKS['cata.mourner'](), 1.98, 0.55);
      put2(CITADEL_LANDMARKS['cit.gatehouse'](), 2.65, 0.62); put2(CITADEL_LANDMARKS['cit.colossus'](), 3.3, 0.52);
      put2(RUINS_LANDMARKS['arc.academyGate'](), 3.95, 0.6); put2(RUINS_LANDMARKS['arc.telescope'](), 4.55, 0.55);
      put2(VOID_LANDMARKS['void.splitArch'](), 5.2, 0.55);
      add(s, join([...surround(1.15, 2.2, 640, (g, k) => marble(g, k, { tone: 1.1 })), ...doorLeaf(1.15, 2.2, 650, 1.2).map((g) => put(g, [-0.58, 0, 0.1], [0, -1.15, 0])), lit(box(1.14, 2.3, 0.02), 0xf4ffe6, 1.35).translate(0, 0, -0.2), marble(block(2.4, 0.26, 1.3, { chamfer: 0.08, wear: 0.12, seed: 4 }), 4).translate(0, -0.26, 0.2)]), [0, -1.1, 0], 0, 1.05);
      add(s, join(person([0.15, -1.1, 0.75], 0.0, 0.92, 840, 0x4a3448, { hand: [-0.34, 0.9, 0.05] })));
      lamplight(s, [0, 0.2, 1.8], 0xf0ffe0, 9, 8);
    },
  },
  {
    id: 'heart/inhabitants', size: WIDE, camera: { at: [-1.0, 2.0, 10.6], to: [0.15, 2.2, 0], fov: 40 },
    key: { from: [-6, 9, 6], color: 0xfff2e2, power: 3.2 }, fill: { sky: 0xb8b4c4, ground: 0x2a2632, power: 1.1 },
    ...HEART, from: [0.2, 0.25], haze: 0.75, shafts: 1.1, seed: 621, exposure: 1.3, tint: 0.7,
    build(s) {
      ground(s, 0x6e6874, 0.02);
      add(s, PRISON_LANDMARKS['heart.threadWall'](), [0.6, 0, -5.5], 0, 1.1);
      for (const [x, z, t] of [[-6.2, -2.8, 0.55], [6.8, -2.8, -0.55]] as const) add(s, PRISON_BOUNDARY['heart.loomframe'](true), [x, 0, z], t, 0.9);
      add(s, PRISON_LANDMARKS['heart.spindleCore'](), [-3.4, 0, -4.4], 0.2, 1.0);
      // A loom at work with nobody at it.
      add(s, join([...[-1.5, 1.5].flatMap((x) => [iron(block(0.22, 2.8, 0.26, { chamfer: 0.04, wear: 0.02, seed: 4 }), 4, { tone: 1.3 }).translate(x, 0, 0), walnut(block(0.24, 0.2, 2.2, { chamfer: 0.03, wear: 0.02, seed: 5 }), 5).translate(x, 0.8, 0.8)]), walnut(limb([[-1.75, 2.7, 0], [1.75, 2.7, 0]], [0.13, 0.13], { sides: 12, rings: 1 }), 6), walnut(limb([[-1.65, 0.95, 1.75], [1.65, 0.95, 1.75]], [0.16, 0.16], { sides: 12, rings: 1 }), 7),
        ...warp(-1.35, 1.35, 1.0, 2.7, 0.02, 34, 0.03, (i) => i % 9 === 4 ? STOLEN[(i / 9 | 0) % 5] : LINEN), cloth(sheet(20, 8, (u, v) => [(u - 0.5) * 2.7, 1.12 - v * 0.05, 0.05 + v * 1.7]), 0xb8ac9c, 5), ...[0, 1, 2, 3, 4].map((i) => lit(box(2.7, 0.012, 0.045), STOLEN[i], 0.9).translate(0, 1.12 - i * 0.006, 0.35 + i * 0.24)), walnut(limb([[-0.3, 0, 0], [0, 0.02, 0], [0.3, 0, 0]], [0.01, 0.075, 0.01], { sides: 6, rings: 8 }), 8).translate(0.7, 1.45, 0.2)]), [1.0, 0, -0.4], -0.25, 1.15);
      STOLEN.forEach((c, i) => add(s, join(spool(0.3, 0.85, c, i)), [-3.6 + i * 0.75, 0, 1.6 + (i % 2) * 0.5], 0, 1.1));
      five(s, (i) => [-3.6 + i * 0.75, 0.9, 1.6 + (i % 2) * 0.5], (i) => [-2.4 + i * 0.6, 4.2 + i * 0.2, 0.6], (i) => [0.6 + i * 0.3, 7, -1.2], 0.014);
      add(s, reel(true), [4.4, 0, 1.4], -0.4, 1.05);
      lamplight(s, [1.0, 2.8, 1.6], WEAVE, 7, 6);
    },
  },
  {
    // Good frames. Very good chairs. The robe hangs beautifully.
    id: 'heart/guardian', size: TALL, camera: { at: [-0.7, 1.7, 6.2], to: [0.05, 1.75, 0], fov: 43 },
    key: { from: [-4, 8, 5], color: 0xfff2dc, power: 3.1 }, fill: { sky: 0xb8b0b8, ground: 0x2a2430, power: 0.95 },
    ...HEART, wash: 0x7c7074, light: 0xe8ffe0, from: [0.05, 0.05], haze: 0.35, shafts: 0.6, seed: 627, exposure: 1.35, tint: 0.55,
    build(s) {
      ground(s, 0x7c7278, 0.01);
      add(s, walnut(block(9, 7, 0.2, { chamfer: 0.02, wear: 0.01, seed: 3 }), 3, 0.95), [0, 0, -2.4]);
      const frame = (x: number, y: number, w: number, h: number, i: number): void => { add(s, join([
        ...[[0, h / 2, w + 0.2, 0.13], [0, -h / 2 - 0.13, w + 0.2, 0.13]].map(([a, b, c, d]) => brass(box(c, d, 0.12), i, 1.35).translate(a, b, 0)), ...[-1, 1].map((q) => brass(box(0.13, h + 0.1, 0.12), i, 1.35).translate(q * (w / 2 + 0.04), -h / 2 - 0.05, 0)), paint(box(w, h, 0.03), 0x57494c).translate(0, -h / 2, -0.02),
        // Coat, collar, chair: and where the sitter was, bare canvas.
        put(cloth(turned([[0, 0], [w * 0.4, 0], [w * 0.33, h * 0.24], [w * 0.13, h * 0.42], [0, h * 0.42]], 12), [0x6a2c3c, 0x3c4a6a, 0x4c5a40][i % 3], i), [0, -h / 2 + 0.02, 0.02], [0, 0, 0], [1, 1, 0.12]), paint(blob([w * 0.15, h * 0.15, 0.015], { detail: 2, lump: 0 }), 0xe6dcc8).translate(0, h * 0.09, 0.05),
      ]), [x, y, -2.2], 0, 1); };
      frame(-1.75, 2.9, 0.9, 1.2, 0); frame(-0.45, 3.2, 1.0, 1.35, 1); frame(0.95, 3.0, 0.95, 1.25, 2); frame(2.2, 3.15, 0.9, 1.2, 3); frame(-2.05, 1.35, 0.85, 1.1, 4); frame(2.1, 1.45, 0.85, 1.1, 5); frame(-0.1, 4.75, 0.9, 1.1, 6);
      // The robe upright on its own, a crown above it, and nothing between.
      add(s, join([cloth(turned([[0, 0], [0.62, 0], [0.5, 0.4], [0.3, 1.0], [0.34, 1.45], [0.2, 1.62], [0.13, 1.66], [0.1, 1.5]], 18, { wobble: 0.1, seed: 5 }), 0x6c2f48, 5), ...[-1, 1].map((q) => cloth(limb([[q * 0.28, 1.5, 0], [q * 0.44, 1.12, 0.1], [q * 0.4, 0.8, 0.3]], [0.11, 0.12, 0.17], { sides: 9, rings: 8 }), 0x6c2f48, 6)), brass(torus(0.17, 0.035, 6, 18).rotateX(Math.PI / 2).translate(0, 1.62, 0), 4), ...crown(6).map((g) => g.translate(0, 1.98, 0))]), [0.15, 0, -0.2], 0.1, 1.12);
      add(s, join([...surround(1.2, 2.3, 660, (g, k) => marble(g, k)), ...doorLeaf(1.2, 2.3, 661, 1.3).map((g) => put(g, [-0.6, 0, 0.1], [0, -1.3, 0]))]), [3.1, 0, 0.6], -1.0);
      add(s, join(person([2.05, 0, 1.15], -1.35, 0.92, 850, 0x5a5a66, { hair: 0xd8d0c4, hand: [-0.1, 1.18, 0.3], left: [0.1, 1.16, 0.3] })));
      lamplight(s, [-0.6, 2.4, 1.6], 0xe8ffe0, 5, 6);
    },
  },
  {
    id: 'heart/boss', size: BOSS, camera: { at: [1.0, 1.0, 10.4], to: [-0.95, 3.0, 0], fov: 44, roll: -0.012 },
    key: { from: [-5, 8, 5], color: 0xfaf4ec, power: 3.2 }, fill: { sky: 0xa09cac, ground: 0x15121c, power: 0.85 },
    ...HEART, wash: 0x5f5c6c, from: [0.3, 0.32], haze: 0.75, shafts: 1.8, seed: 633, tint: 0.6, exposure: 1.3,
    build(s) {
      ground(s, 0x645e6a, 0.015);
      actor(s, 'enemy.sovereign', [0.7, 0, 0.6], -0.16, 1.7);
      lamplight(s, [0.2, 3.0, 2.8], WEAVE, 12, 8);
      add(s, PRISON_LANDMARKS['heart.greatWheel'](), [0.8, -1.5, -13], 0, 1.75);
      five(s, (i) => [i % 2 ? 7.5 : -8, 7.4 - i * 0.7, 1.5 - i], (i) => [i % 2 ? 3 : -2, 5.6 - i * 0.2, 0], (i) => [0.7 + (i - 2) * 0.22, 5.0, 0.1], 0.024);
      add(s, PRISON_LANDMARKS['heart.bobbinStand'](), [-5.6, 0, -3.0], 0.4, 1.3); add(s, reel(true), [-4.0, 0, -1.0], 0.4, 1.15);
      add(s, join(person([-3.0, 0, 2.6], 2.0, 1.0, 860, 0x3c3846, { hand: [-0.32, 1.1, 0.26] })));
    },
  },
  {
    // Tailors sign their work on the inside.
    id: 'heart/lining', size: TALL, camera: { at: [0.1, 3.15, 1.05], to: [0, 0, 0.02], fov: 40, roll: 0.05 },
    key: { from: [-4, 5, 2], color: 0xfff2de, power: 3.2 }, fill: { sky: 0xb8b0b8, ground: 0x2a2430, power: 0.85 },
    ...HEART, wash: 0x7c7078, from: [-0.6, 0.8], haze: 0.05, shafts: 0.1, seed: 639, exposure: 1.25, tint: 0.8,
    build(s) {
      add(s, marble(block(7, 0.4, 6, { chamfer: 0.02, wear: 0.01, seed: 4 }), 4, { tone: 0.6 }), [0, -0.42, 0]);
      // The robe thrown open: wine outside, pale lining, a seam down the breast.
      add(s, cloth(sheet(30, 40, (u, v) => [-1.6 + u * 1.15 + 0.08 * Math.sin(v * 6), 0.05 + 0.09 * Math.abs(Math.sin(u * 7 + v)) , -1.6 + v * 3.3], true), 0x7a2c48, 5));
      const at = (u: number, v: number): Vec3 => [-0.62 + u * 1.75 + 0.03 * Math.sin(v * 7), 0.06 + 0.02 * Math.sin(u * 5 + v * 4), -1.6 + v * 3.3];
      add(s, cloth(sheet(40, 50, at, true), 0xd8ccb4, 6));
      add(s, cloth(limb([[-0.6, 0.08, -1.6], [-0.58, 0.1, 0], [-0.6, 0.08, 1.7]], [0.06, 0.06, 0.06], { sides: 7, rings: 20 }), 0x5c2036, 3));
      for (let i = 0; i < 7; i++) {
        const y = -1.0 + i * 0.27, w = 0.62 + ((i * 5) % 3) * 0.1, last = i === 6;
        const name = scrawl(w, 0.1, 80 + i * 4, last ? 0xc8bca6 : 0x2f8a52, { slant: 0.35, weight: last ? 0.006 : 0.014 }).map((g) => put(g, [-0.36, 0.1, y], [-Math.PI / 2, 0, 0]));
        add(s, join(name));
        if (!last) add(s, lit(limb([[-0.42, 0.125, y - 0.03], [w * 0.4 - 0.36, 0.13, y - 0.055], [w - 0.32, 0.125, y - 0.04]], [0.007, 0.01, 0.007], { sides: 5, rings: 8 }), 0xc02848, 0.95));
        // The seventh, unpicked: pinholes and a loose end.
        else add(s, join([...Array.from({ length: 16 }, (_, k) => paint(turned([[0, 0], [0.009, 0]], 6).rotateX(Math.PI), 0x3a3038).translate(-0.34 + k * 0.045, 0.092, y - (k % 2) * 0.07)), lit(limb([[0.36, 0.1, y], [0.55, 0.13, y + 0.12], [0.8, 0.1, y + 0.02], [1.0, 0.12, y + 0.2]], [0.01, 0.01, 0.01, 0.006], { sides: 5, rings: 18 }), 0x4c78e8, 0.98)]));
      }
      add(s, join(crown(8)), [1.32, 0.0, -1.05], 0.3, 1.15);
      add(s, join([brass(torus(0.09, 0.018, 6, 16).rotateX(Math.PI / 2).translate(0, 0.02, 0)), brass(torus(0.09, 0.018, 6, 16).rotateX(Math.PI / 2).translate(0.2, 0.02, 0)), brass(limb([[0.06, 0.03, -0.07], [0.28, 0.04, -0.5]], [0.022, 0.004], { sides: 5, rings: 2, flat: 0.4 }), 3), brass(limb([[0.14, 0.04, -0.07], [-0.08, 0.04, -0.5]], [0.022, 0.004], { sides: 5, rings: 2, flat: 0.4 }), 4)]), [0.85, 0.08, 1.35], -0.7);
    },
  },
  {
    // Nine crowns in a row. The smallest is paper.
    id: 'heart/first_crown', size: TALL, camera: { at: [-1.95, 1.3, 3.5], to: [0.0, 0.32, -0.7], fov: 38 },
    key: { from: [-3, 6, 3], color: 0xfff0d8, power: 2.4 }, fill: { sky: 0xb4acb4, ground: 0x2c2430, power: 0.85 },
    ...HEART, wash: 0x86756c, light: 0xffd8a4, from: [-0.45, 0.1], haze: 0.35, shafts: 0.6, seed: 645, exposure: 1.45, tint: 0.6,
    build(s) {
      ground(s, 0x7a6e74, 0.01);
      for (let n = 0, x = -0.95, z = 0.75; n < 9; n++) { add(s, join(crown(n)), [x, 0.0, z], n * 0.7, n ? 1.05 : 1.7); x += 0.42 + n * 0.065; z -= 0.5 + n * 0.055; }
      fire(s, [-1.95, 0, -0.35], 0.8, 7);
      add(s, PRISON_LANDMARKS['heart.greatWheel'](), [1.4, 0, -10], -0.2, 1.1);
      add(s, join([cord([[-3, 0.03, 1.5], [-1, 0.03, 1.2], [1, 0.03, 1.7]], 0.02, LINEN, { rings: 20 })]));
      add(s, join(PIECES.stool()), [-2.5, 0, -1.2], 0, 1.2);
    },
  },
];
