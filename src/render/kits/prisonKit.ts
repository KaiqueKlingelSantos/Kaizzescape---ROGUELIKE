import * as THREE from 'three';
import { block, Hand, join, limb, noise3, paint, put, rock, surface, turned, type Paint, type Vec3 } from '../sculpt';
import { mul } from './catacombKit';
import { box, flat, lit } from './ruinsKit';

/**
 * The Prison Heart's building pieces (docs/visual-overhaul/BIOME_REDESIGN.md §10): looms and winding gear of blue-black
 * iron, thread under tension, and thread stolen from every world. Every function returns one painted geometry, origin
 * at floor level. `fine` false builds the lighter Low version. The focal pieces are in prisonLandmarks.ts.
 */
type Geo = THREE.BufferGeometry;

/** The Weave's own light. Not magenta: that is the rim of every hostile projectile. */
export const WEAVE = 0xb8ffc8;
const IRON = 0x4c4a5c, IRON_DARK = 0x24222e;
const TIMBER = 0x5a4346, TIMBER_DARK = 0x2c1f26;
const FOOT = 0x1c1624;
export const LINEN = 0xa49a98;
export const DEEP = 0x100c16;
/** Thread taken from the Forest, the Catacombs, the Citadel, the Ruins and the Void, faded: none competes with a spell. */
export const STOLEN = [0x59645a, 0x8a8078, 0x6c4e56, 0x55647c, 0x62597a] as const;

// ---------------------------------------------------------------- the vocabulary of the loom

export const iron = (g: Geo, seed: number, o: { tone?: number; foot?: number; crease?: number } = {}): Geo => paint(g, surface({
  base: mul(IRON, o.tone ?? 1), mottle: mul(IRON_DARK, o.tone ?? 1), mottleSize: 2.4, moss: 0x5f4a4c, mossCover: 0.16, edge: 0.75, foot: FOOT, footHeight: o.foot ?? 0, seed,
}), o.crease);
export const timber = (g: Geo, seed: number, tone = 1): Geo => paint(g, surface({ base: mul(TIMBER, tone), mottle: mul(TIMBER_DARK, tone), mottleSize: 4.4, edge: 0.55, seed }));
export const deep = (g: Geo): Geo => paint(g, DEEP);

/** Wound thread: a strand pale on its crown and dark where it lies against the next one. `axis` is the winding's axis. */
export const wool = (color: number, seed = 1, tone = 1): Paint => {
  const pale = new THREE.Color(mul(color, 1.12 * tone)), low = new THREE.Color(mul(color, 0.5 * tone));
  return (p, n, out) => { out.copy(low).lerp(pale, Math.min(1, 0.35 + 0.5 * noise3(p.x * 5 + 3, p.y * 17, p.z * 5 + 3, seed) + 0.3 * Math.max(0, n.y))); };
};
/** A thread through `path`: three sides are enough for something this thin. */
export const cord = (path: readonly Vec3[], r: number, color: number, o: { sides?: number; rings?: number; seed?: number } = {}): Geo => paint(limb(path, [r, r, r], { sides: o.sides ?? 3, rings: o.rings ?? (path.length - 1) * 2 }), wool(color, o.seed ?? 1), 70);
export const liveCord = (path: readonly Vec3[], r: number, strength = 0.9, o: { sides?: number; rings?: number } = {}): Geo => lit(limb(path, [r, r, r], { sides: o.sides ?? 3, rings: o.rings ?? (path.length - 1) * 2 }), WEAVE, strength);

/** Thread wound on a core, standing: `turns` ridges between y0 and y1, fuller in the middle by `belly`. */
export function winding(r: number, y0: number, y1: number, turns: number, sides: number, color: number, o: { belly?: number; seed?: number; tone?: number } = {}): Geo {
  const { belly = 0.1, seed = 1, tone = 1 } = o;
  const profile: Array<[number, number]> = [];
  for (let i = 0; i <= turns * 2; i++) {
    const t = i / (turns * 2);
    profile.push([r * (1 + belly * Math.sin(t * Math.PI)) * (i % 2 ? 1 : 0.93), y0 + (y1 - y0) * t]);
  }
  return paint(turned(profile, sides, { wobble: 0.03, seed }), wool(color, seed, tone), 24);
}

/** A flange: an iron disc with a rolled rim, lying level with its underside at `y`. */
export const flange = (r: number, y: number, h: number, sides: number, seed: number, tone = 1): Geo => iron(turned([[r * 0.1, y], [r, y], [r, y + h], [r * 0.86, y + h], [r * 0.8, y + h * 0.7], [r * 0.24, y + h * 0.7], [r * 0.2, y + h * 1.3], [0, y + h * 1.3]], sides), seed, { tone, crease: 26 });

