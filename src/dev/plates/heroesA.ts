import { candle, chain, mul, stone } from '../../render/kits/catacombKit';
import { CITADEL_LANDMARKS } from '../../render/kits/citadelKit';
import { anvil, cabin, festoon, forge, hearthFire, stall } from '../../render/kits/hearthStations';
import { iron } from '../../render/kits/prisonKit';
import { box, brass, cloth, lit, paper, walnut } from '../../render/kits/ruinsKit';
import { ash } from '../../render/kits/voidKit';
import { blob, block, join, limb, paint, put, turned, type Vec3 } from '../../render/sculpt';
import { actor, add, bed, boot, circlet, coat, doorLeaf, ground, hero, hooded, key, lamplight, paperHand, person, PIECES, ripples, scrawl, sheet, spool, stars, surround, table, TALL, torus, WIDE, type Geo, type PlateScene, type PlateStage } from './stage';

/** Kaizz, Brann and Vessa (LORE_BIBLE §6): the errand, the keys and the bowls. */
const KAIZZ = { ink: 0x0e1626, paper: 0xe9dfc6, wash: 0x5a7690, light: 0xffd79a } as const;
const BRANN = { ink: 0x19110c, paper: 0xe8dbbf, wash: 0x87694c, light: 0xffbe74 } as const;
const VESSA = { ink: 0x1b0a10, paper: 0xeadcc6, wash: 0x8c5058, light: 0xffc4a8 } as const;
const BLUE = 0x4f86e8, OTHER_BLUE = 0x2f4a78, FIRE = 0xffb060;

const plaster = (g: Geo, seed: number, tone = 1): Geo => paint(g, (p, n, out) => { out.set(mul(0xa89a88, tone)).multiplyScalar(0.86 + 0.14 * Math.sin(p.x * 3 + p.y * 5 + seed) * Math.sin(p.z * 4 + seed) + n.y * 0.08); });
const strand = (pts: Vec3[], color: number, r: number, power = 0.98): Geo => lit(limb(pts, pts.map(() => r), { sides: 5, rings: pts.length * 12 }), color, power);
const logs = (s: PlateStage, at: Vec3, k: number, power: number): void => {
  add(s, join([...[0, 1, 2].map((i) => walnut(limb([[-0.34, 0.06 + (i % 2) * 0.08, (i - 1) * 0.12], [0.34, 0.08, (1 - i) * 0.12]], [0.055, 0.05], { sides: 7, rings: 2 }), i, 0.8)), ...[0, 1, 2, 3, 4].map((i) => lit(turned([[0, 0], [0.1, 0.12], [0.07, 0.32], [0, 0.5 + (i % 2) * 0.22]], 7), i % 2 ? 0xffcc80 : 0xffa050, 1.35).translate((i - 2) * 0.12, 0.08, (i % 2) * 0.1))]), at, 0, k);
  lamplight(s, [at[0], at[1] + 0.8 * k, at[2] + 0.8 * k], FIRE, power, 7);
};
/** A wall of rough blocks behind a still life, facing the reader. */
const courses = (w: number, h: number, z: number, seed: number, tone = 1): Geo => join(Array.from({ length: Math.ceil(h / 0.36) }, (_, r) => Array.from({ length: Math.ceil(w / 0.8) + 1 }, (_, c) => stone(block(0.78, 0.34, 0.3, { chamfer: 0.04, wear: 0.03, seed: seed + r * 9 + c }), seed + r * 5 + c, { tone: tone * (0.95 + ((r * 3 + c) % 4) * 0.05), dust: 0.1 }).translate(-w / 2 + c * 0.8 + (r % 2 ? 0.4 : 0), r * 0.36, z))).flat());
const ringOfKeys = (at: Vec3, r: number, n: number, k: number): Geo[] => [brass(torus(r, r * 0.07, 6, 30), 2), ...Array.from({ length: n }, (_, i) => { const a = -1.15 + (i / (n - 1)) * 2.3; return key(r * (1.3 + (i % 3) * 0.2), [1, 0.6 + (i % 2) * 0.4, (i % 3) * 0.4].filter((t) => t > 0), i, 0.75 + (i % 4) * 0.14).map((g) => put(g, [Math.sin(a) * r, -Math.cos(a) * r, (i % 3) * r * 0.09], [0, 0, Math.PI + a * 0.8])); }).flat()].map((g) => put(g, at, [0, 0, 0], k));

