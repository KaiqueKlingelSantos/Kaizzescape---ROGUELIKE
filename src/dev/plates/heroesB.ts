import * as THREE from 'three';
import { candle, stone } from '../../render/kits/catacombKit';
import { cabin, festoon, hearthFire } from '../../render/kits/hearthStations';
import { iron } from '../../render/kits/prisonKit';
import { bay, BINDINGS, box, brass, cloth, lit, page, paper, tome, walnut } from '../../render/kits/ruinsKit';
import { ash } from '../../render/kits/voidKit';
import { blob, block, join, limb, paint, put, turned, type Vec3 } from '../../render/sculpt';
import { add, bed, chair, circlet, cushion, doorLeaf, ground, hero, lamplight, person, PIECES, scrawl, seated, sheet, stars, surround, table, TALL, torus, WIDE, type Geo, type PlateScene, type PlateStage } from './stage';

/** Sefa and Ilunë (LORE_BIBLE §6): the one who falls upward, and the one who tied the first knot. */
const SEFA = { ink: 0x0b1a1d, paper: 0xe8e0c8, wash: 0x5c8a8c, light: 0xfff0b8 } as const;
const ILUNE = { ink: 0x18120a, paper: 0xeee2c4, wash: 0x927c50, light: 0xfff0c0 } as const;
const GOLD = 0xffe09a, FIRE = 0xffb868;

const strand = (pts: Vec3[], color: number, r: number, power = 0.98): Geo => lit(limb(pts, pts.map(() => r), { sides: 5, rings: pts.length * 10 }), color, power);
const loft = (pts: Vec3[], n: number): Vec3[] => new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))).getPoints(n).map((v): Vec3 => [v.x, v.y, v.z]);
const cordOf = (pts: Vec3[], color: number, r: number, seed = 1): Geo => cloth(limb(loft(pts, pts.length * 6), Array(pts.length * 6 + 1).fill(r), { sides: 7, rings: pts.length * 14, ridge: 0.2, ridges: 3, twist: pts.length * 5 }), color, seed);
const courses = (w: number, h: number, seed: number, tone = 1): Geo => join(Array.from({ length: Math.ceil(h / 0.36) }, (_, r) => Array.from({ length: Math.ceil(w / 0.8) }, (_, c) => stone(block(0.78, 0.34, 0.3, { chamfer: 0.04, wear: 0.03, seed: seed + r * 9 + c }), seed + r * 5 + c, { tone: tone * (0.95 + ((r * 3 + c) % 4) * 0.05), dust: 0.1 }).translate(-w / 2 + 0.4 + c * 0.8 + (r % 2 ? 0.2 : -0.1), r * 0.36, 0))).flat());
/** A cloud: lumps with a flat-ish belly. */
const cloud = (seed: number, w: number): Geo[] => Array.from({ length: 9 }, (_, i) => paint(blob([w * (0.2 + ((i * 7 + seed) % 5) * 0.035), w * (0.12 + ((i * 3 + seed) % 4) * 0.022), w * 0.17], { detail: 3, lump: 0.05, seed: seed + i }), 0xf0ead8).translate((i / 8 - 0.5) * w * 1.1, Math.sin((i / 8) * Math.PI) * w * 0.12 + ((i * 5) % 3) * w * 0.02, ((i % 3) - 1) * w * 0.09));
/** His name is Abbot. */
const goat = (graze: boolean): Geo[] => {
  const coat = (g: Geo, seed = 1): Geo => cloth(g, 0xe0d8c4, seed), horn = (g: Geo): Geo => cloth(g, 0x5c4c3c);
  const head: Geo[] = [coat(limb([[0, 0, 0], [0, -0.05, 0.13], [0, -0.13, 0.26]], [0.1, 0.085, 0.05], { sides: 9, rings: 8 })), coat(limb([[0, -0.15, 0.2], [0, -0.26, 0.2], [0.01, -0.34, 0.18]], [0.03, 0.022, 0.004], { sides: 6, rings: 5 }), 3), ...[-1, 1].flatMap((q) => [horn(limb([[q * 0.04, 0.08, 0], [q * 0.07, 0.2, -0.05], [q * 0.1, 0.25, -0.17], [q * 0.12, 0.19, -0.25]], [0.026, 0.022, 0.015, 0.004], { sides: 6, rings: 12 })), coat(limb([[q * 0.08, 0.02, -0.01], [q * 0.17, 0.0, 0.0], [q * 0.22, -0.05, 0.02]], [0.028, 0.03, 0.006], { sides: 6, rings: 5, flat: 0.5 }), 2), paint(blob([0.014, 0.014, 0.014], { detail: 1, lump: 0 }), 0x14100c).translate(q * 0.075, 0.0, 0.11)])];
  return [
    coat(blob([0.21, 0.2, 0.36], { detail: 3, lump: 0.05, seed: 3 })).translate(0, 0.62, 0), coat(limb([[0, 0.7, 0.26], graze ? [0, 0.62, 0.44] : [0, 0.86, 0.38], graze ? [0, 0.42, 0.55] : [0, 1.02, 0.44]], [0.13, 0.1, 0.085], { sides: 9, rings: 8 }), 4),
    ...([[-0.11, 0.22], [0.11, 0.26], [-0.11, -0.22], [0.12, -0.26]] as const).flatMap(([x, z]) => [coat(limb([[x, 0.55, z], [x * 1.05, 0.28, z + 0.02], [x, 0.06, z]], [0.06, 0.034, 0.028], { sides: 7, rings: 6 }), 5), horn(turned([[0, 0], [0.04, 0], [0.032, 0.07], [0, 0.07]], 8)).translate(x, 0, z)]),
    coat(limb([[0, 0.72, -0.33], [0, 0.8, -0.4], [0, 0.78, -0.46]], [0.035, 0.03, 0.006], { sides: 6, rings: 5 }), 6),
    ...head.map((g) => put(g, graze ? [0, 0.38, 0.57] : [0, 1.06, 0.46], [graze ? 0.9 : 0.12, 0, 0])), put(brass(torus(0.105, 0.016, 6, 20)), graze ? [0, 0.55, 0.49] : [0, 0.92, 0.41], [graze ? 0.9 : -1.0, 0, 0]),
  ];
};
/** One knot of cord, its two ends hanging. `kind` is the hand that tied it. */
const knot = (kind: number, color: number, seed: number): Geo[] => {
  const r = 0.035;
  const over: Vec3[] = [[0, 1.0, 0], [0, 0.3, 0.02], [0.14, 0.05, 0.07], [0.02, -0.12, 0.1], [-0.14, 0.02, 0.04], [0.0, 0.14, -0.06], [0.12, 0.02, -0.04], [0.02, -0.16, 0], [0.0, -0.7, 0]];
  const bow: Vec3[] = [[0, 0.02, 0.06], [0.2, 0.16, 0.06], [0.34, 0.02, 0.05], [0.18, -0.09, 0.07], [0, 0, 0.09], [-0.2, 0.17, 0.06], [-0.34, 0.03, 0.05], [-0.18, -0.09, 0.07], [0, 0.0, 0.08]];
  const loose: Vec3[] = [[0, 1.0, 0], [0.03, 0.4, 0.05], [0.24, 0.1, 0.1], [0.1, -0.26, 0.1], [-0.2, -0.16, 0.05], [-0.18, 0.16, -0.03], [0.05, 0.2, -0.05], [0.1, -0.2, 0], [0.18, -0.75, 0.05]];
  if (kind === 0) return [cordOf(over, color, r, seed), cordOf(over.map(([x, y, z]): Vec3 => [-x * 1.1, y * 0.8 - 0.02, z + 0.03]), color, r, seed + 1)];
  if (kind === 1) return [cordOf(over, color, r, seed), cordOf(over.slice(1, 8).map(([x, y, z]): Vec3 => [x, y - 0.3, z]), color, r, seed + 1)];
  if (kind === 2) return [cordOf(loose, color, r, seed)];
  if (kind === 3) return [cordOf(over, color, r, seed), cordOf(bow, color, r * 0.85, seed + 2)];
  return [cordOf(over.map(([x, y, z], i): Vec3 => [x * (1.3 - (i % 2) * 0.5), y + (i % 3) * 0.05, z]), color, r, seed)];
};
const rays = (at: Vec3, n: number, r: number, color: number): Geo[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return strand([[at[0] + Math.cos(a) * r * 0.35, at[1] + Math.sin(a) * r * 0.35, at[2]], [at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r, at[2]]], color, 0.007, 1.2); });
const island = (s: PlateStage, n: number, seed: number): void => { add(s, join(Array.from({ length: n }, (_, i) => { const k = i - (n - 1) / 2; return ash(block(2.0, 0.5, 3.0 + (i % 2) * 0.6, { chamfer: 0.12, wear: 0.12, seed: seed + i }), seed + i).translate(k * 2.05, -0.5 - Math.abs(k) * 0.07, 0); }))); };