/** Threads drawn straight up a face that looks to +z: two triangles each. `pick` colors them; null leaves a gap. */
export function warp(x0: number, x1: number, y0: number, y1: number, z: number, n: number, w: number, pick: (i: number) => number | null, seed = 1): Geo[] {
  const out: Geo[] = [];
  for (let i = 0; i < n; i++) {
    const color = pick(i);
    if (color === null) continue;
    const x = x0 + ((x1 - x0) * (i + 0.5)) / n;
    out.push(paint(flat([[x - w / 2, y0], [x + w / 2, y0], [x + w / 2, y1], [x - w / 2, y1]]), wool(color, seed + i)).translate(0, 0, z));
  }
  return out;
}

/** A toothed wheel in the XY plane, `d` deep, its axle at the origin. */
export function gear(r: number, teeth: number, w: number, d: number, seed: number, o: { spokes?: number; tone?: number; tooth?: number } = {}): Geo[] {
  const { spokes = 5, tone = 1, tooth = 0.13 } = o;
  const pos: number[] = [], idx: number[] = [];
  const n = teeth * 4;
  for (let i = 0; i < n; i++) {
    const k = i % 4, a = ((Math.floor(i / 4) + [0, 0.12, 0.42, 0.54][k]) / teeth) * Math.PI * 2;
    const q = k === 1 || k === 2 ? r : r * (1 - tooth);
    for (const [e, z] of [[q, d / 2], [q, -d / 2], [r - w, d / 2], [r - w, -d / 2]]) pos.push(Math.cos(a) * e, Math.sin(a) * e, z);
  }
  for (let i = 0; i < n; i++) {
    const a = i * 4, b = ((i + 1) % n) * 4;
    idx.push(a, a + 1, b, b, a + 1, b + 1, a + 2, a, b + 2, b + 2, a, b, a + 1, a + 3, b + 1, b + 1, a + 3, b + 3, a + 3, a + 2, b + 3, b + 3, a + 2, b + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const out = [iron(g, seed, { tone, crease: 20 })];
  for (let i = 0; i < spokes; i++) out.push(put(iron(box(w * 0.55, r - w * 0.7, d * 0.55), seed + 1 + i, { tone: tone * 0.86 }), [0, 0, 0], [0, 0, (i / spokes) * Math.PI * 2]));
  out.push(iron(turned([[0, -d * 0.8], [w * 0.95, -d * 0.8], [w * 0.95, d * 0.7], [w * 0.5, d], [0, d]], 8).rotateX(Math.PI / 2), seed + 9, { tone: tone * 1.15 }));
  return out;
}

/** A caged lamp on a bracket or a stand, `s` 1 is half a meter tall. */
export const cageLamp = (x: number, y: number, z: number, s = 1): Geo[] => [
  iron(turned([[0.16, 0], [0.16, 0.05], [0.05, 0.1], [0.12, 0.14], [0.13, 0.18]], 6), 5, { tone: 1.1 }),
  lit(turned([[0.07, 0.18], [0.11, 0.28], [0.08, 0.4], [0.03, 0.45]], 6), 0xffcc88, 1.0),
  ...[0.6, 2.7, 4.8].map((a) => iron(box(0.025, 0.34, 0.025), 6, { tone: 1.1 }).translate(Math.cos(a) * 0.13, 0.15, Math.sin(a) * 0.13)),
  iron(turned([[0.14, 0.46], [0.15, 0.5], [0.05, 0.58], [0, 0.66]], 6), 7, { tone: 1.1 }),
].map((g) => put(g, [x, y, z], [0, 0, 0], s));

// ---------------------------------------------------------------- repeated pieces

/** One bay of a loom: plinth, posts, a beam, and a warp drawn tight over the dark. Broken: the warp is cut and hangs. */
export function wallHigh(broken: boolean, fine: boolean): Geo {
  const s = broken ? 340 : 301, wear = fine ? 0.018 : 0;
  const p: Geo[] = [
    iron(block(1.03, 0.36, 1.03, { chamfer: 0.06, wear, seed: s }), s, { tone: 0.82, foot: 0.3 }),
    deep(box(0.78, 0.92, 0.78)).translate(0, 0.34, 0),
  ];
  for (const [x, z] of fine ? [[-0.42, 0.42], [0.42, 0.42], [0.42, -0.42]] : [[0.42, 0.42]]) p.push(iron(box(0.15, 0.94, 0.15), s + 1).translate(x, 0.34, z));
  const n = fine ? 6 : 4, w = fine ? 0.066 : 0.085;
  const tones = (i: number) => (broken && i % 3 !== 1 ? null : mul(i === 2 ? STOLEN[broken ? 2 : 3] : i === 4 && fine ? STOLEN[4] : LINEN, 1.45));
  const face = () => warp(-0.34, 0.34, 0.36, 1.24, 0.43, n, w, tones, s);
  p.push(...face(), ...face().map((g) => g.rotateY(Math.PI / 2)));
  if (fine && !broken) p.push(timber(box(0.72, 0.08, 0.05), s + 3, 1.3).translate(0, 0.72, 0.46), timber(box(0.05, 0.08, 0.72), s + 4, 1.3).translate(0.46, 0.92, 0));
  // The beam, its peg and the roller the warp goes over.
  const beam = iron(block(1.06, 0.27, 1.06, { chamfer: 0.065, wear, seed: s + 5 }), s + 5, { tone: 1.06 });
  p.push(broken ? put(beam, [0.0, 1.2, 0.02], [0.05, 0, -0.07]) : beam.translate(0, 1.24, 0));
  if (fine) p.push(iron(block(0.26, 0.1, 0.26, { chamfer: 0.06, seed: s + 6 }), s + 6, { tone: 1.3 }).translate(broken ? 0.1 : 0, broken ? 1.42 : 1.5, 0));
  if (broken) {
    // Cut ends: some fell outward, some still hold to the beam.
    p.push(cord([[-0.2, 1.22, 0.45], [-0.18, 0.9, 0.52], [-0.24, 0.62, 0.5]], 0.022, LINEN, { rings: fine ? 4 : 2 }));
    if (fine) p.push(cord([[0.14, 1.22, 0.46], [0.18, 0.98, 0.55], [0.1, 0.78, 0.5]], 0.022, STOLEN[3]), cord([[0.46, 1.2, 0.12], [0.55, 0.84, 0.1], [0.5, 0.56, 0.18]], 0.022, LINEN), cord([[0.46, 1.22, -0.2], [0.53, 1.0, -0.16], [0.5, 0.82, -0.22]], 0.022, STOLEN[2]), cord([[-0.1, 0.35, 0.44], [0.0, 0.5, 0.52], [0.14, 0.38, 0.56]], 0.022, LINEN));
  }
  return join(p);
}

/** The camera-side wall: a low breast beam with a cable run along it. */
export function wallLow(fine: boolean): Geo {
  const p = [iron(block(1.03, 0.34, 0.98, { chamfer: 0.07, wear: fine ? 0.018 : 0, seed: 381 }), 381, { tone: 0.85 })];
  if (fine) p.push(iron(block(1.05, 0.1, 0.5, { chamfer: 0.035, seed: 382 }), 382, { tone: 1.05 }).translate(0, 0.33, 0));
  return join(p);
}

/** The underside of the machine: ribs and slack thread going down into the mist. */
export function cliff(depth: number, fine: boolean): Geo {
  const p: Geo[] = [
    iron(block(1.03, depth * 0.24, 1.03, { chamfer: 0.07, wear: fine ? 0.02 : 0, seed: 391 }), 391, { tone: 0.72 }).translate(0, -depth * 0.24 - 0.02, 0),
    paint(box(0.84, depth * 0.78, 0.84), (q, _n, out) => { out.set(0x231c2c).multiplyScalar(0.65 + 0.6 * Math.max(0, 1 + q.y / depth)); }).translate(0, -depth, 0),
  ];
  const ribs: Array<[number, number]> = fine ? [[-0.3, 0.46], [0.3, 0.46], [0.46, 0.0]] : [[0.0, 0.46]];
  ribs.forEach(([x, z], i) => p.push(iron(box(0.14, depth * 0.72, 0.14), 392 + i, { tone: 0.66 }).translate(x, -depth * 0.96, z)));
  if (fine) p.push(cord([[-0.02, -depth * 0.2, 0.5], [0.05, -depth * 0.5, 0.56], [-0.04, -depth * 0.86, 0.5]], 0.028, mul(LINEN, 0.7)), cord([[0.5, -depth * 0.2, -0.3], [0.58, -depth * 0.5, -0.26], [0.5, -depth * 0.8, -0.34]], 0.028, mul(STOLEN[4], 0.8)));
  return join(p);
}

/** Around the rooms: a spool as tall as a house, or two toothed wheels that mesh. */
export function ring(kind: 0 | 1, fine: boolean): Geo {
  if (!kind) {
    const n = fine ? 10 : 8;
    const p = [
      iron(turned([[0.98, 0], [0.98, 0.2], [0.6, 0.22]], n), 401, { tone: 0.7 }),
      winding(0.68, 0.2, 1.3, fine ? 3 : 1, n, STOLEN[1], { seed: 402, tone: 0.6 }), winding(0.7, 1.3, 1.95, fine ? 2 : 1, n, STOLEN[4], { seed: 403, tone: 0.62 }), winding(0.68, 1.95, 2.8, fine ? 3 : 1, n, LINEN, { seed: 404, tone: 0.55 }),
      flange(0.94, 2.8, 0.18, n, 405, 0.8), iron(turned([[0.17, 2.9], [0.15, 3.3], [0.2, 3.36], [0.08, 3.55], [0, 3.6]], 6), 406),
    ];
    if (fine) {
      // Loose end, and the wedges that keep the flange on its shaft.
      p.push(cord([[0.7, 1.7, 0.1], [0.98, 1.3, 0.4], [0.9, 0.5, 0.75], [1.15, 0.05, 0.95]], 0.032, STOLEN[4], { rings: 6 }));
      for (let i = 0; i < 4; i++) p.push(put(iron(box(0.12, 0.09, 0.5), 407 + i, { tone: 1.1 }), [Math.cos(i * 1.57) * 0.48, 2.92, Math.sin(i * 1.57) * 0.48], [0, -i * 1.57 + 1.57, 0]));
    }
    return join(p);
  }
  const p: Geo[] = [
    ...gear(1.45, fine ? 13 : 9, 0.3, 0.26, 411, { spokes: fine ? 5 : 3 }).map((g) => put(g, [-0.25, 1.55, 0], [0, 0, 0.1])),
    iron(block(0.7, 1.55, 0.5, { chamfer: 0.08, taper: 0.45, seed: 420 }), 420, { tone: 0.72, foot: 0.8 }).translate(-0.25, 0, -0.42),
  ];
  if (fine) p.push(...gear(0.78, 7, 0.22, 0.24, 421, { spokes: 3, tone: 1.1, tooth: 0.17 }).map((g) => put(g, [1.24, 2.95, 0.02], [0, 0, 0.35])), iron(block(0.36, 2.95, 0.34, { chamfer: 0.06, taper: 0.4, seed: 432 }), 432, { tone: 0.66, foot: 0.8 }).translate(1.24, 0, -0.36), cord([[1.24, 3.7, 0.2], [0.4, 3.3, 0.24], [-0.25, 3.02, 0.2]], 0.035, LINEN, { rings: 3 }));
  return join(p);
}

/** First obstacle: a reel standing on its flange. */
export function reel(fine: boolean): Geo {
  const n = fine ? 12 : 8;
  const p = [
    flange(0.6, 0, 0.13, n, 441, 0.95), winding(0.4, 0.12, 0.5, fine ? 4 : 2, n, LINEN, { seed: 442 }), winding(0.41, 0.5, 0.86, fine ? 3 : 1, n, STOLEN[3], { seed: 443, tone: 1.05 }),
    flange(0.56, 0.86, 0.12, n, 444, 1.15), iron(turned([[0.12, 0.96], [0.1, 1.14], [0.14, 1.18], [0, 1.28]], 6), 445, { tone: 1.2 }),
  ];
  if (fine) {
    p.push(liveCord([[0.38, 0.6, 0.2], [0.55, 0.42, 0.3], [0.52, 0.16, 0.42]], 0.018, 0.8));
    for (let i = 0; i < 3; i++) p.push(put(iron(box(0.09, 0.05, 0.3), 446 + i, { tone: 1.3 }), [Math.cos(i * 2.09 + 0.5) * 0.3, 0.945, Math.sin(i * 2.09 + 0.5) * 0.3], [0, -i * 2.09 + 1.07, 0]));
  }
  return join(p);
}

/** Second obstacle: a capstan, its bars standing out, a cable drawn round it. */
export function capstan(fine: boolean): Geo {
  const p = [
    iron(block(1.12, 0.16, 1.12, { chamfer: 0.05, wear: fine ? 0.015 : 0, seed: 451 }), 451, { tone: 0.85 }),
    iron(turned([[0.44, 0.15], [0.4, 0.24], [0.27, 0.32]], fine ? 10 : 7), 452), winding(0.27, 0.3, 0.7, fine ? 4 : 2, fine ? 10 : 7, mul(LINEN, 0.95), { seed: 453, belly: -0.12 }),
    iron(turned([[0.3, 0.7], [0.4, 0.74], [0.42, 0.98], [0.34, 1.05], [0.1, 1.08], [0, 1.16]], fine ? 10 : 7), 454, { tone: 1.12, crease: 26 }),
  ];
  for (let i = 0; i < (fine ? 4 : 2); i++) p.push(put(timber(box(0.085, 0.085, 0.34), 455 + i, 1.35), [Math.cos(i * Math.PI / 2 + 0.4) * 0.52, 0.82, Math.sin(i * Math.PI / 2 + 0.4) * 0.52], [0, -(i * Math.PI) / 2 - 0.4 + Math.PI / 2, 0]));
  if (fine) p.push(cord([[0.27, 0.42, 0.1], [0.42, 0.3, 0.36], [0.62, 0.18, 0.5]], 0.035, LINEN, { sides: 4 }), ...[[-0.44, -0.44], [0.44, -0.44], [-0.44, 0.44]].map(([x, z], i) => iron(turned([[0.075, 0.15], [0.06, 0.21], [0, 0.23]], 5), 460 + i, { tone: 1.3 }).translate(x, 0, z)));
  return join(p);
}

/** A post wound with thread up to its hooks. */
export function pillar(fine: boolean): Geo {
  const n = fine ? 8 : 6;
  const p = [
    iron(block(1.0, 0.2, 1.0, { chamfer: 0.06, wear: fine ? 0.015 : 0, seed: 471 }), 471, { tone: 0.85 }), iron(turned([[0.4, 0.19], [0.36, 0.34], [0.26, 0.42]], n), 472),
    winding(0.29, 0.4, 0.95, fine ? 3 : 1, n, LINEN, { seed: 473 }), winding(0.29, 0.95, 1.45, fine ? 3 : 1, n, STOLEN[2], { seed: 474 }),
    iron(turned([[0.24, 1.44], [0.36, 1.5], [0.36, 1.62], [0.2, 1.7], [0.16, 2.0], [0, 2.2]], n), 475, { tone: 1.1, crease: 26 }),
  ];
  if (fine) for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.78, c = Math.cos(a), s = Math.sin(a); p.push(iron(limb([[c * 0.2, 1.72, s * 0.2], [c * 0.42, 1.78, s * 0.42], [c * 0.47, 2.02, s * 0.47]], [0.05, 0.045, 0.012], { sides: 3, rings: 3 }), 476 + i, { tone: 1.2 })); }
  return join(p);
}

/** A low run along local x: a warping drum in its cradles. */
export function drumRun(fine: boolean): Geo {
  const n = fine ? 10 : 7;
  const p: Geo[] = [iron(block(1.02, 0.18, 0.7, { chamfer: 0.045, wear: fine ? 0.015 : 0, seed: 481 }), 481, { tone: 0.82 })];
  const along = (g: Geo): Geo => g.rotateZ(Math.PI / 2).translate(0, 0.55, 0);
  p.push(along(winding(0.3, -0.42, 0.02, fine ? 3 : 1, n, STOLEN[0], { seed: 482, belly: 0.04 })), along(winding(0.3, 0.02, 0.42, fine ? 3 : 1, n, LINEN, { seed: 483, belly: 0.04 })));
  for (const s of [-1, 1]) p.push(along(iron(turned([[0, -0.04], [0.37, -0.04], [0.37, 0.04], [0, 0.04]], n), 484 + s, { tone: 1.15, crease: 26 })).translate(s * 0.46, 0, 0), iron(block(0.12, 0.5, 0.5, { chamfer: 0.03, taper: 0.3, seed: 487 + s }), 487, { tone: 0.95 }).translate(s * 0.45, 0.12, 0));
  return join(p);
}

/** Small lights along the walls: a needle driven into the floor, its thread still live. */
export function needles(fine: boolean): Geo {
  const p = [
    put(paint(turned([[0.004, 0], [0.028, 0.12], [0.03, 0.5], [0.05, 0.58], [0.035, 0.7], [0, 0.74]], fine ? 5 : 4), 0xb9aea6), [0, 0, 0], [0.1, 0, -0.16]),
    liveCord([[0.1, 0.61, 0.06], [0.24, 0.4, 0.12], [0.16, 0.1, 0.2], [0.3, 0.03, 0.32]], 0.016, 0.95, { rings: fine ? 8 : 4 }),
    lit(turned([[0.045, 0.56], [0.06, 0.61], [0, 0.68]], 5), WEAVE, 0.95).translate(0.1, 0, 0.06),
  ];
  if (fine) p.push(put(paint(turned([[0.004, 0], [0.02, 0.1], [0.022, 0.32], [0.034, 0.38], [0, 0.46]], 5), 0x9d9290), [0.16, 0, -0.1], [-0.12, 0, -0.42]), liveCord([[0.3, 0.03, 0.32], [0.12, 0.02, 0.4], [-0.1, 0.02, 0.3], [-0.16, 0.02, 0.1]], 0.014, 0.6, { rings: 7 }));
  return join(p);
}

/** A cut end of thread, lying on the floor. */
export function snippet(fine: boolean): Geo {
  const pts: Vec3[] = [[-0.16, 0.012, 0.03], [-0.05, 0.02, -0.05], [0.06, 0.02, 0.05], [0.17, 0.012, -0.02]];
  return cord(pts, 0.014, mul(LINEN, 0.85), { rings: fine ? 3 : 2 });
}

/** Sealed door, one tile along local x: a reed of iron teeth, thread drawn tight between them. */
export function reedGate(fine: boolean): Geo {
  const p: Geo[] = [iron(block(1.03, 0.16, 0.42, { chamfer: 0.045, seed: 501 }), 501, { tone: 0.95 }), iron(block(1.03, 0.2, 0.42, { chamfer: 0.05, seed: 502 }), 502, { tone: 1.15 }).translate(0, 1.5, 0)];
  const n = fine ? 5 : 3;
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * 1.0;
    p.push(iron(turned([[0.05, 0.14], [0.055, 0.7], [0.1, 0.82], [0.055, 0.94], [0.05, 1.52]], 4), 503 + i, { tone: 1.2 }).translate(x, 0, 0));
    p.push(...warp(x + 0.03, x + 0.17, 0.16, 1.5, 0.1, 2, 0.03, (k) => (k ? STOLEN[(i + 2) % 5] : LINEN), 510 + i));
  }
  if (fine) for (const y of [0.45, 1.2]) p.push(timber(box(1.0, 0.07, 0.06), 520, 1.3).translate(0, y, 0.13));
  return join(p);
}