export const HERO_PLATES_A: readonly PlateScene[] = [
  // ------------------------------------------------------------------ Kaizz
  {
    // The blue, please, not the other blue.
    id: 'kaizz/origin', size: TALL, camera: { at: [-1.15, 1.6, 5.6], to: [0.1, 1.3, 0], fov: 38 },
    key: { from: [-4, 7, 5], color: 0xffeccc, power: 3.4 }, fill: { sky: 0xd0dcec, ground: 0x505a6c, power: 2.1 },
    ...KAIZZ, from: [-0.3, 0.6], haze: 0.8, shafts: 1.2, seed: 703, exposure: 1.35, tint: 0.6,
    async build(s) {
      ground(s, 0x8c8a84, 0.015);
      add(s, join(stall(true)), [0.55, 0, -0.6], -0.12, 1.15);
      add(s, join([...table(1.9, 0.6, 0.92, 4, 1.1), ...spool(0.2, 0.46, 0x6ca0ff, 3).map((g) => g.translate(-0.36, 0.92, 0.12)), ...spool(0.2, 0.46, OTHER_BLUE, 4).map((g) => g.translate(0.12, 0.92, 0.12)), ...[0xb03a4a, 0xd8b060, 0x5a8a54].flatMap((c, i) => spool(0.1, 0.24, c, i).map((g) => g.translate(0.52 + i * 0.16, 0.92, -0.1 + (i % 2) * 0.12)))]), [0.62, 0, 0.75], -0.12);
      await hero(s, 'char.kaizz', [-0.72, 0, 1.3], 0.95, { clip: 'idle', t: 0.5, k: 0.9 });
      add(s, join(person([1.15, 0, -0.35], -0.5, 0.98, 910, 0x7a6248, { hair: 0xb8b0a4, hand: [-0.22, 1.08, 0.32], left: [0.24, 1.05, 0.3] })));
      add(s, join(cabin(true)), [-3.8, 0, -5.5], 0.5, 1.1); add(s, join(cabin(true)), [3.6, 0, -6.5], -0.4, 1.1);
      add(s, join(festoon([-2.6, 3.3, -2.0], [2.8, 3.5, -2.2], [0x5a78a8, 0xd8b878])));
    },
  },
  {
    // The hills stood up.
    id: 'kaizz/folded', size: TALL, camera: { at: [-0.5, 1.2, 7.2], to: [0.1, 2.9, -1], fov: 50 },
    key: { from: [-5, 6, 6], color: 0xfff0d8, power: 3.3 }, fill: { sky: 0xd8e4f0, ground: 0x8090a4, power: 2.6 },
    ...KAIZZ, from: [0.02, 0.32], haze: 0.7, shafts: 1.6, seed: 709, exposure: 1.35, tint: 0.55,
    async build(s) {
      // One road, and the land on both sides closing over it like the covers of a book.
      const lay = (u: number, v: number): Vec3 => { const a = (u - 0.5) * 2, t = Math.min(1.2, 0.35 + v * 1.1), curl = Math.abs(a) * (0.75 + t * 1.35), r = 3.5 - v * 0.7; return [Math.sign(a) * Math.sin(curl) * r + 0.35 * Math.sin(v * 6), (1 - Math.cos(curl)) * r + 0.12 * Math.sin(u * 40 + v * 9), 5.5 - v * 15]; };
      add(s, plaster(sheet(90, 60, lay, true), 3, 0.85)); add(s, plaster(sheet(90, 60, lay), 3, 0.85));
      for (const [u, v, k] of [[0.18, 0.2, 0.9], [0.12, 0.36, 1.0], [0.82, 0.26, 0.95], [0.9, 0.42, 1.05], [0.06, 0.26, 0.8], [0.76, 0.5, 1.0], [0.24, 0.52, 1.0], [0.97, 0.3, 0.9]] as const) { const p = lay(u, v), a = (u - 0.5) * 2, t = Math.min(1.2, 0.35 + v * 1.1); add(s, put(join(PIECES.house(0x7a4a40)), [0, 0, 0], [0, 0, a * (0.75 + t * 1.35)]), p, 0, k * 1.15); }
      add(s, join(Array.from({ length: 22 }, (_, i) => { const p = lay(0.5 + 0.012 * Math.sin(i), 0.02 + i * 0.035); return stone(block(0.62 - (i % 3) * 0.08, 0.09, 0.32, { chamfer: 0.03, wear: 0.08, seed: i }), i, { tone: 1.15 }).translate(p[0] + (i % 2 ? 0.14 : -0.14), p[1] - 0.02, p[2]); })));
      await hero(s, 'char.kaizz', [0.1, 0.0, 1.9], Math.PI - 0.35, { clip: 'run', t: 0.18, k: 1.0 });
      add(s, put(join(spool(0.12, 0.3, BLUE, 3)), [0, 0, 0], [0, 0, Math.PI / 2]), [0.62, 0.95, 1.85], 0.4);
      add(s, strand([[0.6, 0.95, 1.9], [0.75, 0.6, 2.4], [0.5, 0.2, 3.2], [0.9, 0.12, 4.4]], BLUE, 0.016));
    },
  },
  {
    // The end of the blue thread, tied to the hearth and to a wrist.
    id: 'kaizz/hearth', size: WIDE, camera: { at: [-0.6, 2.0, 9.4], to: [0.1, 1.75, 0], fov: 38 },
    key: { from: [-5, 8, 5], color: 0xdfe8ff, power: 1.9 }, fill: { sky: 0xa8b8d0, ground: 0x2c3240, power: 0.95 },
    ...KAIZZ, from: [0.02, 0.05], haze: 0.75, shafts: 1.2, seed: 715, exposure: 1.4, tint: 0.55,
    async build(s) {
      ground(s, 0x80808a, 0.02);
      add(s, join(hearthFire(true)), [0.15, 0, 0], 0, 1.15); lamplight(s, [0.15, 1.9, 1.4], FIRE, 22, 9);
      await hero(s, 'char.kaizz', [-1.75, 0, 0.9], 1.25, { clip: 'select', t: 0.55, k: 1.12 });
      add(s, strand([[-1.35, 1.12, 1.15], [-1.0, 0.92, 1.15], [-0.6, 0.72, 0.95], [-0.25, 0.7, 0.75], [0.1, 0.62, 1.05], [0.55, 0.66, 0.8]], BLUE, 0.024));
      add(s, join([0, 1, 2].map((i) => lit(torus(0.1 + i * 0.02, 0.022, 6, 18), BLUE, 0.98).rotateY(i * 1.1).rotateX(i * 0.7))), [-0.3, 0.72, 0.85]);
      add(s, join(forge(true)), [4.4, 0, -2.2], -0.5, 1.1); add(s, join(anvil()), [3.0, 0, -0.6], -0.4, 1.1);
      add(s, join(person([3.5, 0, 0.2], -1.2, 1.12, 920, 0x5c4a3e, { legs: true, hand: [-0.14, 1.05, 0.34] })));
      add(s, join(stall(true)), [-4.6, 0, -2.2], 0.45, 1.1); add(s, join(person([-3.6, 0, -0.9], 0.8, 1.02, 921, 0x7a5a6a, { long: true })));
      // Walls that are still closing.
      for (const [x, z, t] of [[-7.2, -5, 0.4], [-2.6, -6.5, 0.1], [2.6, -6.5, -0.1], [7.2, -5, -0.4]] as const) add(s, put(courses(4.6, 5.2 - Math.abs(x) * 0.15, 0, Math.round(80 + x), 0.9), [0, 0, 0], [0.12, 0, 0]), [x, 0, z], t);
      add(s, join([...hooded([1.9, 0, -2.4], -0.3, 1.0, 922, 0x6a6a78), ...hooded([-1.6, 0, -2.6], 0.3, 1.05, 923, 0x5a6478)]));
    },
  },
  {
    // The ends that spells leave lying about, picked up on the run.
    id: 'kaizz/portrait', size: TALL, camera: { at: [0.75, 1.0, 4.3], to: [0.0, 1.35, 0], fov: 38 },
    key: { from: [2.5, 4, 5], color: 0xfff0dc, power: 3.7 }, fill: { sky: 0xb8cce8, ground: 0x3c4a60, power: 1.6 },
    ...KAIZZ, light: 0xbcd4ff, from: [-0.15, 0.45], haze: 0.35, shafts: 1.4, seed: 721, exposure: 1.5, tint: 0.7,
    async build(s) {
      ground(s, 0x5c6474, 0.01, 12);
      await hero(s, 'char.kaizz', [0, 0, 0], 0.3, { clip: 'run', t: 0.33, over: 'cast', ot: 0.12, face: 'expr_determined', k: 1.05 });
      const ends: Geo[] = [];
      // All of them come up to the hand from below and from the right: nothing crosses the face.
      for (let i = 0; i < 9; i++) ends.push(strand(i % 3 === 2
        ? [[-1.6 + i * 0.08, 0.06 + i * 0.03, 0.9], [-0.9, 0.3 + i * 0.04, 1.0], [-0.1, 0.75 + i * 0.04, 0.75], [0.36, 1.5, 0.36]]
        : [[1.9 - (i % 2) * 0.4, 0.1 + i * 0.3, -0.7 + (i % 4) * 0.4], [1.3, 0.5 + i * 0.2, 0], [0.75, 0.95 + i * 0.09, 0.4], [0.36, 1.5, 0.36]], [0x7fb0ff, 0xffd08a, 0x9ad8c0][i % 3], 0.012, 1.1));
      add(s, join(ends)); lamplight(s, [-0.35, 1.5, 0.9], 0x8fb8ff, 4, 4);
      add(s, join(cabin(true)), [2.4, 0, -6.5], -0.4, 1.2);
    },
  },
  {
    // Counted every evening. Never used.
    id: 'kaizz/habits', size: TALL, camera: { at: [-0.45, 1.55, 3.2], to: [0.02, 0.78, 0], fov: 38 },
    key: { from: [4, 5, 3], color: 0xdde6ff, power: 1.9 }, fill: { sky: 0xa8b4cc, ground: 0x2c3040, power: 0.9 },
    ...KAIZZ, from: [-0.35, 0.4], haze: 0.3, shafts: 0.7, seed: 727, exposure: 1.5, tint: 0.65,
    build(s) {
      add(s, courses(8, 5, -2.2, 4, 0.95));
      add(s, join([stone(block(3.4, 0.6, 1.6, { chamfer: 0.06, wear: 0.05, seed: 5 }), 5, { tone: 1.1 })]), [0, -0.05, 0]);
      add(s, join(spool(0.3, 0.72, BLUE, 3)), [0.12, 0.55, 0.12], 0.3);
      add(s, strand([[0.32, 0.8, 0.28], [0.62, 0.59, 0.5], [0.3, 0.57, 0.68], [-0.3, 0.57, 0.6], [-0.62, 0.57, 0.3], [-1.6, 0.7, -0.7]], BLUE, 0.014));
      // A sleeve that has been coming off for weeks, a needle, and a tally on the stone.
      add(s, join([cloth(limb([[0, 0.08, 0], [0.3, 0.1, 0.05], [0.62, 0.07, -0.02]], [0.13, 0.12, 0.1], { sides: 9, rings: 12, flat: 0.5 }), 0x3c5a72, 4), ...[0, 1, 2, 3].map((i) => paint(limb([[0.04, 0.12, -0.1 + i * 0.06], [-0.09 - (i % 2) * 0.05, 0.05, -0.1 + i * 0.07]], [0.006, 0.004], { sides: 4, rings: 3 }), 0xd8ccb4))]), [0.72, 0.55, 0.32], -0.6);
      add(s, join(Array.from({ length: 24 }, (_, i) => paint(box(0.014, 0.006, 0.13), 0x1a2030).translate(-1.1 + i * 0.04 + Math.floor(i / 5) * 0.05, 0.552, 0.7))));
      add(s, join(PIECES.cup(0xb8a888)), [-0.62, 0.55, -0.1], 0.6, 1.5);
      logs(s, [-1.35, 0.05, -1.3], 1.3, 14);
    },
  },
  {
    // Too tight.
    id: 'kaizz/reflection', size: WIDE, camera: { at: [0, 1.35, 8.2], to: [0, 1.6, 0], fov: 36 },
    key: { from: [-5, 7, 6], color: 0xf0ecff, power: 3.2 }, fill: { sky: 0xb0b4d8, ground: 0x283050, power: 1.1 },
    ...KAIZZ, wash: 0x5c6494, light: 0xd0dcff, from: [0, 0.25], haze: 0.45, shafts: 1.7, seed: 733, exposure: 1.35, tint: 0.55,
    async build(s) {
      add(s, join([-3, -2, -1, 0, 1, 2, 3].map((i) => ash(block(2.0, 0.5, 3.0 + (i % 2) * 0.6, { chamfer: 0.12, wear: 0.12, seed: 90 + i }), 90 + i).translate(i * 2.05, -0.5 - Math.abs(i) * 0.07, 0))));
      await hero(s, 'char.kaizz', [-1.85, 0, 0.5], 1.45, { clip: 'idle', t: 0.6, k: 1.2 });
      actor(s, 'enemy.echo', [1.9, 0, 0.4], -1.4, 1.2);
      // Two warps drawn between them: one eased, one pulled so hard that it bows.
      add(s, join(Array.from({ length: 5 }, (_, i) => strand([[-1.3, 1.0 + i * 0.12, 0.7], [-0.7, 0.88 + i * 0.13, 0.72], [-0.05, 0.98 + i * 0.12, 0.7]], 0x7fb0ff, 0.012, 1.1))));
      add(s, join(Array.from({ length: 5 }, (_, i) => strand([[0.1, 1.0 + i * 0.12, 0.7], [0.7, 1.2 + i * 0.03, 0.7], [1.35, 1.02 + i * 0.12, 0.7]], 0xc8a8ff, 0.012, 1.1))));
      stars(s, Array.from({ length: 50 }, (_, i) => [((i * 0.618) % 1 - 0.5) * 16, ((i * 0.38) % 1) * 7 - 1, -4 - (i % 5), 0.02 + (i % 3) * 0.012] as const), 0xc8d4ff, 1.2);
      lamplight(s, [0, 1.6, 1.8], 0xb0b8ff, 6, 5);
    },
  },
  {
    // On a nail, low enough for a child to reach.
    id: 'kaizz/thimble', size: TALL, camera: { at: [0.45, 0.95, 2.35], to: [0.02, 0.88, 0], fov: 38 },
    key: { from: [-3, 4, 4], color: 0xffecd4, power: 2.7 }, fill: { sky: 0xb0bccc, ground: 0x383848, power: 0.95 },
    ...KAIZZ, from: [0.6, -0.3], haze: 0.2, shafts: 0.4, seed: 739, exposure: 1.45, tint: 0.6,
    build(s) {
      ground(s, 0x7c7a80, 0.01);
      add(s, courses(5, 3, -0.18, 14, 1.05));
      add(s, join([iron(limb([[0, 1.24, -0.1], [0, 1.27, 0.24]], [0.024, 0.02], { sides: 7, rings: 1 }), 3, { tone: 1.4 }), iron(turned([[0, 0], [0.045, 0], [0.05, 0.02], [0, 0.03]], 10).rotateX(Math.PI / 2), 3, { tone: 1.5 }).translate(0, 1.27, 0.23)]));
      const dimples = Array.from({ length: 48 }, (_, i) => { const row = Math.floor(i / 12), a = ((i % 12) / 12) * Math.PI * 2 + (row % 2) * 0.26, r = 0.196 - row * 0.012; return paint(blob([0.014, 0.014, 0.014], { detail: 1, lump: 0 }), 0x4a3820).translate(Math.sin(a) * r, 0.2 + row * 0.055, Math.cos(a) * r); });
      add(s, put(join([brass(turned([[0.235, 0], [0.255, 0.02], [0.235, 0.05], [0.222, 0.06], [0.2, 0.22], [0.165, 0.4], [0.1, 0.47], [0, 0.49]], 28), 3, 1.35), paint(turned([[0.22, 0.01], [0.19, 0.2], [0, 0.42]], 20), 0x2a1f14), ...dimples]), [0, 0, 0], [0.2, 0, 0.16]), [0.02, 0.62, 0.16]);
      add(s, strand([[0.0, 1.27, 0.2], [-0.09, 1.16, 0.2], [-0.05, 1.05, 0.2], [0.06, 1.08, 0.22], [0.02, 1.26, 0.2]], BLUE, 0.013));
      // Marks where it used to hang, higher.
      add(s, join([paint(turned([[0, 0], [0.025, 0]], 8).rotateX(-Math.PI / 2), 0x18141c).translate(0.05, 1.75, 0.01), paint(turned([[0, 0], [0.02, 0]], 8).rotateX(-Math.PI / 2), 0x18141c).translate(-0.08, 1.52, 0.01)]));
      add(s, join([...boot(-0.62, 0.35), ...boot(-0.42, 0.42)].map((g) => put(g, [0, 0, 0], [0, 0, 0], 0.72)))); logs(s, [1.15, 0, 0.45], 0.9, 6);
    },
  },
  {
    // Folded along the old lines and put beside the blue thread.
    id: 'kaizz/name', size: TALL, camera: { at: [-0.55, 1.75, 3.7], to: [0.05, 0.95, 0], fov: 40 },
    key: { from: [-4, 6, 4], color: 0xdce6ff, power: 2.3 }, fill: { sky: 0xa8b8d0, ground: 0x2c3444, power: 0.95 },
    ...KAIZZ, light: 0xffe0a8, from: [0.3, 0.3], haze: 0.25, shafts: 0.8, seed: 745, exposure: 1.45, tint: 0.6,
    build(s) {
      ground(s, 0x74747e, 0.01);
      add(s, join([...table(2.4, 1.2, 0.8, 5, 1.1)]), [-0.15, 0, 0.5]);
      add(s, join([cloth(block(0.72, 0.05, 0.5, { chamfer: 0.02, wear: 0.02, seed: 3 }), 0xd8ceb8, 3), cloth(block(0.7, 0.05, 0.48, { chamfer: 0.02, wear: 0.02, seed: 4 }), 0xd0c4ac, 4).translate(0.01, 0.05, 0), cloth(block(0.68, 0.045, 0.46, { chamfer: 0.02, wear: 0.02, seed: 5 }), 0xdcd2bc, 5).translate(-0.01, 0.1, 0), ...scrawl(0.44, 0.12, 6, 0x2a62c8, { slant: 0.3, weight: 0.014 }).map((g) => put(g, [-0.22, 0.152, 0.06], [-Math.PI / 2, 0, 0]))]), [-0.3, 0.8, 0.62], 0.15, 1.05);
      add(s, join(spool(0.15, 0.36, BLUE, 3)), [0.42, 0.8, 0.42]);
      add(s, join([paper(box(0.42, 0.012, 0.28), 3, 1.15), paper(sheet(2, 2, (u, v) => [(u - 0.5) * 0.42 * (1 - v), 0.012 + v * 0.16, -0.14 - v * 0.05]), 4, 1.05)]), [0.5, 0.8, 0.86], -0.35);
      // Supper, seen through the door.
      add(s, join(surround(1.7, 2.5, 940, (g, k) => stone(g, k, { tone: 0.95 }))), [0.75, 0, -2.4]);
      for (const x of [-3.0, 4.4]) add(s, courses(3.6, 4.5, 0, Math.round(20 + x), 0.85), [x, 0, -2.5]);
      add(s, courses(5, 1.8, 0, 33, 0.85).translate(0, 2.9, 0), [0.75, 0, -2.6]);
      add(s, lit(box(6, 5, 0.05), 0xffdca4, 1.02), [0.75, 0, -5.4]);
      add(s, join([...table(1.5, 0.6, 0.75, 6, 0.6), ...person([-0.55, 0, -0.35], 0.9, 1.0, 941, 0x3a2c28), ...person([0.1, 0, -0.5], 0, 1.05, 942, 0x3c3040, { long: true }), ...person([0.62, 0, -0.3], -0.8, 0.95, 943, 0x2f3a3a)]), [0.8, 0, -3.8]);
      lamplight(s, [0.75, 1.5, -1.7], 0xffcf90, 9, 6);
    },
  },
  // ------------------------------------------------------------------ Brann
  {
    // He opened the halls at dawn.
    id: 'brann/origin', size: TALL, camera: { at: [0.6, 1.25, 6.4], to: [0, 1.95, 0], fov: 44 },
    key: { from: [-3, 7, 6], color: 0xffe8c8, power: 2.0 }, fill: { sky: 0xb8a890, ground: 0x34281e, power: 0.95 },
    ...BRANN, light: 0xffe8b8, from: [0, 0.05], haze: 0.7, shafts: 2.2, seed: 753, exposure: 1.4, tint: 0.55,
    async build(s) {
      ground(s, 0x8a7a68, 0.01);
      add(s, join(surround(2.6, 4.0, 950, (g, k) => stone(g, k, { tone: 1.05 }))), [0, 0, -1.6], 0, 1.0);
      for (const q of [-1, 1]) add(s, courses(4, 6, 0, 40 + q, 0.95), [q * 4.05, 0, -1.7]);
      add(s, courses(8, 2, 0, 44, 0.95), [0, 4.7, -1.8]);
      add(s, join(doorLeaf(1.3, 4.0, 951, 1.1)), [-1.3, 0, -1.5], -1.25); add(s, put(join(doorLeaf(1.3, 4.0, 952, 1.1)), [0, 0, 0], [0, Math.PI, 0]), [1.3, 0, -1.5], 0.95);
      add(s, lit(box(2.8, 4.6, 0.05), 0xfff0c8, 1.12), [0, 0, -2.6]);
      await hero(s, 'char.brann', [0.35, 0, 0.6], Math.PI + 0.25, { clip: 'idle', t: 0.5, k: 1.12 });
      add(s, join(ringOfKeys([0, 0, 0], 0.17, 11, 1)), [0.98, 1.0, 0.75], 0.5, 1.1);
      lamplight(s, [0, 2.2, -0.6], 0xffe2b0, 12, 7);
    },
  },
  {
    // This door, please. Then this one.
    id: 'brann/order', size: TALL, camera: { at: [-0.3, 1.5, 6.6], to: [0.1, 1.55, -2], fov: 46 },
    key: { from: [2, 8, 6], color: 0xffe2bc, power: 2.3 }, fill: { sky: 0xb0a090, ground: 0x2a2019, power: 0.85 },
    ...BRANN, from: [0.05, 0.15], haze: 0.9, shafts: 0.9, seed: 759, exposure: 1.4,
    async build(s) {
      ground(s, 0x7a6c5e, 0.01);
      for (const q of [-1, 1]) for (let i = 0; i < 6; i++) {
        const z = 2.2 - i * 2.3, t = -q * Math.PI / 2;
        add(s, join([...surround(1.0, 2.1, 960 + i, (g, k) => stone(g, k, { tone: 1.05 })), ...doorLeaf(1.0, 2.1, 970 + i, 0.95).map((g) => g.translate(-0.5, 0, -0.05)), iron(torus(0.1, 0.03, 6, 16), 3, { tone: 1.3 }).translate(0.3, 0.98, 0.1), iron(block(0.24, 0.26, 0.09, { chamfer: 0.02, wear: 0.01, seed: 1 }), 2, { tone: 1.3 }).translate(0.3, 0.72, 0.09), paint(box(0.3, 0.12, 0.04), 0x0c0806).translate(0, 1.6, 0.02)]), [q * 2.1, 0, z], t);
        add(s, courses(1.4, 5, 0, 50 + i, 0.9), [q * 2.3, 0, z - 1.15], t);
        add(s, stone(limb([[q * 2.2, 3.1, 0], [q * 1.4, 4.2, 0], [0, 4.7, 0]], [0.2, 0.18, 0.18], { sides: 6, rings: 10 }), i), [0, 0, z - 1.15]);
      }
      await hero(s, 'char.brann', [0.85, 0, 1.6], 1.9, { clip: 'idle', t: 0.3, k: 1.08 });
      // The king beside him, pleasant, and nothing you could describe.
      add(s, join([cloth(turned([[0, 0], [0.55, 0], [0.42, 0.5], [0.27, 1.1], [0.31, 1.5], [0.16, 1.68], [0, 1.68]], 16, { wobble: 0.1, seed: 5 }), 0x6a3040, 5), cloth(limb([[0.26, 1.48, 0], [0.5, 1.3, 0.25], [0.86, 1.36, 0.42]], [0.1, 0.085, 0.07], { sides: 8, rings: 8 }), 0x6a3040, 6), cloth(limb([[-0.27, 1.48, 0], [-0.34, 1.1, 0.08], [-0.26, 0.86, 0.2]], [0.1, 0.085, 0.07], { sides: 8, rings: 8 }), 0x6a3040, 7), paint(blob([0.12, 0.155, 0.13], { detail: 2, lump: 0 }), 0xe8dcc4).translate(0, 1.86, 0.02), ...circlet([0, 1.96, 0.02], 0.15)]), [-0.75, 0, 1.2], 0.35, 1.05);
      add(s, join(candle(0, 0, 0, 0.06, 0.24, 3)), [-1.75, 1.55, 1.1]); lamplight(s, [0, 2.8, 2.4], FIRE, 9, 7); lamplight(s, [0, 2.4, -4], FIRE, 9, 8);
    },
  },
  {
    // The register said empty. It was in his writing.
    id: 'brann/lullaby', size: WIDE, camera: { at: [-1.2, 1.6, 8.4], to: [0.1, 1.5, 0], fov: 38 },
    key: { from: [-5, 7, 5], color: 0xdce8f0, power: 1.7 }, fill: { sky: 0x98a4a8, ground: 0x241e1a, power: 0.8 },
    ...BRANN, wash: 0x6f6a60, light: 0xd8f0dc, from: [0.42, 0.05], haze: 0.45, shafts: 1.4, seed: 765, exposure: 1.4, tint: 0.55,
    async build(s) {
      ground(s, 0x74706a, 0.015);
      add(s, courses(7.6, 5.4, 0, 60, 0.85), [-3.9, 0, -1.2]); add(s, courses(4.6, 5.4, 0, 61, 0.85), [4.9, 0, -1.2]); add(s, courses(3, 2.6, 0, 62, 0.85), [1.3, 2.9, -1.2]);
      add(s, join(surround(1.5, 2.5, 980, (g, k) => stone(g, k, { tone: 1.1 }))), [1.35, 0, -1.0]); add(s, join(doorLeaf(1.5, 2.5, 981, 0.95)), [0.6, 0, -0.85], -1.9);
      // Inside: a bed, and somebody who is only the memory of trying.
      add(s, courses(5, 4, 0, 63, 0.7), [1.5, 0, -4.4]); add(s, join(bed(6, 0x6a5a4a, true)), [2.1, 0, -3.0], 0.5);
      add(s, join([lit(turned([[0, 0.02], [0.3, 0.05], [0.24, 0.5], [0.17, 0.95], [0.2, 1.28], [0.1, 1.44], [0, 1.45]], 14, { wobble: 0.1, seed: 3 }), 0xc8f0d4, 1.08), lit(blob([0.11, 0.14, 0.12], { detail: 2, lump: 0 }), 0xd8f8e0, 1.12).translate(0, 1.6, 0.02), ...[-1, 1].map((q) => lit(limb([[q * 0.19, 1.3, 0], [q * 0.25, 1.0, 0.14], [q * 0.06, 0.92, 0.28]], [0.06, 0.055, 0.04], { sides: 7, rings: 7 }), 0xc8f0d4, 1.08))]), [1.2, 0, -2.4], -0.4, 1.05);
      add(s, join([0, 1, 2].map((i) => strand([[1.0, 1.75 + i * 0.1, -2.1], [0.6, 2.0 + i * 0.12, -1.5], [0.1, 1.85 + i * 0.14, -0.6], [-0.5, 2.1 + i * 0.13, 0]], 0xc8f0d4, 0.009, 1.05))));
      lamplight(s, [1.2, 1.7, -1.3], 0xc0f0d0, 12, 6);
      await hero(s, 'char.brann', [-0.85, 0, 0.7], 2.15, { clip: 'idle', t: 0.9, k: 1.2 }); lamplight(s, [-1.7, 1.2, 1.9], FIRE, 8, 5);
      add(s, join([...table(0.9, 0.5, 0.95, 5, 0.9), paper(box(0.5, 0.05, 0.36), 3, 1.1).translate(0, 0.95, 0), ...[0, 1, 2, 3].flatMap((i) => scrawl(0.38 - (i % 2) * 0.1, 0.035, 20 + i * 3, 0x140e0a, { weight: 0.005 }).map((g) => put(g, [-0.2, 1.005, -0.1 + i * 0.07], [-Math.PI / 2, 0, 0])))]), [-3.4, 0, 0.4], 0.3);
      for (const x of [-5.6, -4.6]) add(s, join(candle(0, 0, 0, 0.07, 0.3, 4)), [x, 0, 0.4]);
    },
  },
  {
    // Lantern low, chain open.
    id: 'brann/portrait', size: TALL, camera: { at: [-0.7, 1.05, 4.6], to: [0.05, 1.4, 0], fov: 38 },
    key: { from: [-2.5, 4, 5], color: 0xffecd4, power: 3.7 }, fill: { sky: 0xd0c0a8, ground: 0x4c3c2c, power: 1.5 },
    ...BRANN, from: [0.2, 0.42], haze: 0.35, shafts: 1.4, seed: 771, exposure: 1.5, tint: 0.65,
    async build(s) {
      ground(s, 0x6c6054, 0.01, 12);
      await hero(s, 'char.brann', [0, 0, 0], -0.2, { clip: 'run', t: 0.12, over: 'strike', ot: 0.15, face: 'expr_determined', k: 1.05 });
      const arc = Array.from({ length: 15 }, (_, i): Vec3 => { const a = -0.5 + i * 0.27; return [Math.cos(a) * 1.75, 1.05 - Math.sin(a * 1.05) * 0.5, Math.sin(a) * 0.95 - 0.15]; });
      add(s, join(arc.slice(1).flatMap((p, i) => chain(arc[i], p, 0.055)))); 
      lamplight(s, [-0.6, 0.9, 1.2], FIRE, 6, 5);
      add(s, join(surround(2.4, 3.4, 990, (g, k) => stone(g, k, { tone: 0.9 }))), [0.3, 0, -5.2], 0, 1.2);
    },
  },
  {
    // She hung there most of an hour so that he would knock on her.
    id: 'brann/habits', size: TALL, camera: { at: [-0.9, 1.45, 5.4], to: [0.1, 1.45, 0], fov: 41 },
    key: { from: [-4, 7, 5], color: 0xffeccf, power: 3.2 }, fill: { sky: 0xc8b8a0, ground: 0x3a2e24, power: 1.1 },
    ...BRANN, light: 0xffe4b0, from: [0.15, 0.2], haze: 0.4, shafts: 1.2, seed: 777, exposure: 1.4, tint: 0.65,
    async build(s) {
      ground(s, 0x8a7c6a, 0.01);
      add(s, join(surround(1.7, 2.7, 1000, (g, k) => stone(g, k, { tone: 1.08 }))), [0.65, 0, -0.9]);
      add(s, courses(4, 5, 0, 70, 0.95), [-3.05, 0, -1.0]); add(s, courses(3.2, 5, 0, 71, 0.95), [3.4, 0, -1.0]); add(s, courses(3.4, 2.2, 0, 72, 0.95), [0.7, 3.15, -1.0]);
      add(s, join(doorLeaf(1.7, 2.7, 1001, 1.1)), [-0.2, 0, -0.95], 1.35);
      add(s, lit(box(4, 5, 0.05), 0xc8a070, 0.6), [0.8, 0, -4]);
      const sefa = await hero(s, 'char.sefa', [0.78, 2.72, -0.55], -0.5, { clip: 'idle', t: 0.8, face: 'expr_joy', k: 0.98 }); sefa.rotation.set(0, -0.6, Math.PI);
      await hero(s, 'char.brann', [-0.45, 0, 0.55], 2.0, { clip: 'select', t: 0.55, k: 1.1 });
      lamplight(s, [0.6, 1.8, 0.6], 0xffdca8, 5, 5);
    },
  },
  {
    // Heights, as one draws for a growing child. And a key, nearly right.
    id: 'brann/tally', size: TALL, camera: { at: [0.5, 1.15, 3.0], to: [0.0, 1.0, 0], fov: 42 },
    key: { from: [-4, 3, 3], color: 0xffe4c0, power: 2.6 }, fill: { sky: 0xa8a098, ground: 0x2c241c, power: 0.85 },
    ...BRANN, from: [-0.6, -0.1], haze: 0.15, shafts: 0.3, seed: 783, exposure: 1.4, tint: 0.55,
    build(s) {
      ground(s, 0x74685a, 0.01);
      add(s, plaster(block(6, 4, 0.3, { chamfer: 0.02, wear: 0.05, seed: 4 }), 4, 1.05), [0, 0, -0.35]);
      const c = 0x120c08;
      for (let i = 0; i < 9; i++) { const y = 0.72 + i * 0.098 + (i % 2) * 0.012; add(s, join([paint(box(0.34 + (i % 3) * 0.04, 0.012, 0.012), c).translate(-0.42, y, -0.17), ...scrawl(0.22, 0.045, 30 + i * 3, c, { weight: 0.006 }).map((g) => g.translate(-0.16, y - 0.01, -0.165))])); }
      // The key, scratched with a spoon: its last two teeth are missing.
      const line = (a: Vec3, b: Vec3, r = 0.011): Geo => paint(limb([a, b], [r, r * 0.7], { sides: 4, rings: 1 }), c);
      add(s, join([paint(torus(0.085, 0.012, 4, 20), c).translate(0.42, 1.32, 0), line([0.42, 1.235, 0], [0.42, 0.78, 0]), line([0.455, 1.235, 0], [0.455, 0.78, 0]), line([0.42, 0.78, 0], [0.455, 0.78, 0]), line([0.455, 0.82, 0], [0.55, 0.82, 0]), line([0.455, 0.86, 0], [0.53, 0.86, 0], 0.009)]), [0, 0, -0.165], 0, 1);
      add(s, join([...bed(5, 0x5c5044, true)]), [-1.15, 0, 0.55], 0.0);
      add(s, join([put(iron(blob([0.05, 0.012, 0.035], { detail: 1, lump: 0 }), 3, { tone: 1.6 }), [0, 0.012, 0]), iron(limb([[0.04, 0.012, 0], [0.24, 0.02, 0.02]], [0.012, 0.014], { sides: 5, rings: 2 }), 3, { tone: 1.6 })]), [0.5, 0, 0.45], 0.4, 1.4);
      add(s, join([iron(turned([[0.1, 0], [0.11, 0.03], [0.09, 0.05]], 10), 2, { tone: 1.4 }), lit(blob([0.055, 0.08, 0.055], { detail: 1, lump: 0 }), 0xffd08a, 1.5).translate(0, 0.14, 0), ...[0, 1, 2, 3].map((i) => iron(limb([[Math.cos(i * 1.57) * 0.095, 0.04, Math.sin(i * 1.57) * 0.095], [Math.cos(i * 1.57) * 0.085, 0.28, Math.sin(i * 1.57) * 0.085], [0, 0.36, 0]], [0.01, 0.01, 0.01], { sides: 4, rings: 4 }), i, { tone: 1.4 }))]), [0.12, 0, 0.55], 0, 1.35); lamplight(s, [0.12, 0.55, 0.75], FIRE, 2.6, 4);
    },
  },
  {
    // His own first attempt, thrown away because a link had come out crooked.
    id: 'brann/first_link', size: TALL, camera: { at: [-0.35, 2.3, 2.5], to: [0, 0.1, 0.1], fov: 36 },
    key: { from: [-4, 5, 2], color: 0xffe8c8, power: 3.1 }, fill: { sky: 0xb8a894, ground: 0x30261e, power: 0.95 },
    ...BRANN, from: [0.6, 0.6], haze: 0.05, shafts: 0.2, seed: 789, exposure: 1.4, tint: 0.6,
    build(s) {
      add(s, walnut(block(6, 0.4, 5, { chamfer: 0.02, wear: 0.02, seed: 4 }), 4, 1.05), [0, -0.4, 0]);
      const link = (i: number, r = 0.13): Geo => iron(torus(r, r * 0.26, 7, 20).scale(0.72, 1.3, 1), i, { tone: 1.55 });
      const path = (t: number): Vec3 => { const a = t * 5.4; return [Math.cos(a) * (0.35 + t * 0.55) + 0.1, 0.05, Math.sin(a) * (0.3 + t * 0.5) - 0.05]; };
      for (let i = 1; i < 21; i++) { const p = path(i / 20), q = path((i + 0.5) / 20), a = Math.atan2(q[0] - p[0], q[2] - p[2]); add(s, put(link(i), [0, 0, 0], [Math.PI / 2, 0, 0]), [p[0], i % 2 ? 0.05 : 0.09, p[2]], a); }
      // The first one, bent out of true.
      add(s, put(iron(limb(Array.from({ length: 13 }, (_, i): Vec3 => { const a = (i / 12) * Math.PI * 2; return [Math.cos(a) * 0.12 + 0.05 * Math.sin(a * 2 + 0.6), Math.sin(a) * 0.19 + 0.03 * Math.cos(a * 3), 0.025 * Math.sin(a * 2)]; }), Array(13).fill(0.037), { sides: 7, rings: 36 }), 3, { tone: 3.2 }), [0, 0, 0], [Math.PI / 2, 0, 0.3]), [0.08, 0.07, 0.12], 0.9, 1.5);
      add(s, put(join([walnut(limb([[0, 0, 0], [0.75, 0.02, 0]], [0.04, 0.05], { sides: 8, rings: 2 }), 5), iron(block(0.16, 0.36, 0.17, { chamfer: 0.03, wear: 0.02, seed: 2 }), 5, { tone: 1.4 }).translate(-0.02, -0.18, 0)]), [0, 0, 0], [Math.PI / 2, 0, 0]), [-1.1, 0.1, 0.85], 0.5);
      add(s, join(ringOfKeys([0, 0, 0], 0.16, 5, 1)).rotateX(-Math.PI / 2), [0.62, 0.05, -0.72], 2.4, 1.0);
      lamplight(s, [0.9, 1.2, 0.9], FIRE, 2.6, 4);
    },
  },
  {
    // It fits the last door in the prison, and only from the outside.
    id: 'brann/last_key', size: TALL, camera: { at: [-0.35, 0.95, 3.2], to: [0.05, 0.92, 0], fov: 38 },
    key: { from: [-3, 5, 4], color: 0xffe8cc, power: 2.1 }, fill: { sky: 0xb0a090, ground: 0x3a2c20, power: 0.85 },
    ...BRANN, light: 0xffc880, from: [0.05, -0.25], haze: 0.25, shafts: 0.9, seed: 795, exposure: 1.45, tint: 0.65,
    build(s) {
      ground(s, 0x74685c, 0.01);
      add(s, courses(6, 4, -1.5, 80, 0.85));
      logs(s, [0.05, 0, -0.15], 1.35, 5);
      add(s, put(join(key(0.66, [1, 0.6, 0.9], 3, 0.8)), [0, 0, 0], [0.25, 0.1, Math.PI + 0.32]), [0.12, 1.14, 0.42]);
      // The halves of the others, hung in pairs above.
      add(s, join([walnut(box(2.6, 0.1, 0.14), 4, 1.1).translate(0, 2.0, -0.75), ...Array.from({ length: 9 }, (_, i) => key(0.34 + (i % 3) * 0.05, i % 2 ? [1, 0.6] : [], i, 0.8 + (i % 4) * 0.12).slice(0, i % 2 ? 9 : 3).map((g) => put(g, [-1.1 + i * 0.275, 1.96, -0.66], [0, 0, Math.PI + (i % 3 - 1) * 0.08]))).flat()]));
      add(s, stone(block(2.6, 0.24, 1.3, { chamfer: 0.05, wear: 0.05, seed: 7 }), 7), [0.05, -0.12, -0.1]);
    },
  },
  // ------------------------------------------------------------------ Vessa
  {
    // Whoever washes the bowls knows how much goes in.
    id: 'vessa/origin', size: TALL, camera: { at: [1.05, 1.75, 5.2], to: [0.05, 1.15, 0], fov: 41 },
    key: { from: [-3, 8, 3], color: 0xffe4d4, power: 3.1 }, fill: { sky: 0xc0a8a4, ground: 0x34222a, power: 1.0 },
    ...VESSA, from: [-0.25, 0.65], haze: 0.45, shafts: 1.6, seed: 803, exposure: 1.4, tint: 0.6,
    build(s) {
      ground(s, 0x86767a, 0.01);
      add(s, courses(7, 5.5, -2.0, 90, 0.95));
      add(s, join([lit(box(0.7, 1.5, 0.04), 0xffb0a0, 1.15).translate(0, 0, 0), ...[-0.18, 0.18].map((x) => iron(box(0.05, 1.5, 0.08), 2).translate(x, 0, 0.02)), iron(box(0.7, 0.05, 0.08), 2).translate(0, 0.75, 0.02)]), [-0.75, 2.7, -1.82]);
      const bowl = (k: number, i: number): Geo[] => [brass(turned([[0, 0], [0.13, 0], [0.15, 0.03], [0.3, 0.16], [0.36, 0.27], [0.34, 0.27], [0.27, 0.16], [0, 0.07]], 22), i, 1.15)].map((g) => put(g, [0, 0, 0], [0, 0, 0], k));
      add(s, join([stone(turned([[0, 0], [0.62, 0], [0.7, 0.55], [0.78, 0.7], [0.68, 0.7], [0.6, 0.58], [0, 0.55]], 22), 3, { tone: 1.1 }), paint(turned([[0, 0.62], [0.63, 0.62]], 22), 0x6a2030)]), [0.1, 0, 0.55]);
      add(s, join(person([0.1, 0, -0.42], 0.0, 0.88, 1010, 0xa89a92, { hair: 0x1c1216, hand: [-0.14, 0.86, 0.5], left: [0.16, 0.9, 0.5], bow: 0.9 })));
      add(s, put(join(bowl(0.8, 3)), [0, 0, 0], [0.9, 0, 0.3]), [0.12, 0.74, 0.24]);
      for (let i = 0; i < 8; i++) add(s, join(bowl(0.95, i)), [1.35, i * 0.105, -0.25], i); for (let i = 0; i < 5; i++) add(s, join(bowl(0.95, i + 9)), [-1.25, i * 0.105, 0.1], i);
      add(s, put(join(bowl(0.95, 20)), [0, 0, 0], [1.25, 0, 0]), [-0.95, 0.3, 1.2], 0.5);
      add(s, join(candle(0, 0, 0, 0.07, 0.3, 3)), [1.05, 0, 0.75]); lamplight(s, [-0.5, 2.8, -0.4], 0xff9a8c, 7, 6);
    },
  },
  {
    // One drop. It answered before the prayer was over.
    id: 'vessa/heresy', size: TALL, camera: { at: [-0.4, 1.95, 2.9], to: [0.02, 1.02, 0], fov: 45 },
    key: { from: [-3, 6, 3], color: 0xffe0d4, power: 2.3 }, fill: { sky: 0xb09c9c, ground: 0x2c1a22, power: 0.9 },
    ...VESSA, light: 0xffd8c8, from: [0.05, 0.1], haze: 0.3, shafts: 2.0, seed: 809, exposure: 1.45, tint: 0.65,
    build(s) {
      ground(s, 0x5c4c54, 0.01); add(s, courses(7, 5, -1.9, 95, 0.75));
      add(s, join([stone(turned([[0, 0], [0.7, 0], [0.8, 0.45], [0.98, 0.62], [0.9, 0.64], [0.78, 0.55], [0, 0.5]], 30, { wobble: 0.02, seed: 2 }), 3, { tone: 1.15 }), paint(turned([[0, 0.58], [0.84, 0.58]], 30), 0x3c121e)]), [0.05, 0, 0]);
      add(s, ripples([0.05, 0.6, 0], [0.14, 0.27, 0.43, 0.62], 0xff8a80, 0.95));
      // The thread that was coming loose from the air, and what it did.
      add(s, strand([[1.5, 2.5, -0.9], [0.85, 1.75, -0.4], [0.25, 1.4, -0.05], [0.0, 1.22, 0.05], [-0.4, 1.35, 0.1], [-0.95, 1.05, -0.1], [-1.5, 1.35, -0.7]], 0xffb8a8, 0.016, 1.3));
      add(s, join(Array.from({ length: 9 }, (_, i) => { const a = i * 0.7; return strand([[0.02, 1.22, 0.05], [0.02 + Math.cos(a) * 0.2, 1.22 + Math.sin(a) * 0.2, 0.05], [0.02 + Math.cos(a + 0.4) * 0.4, 1.22 + Math.sin(a + 0.4) * 0.4, 0]], 0xffd0c0, 0.008, 1.3); })));
      add(s, put(lit(turned([[0, 0], [0.04, 0.03], [0.045, 0.06], [0.02, 0.12], [0, 0.17]], 12), 0xe83048, 1.1), [0, 0, 0]), [0.02, 1.38, 0.08]);
      add(s, put(join(paperHand(4, 0.3)), [0, 0, 0], [Math.PI / 2, 0, 0]), [0.04, 1.86, 0.06], 0.25, 1.1);
      lamplight(s, [0.05, 1.3, 0.7], 0xff9a8c, 3.5, 4);
    },
  },
  {
    // Even a heretic, she said, should be warm.
    id: 'vessa/coat', size: WIDE, camera: { at: [-0.4, 1.4, 8.6], to: [0.1, 1.95, 0], fov: 38 },
    key: { from: [-5, 8, 5], color: 0xe8ecff, power: 3.0 }, fill: { sky: 0xb8bccc, ground: 0x5c5864, power: 1.15 },
    ...VESSA, wash: 0x80626e, light: 0xffd0b4, from: [0.35, 0.2], haze: 0.75, shafts: 0.9, seed: 815, exposure: 1.35, tint: 0.55,
    build(s) {
      ground(s, 0xd0ccd4, 0.05);
      add(s, CITADEL_LANDMARKS['cit.gatehouse'](), [2.3, 0, -2.8], -0.12, 1.5); add(s, CITADEL_LANDMARKS['cit.bannerWall'](), [-3.6, 0, -4.2], 0.12, 1.4); add(s, CITADEL_LANDMARKS['cit.watchPost'](), [7.0, 0, -3.4], -0.3, 1.5);
      actor(s, 'enemy.hemora', [1.95, 0, 0.0], -0.95, 0.86);
      add(s, join(coat(0xe04860, 1.0, 5, 0xf0e0d0)), [0.35, 1.66, 1.3], -0.35, 1.12);
      add(s, join(person([-1.35, 0, 0.9], 1.25, 0.86, 1020, 0xb4a8a4, { hair: 0x1c1216, bow: -0.2 })));
      add(s, join(Array.from({ length: 9 }, (_, i) => paint(blob([0.09, 0.012, 0.15], { detail: 1, lump: 0 }), 0x74707c).translate(3.1 - i * 0.0 - i * 0.5, 0.03, 1.5 + (i % 2) * 0.22))));
      add(s, join(Array.from({ length: 170 }, (_, i) => lit(blob([0.022 + (i % 4) * 0.007, 0.022 + (i % 4) * 0.007, 0.02], { detail: 0, lump: 0 }), 0xffffff, 0.99).translate(((i * 0.618) % 1 - 0.5) * 11, ((i * 0.754) % 1) * 5.4, 3.4 - ((i * 0.569) % 1) * 5))));
      lamplight(s, [2.3, 2.6, 0.6], 0xffb890, 9, 6);
    },
  },
  {
    // Paid in something better.
    id: 'vessa/portrait', size: TALL, camera: { at: [0.55, 1.15, 4.4], to: [0, 1.42, 0], fov: 35 },
    key: { from: [2.5, 4, 5], color: 0xffece0, power: 3.7 }, fill: { sky: 0xdcb8bc, ground: 0x4c303a, power: 1.5 },
    ...VESSA, light: 0xffb0a4, from: [-0.1, 0.45], haze: 0.35, shafts: 1.5, seed: 821, exposure: 1.5, tint: 0.7,
    async build(s) {
      ground(s, 0x6c5860, 0.01, 12);
      await hero(s, 'char.vessa', [0, 0, 0], 0.2, { clip: 'select', t: 0.6, over: 'cast', ot: 0.12, face: 'expr_determined', k: 1.05 });
      add(s, join(Array.from({ length: 15 }, (_, i) => { const a = i * 0.42 - 0.4, r = 1.0 + (i % 3) * 0.1; return put(lit(turned([[0, 0], [0.034, 0.03], [0.036, 0.055], [0.014, 0.11], [0, 0.15]], 9), 0xf03850, 1.12), [Math.cos(a) * r, 1.45 + Math.sin(a) * 0.55 + (i % 2) * 0.1, Math.sin(a) * 0.45], [0, 0, -a - 0.6], 1 + (i % 3) * 0.35); })));
      add(s, strand(Array.from({ length: 14 }, (_, i): Vec3 => { const a = i * 0.46 - 0.4; return [Math.cos(a) * 1.05, 1.5 + Math.sin(a) * 0.55, Math.sin(a) * 0.45]; }), 0xff7080, 0.01, 1.1)); lamplight(s, [0.4, 1.6, 1.2], 0xff8a88, 4, 4);
      add(s, CITADEL_LANDMARKS['cit.bloodAltar'](), [0.2, -0.4, -7], 0, 1.3);
    },
  },
  {
    // Someone has begun to strike the lines, one at a time, with a ruler.
    id: 'vessa/ledger', size: TALL, camera: { at: [0.3, 3.1, 1.6], to: [0.0, 0.05, 0.02], fov: 45, roll: -0.07 },
    key: { from: [-4, 5, 2], color: 0xfff0e0, power: 3.2 }, fill: { sky: 0xc8b4b0, ground: 0x34242a, power: 0.95 },
    ...VESSA, from: [-0.6, 0.8], haze: 0.05, shafts: 0.1, seed: 827, exposure: 1.25, tint: 0.7,
    build(s) {
      add(s, walnut(block(7, 0.4, 6, { chamfer: 0.02, wear: 0.02, seed: 4 }), 4, 0.9), [0, -0.42, 0]);
      add(s, join([cloth(block(1.95, 0.09, 1.75, { chamfer: 0.03, wear: 0.01, seed: 2 }), 0x5c1c2a, 2), ...[-1, 1].map((q) => paper(sheet(32, 4, (t, v) => { const u = q > 0 ? t : 1 - t; return [q * u * 0.92, 0.1 + 0.055 * Math.sin(Math.min(1, u * 1.6) * Math.PI) * (1 - u * 0.4), (v - 0.5) * 1.62]; }, true), 3 + q, 1.15))]));
      const ink = 0x1c0e12, top = (x: number): number => 0.115 + 0.055 * Math.sin(Math.min(1, (Math.abs(x) / 0.92) * 1.6) * Math.PI) * (1 - (Math.abs(x) / 0.92) * 0.4);
      for (let i = 0; i < 13; i++) for (const q of [-1, 1]) {
        const x0 = q < 0 ? -0.82 : 0.12, z = -0.66 + i * 0.105, w = 0.42 + ((i * 7 + q) % 4) * 0.05;
        add(s, join(scrawl(w, 0.042, 90 + i * 3 + q, ink, { weight: 0.0055, slant: 0.2 }).map((g) => put(g, [x0, top(x0 + w / 2) + 0.012, z], [-Math.PI / 2, 0, 0]))));
        add(s, join(scrawl(0.07, 0.042, 40 + i * 2 + q, ink, { weight: 0.0055 }).map((g) => put(g, [x0 + 0.6, top(x0 + 0.62) + 0.012, z], [-Math.PI / 2, 0, 0]))));
        if (q > 0 && i < 7) add(s, lit(box(0.74, 0.006, 0.012), 0xb02038, 0.95), [x0 + 0.34, top(x0 + 0.34) + 0.022, z - 0.018]);
      }
      add(s, brass(box(1.05, 0.02, 0.13), 3, 1.3), [0.52, 0.18, 0.17], 0.02);
      add(s, join([paper(limb([[0, 0, 0], [0.2, 0.05, -0.2], [0.55, 0.06, -0.42]], [0.007, 0.05, 0.012], { sides: 5, rings: 12, flat: 0.25 }), 6, 1.1)]), [0.95, 0.12, 0.55]);
      add(s, join([paint(turned([[0, 0], [0.12, 0], [0.14, 0.06], [0.08, 0.16], [0.09, 0.19], [0, 0.17]], 16), 0x3a2a34)]), [1.3, 0, -0.55]);
      add(s, join([cloth(turned([[0, 0], [0.13, 0], [0.14, 0.05], [0.13, 0.11], [0, 0.11]], 16, { wobble: 0.04, seed: 1 }), 0xe8dece, 3), cloth(torus(0.07, 0.012, 4, 18).rotateX(Math.PI / 2).translate(0, 0.115, 0), 0xc8bca8, 3)]), [-1.25, 0, 0.75]);
    },
  },
  {
    // It was too large. I grew into it, and then I grew out of it.
    id: 'vessa/returned', size: TALL, camera: { at: [-0.7, 1.75, 4.6], to: [0.05, 1.15, 0], fov: 41 },
    key: { from: [0.5, 8, -2.5], color: 0xffc8bc, power: 3.2 }, fill: { sky: 0xd8bcc0, ground: 0x5c404a, power: 2.4 },
    ...VESSA, light: 0xffc0b0, from: [0.02, 0.6], haze: 0.35, shafts: 1.9, seed: 833, exposure: 1.4, tint: 0.65,
    build(s) {
      ground(s, 0x7e6a70, 0.01); add(s, courses(8, 6, -2.1, 100, 0.85));
      add(s, join([...surround(1.2, 2.1, 1030, (g, k) => stone(g, k, { tone: 1.1 })), lit(box(1.2, 2.2, 0.04), 0xff8c88, 1.1).translate(0, 0, -0.1), ...[-0.3, 0, 0.3].map((x) => iron(box(0.045, 2.2, 0.07), 2).translate(x, 0, 0)), ...[0.55, 1.1, 1.65].map((y) => iron(box(1.2, 0.045, 0.07), 2).translate(0, y, 0))]), [0.05, 2.0, -1.95]);
      // The seat, with its high back.
      add(s, join([walnut(block(1.5, 0.62, 1.0, { chamfer: 0.04, wear: 0.02, seed: 3 }), 3, 1.1), cloth(block(1.36, 0.12, 0.9, { chamfer: 0.05, wear: 0.02, seed: 4 }), 0x8a2438, 4).translate(0, 0.62, 0), walnut(block(1.5, 1.5, 0.16, { chamfer: 0.04, wear: 0.02, seed: 5 }), 5, 1.1).translate(0, 0.5, -0.5), ...[-1, 1].map((q) => walnut(block(0.14, 0.5, 0.95, { chamfer: 0.03, wear: 0.02, seed: 6 }), 6, 1.15).translate(q * 0.7, 0.55, 0))]), [0.05, 0, -0.1]);
      add(s, join([cloth(block(0.86, 0.11, 0.6, { chamfer: 0.04, wear: 0.02, seed: 3 }), 0xd8485e, 3), cloth(block(0.83, 0.11, 0.57, { chamfer: 0.04, wear: 0.02, seed: 4 }), 0xc83c54, 4).translate(0.01, 0.11, 0), cloth(block(0.8, 0.1, 0.55, { chamfer: 0.04, wear: 0.02, seed: 5 }), 0xd8485e, 5).translate(-0.01, 0.22, 0), cloth(limb([[-0.26, 0.34, 0.1], [0, 0.39, -0.08], [0.26, 0.34, 0.1]], [0.05, 0.07, 0.05], { sides: 8, rings: 10, flat: 0.6 }), 0xe0d0be, 6), ...[0, 1, 2, 3, 4].map((i) => paint(limb([[-0.12 + i * 0.06, 0.385, 0.0], [-0.1 + i * 0.06, 0.39, 0.05]], [0.006, 0.006], { sides: 4, rings: 1 }), 0x3c1018)), ...[-0.1, 0.05].map((z) => put(brass(blob([0.022, 0.012, 0.022], { detail: 1, lump: 0 })), [0.0, 0.33, z + 0.24]))]), [0.05, 0.74, 0.02], 0.06);
      add(s, join([paper(box(0.3, 0.008, 0.4), 3, 1.25), ...[0, 1, 2, 3].flatMap((i) => scrawl(0.2, 0.035, 50 + i * 3, 0x1c0e12, { weight: 0.005 }).map((g) => put(g, [-0.1, 0.014, -0.12 + i * 0.075], [-Math.PI / 2, 0, 0])))]), [0.22, 1.1, 0.24], -0.25);
      lamplight(s, [0.05, 2.6, -0.4], 0xff9a90, 5, 5); lamplight(s, [-1.0, 2.1, 1.9], 0xffe0cc, 9, 6);
    },
  },
  {
    // Dented on a Tuesday. It is where the buttons go now.
    id: 'vessa/bowl', size: TALL, camera: { at: [-0.25, 2.75, 2.35], to: [0.02, 0.95, 0.05], fov: 36 },
    key: { from: [-3, 5, 3], color: 0xffecd8, power: 3.0 }, fill: { sky: 0xe0ccc0, ground: 0x5c4444, power: 1.9 },
    ...VESSA, light: 0xffc890, from: [0.55, 0.1], haze: 0.15, shafts: 0.6, seed: 839, exposure: 1.4, tint: 0.7,
    build(s) {
      add(s, courses(7, 5, -1.2, 110, 0.95)); add(s, walnut(block(4.2, 0.16, 1.5, { chamfer: 0.03, wear: 0.03, seed: 3 }), 3, 1.15), [0, 0.5, 0]);
      const wall = (r: number, y: number): Vec3 => [r, y, 0];
      const profile = [wall(0, 0), wall(0.24, 0), wall(0.26, 0.05), wall(0.2, 0.1), wall(0.48, 0.3), wall(0.6, 0.56), wall(0.56, 0.57), wall(0.44, 0.32), wall(0, 0.2)];
      const g = turned(profile.map(([r, y]) => [r, y] as const), 40), p = g.getAttribute('position');
      // The dent, under the rim on the left.
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = Math.hypot(x + 0.42, (y - 0.44) * 1.1, z - 0.36); const k = Math.exp(-d * d * 20) * 0.2; p.setXYZ(i, x + 0.76 * k, y, z - 0.64 * k); }
      add(s, brass(g, 3, 1.25), [0.02, 0.66, 0.05]);
      const colors = [0xc23a4a, 0xe0c070, 0x4c74a8, 0xe8dcc8, 0x5a8a54, 0x8a5aa0, 0x3a3038];
      add(s, join(Array.from({ length: 46 }, (_, i) => { const a = i * 2.4, r = Math.sqrt((i + 0.5) / 46) * 0.41; return put(cloth(join([turned([[0, 0], [0.06, 0], [0.066, 0.014], [0.05, 0.022], [0, 0.016]], 14)]), colors[i % 7], i), [Math.cos(a) * r, 0.9 + r * 0.24 + (i % 4) * 0.022, Math.sin(a) * r + 0.05], [Math.sin(i) * 0.6, i, Math.cos(i * 3) * 0.6], 0.85 + (i % 3) * 0.25); })));
      for (const [x, z, i] of [[0.82, 0.5, 0], [0.98, 0.32, 3], [-0.75, 0.55, 2]] as const) add(s, join([cloth(turned([[0, 0], [0.06, 0], [0.066, 0.014], [0.05, 0.022], [0, 0.016]], 14), colors[i], i), ...[-1, 1].map((q) => paint(turned([[0, 0.023], [0.009, 0.023]], 6), 0x140a0e).translate(q * 0.018, 0, 0))]), [x, 0.66, z], 0, 1.4);
      add(s, join(spool(0.1, 0.24, 0xc23a4a, 3)), [-1.0, 0.66, 0.1]); logs(s, [1.7, 0.1, -0.5], 1.1, 7);
    },
  },
  {
    // Sixty of them, standing up.
    id: 'vessa/sixty', size: TALL, camera: { at: [0.3, 3.7, 7.6], to: [0, 1.0, -1.6], fov: 45 },
    key: { from: [-5, 9, 4], color: 0xffeadc, power: 3.0 }, fill: { sky: 0xc8b0b0, ground: 0x34222a, power: 1.05 },
    ...VESSA, light: 0xffe0cc, from: [0, 0.68], haze: 0.7, shafts: 1.6, seed: 845, exposure: 1.4, tint: 0.55,
    async build(s) {
      ground(s, 0x86747a, 0.01);
      add(s, join([...table(1.35, 11, 0.8, 5, 1.05), ...Array.from({ length: 10 }, (_, i) => [...candle(0, 0.8, 4.6 - i * 1.0, 0.045, 0.2, i), brass(turned([[0, 0.8], [0.1, 0.81], [0.17, 0.88], [0.15, 0.88], [0, 0.83]], 14), i, 1.1).translate(i % 2 ? 0.35 : -0.35, 0, 4.2 - i * 1.0)]).flat()]), [0, 0, -3.6]);
      let n = 0;
      for (let i = 0; i < 15; i++) for (const q of [-1, 1]) for (const row of [0, 1]) { n++; add(s, join(person([0, 0, 0], q * -0.5, 1, 1040 + n, [0xe8d4c8, 0xd8c4c4, 0xe0ccb4][n % 3], { hair: [0x8a7468, 0xc8b8ac, 0x5c4a48][(n * 5) % 3], long: n % 2 === 0 })), [q * (1.15 + row * 0.72 + (i % 2) * 0.1), 0, 1.4 - i * 0.72 - row * 0.3], 0, 0.95 + (n % 4) * 0.045); }
      // On the bench, a needle going through a hem.
      add(s, walnut(block(1.5, 0.45, 0.4, { chamfer: 0.03, wear: 0.02, seed: 3 }), 3), [0.1, 0, 2.75]);
      await hero(s, 'char.vessa', [0.1, 0.45, 2.75], Math.PI + 0.15, { clip: 'idle', t: 0.6, k: 1.02 });
      add(s, courses(16, 7, 0, 120, 0.85), [0, 0, -11]); lamplight(s, [0, 2.6, -2], 0xffd8c0, 14, 9);
    },
  },
];
