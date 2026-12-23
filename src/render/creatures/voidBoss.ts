import * as THREE from 'three';
import { mesh, rig, track, type ModelRig } from '../models';
import { finish, hide, leaf, loft, strand, tone } from './anatomy';
import { addDrift } from './drift';
import { around, level, light, white } from './ruins';
import { blade, glass, shard } from './void';
import { join, noise3, sculpted, surface, type Paint, type Pieces, type Vec3 } from '../sculpt';

/**
 * The Unraveler (docs/visual-overhaul/CREATURE_REDESIGN.md §5): the seamstress who takes the world apart to see how it
 * was sewn. A tall figure of ribbons with a lit seam down the front and nobody in the hood; two halves of a great pair
 * of shears, held crossed, meet at the pin that is its weak point; behind it turns a wheel of needles, strung.
 */

const BONE = 0xe6def2, BONE_DARK = 0x8d80a8;
/** Cloth it has already taken: Forest, Catacombs, Citadel, Ruins. */
const STOLEN = [0x4c6a4a, 0x8d8478, 0x8a3040, 0x40588e];

/** A ribbon through `path`, `widths` across, its face turned away from the axis of the body. It ends in a point or in a cut. */
function ribbon(path: readonly Vec3[], widths: readonly number[], rings: number, how: Paint | number, face?: Vec3): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const c = new THREE.Vector3(), t = new THREE.Vector3(), n = new THREE.Vector3(), side = new THREE.Vector3();
  const loops: Vec3[][] = [];
  for (let i = 0; i <= rings; i++) {
    const u = i / rings, f = u * (widths.length - 1), k = Math.min(widths.length - 2, Math.floor(f));
    const w = widths[k] + (widths[k + 1] - widths[k]) * (f - k);
    curve.getPoint(u, c);
    curve.getTangent(u, t);
    if (face) n.set(...face); else n.set(c.x, 0, c.z);
    n.addScaledVector(t, -n.dot(t)).normalize();
    side.crossVectors(t, n);
    if (w < 0.004) { loops.push([[c.x, c.y, c.z]]); continue; }
    const at = (s: number, h: number): Vec3 => [c.x + side.x * s * w + n.x * h, c.y + side.y * s * w + n.y * h, c.z + side.z * s * w + n.z * h];
    loops.push([at(-1, 0), at(-0.45, 0.028), at(0.45, 0.028), at(1, 0), at(0, -0.02)]);
  }
  const first = loops[0], mid = (l: Vec3[]): Vec3 => [0, 1, 2].map((k) => l.reduce((s, p) => s + p[k], 0) / l.length) as unknown as Vec3;
  if (first.length > 1) loops.unshift([mid(first)]);
  return finish(loft(loops, (_, j) => [1.55, 1.05, 0.85, 1.4, 0.25][j]), how, 40);
}