export const HERO_PLATES_B: readonly PlateScene[] = [
  // ------------------------------------------------------------------ Sefa
  {
    // One foot each, a bell without a clapper, and a goat.
    id: 'sefa/origin', size: TALL, camera: { at: [-0.8, 2.3, 7.4], to: [0.05, 1.55, 0], fov: 41 },
    key: { from: [-5, 8, 5], color: 0xfff4dc, power: 3.4 }, fill: { sky: 0xc8dce0, ground: 0x3a4a4c, power: 1.2 },
    ...SEFA, from: [0.25, 0.4], haze: 0.7, shafts: 1.3, seed: 903, exposure: 1.35, tint: 0.55,
    async build(s) {
      add(s, stone(turned([[0, -8], [3.4, -8], [3.2, -0.5], [3.7, -0.3], [3.7, 0], [0, 0]], 28, { wobble: 0.01, seed: 3 }), 3, { tone: 1.05 }), [0, 0, -0.6]);
      const col = [0x8a7450, 0x7c6a54, 0x947c58, 0x6e6450];
      for (let i = 0; i < 7; i++) { const a = -1.75 + i * 0.58, x = Math.sin(a) * 2.7, z = -0.6 - Math.cos(a) * 2.3; add(s, stone(turned([[0, 0], [0.3, 0], [0.27, 0.42], [0, 0.46]], 10, { wobble: 0.12, seed: i }), i), [x, 0, z]);
        add(s, join([cloth(turned([[0, 0.42], [0.26, 0.42], [0.18, 0.85], [0.21, 1.24], [0.1, 1.38], [0, 1.39]], 12, { wobble: 0.08, seed: i }), col[i % 4], i), cloth(limb([[0.02, 0.0, 0], [0.02, 0.5, 0]], [0.045, 0.06], { sides: 7, rings: 2 }), 0xb89878), cloth(limb([[-0.05, 0.6, 0.05], [-0.16, 0.42, 0.24], [-0.04, 0.32, 0.1]], [0.07, 0.055, 0.04], { sides: 7, rings: 6 }), 0xb89878, 2), cloth(blob([0.1, 0.13, 0.11], { detail: 2, lump: 0 }), 0xb89878).translate(0, 1.52, 0.01), ...[-1, 1].map((q) => cloth(limb([[q * 0.17, 1.28, 0], [q * 0.22, 1.05, 0.14], [q * 0.02, 1.12, 0.26]], [0.065, 0.055, 0.04], { sides: 7, rings: 6 }), col[i % 4], 5))]), [x, 0.44, z], a * -0.8 + 0.0, 0.95); }
      add(s, stone(turned([[0, 0], [0.42, 0], [0.36, 0.75], [0, 0.8]], 11, { wobble: 0.1, seed: 9 }), 9, { tone: 1.1 }), [0.35, 0, 0.9]);
      await hero(s, 'char.sefa', [0.35, 0.8, 0.9], -0.25, { clip: 'idle', t: 0.6, face: 'expr_joy', k: 0.98 });
      add(s, join(goat(false)), [-1.45, 0, 1.05], 0.9, 1.0);
      add(s, join([...[-1, 1].map((q) => walnut(limb([[q * 0.85, 0, 0], [q * 0.75, 2.9, 0]], [0.09, 0.08], { sides: 7, rings: 2 }), 3)), walnut(limb([[-1.0, 2.85, 0], [1.0, 2.85, 0]], [0.1, 0.1], { sides: 7, rings: 1 }), 4), brass(turned([[0.42, 0], [0.46, 0.05], [0.36, 0.25], [0.3, 0.6], [0.16, 0.78], [0, 0.8]], 18), 3, 1.1).translate(0, 1.95, 0)]), [0.4, 0, -2.0]);
      for (const [x, y, z, w] of [[-3.8, 0.2, -7, 3.6], [4.2, 1.6, -8, 4], [0.5, -1.4, -6, 5]] as const) add(s, join(cloud(Math.round(20 + x), w)), [x, y, z]);
    },
  },
  {
    // The wrong direction. She waved.
    id: 'sefa/up', size: TALL, camera: { at: [1.9, 9.2, 5.2], to: [0.05, 3.2, -0.6], fov: 50, roll: 0.08 },
    key: { from: [-5, 9, 3], color: 0xfff6e0, power: 3.4 }, fill: { sky: 0xc8e0e4, ground: 0x4c6464, power: 1.3 },
    ...SEFA, from: [-0.5, 0.75], haze: 0.75, shafts: 1.0, seed: 909, exposure: 1.35, tint: 0.55,
    async build(s) {
      // Fields far below, a road through them, and the tower she stepped from.
      add(s, paint(sheet(40, 40, (u, v) => [(u - 0.5) * 60, -9 + 0.5 * Math.sin(u * 14) * Math.sin(v * 11), (v - 0.5) * 60], true), (p, _n, out) => { const k = (Math.floor(p.x / 3.2) * 7 + Math.floor(p.z / 2.4) * 5) % 4; out.set([0x9ab08a, 0xc8bc8c, 0x86a48c, 0xb4b894][(k + 4) % 4]).multiplyScalar(0.9); }));
      add(s, stone(turned([[0, -9], [1.5, -9], [1.25, -0.2], [1.55, 0], [1.55, 0.18], [0, 0.18]], 22, { wobble: 0.01, seed: 3 }), 3, { tone: 1.1 }), [-0.5, 0, -1.6]);
      for (let i = 0; i < 8; i++) { const a = i * 0.785; add(s, join([stone(turned([[0, 0], [0.14, 0], [0.12, 0.16], [0, 0.17]], 8), i), ...person([0, 0.16, 0], 0, 0.42, 1100 + i, [0x8a7450, 0x7c6a54][i % 2], { hand: [-0.2, 1.6, 0.1] })]), [-0.5 + Math.cos(a) * 1.05, 0.18, -1.6 + Math.sin(a) * 1.05], -a + 1.2); }
      const g = await hero(s, 'char.sefa', [0.75, 5.0, 1.0], 0, { clip: 'select', t: 0.6, face: 'expr_joy', k: 1.25 }); g.rotation.set(-1.05, 0.55, 0.35);
      for (const [x, y, z, w] of [[-3.4, 1.8, 0.8, 2.6], [3.2, 0.6, -3.4, 3.2], [-3.0, -3, -5, 4]] as const) add(s, join(cloud(Math.round(20 + x), w)), [x, y, z]);
      for (let i = 0; i < 5; i++) add(s, strand([[0.2 + i * 0.22, 1.2 + (i % 3) * 0.5, 0.2 + (i % 2) * 0.4], [0.25 + i * 0.22, 3.2 + (i % 2) * 0.5, 0.5 + (i % 2) * 0.4]], 0xfffbe8, 0.008, 1.0));
    },
  },
  {
    // On a high shelf, with a cushion, between two atlases.
    id: 'sefa/shelved', size: WIDE, camera: { at: [-1.1, 1.4, 7.2], to: [0.1, 1.75, 0], fov: 38 },
    key: { from: [-5, 7, 6], color: 0xf6f0e0, power: 3.2 }, fill: { sky: 0xb8c8d0, ground: 0x2c383c, power: 2.4 },
    ...SEFA, light: 0xffe2a4, from: [0.1, 0.15], haze: 0.45, shafts: 1.1, seed: 915, exposure: 1.4, tint: 0.65,
    async build(s) {
      add(s, join([...[-0.2, 3.5].map((y, i) => walnut(block(11, 0.22, 1.5, { chamfer: 0.03, wear: 0.03, seed: 4 + i }), 4 + i, 1.15).translate(0, y, 0)), walnut(block(11, 8, 0.12, { chamfer: 0.02, wear: 0.01, seed: 6 }), 6, 0.75).translate(0, -3, -0.75), ...[-5.4, 5.4].map((x) => walnut(block(0.24, 8, 1.5, { chamfer: 0.03, wear: 0.02, seed: 7 }), 7, 1.1).translate(x, -3, 0))]));
      const atlas = (x: number, color: number, w: number, h: number, seed: number): void => { add(s, join([cloth(block(w, h, 1.15, { chamfer: 0.05, wear: 0.02, seed }), color, seed), paper(box(w * 0.78, h - 0.1, 1.17), seed).translate(0, 0.05, -0.03), ...[0.18, 0.5, 0.82].map((k) => brass(box(w + 0.02, 0.05, 1.0), seed, 1.2).translate(0, h * k, 0.1)), put(paper(box(w * 0.7, 0.42, 0.01), seed, 1.2), [0, h * 0.6, 0.585]), ...scrawl(w * 0.45, 0.09, seed, 0x18242a, { weight: 0.012 }).map((g) => put(g, [-w * 0.23, h * 0.6 + 0.16, 0.6]))]), [x, 0.02, 0]); };
      atlas(-1.55, BINDINGS[3], 0.72, 2.7, 3); atlas(1.75, BINDINGS[0], 0.8, 2.9, 4); atlas(-2.35, BINDINGS[1], 0.55, 2.4, 5); atlas(2.55, BINDINGS[2], 0.5, 2.55, 6); atlas(3.2, BINDINGS[4], 0.6, 2.2, 7); atlas(-3.05, BINDINGS[5], 0.6, 2.75, 8);
      add(s, join(cushion([0.1, 0.02, 0.05], 0.55, 0x9a4a56, 4)));
      await hero(s, 'char.sefa', [0.1, 0.42, 0.1], -0.15, { clip: 'idle', t: 1.0, k: 1.22 });
      add(s, cordOf([[-1.15, 1.05, 0.6], [-0.4, 1.32, 0.62], [0.1, 1.36, 0.62], [0.7, 1.3, 0.62], [1.3, 1.02, 0.6]], 0x7a4a30, 0.035));
      // The coastlines, corrected; and pens that came round and stayed.
      add(s, join(page([0, 0, 0], 0.62, [0.1, 0.2, 0.05], 3, true)), [1.05, 2.2, 0.75]);
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3; add(s, put(paper(limb([[-0.24, 0, 0], [0, 0.01, 0], [0.24, 0, 0]], [0.004, 0.04, 0.008], { sides: 5, rings: 8, flat: 0.3 }), i, 1.2), [0, 0, 0], [0.3, 0, a + 1.5]), [0.1 + Math.cos(a) * 1.0, 1.75 + Math.sin(a) * 0.72, 0.75]); }
      add(s, join([...[-0.28, 0.28].map((x) => walnut(limb([[x, -4, 1.35], [x, 0.35, 0.8]], [0.045, 0.045], { sides: 6, rings: 2 }), 3, 1.3)), ...[0, 1, 2, 3].map((i) => walnut(limb([[-0.28, -1.4 + i * 0.45, 1.02 - i * 0.055], [0.28, -1.4 + i * 0.45, 1.02 - i * 0.055]], [0.03, 0.03], { sides: 6, rings: 1 }), i, 1.3))]), [-3.9, 0.1, 0]);
      add(s, brass(turned([[0, 0], [0.09, 0], [0.03, 0.05], [0.025, 0.2], [0, 0.2]], 10), 3), [0.85, 0.02, 0.45]); add(s, lit(blob([0.07, 0.1, 0.07], { detail: 1, lump: 0 }), 0xffe0a0, 1.5), [0.85, 0.32, 0.45]); lamplight(s, [0.75, 0.9, 1.2], FIRE, 5, 5); lamplight(s, [-0.6, 2.5, 3.6], 0xfff0d8, 26, 9);
    },
  },
  {
    // It changes its mind about where down is.
    id: 'sefa/portrait', size: TALL, camera: { at: [0.6, 1.2, 4.6], to: [0, 1.4, 0], fov: 37 },
    key: { from: [2.5, 4, 5], color: 0xfffaf0, power: 3.7 }, fill: { sky: 0xc4e0e4, ground: 0x3c585c, power: 1.6 },
    ...SEFA, light: 0xc8f8ff, from: [-0.1, 0.4], haze: 0.3, shafts: 1.4, seed: 921, exposure: 1.5, tint: 0.65,
    async build(s) {
      ground(s, 0x587074, 0.01, 12);
      await hero(s, 'char.sefa', [0, 0.18, 0], 0.18, { clip: 'select', t: 0.65, over: 'cast', ot: 0.12, face: 'expr_joy', k: 1.05 });
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7, r = 1.15 + (i % 3) * 0.16, at: Vec3 = [Math.cos(a) * r, 1.35 + Math.sin(a) * 0.32 * (1 + (i % 2)), Math.sin(a) * 0.75];
        add(s, lit(turned([[0, -0.1], [0.05, 0], [0, 0.1]], 6).rotateZ(a), 0xb8f0ff, 1.35), at);
        add(s, strand(Array.from({ length: 5 }, (_, k): Vec3 => { const b = a - k * 0.13; return [Math.cos(b) * r, 1.35 + Math.sin(b) * 0.32 * (1 + (i % 2)), Math.sin(b) * 0.75]; }), 0x9ad8e8, 0.008, 1.05));
      }
      add(s, join([torus(1.35, 0.008, 4, 60), torus(1.02, 0.006, 4, 60)].map((g, i) => lit(g, 0xa8e0f0, 0.95).rotateX(1.35 + i * 0.3).rotateZ(0.2 - i * 0.5)))), s.scene.children[s.scene.children.length - 1].position.set(0, 1.4, 0);
      lamplight(s, [0.7, 1.8, 1.2], 0xb8f0ff, 4, 4);
    },
  },
  {
    // She pours her tea upward.
    id: 'sefa/habits', size: TALL, camera: { at: [-0.7, 1.45, 5.6], to: [0.05, 1.6, 0], fov: 42 },
    key: { from: [-4, 6, 5], color: 0xfff2dc, power: 3.2 }, fill: { sky: 0xc8dcd8, ground: 0x3c4c4c, power: 2.6 },
    ...SEFA, light: 0xffe4ac, from: [0.5, 0.0], haze: 0.35, shafts: 0.8, seed: 927, exposure: 1.4, tint: 0.65,
    async build(s) {
      ground(s, 0x84908c, 0.01); add(s, courses(8, 5, 130, 1.0), [0, 0, -1.9]);
      add(s, join([walnut(block(8, 0.16, 5, { chamfer: 0.02, wear: 0.02, seed: 3 }), 3, 1.1).translate(0, 3.35, 0), ...[-1.8, 0, 1.8].map((x) => walnut(block(0.24, 0.24, 5, { chamfer: 0.03, wear: 0.02, seed: 4 }), 4, 0.95).translate(x, 3.12, 0))]));
      const g = await hero(s, 'char.sefa', [0.45, 3.1, 0.1], 0, { clip: 'idle', t: 0.6, face: 'expr_joy', k: 1.0 }); g.rotation.set(0, 0.35, Math.PI);
      // The table is where a table is; the pot is held the right way for someone.
      add(s, join([...table(1.1, 0.7, 0.72, 4, 1.1), ...PIECES.cup(0xd8c8a8).map((h) => h.translate(0.3, 0.72, 0.1)), cloth(blob([0.17, 0.14, 0.17], { detail: 3, lump: 0 }), 0x4c7c80, 3).translate(-0.18, 0.88, 0), cloth(limb([[-0.02, 0.86, 0], [0.12, 0.96, 0], [0.15, 1.05, 0]], [0.035, 0.028, 0.02], { sides: 7, rings: 6 }), 0x4c7c80, 4), cloth(torus(0.09, 0.016, 6, 16), 0x4c7c80, 4).translate(-0.38, 0.9, 0), put(brass(blob([0.03, 0.03, 0.03], { detail: 1, lump: 0 })), [-0.18, 1.03, 0])]), [-0.75, 0, 0.35], 0.1, 1.05);
      add(s, strand(loft([[-0.58, 1.12, 0.35], [-0.5, 1.4, 0.38], [-0.28, 1.65, 0.4], [-0.12, 1.86, 0.4]], 16), 0xe8b060, 0.018, 0.98));
      add(s, put(join(PIECES.cup(0xe0d4b8)), [0, 0, 0], [Math.PI, 0, 0]), [-0.1, 2.02, 0.4], 0, 1.15);
      add(s, join(chair(5, 1.3)), [1.35, 0, 0.3], -0.6, 1.1);
      add(s, strand(loft([[0.5, 2.78, 0.12], [0.75, 2.2, 0.3], [1.15, 1.5, 0.35], [1.32, 1.12, 0.15]], 18), 0xd85868, 0.016, 0.98)); add(s, join([put(cloth(torus(0.07, 0.014, 5, 14), 0xd85868), [0.06, 0, 0], [0, 0.4, 0.5]), put(cloth(torus(0.07, 0.014, 5, 14), 0xd85868), [-0.06, 0, 0], [0, -0.4, -0.5])]), [1.32, 1.1, 0.18]);
      lamplight(s, [-1.4, 2.0, 2.6], 0xffe8cc, 24, 8);
    },
  },
  {
    // Far off, on the underside of a cloud, in excellent health.
    id: 'sefa/goat', size: TALL, camera: { at: [-0.5, 0.2, 6.6], to: [0.05, 1.5, 0], fov: 42 },
    key: { from: [-5, 2.5, 6], color: 0xfff4d8, power: 3.2 }, fill: { sky: 0xc4dce0, ground: 0xb8c8b8, power: 1.5 },
    ...SEFA, from: [-0.25, -0.55], haze: 0.5, shafts: 1.6, seed: 933, exposure: 1.35, tint: 0.55,
    build(s) {
      add(s, join(cloud(4, 5.2)), [0.1, 3.15, -0.3]);
      // Tufts of whatever grows there, hanging down.
      add(s, join(Array.from({ length: 60 }, (_, i) => { const x = (((i * 0.618) % 1) - 0.5) * 3.6, z = 0.1 + ((i * 0.377) % 1) * 0.7; return cloth(limb([[x, 2.75, z], [x + 0.03 * Math.sin(i), 2.5, z], [x + 0.1 * Math.sin(i * 2), 2.36 - (i % 4) * 0.03, z]], [0.02, 0.014, 0.003], { sides: 4, rings: 4 }), 0x86a878, i); })));
      add(s, put(join(goat(true)), [0, 0, 0], [Math.PI, 0, 0]), [0.25, 2.62, 0.55], 1.2, 1.55);
      for (const [x, y, z, w] of [[-2.8, 0.6, -4, 2.6], [2.9, -0.4, -5, 3.2], [1.6, 5.2, -4, 3]] as const) add(s, join(cloud(Math.round(20 + x), w)), [x, y, z]);
      add(s, join(cloud(9, 6)), [0.3, -2.4, -3]);
      add(s, join([stone(turned([[0, -3], [0.5, -3], [0.42, 0], [0.55, 0.06], [0, 0.1]], 12), 3)]), [-1.6, -0.9, -2.5]);
    },
  },
  {
    // The same way up as everyone else.
    id: 'sefa/level', size: WIDE, camera: { at: [-0.3, 1.35, 9.6], to: [0, 1.55, 0], fov: 36 },
    key: { from: [-5, 7, 6], color: 0xf0f4ff, power: 3.4 }, fill: { sky: 0xb4c4dc, ground: 0x2c3c54, power: 1.35 },
    ...SEFA, wash: 0x5a6c8c, light: 0xdce8ff, from: [0.05, 0.3], haze: 0.45, shafts: 1.6, seed: 939, exposure: 1.4, tint: 0.65,
    async build(s) {
      island(s, 7, 140);
      stars(s, Array.from({ length: 70 }, (_, i) => [((i * 0.618) % 1 - 0.5) * 17, ((i * 0.38) % 1) * 7 - 1, -4 - (i % 5), 0.018 + (i % 3) * 0.012] as const), 0xd0dcff, 1.2);
      await hero(s, 'char.orin', [-2.45, 0, 0.1], 0.35, { clip: 'idle', t: 0.4, k: 1.15 });
      await hero(s, 'char.brann', [-1.15, 0, 0.0], 0.25, { clip: 'idle', t: 0.9, k: 1.15 });
      await hero(s, 'char.sefa', [0.15, 0, 0.45], -0.1, { clip: 'idle', t: 0.5, face: 'expr_joy', k: 1.15 });
      await hero(s, 'char.kaizz', [1.4, 0, 0.05], -0.35, { clip: 'idle', t: 1.4, k: 1.15 });
      await hero(s, 'char.vessa', [2.6, 0, -0.1], -0.45, { clip: 'idle', t: 0.8, k: 1.15 });
      add(s, join(Array.from({ length: 9 }, (_, i) => put(ash(block(0.3 + (i % 3) * 0.15, 0.2, 0.3, { chamfer: 0.05, wear: 0.1, seed: i }), i), [((i * 0.618) % 1 - 0.5) * 11, 3.2 + (i % 4) * 0.6, -2.5 - (i % 3)], [i, i * 2, i]))));
      lamplight(s, [0.3, 2.4, 2.4], 0xe0ecff, 6, 6);
    },
  },
  {
    // In case she came home and did not want to sit alone.
    id: 'sefa/tower', size: TALL, camera: { at: [-0.4, 0.85, 5.6], to: [0.05, 2.35, -0.6], fov: 50 },
    key: { from: [-3, 2, 5], color: 0xfff0d4, power: 2.8 }, fill: { sky: 0xb0c8c8, ground: 0xb0a890, power: 2.8 },
    ...SEFA, light: 0xfff0c4, from: [0.02, 0.0], haze: 0.35, shafts: 1.7, seed: 945, exposure: 1.4, tint: 0.65,
    build(s) {
      ground(s, 0x808c88, 0.01);
      const wall: Geo[] = [];
      for (let r = 0; r < 12; r++) for (let i = 0; i < 17; i++) { const a = -1.75 + (i + (r % 2) * 0.5) * 0.21; if (Math.abs(a) < 0.24 && r > 1 && r < 9) continue; wall.push(stone(block(0.78, 0.34, 0.3, { chamfer: 0.04, wear: 0.04, seed: r * 17 + i }), r + i, { tone: 0.95 + ((r * 3 + i) % 4) * 0.05, dust: 0.12 }).applyMatrix4(new THREE.Matrix4().makeRotationY(-a).setPosition(Math.sin(a) * 3.7, r * 0.36, -Math.cos(a) * 3.7 + 0.8))); }
      add(s, join(wall)); add(s, lit(box(2.4, 3.4, 0.04), 0xfff4d0, 1.1), [0, 0.6, -5]);
      add(s, walnut(block(9, 0.16, 8, { chamfer: 0.02, wear: 0.02, seed: 3 }), 3, 1.0), [0, 4.35, -1.4]);
      const colors = [0x9a4a4c, 0x4c7a80, 0xb08c4c, 0x6a5a80, 0x7a8a54, 0xa86a4c, 0x54688c, 0x8c5468];
      // A half circle of eight, and the ninth place kept.
      for (let i = 0, n = 0; i < 9; i++) { if (i === 4) continue; const a = -1.45 + i * 0.3625; add(s, join([...cushion([0, 0, 0], 0.42, colors[n], n, -1), iron(turned([[0, 0], [0.035, 0], [0, -0.03]], 7), n).translate(0.12, -0.2, 0)]), [Math.sin(a) * 2.05, 4.33, -0.2 - Math.cos(a) * 1.9], a); n++; }
      add(s, join([...[-0.32, 0.32].map((x) => walnut(limb([[x * 1.2, 0, 0.5], [x, 4.3, -0.25]], [0.05, 0.045], { sides: 6, rings: 2 }), 3, 1.25)), ...Array.from({ length: 10 }, (_, i) => { const t = (i + 1) / 11; return walnut(limb([[-0.36, 4.3 * t, 0.5 - 0.75 * t], [0.36, 4.3 * t, 0.5 - 0.75 * t]], [0.03, 0.03], { sides: 6, rings: 1 }), i, 1.25); })]), [1.25, 0, 0.3], -0.35);
      add(s, join([iron(block(0.14, 0.09, 0.09, { chamfer: 0.02, wear: 0.02, seed: 2 }), 3, { tone: 1.4 }), walnut(limb([[0, 0.05, 0.03], [0, 0.05, 0.4]], [0.022, 0.026], { sides: 6, rings: 1 }), 3)]), [0.45, 0, 1.0], 0.7, 1.3); lamplight(s, [0, 2.0, 1.6], 0xfff0d0, 26, 9);
    },
  },
  // ------------------------------------------------------------------ Ilunë
  {
    // She reached up, took hold of the rain, and tied it.
    id: 'ilune/origin', size: TALL, camera: { at: [-0.9, 1.55, 5.2], to: [0.05, 1.5, 0], fov: 42 },
    key: { from: [4, 7, 3], color: 0xe4ecff, power: 2.0 }, fill: { sky: 0xd0ccc0, ground: 0x5c5240, power: 1.9 },
    ...ILUNE, light: 0xe8f2ff, from: [0.05, 0.45], haze: 0.3, shafts: 1.2, seed: 953, exposure: 1.45, tint: 0.6,
    build(s) {
      ground(s, 0x8c8068, 0.01);
      add(s, join([...Array.from({ length: 13 }, (_, i) => walnut(block(0.5, 3.4, 0.12, { chamfer: 0.02, wear: 0.03, seed: i }), i, 0.95 + (i % 3) * 0.08).translate(-3.2 + i * 0.52, 0, -1.7)), ...[-2.6, 0, 2.6].map((x) => walnut(limb([[x, 3.3, -1.8], [x * 0.9, 3.9, 1.8]], [0.12, 0.12], { sides: 7, rings: 2 }), 5)), ...Array.from({ length: 5 }, (_, i) => walnut(block(7, 0.08, 0.62, { chamfer: 0.02, wear: 0.03, seed: 20 + i }), 20 + i, 0.8).translate(0, 3.45 + i * 0.1, -1.5 + i * 0.66))]));
      add(s, join([...bed(5, 0x8c5a48), put(cloth(blob([0.3, 0.12, 0.62], { detail: 3, lump: 0.05, seed: 2 }), 0x8c5a48, 3), [0, 0.52, 0.12]), put(cloth(blob([0.11, 0.12, 0.14], { detail: 2, lump: 0 }), 0xc4a184), [0, 0.66, -0.7]), put(cloth(blob([0.13, 0.09, 0.15], { detail: 2, lump: 0.06 }), 0xb8b0a4), [0, 0.68, -0.77])]), [1.0, 0, -0.1], -0.5, 1.15);
      add(s, join(person([-0.35, 0, 0.35], 0.35, 0.95, 1200, 0xc8a868, { hair: 0x2c2018, long: true, hand: [-0.02, 1.86, 0.2], left: [0.12, 1.84, 0.2], bow: -0.6 })));
      const at: Vec3 = [-0.25, 1.92, 0.62];
      // The leak: straight lines of rain, until they reach her hands.
      add(s, join(Array.from({ length: 9 }, (_, i) => strand(loft([[at[0] - 0.36 + i * 0.09, 4.2, at[2] - 0.1 + (i % 3) * 0.08], [at[0] - 0.24 + i * 0.06, 2.9, at[2]], [at[0] + (i - 4) * 0.012, 2.05, at[2]], at], 14), 0xe4f0ff, 0.007, 1.15))));
      add(s, join([0, 1, 2].map((i) => lit(torus(0.075 + i * 0.012, 0.016, 6, 18), 0xf4faff, 1.4).rotateY(i * 1.05).rotateX(i * 0.6)))), s.scene.children[s.scene.children.length - 1].position.set(...at);
      add(s, join(rays(at, 12, 0.34, 0xf0f6ff))); lamplight(s, [at[0], at[1], at[2] + 0.5], 0xe4eeff, 5, 5);
      add(s, join([...PIECES.stool(), ...candle(0, 0.52, 0, 0.045, 0.16, 3), ...PIECES.cup(0xc8b48c).map((g) => g.translate(0.02, 0.52, 0.1))]), [-1.45, 0, -0.2], 0.4); lamplight(s, [-1.3, 1.1, 0.3], FIRE, 4, 4);
    },
  },
  {
    // Alone, at night, without his crown.
    id: 'ilune/visitor', size: TALL, camera: { at: [0.85, 1.6, 5.8], to: [0, 1.45, 0], fov: 42 },
    key: { from: [3, 6, 4], color: 0xffeccc, power: 2.2 }, fill: { sky: 0xb0a890, ground: 0x342a1c, power: 1.0 },
    ...ILUNE, wash: 0x8a7656, light: 0xffe0a0, from: [-0.3, 0.25], haze: 0.35, shafts: 0.6, seed: 959, exposure: 1.45, tint: 0.6,
    build(s) {
      ground(s, 0x8c7e64, 0.01);
      add(s, courses(3.2, 5, 140, 0.95), [-3.1, 0, -1.2]); add(s, courses(5.6, 5, 141, 0.95), [3.1, 0, -1.2]); add(s, courses(2.4, 2, 142, 0.95), [-0.65, 3.0, -1.2]);
      add(s, join(surround(1.5, 2.6, 1210, (g, k) => stone(g, k, { tone: 1.1 }))), [-0.7, 0, -1.1]); add(s, join(doorLeaf(1.5, 2.6, 1211, 1.05)), [-1.45, 0, -1.0], -1.7);
      add(s, paint(box(5, 5, 0.05), 0x1c1a24), [-0.7, 0, -5]); stars(s, [[-1.0, 2.3, -4.5, 0.03], [-0.4, 1.9, -4.5, 0.024], [-0.2, 2.6, -4.5, 0.03], [-1.2, 1.7, -4.5, 0.02]], 0xe8e4f4, 1.3);
      add(s, join([...person([-0.7, 0, -0.65], 0.55, 1.08, 1212, 0x7c3448, { hair: 0x3a2c24, bow: 0.9, hand: [0.08, 1.12, 0.24], left: [-0.04, 1.06, 0.26] }), cloth(turned([[0.2, 1.52], [0.33, 1.36], [0.42, 0.7], [0.52, 0.04], [0.44, 0.03]], 14, { wobble: 0.11, seed: 4 }), 0x5c2838, 4).applyMatrix4(new THREE.Matrix4().makeRotationY(0.55).setPosition(-0.75, 0, -0.73))]));
      // She does not get up. The other chair is already turned toward him.
      add(s, join([...chair(3, 1.2)]), [1.25, 0, 0.45], -1.1, 1.15);
      add(s, join(seated([1.25, 0, 0.45], -1.1, 1.05, 1213, 0xc8a868, { hair: 0x4c3c30, long: true })));
      add(s, join(chair(4, 1.2)), [0.3, 0, -0.55], 3.6, 1.1);
      add(s, join([...table(0.7, 0.55, 0.7, 5, 1.1), ...candle(0, 0.7, 0, 0.06, 0.26, 3)]), [0.85, 0, 1.2]); lamplight(s, [0.75, 1.35, 1.35], FIRE, 7, 6);
      add(s, join([...[-0.45, 0.45].map((x) => walnut(block(0.09, 1.7, 0.1, { chamfer: 0.02, wear: 0.02, seed: 3 }), 3).translate(x, 0, 0)), walnut(box(1.05, 0.09, 0.1), 4).translate(0, 1.6, 0), ...Array.from({ length: 16 }, (_, i) => cloth(limb([[-0.36 + i * 0.048, 0.4, 0], [-0.36 + i * 0.048, 1.6, 0]], [0.007, 0.007], { sides: 4, rings: 1 }), 0xe0d0a8, i))]), [2.4, 0, -0.4], -0.6, 1.1);
    },
  },
  {
    // So she gave it her face.
    id: 'ilune/keystone', size: WIDE, camera: { at: [-0.4, 1.7, 8.4], to: [0.05, 1.85, 0], fov: 38 },
    key: { from: [-5, 7, 5], color: 0xfff4dc, power: 2.6 }, fill: { sky: 0xc4bca8, ground: 0x3c3222, power: 1.05 },
    ...ILUNE, from: [0.05, 0.22], haze: 0.35, shafts: 1.7, seed: 965, exposure: 1.4, tint: 0.6,
    async build(s) {
      ground(s, 0x8c8064, 0.01);
      const c: Vec3 = [0.35, 2.25, -0.6];
      // The pattern with no way in: rings of thread, crossed, and at their middle the one thing that cannot be copied.
      add(s, join(Array.from({ length: 9 }, (_, i) => brass(torus(2.15 - i * 0.02, 0.018, 5, 72), i, 1.3).rotateY(i * 0.349).rotateX((i % 3 - 1) * 0.22))), c);
      add(s, join(Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2; return strand([[Math.cos(a) * 2.1, Math.sin(a) * 2.1, 0], [Math.cos(a + 0.7) * 1.2, Math.sin(a + 0.7) * 1.2, 0.12], [Math.cos(a + 1.1) * 0.42, Math.sin(a + 1.1) * 0.5, 0.05]], GOLD, 0.009, 1.05); })), c);
      const face = blob([0.3, 0.4, 0.15], { detail: 4, lump: 0 }), p = face.getAttribute('position');
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (z < 0) continue; const nose = Math.exp(-((x / 0.045) ** 2) - (((y + 0.02) / 0.13) ** 2)) * 0.07, eye = Math.exp(-(((Math.abs(x) - 0.12) / 0.06) ** 2) - (((y - 0.07) / 0.045) ** 2)) * 0.045, mouth = Math.exp(-((x / 0.09) ** 2) - (((y + 0.19) / 0.028) ** 2)) * 0.025; p.setZ(i, z + nose - eye + mouth); }
      add(s, join([paint(face, 0xf4e4c4), ...[-1, 1].map((q) => paint(limb([[q * 0.06, 0.065, 0.135], [q * 0.12, 0.045, 0.14], [q * 0.18, 0.07, 0.11]], [0.004, 0.01, 0.004], { sides: 4, rings: 6 }), 0x3a2a18)), paint(limb([[-0.07, -0.19, 0.15], [0, -0.2, 0.165], [0.07, -0.19, 0.15]], [0.003, 0.01, 0.003], { sides: 4, rings: 6 }), 0x5c2c20)]), [c[0], c[1], c[2] + 0.1], 0, 1.35);
      lamplight(s, [c[0] - 1.1, c[1] + 0.9, c[2] + 1.1], 0xfff0c8, 3.2, 5);
      await hero(s, 'char.ilune', [-2.0, 0, 0.9], 1.7, { clip: 'select', t: 0.6, k: 1.15 });
      // Behind it the king has a hand on the edge already.
      add(s, join(person([2.75, 0, -0.2], -1.35, 1.12, 1220, 0x6c3044, { hair: 0x3a2c24, hand: [-0.12, 1.5, 0.42], left: [0.2, 1.2, 0.38] }))); add(s, join(circlet([0, 0, 0], 0.13)), [2.77, 1.94, -0.18]);
      add(s, join([-1.2, 1.9].flatMap((x, i) => candle(x, 0, 1.6, 0.08, 0.36, i))));
    },
  },
  {
    // Two spells at once, and then one.
    id: 'ilune/portrait', size: TALL, camera: { at: [-0.45, 1.25, 4.6], to: [0, 1.45, 0], fov: 37 },
    key: { from: [-2.5, 4, 5], color: 0xfffaec, power: 3.6 }, fill: { sky: 0xe8dcb8, ground: 0x5c4c2c, power: 1.5 },
    ...ILUNE, from: [0.02, 0.5], haze: 0.3, shafts: 1.4, seed: 971, exposure: 1.45, tint: 0.65,
    async build(s) {
      ground(s, 0x7c6e50, 0.01, 12);
      await hero(s, 'char.ilune', [0, 0, 0], -0.1, { clip: 'select', t: 0.65, over: 'cast', ot: 0.12, k: 1.05 });
      for (const [x, color] of [[-0.8, 0x8fc8ff], [0.8, 0xffa060]] as const) {
        add(s, join([0, 1, 2].map((i) => lit(torus(0.24 - i * 0.055, 0.014, 5, 30), color, 1.3).rotateY(i * 0.9).rotateX(i * 0.7))), [x, 1.95, 0.45]);
        add(s, strand(loft([[x, 1.95, 0.45], [x * 0.9, 2.25, 0.35], [x * 0.35, 2.55, 0.2], [0, 2.72, 0.15]], 20), color, 0.014, 1.2)); lamplight(s, [x * 0.9, 1.6, 0.9], color, 2.6, 3);
      }
      add(s, join([lit(turned([[0, -0.2], [0.12, 0], [0, 0.2]], 8), 0xfff4d8, 1.6), ...rays([0, 0, 0], 14, 0.46, 0xfff0c8)]), [0, 2.74, 0.15]);
    },
  },
  {
    // She knows us by our knots.
    id: 'ilune/knots', size: TALL, camera: { at: [-0.15, 1.4, 3.5], to: [0.02, 1.12, 0], fov: 40 },
    key: { from: [-3, 5, 4], color: 0xfff0d4, power: 3.2 }, fill: { sky: 0xc8bca0, ground: 0x3c3222, power: 1.0 },
    ...ILUNE, from: [0.3, 0.7], haze: 0.2, shafts: 0.7, seed: 977, exposure: 1.4, tint: 0.7,
    build(s) {
      ground(s, 0x84785c, 0.01); add(s, courses(7, 4.5, 150, 1.0), [0, 0, -0.9]);
      add(s, walnut(limb([[-2.2, 2.2, 0], [2.2, 2.24, 0]], [0.06, 0.06], { sides: 8, rings: 3 }), 3, 1.15));
      // An apology, one checked twice, one that means to come undone, a neat bow; and the blue one.
      ([[-0.95, 0, 0x8c6a48], [-0.38, 1, 0x7a68a0], [0.2, 2, 0x4c9098], [0.78, 3, 0xb04858]] as const).forEach(([x, kind, color], i) => add(s, join(knot(kind, color, 10 + i)), [x, 1.28 - (i % 2) * 0.22, 0.05], 0, 0.95));
      add(s, join(knot(4, 0x2a5ce0, 20).map((g) => lit(g, 0x2c5ad8, 0.62))), [0.05, 0.62, 0.62], 0, 1.05);
      add(s, lit(cordOf([[0.05, 1.67, 0.62], [0.1, 1.95, 0.45], [0.02, 2.2, 0.1]], 0x2a5ce0, 0.037, 20), 0x2c5ad8, 0.62));
      lamplight(s, [0.5, 0.9, 1.5], 0xfff0d0, 2.5, 4);
    },
  },
  {
    // Describe somebody who does not exist yet.
    id: 'ilune/exercise', size: TALL, camera: { at: [0.25, 3.2, 1.5], to: [0.02, 0.05, 0.05], fov: 38, roll: 0.09 },
    key: { from: [-4, 5, 2], color: 0xfff2dc, power: 3.2 }, fill: { sky: 0xd0c4a8, ground: 0x3c3222, power: 0.95 },
    ...ILUNE, from: [-0.6, 0.8], haze: 0.05, shafts: 0.1, seed: 983, exposure: 1.25, tint: 0.7,
    build(s) {
      add(s, walnut(block(7, 0.4, 6, { chamfer: 0.02, wear: 0.02, seed: 4 }), 4, 0.95), [0, -0.42, 0]);
      add(s, paper(sheet(24, 30, (u, v) => [(u - 0.5) * 1.55, 0.03 + 0.09 * Math.pow(Math.abs(u - 0.5) * 2, 4) * (v > 0.5 ? 1 : 0.5) + 0.05 * Math.pow(v, 8), (v - 0.5) * 2.05], true), 3, 1.2));
      // The same hand, four slants: it was four hands.
      const slant = [0.55, 0.15, -0.25, -0.6];
      add(s, join(scrawl(0.75, 0.11, 7, 0x1c140a, { weight: 0.013, slant: 0.2 }).map((g) => put(g, [-0.6, 0.075, -0.78], [-Math.PI / 2, 0, 0]))));
      for (let i = 0; i < 12; i++) add(s, join(scrawl(i % 4 === 3 ? 0.8 : 1.18, 0.062, 60 + i * 3, 0x1c140a, { weight: 0.0085, slant: slant[Math.floor(i / 3)] }).map((g) => put(g, [-0.6, 0.07, -0.55 + i * 0.118], [-Math.PI / 2, 0, 0]))));
      // Room left at the foot, and an outline nobody filled in.
      const line = (pts: Vec3[]): Geo => paint(limb(pts, pts.map(() => 0.006), { sides: 4, rings: pts.length * 6 }), 0x5c4a30);
      add(s, join([line(Array.from({ length: 13 }, (_, i): Vec3 => { const a = (i / 12) * Math.PI * 2; return [0.45 + Math.cos(a) * 0.07, 0.085, 0.68 + Math.sin(a) * 0.085]; })), line([[0.27, 0.1, 0.96], [0.32, 0.09, 0.82], [0.41, 0.085, 0.775]]), line([[0.49, 0.085, 0.775], [0.58, 0.09, 0.82], [0.63, 0.1, 0.96]])]));
      add(s, join([paper(limb([[0, 0, 0], [0.2, 0.05, -0.2], [0.6, 0.06, -0.5]], [0.007, 0.055, 0.012], { sides: 5, rings: 12, flat: 0.25 }), 6, 1.15)]), [0.92, 0.06, 0.3]);
      add(s, paint(turned([[0, 0], [0.13, 0], [0.15, 0.06], [0.09, 0.17], [0.1, 0.2], [0, 0.18]], 16), 0x4a3c28), [1.2, 0, -0.55]);
      add(s, join([...tome([0, 0, 0], 0.55, 0.75, 0.14, 0.1, BINDINGS[2]), ...tome([0.03, 0.14, 0], 0.5, 0.68, 0.12, -0.12, BINDINGS[3])]), [-1.28, 0, -0.35]);
    },
  },
  {
    // They thought it might be Patience.
    id: 'ilune/likeness', size: TALL, camera: { at: [0.3, 1.75, 4.5], to: [0.1, 1.5, 0], fov: 39 },
    key: { from: [3.5, 4, 3.5], color: 0xfff2d8, power: 3.4 }, fill: { sky: 0xd8ccac, ground: 0x4c402a, power: 1.15 },
    ...ILUNE, light: 0xffe4b0, from: [-0.45, 0.35], haze: 0.35, shafts: 0.9, seed: 989, exposure: 1.4, tint: 0.65,
    async build(s) {
      ground(s, 0x84785c, 0.01);
      await hero(s, 'char.ilune', [-0.62, 0, -0.1], 0.45, { clip: 'idle', t: 0.6, k: 1.08 });
      // The seal, big enough to hold in two hands: a woman's profile in relief.
      const disc: Geo[] = [brass(turned([[0, -0.05], [0.5, -0.05], [0.54, 0], [0.5, 0.05], [0.44, 0.03], [0, 0.03]], 48).rotateX(Math.PI / 2), 3, 1.15), brass(torus(0.4, 0.012, 5, 48).translate(0, 0, 0.035), 3, 1.5)];
      const profile: ReadonlyArray<readonly [number, number]> = [[0.02, 0.27], [0.1, 0.24], [0.145, 0.16], [0.15, 0.09], [0.205, 0.02], [0.165, 0.0], [0.172, -0.035], [0.16, -0.05], [0.168, -0.08], [0.14, -0.13], [0.07, -0.15], [0.06, -0.25], [-0.16, -0.27], [-0.1, -0.14], [-0.17, -0.04], [-0.19, 0.1], [-0.13, 0.22]];
      const shape = new THREE.Shape(profile.map(([x, y]) => new THREE.Vector2(x, y))), relief = new THREE.ExtrudeGeometry(shape, { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 });
      relief.deleteAttribute('uv'); relief.deleteAttribute('normal');
      disc.push(brass(relief.index ? relief : relief, 3, 1.7).translate(0, 0, 0.03), ...Array.from({ length: 5 }, (_, i) => paint(limb([[0.06 - i * 0.03, 0.245 - i * 0.012, 0.085], [-0.08 - i * 0.012, 0.14 - i * 0.05, 0.09], [-0.12, -0.02 - i * 0.045, 0.085]], [0.005, 0.009, 0.004], { sides: 4, rings: 8 }), 0x4c3818)), paint(limb([[0.07, 0.085, 0.09], [0.1, 0.075, 0.092], [0.13, 0.09, 0.088]], [0.003, 0.008, 0.003], { sides: 4, rings: 5 }), 0x3c2a12));
      add(s, put(join(disc), [0, 0, 0], [-0.05, -0.18, 0]), [0.42, 1.55, 0.75], 0, 0.76);
      await hero(s, 'char.vessa', [1.2, 0, -0.55], -0.75, { clip: 'idle', t: 0.4, k: 1.05 });
      add(s, join([walnut(block(5, 1.9, 0.3, { chamfer: 0.03, wear: 0.02, seed: 4 }), 4, 0.9), ...bay(5, 1.6, 3, 6, { wood: true, gaps: 0.4 })]), [0, 0, -2.6]);
      lamplight(s, [0.3, 2.3, 2.0], 0xfff0d0, 3, 5);
    },
  },
  {
    // He moved the lantern so that it stood between them.
    id: 'ilune/voice', size: WIDE, camera: { at: [0, 1.65, 7.2], to: [0, 1.25, 0], fov: 38 },
    key: { from: [-4, 7, 3], color: 0xdce4ff, power: 1.8 }, fill: { sky: 0xb4b0a8, ground: 0x342c20, power: 0.95 },
    ...ILUNE, wash: 0x80704e, light: 0xffdc98, from: [0, 0.0], haze: 0.45, shafts: 1.0, seed: 995, exposure: 1.45, tint: 0.65,
    async build(s) {
      ground(s, 0xc8c0b0, 0.03);
      await hero(s, 'char.brann', [-1.35, -0.42, -0.3], 0.75, { clip: 'idle', t: 0.9, k: 1.08 });
      await hero(s, 'char.ilune', [1.35, -0.4, -0.3], -0.75, { clip: 'idle', t: 0.5, k: 1.08 });
      // A low wall by the fire, where people sit; the lantern on it.
      add(s, join(Array.from({ length: 9 }, (_, i) => stone(block(0.86, 0.62, 0.55, { chamfer: 0.06, wear: 0.05, seed: 160 + i }), 160 + i, { tone: 1.05, dust: 0.4 }).translate(-3.5 + i * 0.88, 0, 0.35))));
      add(s, join([iron(turned([[0, 0], [0.15, 0], [0.16, 0.04], [0.12, 0.06]], 12), 2, { tone: 1.4 }), lit(blob([0.085, 0.12, 0.085], { detail: 2, lump: 0 }), 0xffdc98, 1.7).translate(0, 0.2, 0), ...[0, 1, 2, 3].map((i) => iron(limb([[Math.cos(i * 1.57 + 0.78) * 0.13, 0.05, Math.sin(i * 1.57 + 0.78) * 0.13], [Math.cos(i * 1.57 + 0.78) * 0.12, 0.4, Math.sin(i * 1.57 + 0.78) * 0.12]], [0.012, 0.012], { sides: 5, rings: 1 }), i, { tone: 1.4 })), iron(turned([[0.17, 0.4], [0.05, 0.52], [0, 0.53]], 12), 3, { tone: 1.4 }), iron(torus(0.055, 0.012, 5, 14), 3, { tone: 1.4 }).translate(0, 0.58, 0)]), [0, 0.62, 0.35], 0, 1.15);
      lamplight(s, [0, 1.1, 0.9], FIRE, 9, 6);
      add(s, join(cabin(true)), [-4.6, 0, -4.5], 0.5, 1.15); add(s, join(cabin(true)), [4.8, 0, -4.8], -0.5, 1.15); add(s, join(hearthFire(true)), [0.1, 0, -4.6], 0, 0.9); lamplight(s, [0.1, 1.4, -3.4], FIRE, 9, 6);
      add(s, join(festoon([-3.6, 3.5, -3], [3.8, 3.5, -3.2], [0xd8b878, 0x9a6a5a])));
      add(s, join(Array.from({ length: 90 }, (_, i) => lit(blob([0.02, 0.02, 0.02], { detail: 0, lump: 0 }), 0xffffff, 0.98).translate(((i * 0.618) % 1 - 0.5) * 9, 0.7 + ((i * 0.754) % 1) * 3.6, 2.4 - ((i * 0.569) % 1) * 5))));
    },
  },
];