/** The Sovereign's closing hand, one tile: four bundles of thread that rise, lean in and are tied by a knot. */
export function handBlock(): Geo {
  const p: Geo[] = [];
  const dark = (color: number, seed: number): Paint => { const how = wool(color, seed, 0.36); return (q, n, out) => { how(q, n, out); out.multiplyScalar(0.62 + 0.5 * Math.min(1, q.y / 1.7)); }; };
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, z], i) => {
    const h = 1.62 + (i % 2) * 0.16;
    p.push(paint(limb([[x * 0.24, 0, z * 0.24], [x * 0.25, 0.7, z * 0.27], [x * 0.24, 1.3, z * 0.25], [x * 0.1, h + 0.12, z * 0.08]], [0.3, 0.27, 0.25, 0.1], { sides: 4, rings: 3, seed: 530 + i }), dark([LINEN, STOLEN[4], LINEN, STOLEN[2]][i], 530 + i), 26));
  });
  p.push(paint(rock(0.17, { cuts: 6, detail: 0, seed: 540 }), dark(LINEN, 541)).translate(0, 1.66, 0));
  return join(p);
}

// ---------------------------------------------------------------- the throne that hangs over the arena (render/fx.ts)

/** The empty throne: a high-backed seat of bound cable. Origin at the seat; the strands go up out of view. */
export function throneModel(accent: number): { seat: Geo; light: Geo } {
  const seat: Geo[] = [], light: Geo[] = [];
  // Drawn by an unlit material of its own (render/fx.ts), so the color is the light itself.
  const shine = (g: Geo, k: number): Geo => paint(g, (_p, _n, out) => { out.set(accent).multiplyScalar(k); });
  // Seat: a bundle of cables laid side by side between two iron bars.
  for (let i = 0; i < 7; i++) seat.push(cord([[-0.72 + i * 0.24, 0.02, -0.5], [-0.72 + i * 0.24, -0.05, 0.05], [-0.72 + i * 0.24, 0.0, 0.6]], 0.13, i % 3 === 1 ? STOLEN[2] : i % 3 === 2 ? STOLEN[4] : LINEN, { sides: 5, rings: 3, seed: 550 + i }));
  for (const z of [-0.5, 0.58]) seat.push(iron(block(1.86, 0.17, 0.17, { chamfer: 0.04, seed: 560 }), 560, { tone: 1.3 }).translate(0, -0.12, z));
  // Back: tall tines like the Crown's, thread drawn between them.
  const tines = [-0.78, -0.4, 0, 0.4, 0.78], tall = [1.5, 1.9, 2.35, 1.95, 1.45];
  tines.forEach((x, i) => seat.push(iron(limb([[x, -0.05, -0.52], [x * 1.06, tall[i] * 0.55, -0.62], [x * 1.2, tall[i], -0.6]], [0.085, 0.075, 0.012], { sides: 5, rings: 4 }), 562 + i, { tone: 1.35 })));
  for (let k = 0; k < 8; k++) { const y = 0.24 + k * 0.17; seat.push(cord([[-0.86, y, -0.56], [0, y + 0.05, -0.5 - (k % 2) * 0.1], [0.86, y, -0.56]], 0.05, [LINEN, STOLEN[4], LINEN, STOLEN[2]][k % 4], { sides: 4, rings: 5, seed: 570 + k })); }
  for (const s of [-1, 1]) {
    seat.push(iron(limb([[s * 0.86, 0, 0.55], [s * 0.94, 0.5, 0.5], [s * 0.9, 0.62, -0.1], [s * 0.84, 0.6, -0.5]], [0.075, 0.085, 0.075, 0.06], { sides: 5, rings: 7 }), 580 + s, { tone: 1.35 }));
    // Slack thread under the seat: where feet would be, nothing.
    seat.push(cord([[s * 0.5, -0.1, 0.55], [s * 0.42, -0.36, 0.62], [s * 0.5, -0.62, 0.58]], 0.026, LINEN), cord([[s * 0.16, -0.1, 0.55], [s * 0.2, -0.3, 0.6], [s * 0.1, -0.5, 0.56]], 0.022, STOLEN[3]));
    for (const z of [-0.5, 0.56]) seat.push(cord([[s * 0.84, 0, z], [s * 0.6, 2.8, z * 0.7], [s * 0.42, 6, z * 0.4]], 0.028, mul(LINEN, 0.9), { rings: 3 }));
    light.push(shine(limb([[s * 0.3, 2.1, -0.58], [s * 0.26, 4, -0.4], [s * 0.2, 6, -0.2]], [0.012, 0.012, 0.012], { sides: 3, rings: 3 }), 0.42));
  }
  light.push(shine(turned([[0, -0.24], [0.13, 0], [0, 0.32]], 6), 1.7).translate(0, 1.72, -0.5));
  return { seat: join(seat), light: join(light) };
}