function unravelerPieces(color: number): Pieces {
  const body: THREE.BufferGeometry[] = [], lit: THREE.BufferGeometry[] = [];
  const cloth = (seed: number, base = tone(color, 2.4, 0x5e4a9a, 0.5)): Paint => surface({ base, mottle: tone(base, 0.45), mottleSize: 3.2, edge: 0.25, seed });
  const bone = surface({ base: BONE, mottle: BONE_DARK, mottleSize: 6, edge: 0.2, seed: 5 });
  const dark: Paint = (p, _n, out) => { out.set(tone(color, 0.55)).multiplyScalar(0.8 + 0.4 * noise3(p.x * 4, p.y * 4, p.z * 4, 3)); };

  // ---- the hollow it is wrapped around, so nothing shows through the ribbons
  body.push(finish(loft([[[0, 3.2, -0.04]], level(12, 3.08, 0.42, 0.28), level(12, 2.7, 0.46, 0.34), level(12, 2.15, 0.33, 0.29), level(12, 1.5, 0.46, 0.42), level(12, 0.95, 0.58, 0.54), [[0, 1.1, 0]]]), dark, 50));
  // The seam: a lit line down the front, held by stitches that have started to give.
  const front = (y: number): Vec3 => [0.02 * Math.sin(y * 5), y, y > 2.15 ? 0.29 + (Math.min(y, 2.7) - 2.15) * 0.1 : 0.29 + (2.15 - y) * 0.205];
  lit.push(white(strand([2.98, 2.6, 2.15, 1.7, 1.3, 1.0].map((y) => { const p = front(y); return [p[0], p[1], p[2] + 0.03] as Vec3; }), [0.02, 0.045, 0.05, 0.055, 0.045, 0.004], { sides: 4, rings: 10 })));
  for (let i = 0; i < 8; i++) {
    const y = 2.86 - i * 0.235, p = front(y), w = 0.13 + (i % 2) * 0.03, loose = i > 4 ? 0.1 : 0;
    body.push(finish(strand([[p[0] - w, y + 0.03, p[2] + 0.02 + loose * 0.4], [p[0], y, p[2] + 0.1 + loose], [p[0] + w, y - 0.03, p[2] + 0.02]], [0.022, 0.026, 0.02], { sides: 4, rings: 2, cut: true }), bone, 40));
  }

  // ---- ribbons: they start on the shoulders, cross at the waist and come apart below it
  const N = 17;
  for (let i = 0; i < N; i++) {
    // The front stays open on the seam.
    const a = Math.PI / 2 + 0.36 + ((Math.PI * 2 - 0.72) * i) / (N - 1);
    const k = noise3(i * 2.3 + 1, 1, 1, 7), turn = (i % 2 ? 0.34 : -0.2) + (k - 0.5) * 0.3;
    const long = i % 4 === 1;
    const at = (q: number, y: number, r: number, rz = r): Vec3 => [Math.cos(a + turn * q) * r, y, Math.sin(a + turn * q) * rz];
    const y1 = long ? 0.22 : 0.45 + k * 0.6;
    const path: Vec3[] = [at(0, 3.12, 0.4, 0.27), at(0, 2.95, 0.58, 0.4), at(0.2, 2.5, 0.54, 0.42), at(0.45, 2.1, 0.41, 0.37), at(0.7, 1.55, 0.62, 0.57), at(0.9, y1 + 0.35, 0.86 + k * 0.12, 0.8 + k * 0.12), at(1.1, y1, 1.12 + k * 0.18, 1.04 + k * 0.18)];
    const hue = i % 4 === 2 ? STOLEN[Math.floor(i / 4) % 4] : undefined;
    body.push(ribbon(path, [0.07, 0.13, 0.13, 0.1, 0.15, 0.13, 0], 11, cloth(10 + i, hue)));
  }
  // Threads go on where the ribbons stop, down to the floor it came out of.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.3, k = noise3(i * 3.1 + 1, 2, 1, 9), r = 0.62 + k * 0.3;
    const path: Vec3[] = [[Math.cos(a) * r * 0.8, 1.2, Math.sin(a) * r * 0.8], [Math.cos(a + 0.2) * r, 0.6, Math.sin(a + 0.2) * r], [Math.cos(a + 0.1) * (r + 0.12), 0.012, Math.sin(a + 0.1) * (r + 0.12)]];
    if (i % 3 === 0) lit.push(white(strand(path, [0.014, 0.022, 0.005], { sides: 3, rings: 5 })));
    else body.push(finish(strand(path, [0.03, 0.03, 0.006], { sides: 4, rings: 5 }), cloth(40 + i), 40));
  }

  // ---- hood: deep, peaked, its tail thrown back; empty but for one upright slit
  const H = 14;
  const hood = (y: number, a: number, b: number, z: number, cut: number): Vec3[] => around(H, (t) => { const f = Math.max(0, Math.sin(t)); return [Math.cos(t) * a, y + f * cut, z + Math.sin(t) * b * (1 - f * 0.32)] as Vec3; });
  const inside = (j: number): boolean => j >= 1 && j <= H / 2 - 1;
  body.push(finish(loft([[[0, 3.1, 0]], hood(3.12, 0.3, 0.26, 0.0, -0.05), hood(3.28, 0.42, 0.42, 0.02, 0), hood(3.5, 0.44, 0.47, 0.02, 0.04), hood(3.74, 0.37, 0.42, -0.03, 0.06), hood(3.94, 0.23, 0.28, -0.11, 0.02), hood(4.04, 0.12, 0.15, -0.22, 0), [[0, 4.0, -0.46]]],
    (i, j) => (i > 1 && i < 6 && inside(j) ? 0.06 : [0.4, 0.8, 1.05, 1.1, 1.15, 1.3, 1.4, 1.5][i])), cloth(60), 44));
  // Its rim: a rolled hem, pale so the hood reads from above.
  const rim = Array.from({ length: 9 }, (_, i): Vec3 => { const t = 0.16 + (i / 8) * (Math.PI - 0.32), x = Math.cos(t), s = Math.sin(t); return [x * 0.41, 3.24 + s * 0.68, 0.2 + s * 0.05 - (s > 0.9 ? 0.03 : 0)]; });
  body.push(finish(strand(rim, [0.035, 0.055, 0.06, 0.055, 0.035], { sides: 5, rings: 14, cut: true }), cloth(61, 0x9a88cc), 50));
  lit.push(white(leaf([0, 3.27, 0.36], [0, 3.77, 0.33], 0.13, [0, 0.25, 1], 0.03, 0.5)));
  body.push(ribbon([[0, 4.0, -0.3], [0.08, 3.86, -0.62], [-0.05, 3.4, -0.7], [0.1, 2.9, -0.66], [0.0, 2.45, -0.72]], [0.1, 0.12, 0.13, 0.1, 0], 8, cloth(62), [0, 0.2, -1]));
  // Pins stuck in the hood like a cushion; two have lit heads.
  for (const [i, [x, y, z, dx, dy, dz]] of ([[-0.3, 3.78, 0.1, -0.5, 0.75, 0.3], [0.33, 3.72, 0.08, 0.6, 0.6, 0.35], [-0.16, 3.96, -0.08, -0.25, 0.9, 0.2], [0.2, 3.94, -0.1, 0.35, 0.85, 0.1]] as const).entries()) {
    const l = 0.26 + (i % 2) * 0.05, tip: Vec3 = [x + dx * l, y + dy * l, z + dz * l];
    body.push(finish(strand([tip, [x, y, z]], [0.016, 0.01], { sides: 4, rings: 1 }), bone, 40));
    const head = white(loft([[[0, 0.05, 0]], level(6, 0, 0.05), [[0, -0.05, 0]]])).translate(...tip);
    (i < 2 ? lit : body).push(i < 2 ? head : finish(head, bone, 30));
  }
  // The yoke: dark glass at the collar, in pieces.
  for (const [t, w] of [[-0.75, 0.34], [0.75, 0.34], [2.2, 0.4], [-2.2, 0.4]]) body.push(shard([t - w, t + w], [-0.2, 0.55], [0.66, 0.34, 0.5], 0.16, glass(color, 70 + Math.round(t * 3)), 0xffffff, 0.12, 71 + Math.round(w * 9)).translate(0, 2.98, 0));

  // ---- the arms, local to the shoulder: a wrapped sleeve, a gap, and half of a pair of shears
  const arm = (s: 1 | -1): THREE.BufferGeometry => {
    const p: THREE.BufferGeometry[] = [];
    const steel = surface({ base: 0xb0a8cc, mottle: 0x5a5478, mottleSize: 5, edge: 0.45, seed: 80 + s });
    // Right-handed coordinates below; the left arm mirrors x.
    const m = ([x, y, z]: Vec3): Vec3 => [x * s, y, z];
    p.push(finish(strand([m([-0.12, 0.06, -0.06]), m([0.14, 0.02, 0.02]), m([0.27, -0.12, 0.2]), m([0.27, -0.12, 0.36])], [0.17, 0.19, 0.14, 0.12], { sides: 8, rings: 5, flute: 0.16, twist: 0.4, cut: true }), cloth(82 + s), 44));
    p.push(ribbon([m([0.2, 0.06, 0.0]), m([0.4, -0.2, 0.06]), m([0.46, -0.6, 0.0]), m([0.62, -0.98, 0.1])], [0.1, 0.14, 0.12, 0], 6, cloth(84 + s, STOLEN[s > 0 ? 2 : 0]), m([1, 0, 0.3])));
    // The halves meet at the pin: world (0, 2.55, 0.95), so (−0.75, −0.45, 0.72) from the shoulder. One runs over the other.
    const over = s * 0.035 - 0.05;
    const pin = new THREE.Vector3(-0.75, -0.45, 0.72 + over), grip = new THREE.Vector3(0.24, 0.1, 0.62 + over), n = new THREE.Vector3(0, 0.62, 0.78);
    const d = pin.clone().sub(grip).normalize();
    const w = new THREE.Vector3().crossVectors(d, n).normalize();
    n.crossVectors(w, d).normalize();
    if (n.z < 0) n.negate();
    const on = (along: number, across: number, up: number): Vec3 => m([pin.x + d.x * along + w.x * across + n.x * up, pin.y + d.y * along + w.y * across + n.y * up, pin.z + d.z * along + w.z * across + n.z * up]);
    // Blade: a long wedge, hollow-ground, its inner edge bright.
    const cut: Array<[number, number, number]> = [[-0.24, -0.06, 0.06], [-0.1, -0.1, 0.1], [0.12, -0.13, 0.1], [0.6, -0.15, 0.12], [1.15, -0.09, 0.11], [1.5, -0.02, 0.09]];
    p.push(finish(loft([[on(-0.28, 0, 0)], ...cut.map(([l, a, b]): Vec3[] => [on(l, a, 0), on(l, (a + b) / 2, 0.045), on(l, b, 0), on(l, (a + b) / 2, -0.045)]), [on(1.78, 0.08, 0)]], (_, j) => [2.1, 0.95, 0.75, 0.5][j]), steel, 22));
    // Shank and bow (the loop a hand would go through), wound with cloth.
    p.push(finish(strand([on(-0.2, 0, 0), on(-0.55, -0.02, 0.02), on(-0.85, 0.03, 0)], [0.075, 0.05, 0.06], { sides: 6, rings: 4, cut: true }), steel, 34));
    const bow = Array.from({ length: 11 }, (_, i): Vec3 => { const t = (i / 10) * Math.PI * 2; return on(-1.1 + Math.cos(t) * 0.26, Math.sin(t) * 0.19 + 0.03, 0); });
    p.push(finish(strand(bow, [0.05, 0.065, 0.05, 0.065, 0.05], { sides: 5, rings: 16, cut: true }), steel, 40));
    // Fingers: three needles that hold the bow without touching the sleeve.
    for (const q of [-0.1, 0.03, 0.16]) p.push(finish(strand([on(-1.28, q, 0.16), on(-1.1, q * 1.1, 0.13), on(-0.98, q, -0.06)], [0.012, 0.03, 0.004], { sides: 4, rings: 3 }), bone, 34));
    return join(p);
  };

  // ---- the wheel, local to its axle: ten needles, a hoop in four lengths, and the thread strung between them
  const wheel: THREE.BufferGeometry[] = [], strings: THREE.BufferGeometry[] = [];
  const W = 10, polar = (a: number, q: number, z = 0): Vec3 => [Math.cos(a) * q, Math.sin(a) * q, z];
  for (let i = 0; i < W; i++) {
    const a = (i / W) * Math.PI * 2, tall = i % 2 ? 1.24 : 1.46;
    // An eye at the inner end, a point at the outer.
    wheel.push(finish(strand([polar(a, tall), polar(a, 1.1), polar(a, 0.86)], [0.004, 0.038, 0.045], { sides: 5, rings: 3, cut: true }), bone, 34));
    const c = 0.75, eye = Array.from({ length: 7 }, (_, k): Vec3 => { const t = (k / 6) * Math.PI * 2, x = c + Math.cos(t) * 0.12, y = Math.sin(t) * 0.055; return [Math.cos(a) * x - Math.sin(a) * y, Math.sin(a) * x + Math.cos(a) * y, 0]; });
    wheel.push(finish(strand(eye, [0.024, 0.024], { sides: 4, rings: 6, cut: true }), bone, 40));
    const b = a + (Math.PI * 2 * 3) / W;
    strings.push(white(strand([polar(a, 0.72, 0.012), polar((a + b) / 2, 0.72 * Math.cos((Math.PI * 3) / W), 0), polar(b, 0.72, -0.012)], [0.013, 0.01, 0.013], { sides: 3, rings: 2, cut: true })));
  }
  const violet = surface({ base: tone(color, 2.6, 0x54488a, 0.5), mottle: tone(color, 1), mottleSize: 4, edge: 0.5, seed: 90 });
  for (const [from, to, q] of [[0.1, 1.5, 1.03], [1.72, 2.95, 1.06], [3.2, 4.75, 1.03], [4.95, 6.1, 1.07]]) {
    const n = 6;
    wheel.push(finish(loft([[polar(from - 0.1, q)], ...Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return [polar(a, q - 0.055, 0), polar(a, q, 0.05), polar(a, q + 0.055, 0), polar(a, q, -0.05)]; }), [polar(to + 0.1, q)]], (_, j) => [1.6, 1, 1.4, 0.6][j]), violet, 30));
  }

  // The pin: a rivet of light cut like a star, set in the crossing of the blades.
  const core = white(loft([[[0, 0, -0.16]], around(12, (a, j) => { const q = j % 2 ? 0.115 : 0.215; return [Math.cos(a) * q, Math.sin(a) * q, 0] as Vec3; }), [[0, 0, 0.16]]]));
  // Proud of the crossing, so neither blade hides it when one arm is thrown up to strike.
  core.rotateX(-0.6).scale(1.2, 1.2, 1.2).translate(0, 0.03, 0.1);

  // ---- what it lets drift: a shoulder of dark glass on each side
  const pad = (s: number): THREE.BufferGeometry => join([shard([-0.6, 0.6], [-0.35, 0.75], [0.44, 0.42, 0.44], 0.2, glass(color, 95 + s), 0xffffff, 0.14, 96 + s).translate(0, 0, -0.3), blade([0.04, 0.44, -0.02], [0, 0.1, 0.06], 0.09, color, 97 + s, 5, 1.6), blade([-0.17, 0.36, 0], [-0.1, 0.06, 0.05], 0.065, color, 99 + s, 4, 1.6)]).rotateY(s * 1.25);
  return { body: join(body), lit: join(lit), armL: arm(-1), armR: arm(1), wheel: join(wheel), strings: join(strings), core, padL: pad(-1), padR: pad(1) };
}