// ---------------------------------------------------------------- the machines beyond (render/boundaryView.ts)

const far = (g: Geo, seed: number, tone = 1): Geo => iron(g, seed, { tone: tone * 0.7, foot: 0.7 });

/** By boundary kind (data/boundary.ts). */
export const PRISON_BOUNDARY: Record<string, (fine: boolean) => Geo> = {
  // A loom the size of a house: two posts, a beam, its warp, and the cloth it stopped at.
  'heart.loomframe': (fine) => {
    const p: Geo[] = [];
    for (const s of [-1, 1]) p.push(far(block(0.44, 4.3, 0.5, { chamfer: 0.08, taper: 0.2, seed: 601 + s }), 601 + s).translate(s * 1.6, 0, 0), far(block(0.7, 0.4, 1.3, { chamfer: 0.08, seed: 604 + s }), 604, 0.8).translate(s * 1.6, 0, 0));
    p.push(far(block(4.0, 0.5, 0.62, { chamfer: 0.1, wear: fine ? 0.03 : 0, seed: 607 }), 607, 1.15).translate(0, 4.2, 0), put(winding(0.3, -1.4, 1.4, fine ? 3 : 1, 6, LINEN, { seed: 608, tone: 0.62, belly: 0.05 }), [0, 0.8, 0.1], [0, 0, Math.PI / 2]));
    const n = fine ? 12 : 7;
    p.push(...warp(-1.32, 1.32, 1.0, 4.25, 0.12, n, fine ? 0.07 : 0.1, (i) => mul(i % 5 === 3 ? STOLEN[i % 4] : LINEN, i % 4 === 2 ? 0.4 : 0.55), 610));
    // The cloth, up to a slack edge.
    p.push(paint(flat([[-1.3, 1.0], [1.3, 1.0], [1.3, 1.9], [0.5, 2.25], [-0.4, 2.05], [-1.3, 2.4]]), (q, _m, out) => { out.set(Math.floor(q.y * 5) % 2 ? 0x4a3554 : 0x5c3e4c).multiplyScalar(0.8 + 0.4 * noise3(q.x * 3, q.y * 3, 1, 611) - 0.25); }).translate(0, 0, 0.16));
    if (fine) p.push(far(block(3.0, 0.22, 0.3, { chamfer: 0.05, seed: 612 }), 612, 1.2).translate(0, 2.75, 0.18), ...[-0.7, 0.7].map((x, i) => put(far(block(0.16, 0.9, 0.16, { chamfer: 0.03, seed: 613 + i }), 613), [x, 4.6, 0], [0, 0, x * 0.2])));
    return join(p);
  },
  // A chained pillar: wound from foot to crown, bound by iron.
  'heart.chainpillar': (fine) => {
    const n = fine ? 8 : 6;
    const p: Geo[] = [far(turned([[1.3, 0], [0.9, 0.5]], n), 621, 0.8)];
    [[0.45, 1.55, LINEN], [1.75, 2.85, STOLEN[4]], [3.05, 4.1, STOLEN[1]]].forEach(([a, b, c], i) => p.push(winding(0.84, a, b, fine ? 2 : 1, n, c, { seed: 622 + i, tone: 0.5, belly: 0.12 }), far(turned([[1.0, b - 0.02], [1.02, b + 0.2], [0.8, b + 0.24]], n), 626 + i, 1.1)));
    p.push(far(turned([[1.0, 4.28], [1.0, 4.43], [0.7, 4.38], [0.25, 4.36], [0.22, 5.0], [0, 5.12]], n), 630, 1.1));
    if (fine) for (let i = 0; i < 3; i++) { const a = i * 2.09 + 0.4; p.push(cord([[Math.cos(a) * 0.9, 4.2, Math.sin(a) * 0.9], [Math.cos(a) * 1.5, 2.2, Math.sin(a) * 1.5], [Math.cos(a) * 1.7, 0.05, Math.sin(a) * 1.7]], 0.045, mul(LINEN, 0.7), { rings: 3 })); }
    return join(p);
  },
  // An empty cage, its door open: whoever was in it is thread now.
  'heart.cage': (fine) => {
    const p: Geo[] = [far(block(1.6, 0.22, 1.6, { chamfer: 0.06, seed: 641 }), 641, 0.85), far(turned([[0.98, 2.2], [1.0, 2.34], [0.7, 2.6], [0.2, 2.85], [0.1, 3.15], [0, 3.2]], fine ? 8 : 6), 642, 1.1)];
    const n = fine ? 10 : 6;
    for (let i = 0; i < n; i++) { if (i === 1) continue; const a = (i / n) * Math.PI * 2; p.push(far(box(0.085, 2.04, 0.085), 643 + i, 1.15).translate(Math.cos(a) * 0.78, 0.2, Math.sin(a) * 0.78)); }
    if (fine) p.push(cord([[0, 2.3, 0], [0.1, 1.4, 0.05], [-0.1, 0.7, 0], [0.15, 0.25, 0.1]], 0.07, STOLEN[2], { sides: 4, rings: 6 }), paint(rock(0.36, { cuts: 7, detail: 1, squash: 0.5, seed: 655 }), wool(STOLEN[2], 656, 0.8)).translate(0.1, 0.22, 0.1));
    return join(p);
  },
  // A coil of cut thread, in the colors of the worlds it came from.
  'heart.tangle': (fine) => {
    const p: Geo[] = [paint(rock(0.8, { cuts: 9, detail: 1, squash: 0.42, seed: 661 }), wool(0x4a3c4a, 662, 0.7))];
    const hand = new Hand(663);
    for (let i = 0; i < (fine ? 5 : 3); i++) {
      const a = i * 1.1, r = 0.55 + hand.range(0, 0.35), y = 0.18 + 0.12 * (i % 3);
      p.push(cord(Array.from({ length: 6 }, (_, k): Vec3 => { const t = a + k * 1.05; return [Math.cos(t) * r * 1.1, y + 0.16 * Math.sin(k * 1.9 + i), Math.sin(t) * r]; }), 0.11, mul([STOLEN[0], LINEN, STOLEN[4], STOLEN[2], LINEN, STOLEN[3]][i], 0.55), { sides: 3, rings: fine ? 8 : 5, seed: 664 + i }));
    }
    return join(p);
  },
};