/** The Unraveler. Its pin is the crossing of the shears: while it is exposed, the light there swells (entities.ts). */
export function unraveler(color: number, accent: number): ModelRig {
  const g = sculpted(`unraveler ${color}`, () => unravelerPieces(color));
  const r = rig(4.2);
  const flesh = hide();
  const glow = light(accent, 2.0);
  // Needles are too thin for an outline: a two-sided material gets none (models.ts outlineScale).
  const needles = hide();
  needles.side = THREE.DoubleSide;
  const pin = light(accent, 2.5);
  track(r, flesh, glow, needles, pin);
  r.glow.push(glow);
  r.body.add(mesh(g.body, flesh), mesh(g.lit, glow));
  for (const [name, x, geo] of [['armL', -0.75, g.armL], ['armR', 0.75, g.armR]] as const) {
    const arm = new THREE.Group();
    arm.position.set(x, 3.0, 0.15);
    arm.add(mesh(geo, flesh));
    r.body.add(arm);
    r.parts[name] = arm;
  }
  const wheel = new THREE.Group();
  wheel.position.set(0, 3.0, -0.8);
  wheel.add(mesh(g.wheel, needles), mesh(g.strings, glow));
  r.body.add(wheel);
  r.parts.halo = wheel;
  const core = mesh(g.core, pin, 0, 2.55, 0.95);
  r.body.add(core);
  r.parts.core = core;
  addDrift(r, [-0.98, 3.3, -0.12], g.padL, flesh);
  addDrift(r, [0.98, 3.3, -0.12], g.padR, flesh);
  return r;
}
