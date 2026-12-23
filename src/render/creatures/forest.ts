import * as THREE from 'three';
import { glowMat, mesh, rig, std, track, type ModelRig } from '../models';
import { blob, Hand, join, noise3, paint, plate, put, rock, sculpted, surface, type Paint, type Pieces, type Vec3 } from '../sculpt';

/**
 * The Forest's sculpted creatures (docs/visual-overhaul/ART_DIRECTION_2.md §6): Thornling, Sporecaster, Barkhide and
 * the boss Thornveil. Flesh, bark, moss and stone share one painted material per creature, so each container is one
 * mesh plus its outline; only eyes, throats, sap and hearts glow. Models face +z with their feet at y = 0.
 */

// ---------------------------------------------------------------- local forms (the kit's blob, plate and rock do the rest)

const hide = (): THREE.MeshStandardMaterial => std(0xffffff, { vertexColors: true, flatShading: false, roughness: 0.88 });

/** Adds an animated part: a group at its pivot that carries one mesh. */
function hinge(r: ModelRig, name: string, at: Vec3, geo: THREE.BufferGeometry, mat: THREE.Material): void {
  const g = new THREE.Group();
  g.position.set(...at);
  g.add(mesh(geo, mat));
  r.body.add(g);
  r.parts[name] = g;
}

/** `color` with its light multiplied by `k` and drifted toward `toward` by `t`. */
function tone(color: number, k: number, toward = color, t = 0): number {
  const c = new THREE.Color(color).multiplyScalar(k);
  c.lerp(new THREE.Color(toward), t);
  return new THREE.Color(Math.min(1, c.r), Math.min(1, c.g), Math.min(1, c.b)).getHex();
}

/**
 * A skin stretched over loops of points (a loop of one point closes to a tip). Ends stay open: they are sunk into
 * something. `shade(i, j)` multiplies the paint of a point (carved grooves are dark, ridges are light) or replaces it.
 */
function loft(loops: Vec3[][], shade: (i: number, j: number) => number | THREE.Color = () => 1): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const shades: Array<number | THREE.Color> = [];
  const start = loops.map((loop, i) => {
    const s = pos.length / 3;
    loop.forEach((p, j) => { pos.push(...p); shades.push(shade(i, j)); });
    return s;
  });
  for (let i = 0; i < loops.length - 1; i++) {
    const [A, B] = [loops[i].length, loops[i + 1].length];
    const n = Math.max(A, B);
    for (let j = 0; j < n; j++) {
      const a = start[i] + (j % A), a2 = start[i] + ((j + 1) % A);
      const b = start[i + 1] + (j % B), b2 = start[i + 1] + ((j + 1) % B);
      if (A > 1) idx.push(a, a2, b);
      if (B > 1) idx.push(a2, b2, b);
    }
  }
  // Faces look outward whichever way the loops were drawn (judged on the first band).
  const mid = new THREE.Vector3();
  const at = (i: number) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).sub(mid);
  const band = loops[0].length + loops[1].length;
  const sum = new THREE.Vector3();
  for (let i = 0; i < band; i++) sum.add(at(i));
  mid.copy(sum.divideScalar(band));
  let volume = 0;
  for (let i = 0; i < idx.length && Math.max(idx[i], idx[i + 1], idx[i + 2]) < band; i += 3) volume += at(idx[i]).dot(at(idx[i + 1]).cross(at(idx[i + 2])));
  if (volume < 0) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.userData.shade = shades;
  return g;
}

interface StrandOptions {
  sides?: number;
  rings?: number;
  /** Depth of the bark grooves, as a share of the radius (every second side is cut in; use an even `sides`). */
  flute?: number;
  /** Turns the section makes along the strand. */
  twist?: number;
  knots?: number;
  /** Flattens the section along the direction `up`. */
  flat?: number;
  up?: Vec3;
  /** Ends in a sharp tip (default) or in a cut face. */
  cut?: boolean;
  seed?: number;
}

/** A root, thorn, finger or branch through `path`, open where it is sunk and pointed where it ends. */
function strand(path: readonly Vec3[], radii: readonly number[], o: StrandOptions = {}): THREE.BufferGeometry {
  const { sides = 5, rings = (path.length - 1) * 2, flute = 0, twist = 0, knots = 0, flat = 1, up = [0, 1, 0], cut = false, seed = 1 } = o;
  const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const t = new THREE.Vector3(), n = new THREE.Vector3(...up), b = new THREE.Vector3(), c = new THREE.Vector3();
  const loops: Vec3[][] = [];
  for (let i = 0; i <= rings; i++) {
    const u = i / rings;
    curve.getPoint(u, c);
    if (i === rings && !cut) { loops.push([[c.x, c.y, c.z]]); break; }
    curve.getTangent(u, t);
    // Carry the section along the strand, so it never spins on a bend.
    n.addScaledVector(t, -n.dot(t));
    if (n.lengthSq() < 1e-6) n.set(t.y, t.z, t.x).addScaledVector(t, -(t.y * t.x + t.z * t.y + t.x * t.z));
    n.normalize();
    b.crossVectors(t, n);
    const f = u * (radii.length - 1);
    const k = Math.min(radii.length - 2, Math.floor(f));
    const r = radii[k] + (radii[k + 1] - radii[k]) * (f - k);
    loops.push(Array.from({ length: sides }, (_, j) => {
      const a = ((j + 0.5) / sides + twist * u) * Math.PI * 2;
      const q = r * (1 - (j % 2) * flute + knots * (noise3(i * 0.9 + 3, j * 1.3, 0, seed) - 0.5) * 2);
      const x = Math.cos(a) * q * flat, y = Math.sin(a) * q;
      return [c.x + n.x * x + b.x * y, c.y + n.y * x + b.y * y, c.z + n.z * x + b.z * y] as Vec3;
    }));
  }
  if (cut) loops.push([[c.x, c.y, c.z]]);
  return loft(loops, (_, j) => (flute ? (j % 2 ? 0.52 : 1.12) : 1));
}

/** A solid leaf (or an almond eye) from `root` to `tip`, `width` across, its face toward `facing`: 8 triangles, or 16 with a bend. */
function leaf(root: Vec3, tip: Vec3, width: number, facing: Vec3, bend = 0, thick = 0.16): THREE.BufferGeometry {
  const a = new THREE.Vector3(...root), z = new THREE.Vector3(...tip);
  const along = z.clone().sub(a);
  const len = along.length();
  along.normalize();
  const f = new THREE.Vector3(...facing);
  f.addScaledVector(along, -f.dot(along)).normalize();
  const side = new THREE.Vector3().crossVectors(along, f);
  const ring = (u: number, w: number): Vec3[] => {
    const c = a.clone().addScaledVector(along, len * u).addScaledVector(f, bend * Math.sin(u * Math.PI) * len);
    return [[1, 0], [0, 1], [-1, 0], [0, -0.5]].map(([s, h]) => c.clone().addScaledVector(side, s * w).addScaledVector(f, h * w * thick * 2).toArray() as Vec3);
  };
  return loft(bend ? [[root], ring(0.3, width * 0.46), ring(0.68, width * 0.34), [tip]] : [[root], ring(0.42, width / 2), [tip]],
    (i, j) => (i === 0 ? 0.6 : j === 1 ? 1.25 : 0.92));
}

/** Paint plus the carved shading of `loft` and `strand`. */
function finish(form: THREE.BufferGeometry, how: Paint | number, crease = 50): THREE.BufferGeometry {
  const shade = form.userData.shade as Array<number | THREE.Color> | undefined;
  const index = form.index ? Array.from(form.index.array) : null;
  const g = paint(form, how, crease);
  if (shade && index) {
    const col = g.getAttribute('color') as THREE.BufferAttribute;
    index.forEach((v, i) => {
      const k = shade[v];
      if (typeof k === 'number') col.setXYZ(i, col.getX(i) * k, col.getY(i) * k, col.getZ(i) * k);
      else col.setXYZ(i, k.r, k.g, k.b);
    });
  }
  g.userData.sculpted = true;
  return g;
}

/** Stands a piece at `at` with its height along `along` and its face toward `facing`. */
function stand(g: THREE.BufferGeometry, at: Vec3, along: Vec3, facing: Vec3): THREE.BufferGeometry {
  const y = new THREE.Vector3(...along).normalize();
  const z = new THREE.Vector3(...facing);
  z.addScaledVector(y, -z.dot(y)).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  return g.applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z).setPosition(...at));
}

/** Runs from `root` to `tip` color between two heights or lengths measured by `at` (own space). */
function fade(root: number, tip: number, at: (p: THREE.Vector3) => number, seed = 1): Paint {
  const a = new THREE.Color(root), b = new THREE.Color(tip);
  return (p, _n, out) => {
    const k = Math.min(1, Math.max(0, at(p)));
    out.copy(a).lerp(b, k).multiplyScalar(0.86 + noise3(p.x * 5, p.y * 5, p.z * 5, seed) * 0.28);
  };
}

const near = (from: Vec3, reach: number) => (p: THREE.Vector3) => Math.hypot(p.x - from[0], p.y - from[1], p.z - from[2]) / reach;

/** A bump of height 1 at angle `at`, gone after `width` radians. */
function bump(a: number, at: number, width: number): number {
  const d = Math.abs(Math.atan2(Math.sin(a - at), Math.cos(a - at))) / width;
  return d >= 1 ? 0 : (1 - d * d) ** 2;
}

/** A shelf fungus growing from `at` toward `out`: a half dish with a pale rim. */
function shelf(at: Vec3, out: Vec3, r: number, base: number): THREE.BufferGeometry {
  const n = 7;
  const arc = (k: number, y: number): Vec3[] => Array.from({ length: n }, (_, j) => {
    const a = (j / (n - 1)) * Math.PI;
    return [Math.cos(a) * r * k, y - 0.12 * r * Math.sin(a), Math.sin(a) * r * k * (0.9 + 0.12 * Math.sin(j * 2.3))] as Vec3;
  });
  const g = loft([[[0, r * 0.3, 0]], arc(0.62, r * 0.26), arc(1, r * 0.1), arc(0.86, -r * 0.05), [[0, -r * 0.35, 0]]], (i) => [0.7, 0.85, 1.35, 0.8, 0.45][i]);
  const p = finish(g, surface({ base, mottle: tone(base, 0.7), mottleSize: 6 }), 40);
  return put(p, at, [0, Math.atan2(out[0], out[2]), 0]);
}

/** A small mushroom standing at `at`, leaning along `up`. */
function toadstool(at: Vec3, up: Vec3, h: number, r: number, cap: number, stalk: number, seed: number): THREE.BufferGeometry {
  const n = 7;
  const ring = (k: number, y: number): Vec3[] => Array.from({ length: n }, (_, j) => {
    const a = (j / n) * Math.PI * 2;
    const q = r * k * (0.88 + 0.24 * noise3(Math.cos(a) + 3, Math.sin(a) + 3, seed));
    return [Math.cos(a) * q, y - 0.12 * r * Math.sin(a * 2 + seed), Math.sin(a) * q] as Vec3;
  });
  const top = finish(loft([[[r * 0.15, h + r * 0.4, 0]], ring(0.55, h + r * 0.34), ring(1, h - r * 0.1), [[0, h + r * 0.1, 0]]], (i) => [0.5, 0.72, 1.25, 0.5][i]), surface({ base: cap, mottle: tone(cap, 0.85), mottleSize: 5, seed }), 60);
  const stem = finish(strand([[0, -h * 0.25, 0], [r * 0.12, h * 0.5, 0], [0, h + r * 0.2, 0]], [r * 0.3, r * 0.22, r * 0.2], { sides: 4, rings: 2 }), stalk, 80);
  return stand(join([top, stem]), at, up, Math.abs(up[2]) > 0.8 ? [0, 1, 0] : [0, 0, 1]);
}

/** A pad of moss lying over `at` with its top toward `up`: a low, lumpy mat whose edge hangs down in ragged tongues. */
function mossPad(at: Vec3, up: Vec3, rx: number, rz: number, hang: number, color: number, seed: number, n = 12): THREE.BufferGeometry {
  const hand = new Hand(seed);
  const high = Math.min(rx, rz) * 0.26;
  const ring = (k: number, y: number, lump: number): Vec3[] => Array.from({ length: n }, (_, j) => {
    const a = (j / n) * Math.PI * 2;
    const q = k * (1 + hand.off(0.14));
    return [Math.cos(a) * rx * q, y + hand.off(lump), Math.sin(a) * rz * q] as Vec3;
  });
  // Every second point of the edge is the tip of a tongue, the ones between are pulled up and in.
  const edge = ring(1, 0, 0).map(([x, y, z], j) => (j % 2 ? [x, y - hang * hand.range(0.6, 1.25), z] : [x * 0.86, y - hang * 0.1, z * 0.86]) as Vec3);
  const light = new THREE.Color(tone(color, 1.35, 0xc8cc70, 0.14)), dark = new THREE.Color(tone(color, 0.3));
  return stand(finish(loft([[[0, high, 0]], ring(0.42, high * 0.85, high * 0.5), ring(0.8, high * 0.35, high * 0.6), edge], (i, j) => (i === 3 ? (j % 2 ? 0.55 : 0.4) : i === 2 && j % 2 ? 0.8 : 1)), (p, _n, out) => {
    out.copy(dark).lerp(light, Math.min(1, Math.max(0, 0.42 + p.y / (high * 4) + (noise3(p.x * 13, p.y * 13, p.z * 13, seed) - 0.5) * 1.5)));
  }, 16), at, up, Math.abs(up[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1]);
}

// ---------------------------------------------------------------- Thornling

function thornlingPieces(color: number): Pieces {
  const hand = new Hand(11);
  const skin = tone(color, 1.55, 0xb9c94e, 0.12);
  const thornRoot = 0x4a3a26, thornTip = 0xd8cf8e;
  const parts: THREE.BufferGeometry[] = [];

  // The pod: rings from the tail to the lip, then back inside to the throat. `t` tilts a ring's plane upward.
  const S = 16;
  const rings: Array<{ y: number; z: number; t: number; a: number; b: number; cut: number }> = [
    { y: 0.36, z: -0.4, t: -0.2, a: 0.13, b: 0.11, cut: 0.1 },
    { y: 0.44, z: -0.25, t: 0.1, a: 0.29, b: 0.24, cut: 0.14 },
    { y: 0.52, z: -0.07, t: 0.3, a: 0.37, b: 0.31, cut: 0.13 },
    { y: 0.6, z: 0.08, t: 0.5, a: 0.4, b: 0.32, cut: 0.1 },
    { y: 0.65, z: 0.2, t: 0.68, a: 0.39, b: 0.29, cut: 0.03 },
    { y: 0.645, z: 0.2, t: 0.68, a: 0.31, b: 0.21, cut: 0 },
    { y: 0.53, z: 0.08, t: 0.6, a: 0.19, b: 0.14, cut: 0 },
  ];
  const onRing = (k: number, a: number, out = 1, groove = 0): Vec3 => {
    const q = rings[k];
    // The corners of the mouth are cut back into the cheeks and the lower jaw juts out: a grin, not a pipe.
    const jaw = k === 4 || k === 5 ? 0.09 * Math.max(0, -Math.sin(a)) - 0.12 * Math.cos(a) ** 4 : 0;
    const x = Math.cos(a) * q.a * (1 - groove * q.cut) * out;
    const v = Math.sin(a) * q.b * (1 - groove * q.cut) * out;
    return [x, q.y + v * Math.cos(q.t) + jaw * Math.sin(q.t), q.z - v * Math.sin(q.t) + jaw * Math.cos(q.t)];
  };
  const loops: Vec3[][] = [[[0, 0.36, -0.47]], ...rings.map((_, k) => Array.from({ length: S }, (_v, j) => onRing(k, (j / S) * Math.PI * 2, 1, j % 2)))];
  const back = new THREE.Color(skin), belly = new THREE.Color(tone(skin, 1.2, 0xd9d49a, 0.45)), dark = new THREE.Color(tone(color, 0.7, 0x3a4a20, 0.3));
  const gum = new THREE.Color(0xa8443a), gullet = new THREE.Color(0x4a1418);
  parts.push(finish(loft(loops, (i, j) => (i === 5 ? 1.2 : i === 6 ? gum : i === 7 ? gullet : j % 2 && i > 0 ? 0.62 : 1.08)), (p, _n, out) => {
    // Dark crown, lit flanks, a pale belly.
    out.copy(back).lerp(dark, Math.min(1, Math.max(0, (p.y - 0.66) * 2.2 - p.z)) * 0.7).lerp(belly, Math.min(1, Math.max(0, (0.5 - p.y) * 3)));
    out.multiplyScalar(0.85 + noise3(p.x * 6 + 4, p.y * 6, p.z * 6 + 4, 3) * 0.3);
  }, 38));
  // Teeth: long uneven thorns, the lower row biting past the lip.
  const teeth: Array<[number, number, number]> = [[0.5, 0.13, -1], [0.95, 0.17, -1], [1.35, 0.12, -1], [1.85, 0.19, -1], [2.25, 0.13, -1], [2.7, 0.15, -1],
    [3.75, 0.15, 1], [4.15, 0.22, 1], [4.55, 0.14, 1], [4.95, 0.17, 1], [5.35, 0.24, 1], [5.8, 0.14, 1]];
  for (const [a, len, up] of teeth) {
    const o = onRing(4, a, 0.93);
    const n: Vec3 = [-Math.cos(a) * 0.3, up * 0.8, 0.45];
    const tip: Vec3 = [o[0] + n[0] * len, o[1] + n[1] * len, o[2] + n[2] * len + (up > 0 ? 0.02 : 0.06)];
    parts.push(finish(strand([o, tip], [0.034, 0.01], { sides: 3, rings: 1 }), fade(0xb99c5c, 0xfff2c8, near(o, len * 0.6)), 20));
  }
  // The mane: three rows of thorns swept back from the brow to the tail.
  const mane: Array<[number, number, number, number]> = [
    [3, 1.57, 0.42, 0.055], [3, 1.05, 0.34, 0.048], [3, 2.12, 0.36, 0.048], [2, 1.35, 0.46, 0.055], [2, 1.9, 0.4, 0.05],
    [2, 0.72, 0.3, 0.042], [2, 2.45, 0.32, 0.042], [1, 1.57, 0.38, 0.05], [1, 0.9, 0.28, 0.04], [1, 2.3, 0.26, 0.04],
  ];
  for (const [k, a, len, w] of mane) {
    const o = onRing(k, a, 0.9);
    const side = Math.cos(a) * 0.55 + hand.off(0.08);
    const lift = k === 3 ? 0.85 : k === 2 ? 0.6 : 0.25;
    parts.push(finish(strand([o, [o[0] + side * len * 0.5, o[1] + len * lift * 0.75, o[2] - len * 0.3], [o[0] + side * len * 0.8, o[1] + len * lift * 0.85, o[2] - len * 0.95]],
      [w, w * 0.62, 0.006], { sides: 4, rings: 3, flat: 0.75 }), fade(thornRoot, thornTip, (p) => near(o, len)(p) ** 1.6 * 1.1), 40));
  }
  // Leaf ears, one long, one torn short.
  const leafy = surface({ base: 0xa4c94f, mottle: 0x6e9a35, mottleSize: 5 });
  parts.push(finish(leaf([-0.3, 0.76, 0], [-0.72, 1.02, -0.16], 0.22, [0.2, 0.75, 0.6], 0.12), leafy, 24));
  parts.push(finish(leaf([0.3, 0.76, 0.02], [0.55, 0.86, -0.1], 0.17, [-0.2, 0.75, 0.6], 0.16), leafy, 24));
  // Root legs: raised elbows, wrists close to the ground, claws that grip.
  const root = surface({ base: 0x8a6b42, mottle: 0x5c4a2c, mottleSize: 4, footHeight: 0.2, foot: 0x3c2f1e });
  for (const s of [-1, 1]) {
    const reach = s < 0 ? 0.06 : 0;
    const fore: Vec3[] = [[0.24 * s, 0.42, 0.1], [0.46 * s, 0.56, 0.2], [0.52 * s, 0.3, 0.36 + reach], [0.45 * s, 0.05, 0.42 + reach]];
    parts.push(finish(strand(fore, [0.09, 0.075, 0.05, 0.05], { sides: 6, rings: 6, flute: 0.16, twist: 0.3 }), root, 60));
    for (const a of [-0.6, 0.1, 0.8]) parts.push(finish(strand([[0.45 * s, 0.07, 0.4 + reach], [(0.45 + Math.sin(a) * 0.09) * s, 0.075, 0.49 + reach], [(0.45 + Math.sin(a) * 0.15) * s, 0.0, 0.56 + reach]], [0.035, 0.026, 0.004], { sides: 3, rings: 2 }), fade(0x6b5233, thornTip, (p) => (p.z - 0.42 - reach) * 7), 30));
    const hind: Vec3[] = [[0.18 * s, 0.38, -0.2], [0.42 * s, 0.44, -0.3], [0.42 * s, 0.18, -0.42], [0.4 * s, 0.03, -0.3]];
    parts.push(finish(strand(hind, [0.085, 0.07, 0.045, 0.045], { sides: 6, rings: 5, flute: 0.16 }), root, 60));
    for (const a of [-0.3, 0.7]) parts.push(finish(strand([[0.4 * s, 0.05, -0.32], [(0.4 + Math.sin(a) * 0.12) * s, 0.0, -0.18]], [0.035, 0.004], { sides: 3, rings: 1 }), fade(0x6b5233, thornTip, (p) => (p.z + 0.32) * 7), 30));
  }
  // The lit throat, and two slanted eyes under the brow thorns.
  const lit = [finish(put(blob([0.15, 0.095, 0.05], { detail: 1, lump: 0.35, grain: 2.4 }), [0, 0.52, 0.06], [-0.6, 0, 0]), 0xffffff)];
  for (const s of [-1, 1]) lit.push(finish(leaf([0.07 * s, 0.9, 0.085], [0.25 * s, 0.945, -0.015], 0.095, [0, 0.75, 0.65], 0, 0.3), 0xffffff));
  return { flesh: join(parts), lit: join(lit) };
}

/**
 * Thornling: a feral bramble imp. A ridged seed pod split into one wide, tilted maw with a lit throat, a mane of thorns
 * swept off its back, and bent root legs that hold it low like a spider about to leap.
 */
export function thornling(color: number, accent: number): ModelRig {
  const g = sculpted(`thornling ${color}`, () => thornlingPieces(color));
  const r = rig(1.15);
  const flesh = hide();
  const glow = glowMat(accent, 2.4);
  track(r, flesh, glow);
  r.glow.push(glow);
  r.body.add(mesh(g.flesh, flesh), mesh(g.lit, glow));
  return r;
}

// ---------------------------------------------------------------- Sporecaster

function sporecasterPieces(color: number): Pieces {
  const pale = 0xd9caa8, shadow = 0x7d6a72;
  const parts: THREE.BufferGeometry[] = [];

  // The robe: hanging folds, ragged at the hem, bent forward at the shoulders.
  const S = 16;
  const robe = [[0, 0.02, 0.37, 0.34], [0.12, 0, 0.31, 0.3], [0.32, -0.06, 0.245, 0.25], [0.52, -0.15, 0.24, 0.27], [0.72, -0.2, 0.26, 0.25], [0.86, -0.08, 0.19, 0.2], [0.94, 0.06, 0.09, 0.09]];
  const folds = robe.map(([y, z, a, b], i) => Array.from({ length: S }, (_, j) => {
    const t = (j / S) * Math.PI * 2 + i * 0.05;
    const k = 1 - (j % 2) * (0.2 - i * 0.022);
    const rag = i === 0 ? noise3(j * 1.7, 2, 4) * 0.12 : 0;
    return [Math.cos(t) * a * k, y + rag, z + Math.sin(t) * b * k] as Vec3;
  }));
  parts.push(finish(loft(folds, (i, j) => (j % 2 ? 0.6 : 1.1) * (i === 0 ? 0.75 : 1)), surface({ base: pale, mottle: 0xa9938a, mottleSize: 4, footHeight: 0.3, foot: shadow }), 34));
  // Hyphae creep out from under the hem.
  for (const [a, len] of [[0.4, 0.24], [1.3, 0.2], [2.3, 0.28], [3.5, 0.2], [4.6, 0.26], [5.6, 0.18]]) {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    parts.push(finish(strand([[c * 0.27, 0.09, s * 0.25], [c * 0.4, 0.05, s * 0.38], [c * (0.33 + len) + s * 0.07, 0.0, s * (0.31 + len)]], [0.055, 0.035, 0.005], { sides: 4, rings: 3 }), fade(pale, shadow, (p) => (Math.hypot(p.x, p.z) - 0.3) * 5), 60));
  }
  // The face: a gaunt hood of flesh, a long drooping nose and a beard of threads.
  parts.push(finish(put(blob([0.15, 0.17, 0.14], { detail: 1, lump: 0.12, seed: 4 }), [0, 0.84, 0.13]), surface({ base: tone(pale, 0.9), mottle: 0x9c8480, mottleSize: 6 }), 60));
  parts.push(finish(strand([[0, 0.88, 0.22], [0.01, 0.84, 0.35], [0.03, 0.73, 0.37]], [0.05, 0.045, 0.008], { sides: 5, rings: 4 }), fade(tone(pale, 0.95), 0xc27a92, (p) => (p.z - 0.22) * 6), 70));
  for (const [x, len] of [[-0.09, 0.2], [-0.045, 0.3], [0.005, 0.24], [0.055, 0.34], [0.1, 0.18]]) {
    parts.push(finish(strand([[x, 0.76, 0.21], [x * 1.3, 0.76 - len * 0.5, 0.27], [x * 0.9, 0.76 - len, 0.23]], [0.03, 0.026, 0.004], { sides: 3, rings: 3 }), fade(0xf0e6cc, 0xb8a090, (p) => (0.76 - p.y) / len), 40));
  }
  // Arms out of the folds, and long fingers closed around the sac.
  const sac: Vec3 = [0.02, 0.55, 0.5];
  for (const s of [-1, 1]) {
    parts.push(finish(strand([[0.18 * s, 0.7, -0.06], [0.36 * s, 0.52, 0.1], [0.24 * s, 0.47, 0.36]], [0.1, 0.085, 0.032], { sides: 6, rings: 4, flute: 0.18 }), surface({ base: pale, mottle: 0xa9938a, mottleSize: 5 }), 60));
    // A torn sleeve hangs from each elbow.
    for (const k of [0, 1, 2]) parts.push(finish(leaf([(0.34 - k * 0.035) * s, 0.5, 0.07 + k * 0.08], [(0.38 - k * 0.04) * s, 0.24 + k * 0.05, 0.03 + k * 0.09], 0.12, [s, 0, 0.3]), fade(pale, shadow, (p) => (0.5 - p.y) * 3.5), 30));
    for (let f = 0; f < 4; f++) {
      const e = -0.95 + f * 0.5;
      const on = (x: number, y: number, z: number): Vec3 => [sac[0] + x * 0.17 * s, sac[1] + y * 0.17, sac[2] + z * 0.17];
      parts.push(finish(strand([[0.235 * s, 0.48 + f * 0.012, 0.35], on(1.12, e * 0.7, 0.05), on(0.75, e * 1.02, 0.72), on(0.12, e * 0.9 + 0.12, 1.08)], [0.026, 0.026, 0.018, 0.004], { sides: 3, rings: 3 }), fade(pale, 0x8d5a86, (p) => (p.z - 0.42) * 5), 50));
    }
  }
  // Smaller mushrooms on the hunched back.
  const young = 0xe9c792;
  for (const [at, up, h, w, seed] of [[[-0.12, 0.7, -0.42], [-0.35, 0.5, -0.8], 0.16, 0.12, 1], [[0.1, 0.8, -0.38], [0.2, 0.55, -0.85], 0.2, 0.1, 2], [[0.22, 0.54, -0.3], [0.75, 0.35, -0.6], 0.11, 0.09, 3], [[0.0, 0.48, -0.4], [-0.1, 0.3, -0.9], 0.09, 0.07, 4]] as Array<[Vec3, Vec3, number, number, number]>) {
    parts.push(toadstool(at, up, h, w, young, pale, seed));
  }

  // The cap: its own part, pivoting on the neck. `u` runs from the crown to the rim, `a` around (front = π/2).
  // A soft crown slumped to the back, a wide wavy brim, three tears; the widest one opens over the face.
  const over = (u: number, a: number): Vec3 => {
    const torn = 0.46 * bump(a, 1.62, 0.6) + 0.36 * bump(a, 4.0, 0.32) + 0.34 * bump(a, 5.8, 0.28);
    const R = 0.58 * (1 + (0.1 * Math.sin(a * 2 + 0.6) + 0.06 * Math.sin(a * 5 + 1)) * u) * (1 - torn * u * u);
    const slump = (1 - u) ** 1.2;
    const x = Math.cos(a) * R * u ** 0.9 - 0.17 * slump;
    const z = Math.sin(a) * R * u ** 0.9 - 0.04 - 0.16 * slump;
    const crown = 0.42 * (1 - Math.min(1, u / 0.62) ** 2.4) ** 0.8;
    const brim = 0.3 * Math.max(0, u - 0.5) * Math.sin(a * 3 + 0.4) - 0.5 * Math.max(0, u - 0.5) * (1 - bump(a, 1.62, 0.9));
    return [x, 0.1 + crown + brim + z * 0.2 + x * 0.14 * u + torn * 0.1 * u, z];
  };
  const C = 20;
  const around = (f: (a: number, j: number) => Vec3) => Array.from({ length: C }, (_, j) => f((j / C) * Math.PI * 2, j));
  const under = (u: number, dy: number, gill: number) => around((a, j) => { const p = over(1, a); return [p[0] * u, p[1] * u * 0.9 + dy + (j % 2) * gill, p[2] * u]; });
  const violet = tone(color, 1.35), rim = tone(color, 2.4, 0xe9b6d8, 0.45), deep = tone(color, 0.75, 0x2d1840, 0.3);
  const cols = [violet, rim, deep, 0xdcb9b0].map((c) => new THREE.Color(c));
  const capForm = finish(loft([[over(0, 0)], around((a) => over(0.3, a)), around((a) => over(0.48, a)), around((a) => over(0.62, a)), around((a) => over(0.88, a)), around((a) => over(1, a)), under(0.9, -0.04, 0), under(0.5, -0.01, 0.06), under(0.16, 0.0, 0)],
    (i, j) => (i < 6 ? (j % 2 && i > 0 ? 0.74 : 1.06) : i === 6 ? 0.75 : j % 2 ? 0.4 : 0.8)), (p, n, out) => {
    const d = Math.hypot(p.x + 0.04, p.z + 0.06);
    if (n.y < -0.05 && p.y < 0.12) { out.copy(cols[3]); return; }
    out.copy(cols[2]).lerp(cols[0], Math.min(1, Math.max(0, 0.15 + p.y * 2.2))).lerp(cols[1], Math.min(1, Math.max(0, (d - 0.42) * 7)) * 0.8);
    out.multiplyScalar(0.8 + noise3(p.x * 5 + 2, p.y * 5, p.z * 5 + 2, 6) * 0.42);
  }, 50);
  const capParts = [capForm];
  // Pale scales of the old veil: flat, irregular, never round.
  const up = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  for (const [u, a, w] of [[0.3, 2.3, 0.08], [0.2, 5.2, 0.06], [0.4, 0.6, 0.1], [0.46, 3.6, 0.13], [0.52, 1.5, 0.055], [0.5, 5.0, 0.08], [0.74, 0.75, 0.1], [0.78, 2.7, 0.12], [0.8, 4.75, 0.09], [0.8, 0.1, 0.05]]) {
    const c = new THREE.Vector3(...over(u, a));
    e1.set(...over(u + 0.05, a)).sub(c).normalize();
    e2.set(...over(u, a + 0.1)).sub(c).normalize();
    up.crossVectors(e2, e1).normalize();
    if (up.y < 0) up.negate();
    const spot = (k: number, h: number): Vec3[] => Array.from({ length: 6 }, (_, j) => {
      const t = (j / 6) * Math.PI * 2;
      const q = w * k * (0.45 + 1.1 * noise3(j * 1.9, a * 3, u * 9));
      return c.clone().addScaledVector(e1, Math.cos(t) * q * 0.8).addScaledVector(e2, Math.sin(t) * q * 1.15).addScaledVector(up, h).toArray() as Vec3;
    });
    capParts.push(finish(loft([spot(1.15, -0.02), spot(0.7, 0.012), [c.clone().addScaledVector(up, 0.018).toArray() as Vec3]], (i) => (i === 0 ? 0.6 : 1)), surface({ base: 0xf3dfcf, mottle: 0xcfa3b8, mottleSize: 7 }), 40));
  }

  const lit = [finish(put(blob([0.125, 0.14, 0.125], { detail: 1, lump: 0.16, seed: 5 }), sac), 0xffffff)];
  for (const s of [-1, 1]) lit.push(finish(leaf([0.035 * s, 0.85, 0.28], [0.15 * s, 0.885, 0.215], 0.08, [0, 0.3, 1], 0, 0.3), 0xffffff));
  return { flesh: join(parts), cap: join(capParts), lit: join(lit) };
}

/**
 * Sporecaster: a stooped mushroom hermit. A torn, drooping cap for a hat, a robe of pale mycelium over a hunched back
 * where smaller mushrooms grow, and long fingers cradling the spore sac it feeds.
 */
export function sporecaster(color: number, accent: number): ModelRig {
  const g = sculpted(`sporecaster ${color}`, () => sporecasterPieces(color));
  const r = rig(1.5);
  const flesh = hide();
  const glow = glowMat(accent, 2.2);
  track(r, flesh, glow);
  r.glow.push(glow);
  const cap = mesh(g.cap, flesh, 0, 0.92, 0.02);
  r.body.add(mesh(g.flesh, flesh), cap, mesh(g.lit, glow));
  r.parts.cap = cap;
  return r;
}

// ---------------------------------------------------------------- Barkhide

function barkhidePieces(color: number): Pieces {
  const wood = tone(color, 2.5, 0xb0a88e, 0.42), deepWood = tone(color, 1.0, 0x4a4438, 0.3), heart = 0xe0bd84, mossy = 0x688a3a;
  const bark = (seed = 1): Paint => surface({ base: wood, mottle: deepWood, mottleSize: 3, seed });
  const parts: THREE.BufferGeometry[] = [];

  // The trunk: deep bark grooves from the root flare to a snapped rim, then down into the hollow top.
  const S = 14;
  const trunk = [[0, 0, 0.8, 0.68], [0.2, 0, 0.62, 0.54], [0.5, 0, 0.53, 0.46], [0.85, 0.02, 0.57, 0.48], [1.18, 0.04, 0.68, 0.54], [1.46, 0.03, 0.6, 0.5], [1.66, -0.05, 0.45, 0.38], [1.76, -0.08, 0.4, 0.34]];
  const skinAt = (i: number, j: number, out = 1): Vec3 => {
    const [y, z, a, b] = trunk[i];
    const t = (j / S) * Math.PI * 2;
    const k = (1 - (j % 2) * 0.13) * out * (0.95 + 0.1 * noise3(i, j * 0.8, 3));
    const jag = i === 7 ? 0.26 * noise3(j * 1.3, 7, 1) * (0.7 - 0.6 * Math.sin(t)) : 0;
    return [Math.cos(t) * a * k, y + jag, z + Math.sin(t) * b * k];
  };
  parts.push(finish(loft([...trunk.map((_, i) => Array.from({ length: S }, (_v, j) => skinAt(i, j))), [[0, 1.7, -0.08]]],
    (i, j) => (i === 0 ? 0.5 : i < 8 ? (j % 2 ? 0.45 : 1.12) : 0.5)), bark(), 28));
  // Splinters where the crown snapped off, tallest at the back.
  for (const [a, h, w] of [[3.7, 0.2, 0.11], [4.25, 0.33, 0.13], [4.9, 0.24, 0.12], [5.5, 0.3, 0.12], [6.1, 0.14, 0.1], [3.05, 0.16, 0.1], [0.75, 0.08, 0.09], [2.45, 0.06, 0.08]]) {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    parts.push(finish(strand([[c * 0.36, 1.64, -0.08 + s * 0.3], [c * 0.42, 1.72 + h, -0.08 + s * 0.4]], [w, 0.01], { sides: 4, rings: 1 }), fade(wood, heart, (p) => (p.y - 1.7) * 3.6), 30));
  }
  // Roots for feet: a heavy splay that carries the weight.
  for (const [a, len, w] of [[0.55, 0.46, 0.19], [1.25, 0.34, 0.16], [2.0, 0.42, 0.18], [2.75, 0.5, 0.2], [3.9, 0.42, 0.18], [5.2, 0.44, 0.19]]) {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    parts.push(finish(strand([[c * 0.38, 0.5, s * 0.34], [c * 0.62, 0.24, s * 0.55], [c * (0.66 + len * 0.6) - s * 0.05, 0.08, s * (0.58 + len * 0.6)], [c * (0.66 + len) + s * 0.1, 0.0, s * (0.58 + len)]], [w, w * 0.9, w * 0.55, 0.01], { sides: 6, rings: 4, flute: 0.24, twist: 0.15 }),
      surface({ base: wood, mottle: deepWood, mottleSize: 3, footHeight: 0.22, foot: 0x4a3a26 }), 28));
  }
  // The face, tilted up at its prey: a knothole with a splintered lower lip, under a heavy root for a brow.
  const N = 12;
  const F: Vec3 = [0, 1.45, 0.47], tilt = -0.75;
  const hole = (z: number, a: number, b: number): Vec3[] => Array.from({ length: N }, (_, j) => {
    const t = (j / N) * Math.PI * 2;
    // Corners pulled down: a grim arch, never a smile.
    return [Math.cos(t) * a, Math.sin(t) * b * (Math.sin(t) < 0 ? 0.62 : 0.72) - 0.12 * Math.cos(t) ** 2 + 0.03, z - 0.12 * Math.cos(t) ** 2];
  });
  parts.push(put(finish(loft([hole(-0.2, 0.46, 0.4), hole(0.08, 0.39, 0.3), hole(0.1, 0.32, 0.21), hole(-0.06, 0.28, 0.17), [[0, 0, -0.1]]], (i) => [0.7, 1.2, 0.95, 0.1, 0.05][i]), bark(5), 30), F, [tilt, 0, 0]));
  parts.push(put(finish(strand([[-0.54, 0.38, -0.3], [-0.29, 0.34, -0.02], [0.0, 0.17, 0.08], [0.29, 0.34, -0.01], [0.56, 0.5, -0.28]], [0.07, 0.11, 0.08, 0.1, 0.02], { sides: 8, rings: 7, flute: 0.26, twist: 0.6 }), surface({ base: tone(wood, 1.2), mottle: deepWood, mottleSize: 5, seed: 6 }), 28), F, [tilt, 0, 0]));
  // Splinters for teeth.
  for (const [x, h, w] of [[-0.2, 0.15, 0.05], [-0.08, 0.1, 0.06], [0.06, 0.17, 0.055], [0.19, 0.11, 0.05]]) {
    const y = -0.13 - x * x * 1.6;
    parts.push(put(finish(strand([[x, y, 0.06], [x * 0.9 + 0.01, y + h, 0.11]], [w, 0.006], { sides: 3, rings: 1 }), fade(wood, heart, (p) => (p.y - y) * 9), 20), F, [tilt, 0, 0]));
  }

  // Shoulders: a mass of root on each side under layered bark plates. The left one is a rampart.
  const shingle = (at: Vec3, along: Vec3, facing: Vec3, h: number, w: number, seed: number) => parts.push(stand(finish(plate(h, [w * 0.75, w, w * 0.92, w * 0.5], 0.12, { bow: w * 0.45, curl: h * 0.2, cols: 2 }), surface({ base: tone(wood, 1.3, 0xc8bfa4, 0.15), mottle: tone(deepWood, 1.5), mottleSize: 5, edge: 0.4, footHeight: h * 0.5, foot: tone(deepWood, 0.8), seed }), 24), at, along, facing));
  parts.push(finish(strand([[-0.3, 1.32, 0], [-0.7, 1.5, 0], [-1.05, 1.36, 0.02]], [0.36, 0.38, 0.3], { sides: 8, rings: 4, cut: true, flute: 0.1 }), bark(3), 30));
  parts.push(finish(strand([[0.3, 1.3, 0], [0.66, 1.42, 0], [0.92, 1.36, 0.02]], [0.3, 0.27, 0.2], { sides: 8, rings: 4, cut: true, flute: 0.1 }), bark(4), 30));
  shingle([-1.0, 1.62, 0.0], [-0.72, -0.69, 0.05], [-0.69, 0.72, 0.1], 0.44, 0.36, 2);
  shingle([-0.8, 1.8, 0.03], [-0.93, -0.36, -0.06], [-0.36, 0.93, 0.12], 0.44, 0.39, 3);
  shingle([-0.56, 1.93, -0.02], [-0.98, -0.18, 0.08], [-0.18, 0.98, 0.0], 0.44, 0.35, 4);
  shingle([-0.75, 1.62, 0.28], [-0.35, -0.8, 0.45], [-0.25, 0.4, 0.9], 0.46, 0.26, 5);
  shingle([-0.75, 1.62, -0.26], [-0.35, -0.8, -0.45], [-0.25, 0.4, -0.9], 0.46, 0.26, 6);
  shingle([0.78, 1.58, 0], [0.8, -0.6, 0], [0.6, 0.8, 0], 0.36, 0.25, 7);
  shingle([0.5, 1.68, 0.02], [0.93, -0.3, 0], [0.3, 0.93, 0], 0.42, 0.28, 8);
  // Moss has settled on the rampart and spills over the snapped crown.
  parts.push(mossPad([-0.5, 1.9, -0.02], [-0.12, 1, 0.1], 0.25, 0.34, 0.2, mossy, 21, 12));
  parts.push(mossPad([0.03, 1.8, -0.06], [0.12, 1, 0.16], 0.41, 0.35, 0.17, mossy, 22, 12));
  // Slabs of old bark lifting off the flanks.
  shingle([-0.4, 0.98, 0.42], [-0.08, -1, 0.02], [-0.62, 0, 0.8], 0.52, 0.17, 9);
  shingle([0.36, 0.62, 0.42], [0.12, -1, 0.1], [0.55, 0, 0.85], 0.42, 0.15, 10);
  shingle([0.05, 1.3, -0.5], [0.02, -1, -0.02], [0.05, 0, -1], 0.7, 0.24, 11);
  // One living branch left on the light shoulder.
  parts.push(finish(strand([[0.52, 1.55, -0.2], [0.66, 1.82, -0.3], [0.86, 1.98, -0.34]], [0.07, 0.045, 0.01], { sides: 5, rings: 4 }), bark(8), 60));
  for (const [tip, w] of [[[1.06, 2.02, -0.24], 0.13], [[0.74, 2.02, -0.52], 0.12], [[0.62, 2.04, -0.16], 0.1]] as Array<[Vec3, number]>) parts.push(finish(leaf([0.78, 1.93, -0.32], tip, w, [0, 1, 0.2]), surface({ base: 0x9cc24a, mottle: 0x668f33, mottleSize: 6 }), 20));
  // Shelf fungus climbs the trunk.
  const cream = 0xe2cf9d;
  for (const [at, out, w] of [[[0.46, 0.98, 0.26], [0.8, 0, 0.5], 0.24], [[0.5, 0.76, 0.2], [0.9, 0, 0.35], 0.17], [[-0.4, 0.62, 0.28], [-0.7, 0, 0.6], 0.18], [[-0.3, 0.95, -0.4], [-0.5, 0, -0.8], 0.22], [[0.24, 0.72, -0.42], [0.4, 0, -0.9], 0.2]] as Array<[Vec3, Vec3, number]>) parts.push(shelf(at, out, w, cream));

  // The heavy arm: a trunk of its own, its root fingers sunk into a boulder. The light arm: a bent root with claws.
  const fist: Vec3 = [-0.24, -0.98, 0.16];
  const grip = (a: number, w: number): THREE.BufferGeometry => {
    const on = (e: number, k: number): Vec3 => [fist[0] + Math.sin(a) * Math.cos(e) * k, fist[1] + 0.02 + Math.sin(e) * k * 0.92, fist[2] + Math.cos(a) * Math.cos(e) * k];
    return finish(strand([on(1.3, 0.38), on(0.75, 0.44), on(0.15, 0.45), on(-0.45, 0.4)], [w, w, w * 0.8, 0.012], { sides: 4, rings: 4 }), bark(9), 34);
  };
  const armL = join([
    finish(strand([[0, 0.02, 0], [-0.2, -0.36, 0.0], [-0.24, -0.78, 0.14]], [0.27, 0.23, 0.33], { sides: 10, rings: 5, flute: 0.2, twist: 0.12 }), bark(10), 28),
    put(finish(rock(0.47, { cuts: 9, detail: 1, squash: 0.92, seed: 8 }), surface({ base: 0xcfd2cc, mottle: 0x6d757c, mottleSize: 3.4, edge: 0.25, moss: mossy, mossCover: 0.4 }), 8), [fist[0], fist[1] - 0.4, fist[2]]),
    mossPad([fist[0] - 0.14, fist[1] + 0.29, fist[2] + 0.27], [-0.35, 0.75, 0.6], 0.22, 0.2, 0.12, mossy, 23, 8),
    grip(-1.5, 0.1), grip(-0.45, 0.11), grip(0.5, 0.1), grip(1.5, 0.09), grip(3.0, 0.1),
  ]);

  const wrist: Vec3 = [0.16, -0.82, 0.2];
  const armR = join([
    finish(strand([[0, 0, 0], [0.18, -0.4, -0.04], wrist], [0.17, 0.13, 0.12], { sides: 8, rings: 5, flute: 0.18, twist: 0.4 }), bark(11), 30),
    ...[-0.7, -0.1, 0.5, 1.5].map((a) => finish(strand([[wrist[0], wrist[1] + 0.06, wrist[2]], [wrist[0] + Math.sin(a) * 0.13, wrist[1] - 0.16, wrist[2] + Math.cos(a) * 0.12], [wrist[0] + Math.sin(a) * 0.1, wrist[1] - 0.4, wrist[2] + Math.cos(a) * 0.14 + 0.02]], [0.07, 0.06, 0.008], { sides: 4, rings: 3 }), fade(wood, 0x3a2a1c, (p) => (-0.9 - p.y) * 2.6), 50)),
  ]);

  // Eyes deep in the knothole, and sap burning through the cracks of the chest.
  const lit: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) lit.push(put(finish(leaf([0.045 * s, 0.05, 0.09], [0.27 * s, 0.13, 0.03], 0.14, [0, -0.1, 1], 0, 0.3), 0xffffff), F, [tilt, 0, 0]));
  const front = (x: number, y: number): Vec3 => {
    const k = trunk.findIndex(([h]) => h > y);
    const [A, B] = [trunk[k - 1], trunk[k]];
    const f = (y - A[0]) / (B[0] - A[0]);
    const [z, a, b] = [1, 2, 3].map((q) => A[q] + (B[q] - A[q]) * f);
    return [x, y, z + b * Math.sqrt(Math.max(0, 1 - (x / a) ** 2)) + 0.0];
  };
  const crack = (pts: Array<[number, number]>, w: number) => {
    const p = pts.map(([x, y]) => front(x, y));
    lit.push(finish(strand(p, [w * 0.4, w, w * 0.8, 0.004], { sides: 4, rings: p.length - 1, flat: 0.5, up: [0, 0, 1] }), 0xffffff, 20));
  };
  crack([[-0.02, 1.2], [0.07, 1.06], [-0.05, 0.92], [0.05, 0.76], [-0.04, 0.56], [0.03, 0.4]], 0.04);
  crack([[0.06, 1.05], [0.16, 0.99], [0.2, 0.88]], 0.026);
  crack([[-0.05, 0.92], [-0.17, 0.88], [-0.22, 0.74]], 0.026);
  return { flesh: join(parts), armL, armR, lit: join(lit) };
}

/**
 * Barkhide Brute: a walking stump-fortress. A hollow trunk whose snapped top shows its rings, a face in a knothole
 * under a root brow, bark plates layered over uneven shoulders, and one huge arm that holds a mossy boulder for a fist.
 */
export function barkhide(color: number, accent: number): ModelRig {
  const g = sculpted(`barkhide ${color}`, () => barkhidePieces(color));
  const r = rig(2.05);
  const flesh = hide();
  const glow = glowMat(accent, 1.9);
  track(r, flesh, glow);
  r.glow.push(glow);
  r.body.add(mesh(g.flesh, flesh), mesh(g.lit, glow));
  hinge(r, 'armL', [-0.8, 1.42, 0.06], g.armL, flesh);
  hinge(r, 'armR', [0.8, 1.42, 0.06], g.armR, flesh);
  return r;
}

// ---------------------------------------------------------------- Thornveil

/** Thornveil's pivots, relative to its body: the heart, the hinge of a cage door and a shoulder (x is mirrored). */
const HEART: Vec3 = [0, 1.95, 0.45];
const CAGE: Vec3 = [0.62, 1.95, 0.45];
const SHOULDER: Vec3 = [1.32, 2.95, -0.1];

function wardenPieces(color: number, accent: number): Pieces {
  const wood = tone(color, 3.6, 0xa9a48c, 0.38), deep = tone(color, 1.5, 0x3c4030, 0.3), tipped = 0xd9cb9c, bone = 0xe0d6b4, mossy = 0x6d9440;
  const lamp = new THREE.Color(accent);
  /** Bark that catches the heart's light on the faces turned to it. `off` is the piece's place relative to the body. */
  const bark = (seed = 1, off: Vec3 = [0, 0, 0], foot = 0): Paint => {
    const base = surface({ base: wood, mottle: deep, mottleSize: 1.7, seed, ...(foot ? { footHeight: foot, foot: 0x453d2c } : {}) });
    return (p, n, out) => {
      base(p, n, out);
      const x = HEART[0] - p.x - off[0], y = HEART[1] - p.y - off[1], z = HEART[2] - p.z - off[2];
      const d = Math.hypot(x, y, z);
      const facing = (n.x * x + n.y * y + n.z * z) / (d || 1);
      if (facing > 0 && d < 1.3) out.lerp(lamp, 0.75 * facing * (1 - d / 1.3));
    };
  };
  const parts: THREE.BufferGeometry[] = [];

  // The dress: a fluted, twisting bole under roots that wind down and grip the ground.
  const S = 20;
  const bole = [[0, 0, 1.45], [0.16, 0, 1.2], [0.5, -0.05, 0.88], [0.9, -0.14, 0.64], [1.35, -0.25, 0.5]];
  parts.push(finish(loft(bole.map(([y, z, q], i) => Array.from({ length: S }, (_, j) => {
    const a = (j / S) * Math.PI * 2 + i * 0.16;
    const k = q * (1 - (j % 2) * 0.17) * (0.94 + 0.12 * noise3(j * 0.7, i, 2));
    return [Math.cos(a) * k, y, z + Math.sin(a) * k * 0.95] as Vec3;
  })), (i, j) => (j % 2 ? 0.4 : 0.9) * (i === 0 ? 0.6 : 1)), bark(1), 30));
  const hand = new Hand(31);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + hand.off(0.14);
    const turn = 0.5 + hand.off(0.2), out = 1.62 + hand.off(0.22), w = hand.range(0.11, 0.18);
    const at = (t: number, q: number, y: number, z: number): Vec3 => [Math.cos(a + turn * t) * q, y, z + Math.sin(a + turn * t) * q];
    parts.push(finish(strand([at(0, 0.46, 1.5, -0.27), at(0.35, 0.68, 0.95, -0.15), at(0.7, 1.05, 0.42, -0.04), at(1, 1.38, 0.12, 0), at(1.05, out, 0, 0)], [w * 0.7, w, w * 1.1, w * 0.8, 0.012], { sides: 6, rings: 6, flute: 0.24, twist: 0.3 }), bark(i + 2, [0, 0, 0], 0.4), 32));
  }
  // The spine behind the heart, and the fixed half of the ribcage.
  parts.push(finish(strand([[0, 1.15, -0.3], [0.03, 2.0, -0.62], [0, 3.0, -0.4]], [0.5, 0.36, 0.55], { sides: 12, rings: 6, flute: 0.26, twist: 0.12, cut: true }), bark(3), 30));
  const ribs = [0.68, 0.36, 0.04, -0.28, -0.58];
  for (const s of [-1, 1]) {
    ribs.forEach((y, k) => parts.push(finish(strand([[0.1 * s, HEART[1] + y + 0.2, -0.62], [0.55 * s, HEART[1] + y + 0.14, -0.42], [0.74 * s, HEART[1] + y + 0.05, 0.05], [0.63 * s, HEART[1] + y, 0.44]], [0.08, 0.09, 0.09, 0.07], { sides: 5, rings: 3, cut: true }), bark(k + 5), 40)));
    parts.push(finish(strand([[0.42 * s, 1.1, 0.12], [0.66 * s, 1.5, 0.38], [0.7 * s, 2.1, 0.4], [0.62 * s, 2.7, 0.25], [0.4 * s, 3.05, 0.0]], [0.12, 0.09, 0.08, 0.1, 0.12], { sides: 6, rings: 7, flute: 0.2, twist: 0.6, cut: true }), bark(12), 34));
  }
  // Sinews hold the heart from above, below and behind.
  for (const [to, w] of [[[0.06, 2.95, 0.05], 0.06], [[-0.2, 2.85, 0.05], 0.045], [[0.05, 1.15, 0.05], 0.06], [[0.12, 2.1, -0.35], 0.05]] as Array<[Vec3, number]>) {
    const mid: Vec3 = [to[0] * 0.8 + 0.05, (to[1] + HEART[1]) / 2, 0.3];
    parts.push(finish(strand([to, mid, HEART], [w * 1.5, w, w], { sides: 4, rings: 3 }), bark(14), 50));
  }
  // Chest and shoulders: a yoke of fused roots, wider and higher on its right side.
  const yoke = [[2.72, 0.0, 0.42, 0.3], [2.74, 0, 0.72, 0.46], [2.98, 0.03, 1.12, 0.52], [3.2, 0.06, 1.06, 0.5], [3.42, 0.02, 0.6, 0.42], [3.66, 0, 0.3, 0.3]];
  parts.push(finish(loft([...yoke.map(([y, x, a, b], i) => Array.from({ length: 18 }, (_, j) => {
    const t = (j / 18) * Math.PI * 2;
    const k = 1 - (j % 2) * 0.13;
    return [x + Math.cos(t) * a * k, y + Math.cos(t) * a * 0.09 + (i > 1 && i < 4 ? 0.1 * Math.abs(Math.cos(t)) : 0), -0.22 + i * 0.035 + Math.sin(t) * b * k] as Vec3;
  })), [[0, 4.0, 0.12]]], (i, j) => (i === 0 ? 0.25 : j % 2 ? 0.45 : 1.05)), bark(4), 30));
  for (const s of [-1, 1]) for (const [y, z, w] of [[0.14, 0.18, 0.11], [-0.08, 0.24, 0.09]]) {
    parts.push(finish(strand([[0.04 * s, 2.92 + y * 0.5, 0.26 + z * 0.4], [0.5 * s, 3.02 + y, 0.22 + z * 0.5], [0.95 * s, 3.1 + y, 0.02 + z * 0.4], [1.3 * s, 3.02 + y * 0.6, -0.12]], [w * 0.5, w, w, w * 0.8], { sides: 6, rings: 5, flute: 0.22, twist: 0.4, cut: true }), bark(16), 34));
  }

  // The mantle: hanging moss down the back, mats over the shoulders, living leaves pushed through them.
  const tongue = (from: Vec3, by: Vec3, len: number, w: number, seed: number) => parts.push(finish(strand([from, [from[0] + by[0] * 0.5, from[1] - len * 0.45, from[2] + by[2] * 0.7], [from[0] + by[0], from[1] - len, from[2] + by[2]]], [w * 0.8, w, w * 0.7, 0.01], { sides: 4, rings: 4, flat: 0.24, up: [by[0] * 0.6, 0.1, from[2] < 0 ? -1 : 1], knots: 0.25, seed }), fade(tone(mossy, 1.15, 0xd8e07a, 0.12), tone(mossy, 0.34), (p) => (from[1] - p.y) / len, seed), 24));
  for (const [x, len, w] of [[-1.15, 1.25, 0.2], [-0.86, 1.75, 0.24], [-0.55, 1.5, 0.22], [-0.24, 2.05, 0.25], [0.1, 1.7, 0.22], [0.42, 1.95, 0.24], [0.72, 1.45, 0.22], [1.0, 1.15, 0.2]]) tongue([x, 3.1 - Math.abs(x) * 0.05, -0.46 + Math.abs(x) * 0.12], [x * 0.2, 0, -0.42], len, w, Math.round(x * 100) + 200);
  parts.push(mossPad([-0.84, 3.3, -0.18], [-0.4, 1, 0.05], 0.66, 0.62, 0.62, mossy, 41, 14));
  parts.push(mossPad([0.84, 3.32, -0.2], [0.45, 1, 0.0], 0.54, 0.56, 0.42, mossy, 42, 12));
  // Leaves overlap down each shoulder like feathers: dark and long at the edge, light and small at the neck.
  for (const s of [-1, 1]) {
    const big = s < 0 ? 1.15 : 0.95;
    for (const [row, n] of [[0, 8], [1, 7], [2, 4]]) for (let i = 0; i < n; i++) {
      const a = ((i + 0.5 + hand.off(0.25)) / n - 0.5) * 3.7, q = [0.42, 0.24, 0.06][row] * big, l = [0.52, 0.44, 0.34][row] * big * hand.range(0.85, 1.2);
      const [c, d] = [Math.cos(a) * s, Math.sin(a)];
      const y = 3.42 + row * 0.1;
      const g = leaf([s * 0.8 + c * q, y, -0.18 + d * q], [s * 0.8 + c * (q + l), y - l * [0.5, 0.3, 0.1][row] + hand.off(0.05), -0.18 + d * (q + l)], l * 0.52, [c * 0.4, 1, d * 0.4], 0, 0.22);
      const k = [0.62, 0.95, 1.3][row] * hand.range(0.85, 1.15);
      parts.push(finish(g, fade(tone(mossy, k * 0.55), tone(mossy, k * 1.25, 0xd8e07a, 0.15), near([s * 0.8, y, -0.18], q + l)), 20));
    }
  }

  // The head: a long carved mask, pale on a hood of bark. `i` runs from the chin to the crown, `j` around it.
  const HEAD: Vec3 = [0, 3.92, 0.3], tilt = -0.22;
  const H = 18;
  const rows: Array<[number, number, number]> = [[-0.56, 0.05, 0.1], [-0.42, 0.13, 0.15], [-0.26, 0.2, 0.2], [-0.1, 0.27, 0.24], [0.04, 0.33, 0.25], [0.15, 0.35, 0.24], [0.26, 0.36, 0.27], [0.38, 0.31, 0.25], [0.5, 0.17, 0.17]];
  const face = (i: number, j: number): { p: Vec3; k: number; front: number } => {
    const [y, a, b] = rows[i];
    const t = (j / H) * Math.PI * 2;
    const front = Math.sin(t);
    const side = Math.abs(Math.cos(t));
    // Sockets either side of the nose ridge, cheekbones under them, a brow that overhangs.
    const socket = front > 0.3 && side > 0.2 && side < 0.9 ? [0, 0, 0, 0.35, 1, 0.9, 0, 0, 0][i] : 0;
    const nose = side < 0.1 && front > 0 ? [0.02, 0.05, 0.1, 0.12, 0.08, 0.04, 0.02, 0.03, 0][i] : 0;
    const brow = front > 0.2 ? [0, 0, 0, 0, 0, 0, 0.09, 0.02, 0][i] * (0.6 + side * 0.6) : 0;
    const z = front * b + nose + brow - socket * 0.12;
    return { p: [Math.cos(t) * a, y + (i === 6 ? side * 0.07 : 0) - (i === 0 ? 0 : 0), z], k: socket ? 0.1 + 0.45 * (1 - socket) : nose || brow ? 1.4 : i < 3 && side > 0.3 && side < 0.6 ? 0.6 : 1.15, front };
  };
  const pale = new THREE.Color(bone);
  parts.push(put(finish(loft([[[0, -0.66, 0.08]], ...rows.map((_, i) => Array.from({ length: H }, (_v, j) => face(i, j).p)), [[0, 0.56, -0.02]]], (i, j) => {
    if (i === 0) return 0.8;
    if (i > rows.length) return 0.7;
    const f = face(i - 1, j);
    return f.front > 0.12 ? pale.clone().multiplyScalar(f.k * (0.85 + 0.3 * noise3(i * 1.7, j * 1.9, 3))) : f.front > -0.12 ? 0.35 : 0.8;
  }), bark(6), 34), HEAD, [tilt, 0, 0]));
  // Bark strips frame the mask, and a beard of roots hangs from the jaw.
  for (const s of [-1, 1]) parts.push(put(finish(strand([[0.1 * s, 0.56, 0.12], [0.36 * s, 0.4, 0.12], [0.41 * s, 0.05, 0.06], [0.3 * s, -0.32, 0.08], [0.24 * s, -0.68, 0.1]], [0.08, 0.1, 0.09, 0.07, 0.01], { sides: 6, rings: 7, flute: 0.22, twist: 0.3 }), bark(8), 34), HEAD, [tilt, 0, 0]));
  for (const [x, len, w] of [[-0.17, 0.5, 0.05], [-0.09, 0.72, 0.06], [0, 0.74, 0.065], [0.08, 0.66, 0.055], [0.17, 0.46, 0.05]]) parts.push(finish(strand([[x, 3.52, 0.42], [x * 1.4, 3.5 - len * 0.5, 0.56], [x * 0.9, 3.5 - len, 0.48]], [w, w * 0.9, 0.008], { sides: 4, rings: 4 }), fade(wood, deep, (p) => (3.5 - p.y) / len), 40));

  // The crown: real branches, forking. Its left side stands whole, its right one is snapped off.
  const branch = (path: Vec3[], radii: number[], sides = 5, rings = path.length * 2 - 1, cut = false) => parts.push(finish(strand(path, radii, { sides, rings, flute: sides === 6 ? 0.2 : 0, twist: 0.4, knots: 0.12, cut, seed: parts.length }), fade(wood, tipped, near(path[0], 1.5)), 40));
  branch([[-0.18, 4.22, 0.16], [-0.6, 4.52, 0.04], [-1.15, 4.62, -0.1], [-1.55, 4.88, -0.08], [-1.62, 5.28, 0.08]], [0.15, 0.13, 0.1, 0.07, 0.01], 6, 9);
  branch([[-0.42, 4.4, 0.08], [-0.52, 4.75, 0.26], [-0.36, 5.2, 0.34]], [0.085, 0.06, 0.008]);
  branch([[-0.9, 4.58, -0.04], [-1.02, 4.92, 0.12], [-0.9, 5.3, 0.14]], [0.08, 0.055, 0.008]);
  branch([[-1.3, 4.68, -0.1], [-1.72, 4.66, 0.1], [-2.02, 4.86, 0.26]], [0.07, 0.05, 0.008]);
  branch([[-0.7, 4.54, 0], [-0.92, 4.56, -0.42], [-1.2, 4.78, -0.72]], [0.075, 0.055, 0.008]);
  branch([[-0.55, 4.86, 0.27], [-0.72, 4.98, 0.42], [-0.78, 5.18, 0.46]], [0.04, 0.03, 0.006], 4, 3);
  branch([[0.18, 4.22, 0.16], [0.55, 4.5, 0.02], [0.92, 4.56, -0.12]], [0.15, 0.13, 0.12], 6, 5, true);
  for (const [y, z, l] of [[0.05, 0.02, 0.3], [-0.04, 0.06, 0.18], [0.02, -0.07, 0.22]]) branch([[0.88, 4.56 + y, -0.12 + z], [0.92 + l, 4.6 + y * 2.4, -0.14 + z * 1.4]], [0.05, 0.004], 3, 1);
  branch([[0.38, 4.38, 0.08], [0.46, 4.78, 0.24], [0.68, 5.12, 0.26]], [0.085, 0.06, 0.008]);
  branch([[0.66, 4.5, 0], [0.86, 4.44, 0.36], [1.16, 4.62, 0.56]], [0.07, 0.05, 0.008]);
  for (const [from, len, w] of [[[-1.1, 4.6, -0.08], 0.75, 0.09], [[-1.48, 4.72, -0.06], 0.5, 0.075], [[0.8, 4.5, -0.1], 0.55, 0.08], [[-0.62, 4.5, 0.02], 0.4, 0.06]] as Array<[Vec3, number, number]>) tongue(from, [0.03, 0, -0.04], len, w, Math.round(len * 100));

  // Eyes, deep in the mask.
  const lit = join([-1, 1].map((s) => put(finish(leaf([0.07 * s, 0.045, 0.24], [0.27 * s, 0.13, 0.14], 0.12, [0.2 * s, 0, 1], 0, 0.3), 0xffffff), HEAD, [tilt, 0, 0])));

  // The heart: a burning seed that hangs in the cage.
  const heart = finish(blob([0.32, 0.4, 0.32], { detail: 2, lump: 0.3, grain: 1.9, seed: 3 }), 0xffffff);
  const out: Pieces = { flesh: join(parts), lit, heart };

  // The cage doors: clawed ribs that lock together over the heart. Each half turns on its flank.
  for (const s of [-1, 1]) {
    const at: Vec3 = [CAGE[0] * s, CAGE[1], CAGE[2]];
    const pieces = ribs.map((y, k) => {
      const over = (k % 2 ? 0.04 : 0.16) - (s > 0 ? 0.04 : 0);
      const drop = (s > 0 ? 0.09 : -0.02) + 0.06 * k;
      return finish(strand([[0, y, -0.04], [0.06 * s, y - 0.02, 0.26], [-0.16 * s, y - drop * 0.6, 0.56], [-(0.62 + over) * s, y - drop - 0.06, 0.64 - 0.05 * Math.abs(k - 2)]], [0.085, 0.105, 0.085, 0.01], { sides: 6, rings: 6, flute: 0.2, twist: 0.25 }), bark(k + 20, at), 34);
    });
    pieces.push(finish(strand([[0.02 * s, -0.8, 0], [0.04 * s, 0, 0.05], [-0.02 * s, 0.86, -0.02]], [0.05, 0.075, 0.05], { sides: 5, rings: 5, cut: true, knots: 0.2 }), bark(26, at), 40));
    for (const [k, len] of [[0, 0.2], [2, 0.24], [3, 0.18]]) pieces.push(finish(strand([[0.03 * s, ribs[k] - 0.02, 0.3], [0.16 * s, ribs[k] + 0.08, 0.3 + len]], [0.05, 0.005], { sides: 3, rings: 1 }), fade(wood, tipped, (p) => (p.z - 0.3) * 5), 20));
    out[s < 0 ? 'cageL' : 'cageR'] = join(pieces);
  }

  // Arms: two roots wound around each other, an elbow of thorns, and claws that nearly touch the ground.
  for (const s of [-1, 1]) {
    const at: Vec3 = [SHOULDER[0] * s, SHOULDER[1], SHOULDER[2]];
    const w = s < 0 ? 1.12 : 1;
    const wrist: Vec3 = s < 0 ? [0.12 * s, -2.02, 0.86] : [0.26 * s, -2.12, 0.62];
    const path: Vec3[] = [[-0.2 * s, 0.12, 0], [0.26 * s, -0.25, -0.1], [0.46 * s, -1.02, -0.18], [0.36 * s, -1.6, 0.3], wrist];
    const pieces = [finish(strand(path, [0.3 * w, 0.26 * w, 0.17 * w, 0.19 * w, 0.11 * w], { sides: 8, rings: 10, flute: 0.24, twist: 0.45, seed: 3 }), bark(30, at), 30)];
    // The second root winds down the first.
    const curve = new THREE.CatmullRomCurve3(path.map((q) => new THREE.Vector3(...q)));
    pieces.push(finish(strand(Array.from({ length: 9 }, (_, i) => {
      const c = curve.getPoint(0.06 + i * 0.105), a = i * 1.15 + (s < 0 ? 0 : 2), q = 0.23 * w * (1 - i * 0.055);
      return [c.x + Math.cos(a) * q, c.y, c.z + Math.sin(a) * q] as Vec3;
    }), [0.1, 0.09, 0.08, 0.05], { sides: 4, rings: 10 }), fade(tone(wood, 1.25), deep, () => 0.15), 50));
    for (const [y, z, len] of [[-0.86, -0.22, 0.42], [-1.08, -0.24, 0.5], [-1.28, -0.02, 0.32]]) pieces.push(finish(strand([[0.44 * s, y, z], [(0.52 + len * 0.3) * s, y + len * 0.3, z - len * 0.4], [(0.52 + len * 0.45) * s, y + len * 0.85, z - len * 0.6]], [0.08, 0.05, 0.006], { sides: 4, rings: 3 }), fade(wood, tipped, (p) => near([0.44 * s, y, z], len)(p) ** 3), 40));
    // The hand: long knuckled fingers, pale at the claws.
    for (const [a, len] of [[-0.95, 0.85], [-0.32, 1.02], [0.32, 0.98], [0.95, 0.8], [2.6, 0.6]]) {
      const [c, d] = [Math.cos(a), Math.sin(a) * s];
      const knuckle: Vec3 = [wrist[0] + d * 0.3, wrist[1] - 0.04, wrist[2] + c * 0.34];
      const joint: Vec3 = [wrist[0] + d * 0.52, wrist[1] - 0.36 * len, wrist[2] + c * 0.56];
      pieces.push(finish(strand([[wrist[0], wrist[1] + 0.06, wrist[2]], knuckle, joint, [wrist[0] + d * 0.38, wrist[1] - 0.86 * len, wrist[2] + c * 0.42]], [0.1, 0.085, 0.07, 0.006], { sides: 4, rings: 6, knots: 0.15 }), fade(wood, tipped, (p) => ((wrist[1] - 0.3 * len - p.y) / len) * 2.6), 40));
    }
    // Moss trails from the forearm.
    for (const [x, y, z, len] of [[0.42, -1.3, 0.08, 0.55], [0.34, -1.62, 0.36, 0.42], [0.44, -0.75, -0.16, 0.6]]) pieces.push(finish(strand([[x * s, y, z], [x * s, y - len * 0.5, z - 0.05], [(x - 0.04) * s, y - len, z - 0.02]], [0.09, 0.08, 0.008], { sides: 4, rings: 3, flat: 0.3, up: [s, 0, 0] }), fade(mossy, tone(mossy, 0.4), (p) => (y - p.y) / len), 30));
    out[s < 0 ? 'armL' : 'armR'] = join(pieces);
  }

  // Tendrils: the outer roots, crawling over the ground (the view gathers them in when it tears free in phase 3).
  const crawl: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.3 + hand.off(0.15);
    const len = 1.15 + hand.range(0, 0.45), bend = (i % 2 ? 1 : -1) * hand.range(0.12, 0.26);
    const at = (q: number, t: number, y: number): Vec3 => [Math.cos(a + t) * q, y, Math.sin(a + t) * q];
    const path = [at(1.0, 0, 0.3), at(1.0 + len * 0.35, bend, 0.16), at(1.0 + len * 0.6, bend * 0.3, 0.2), at(1.0 + len * 0.82, -bend * 0.7, 0.07), at(1.0 + len, -bend * 0.4, 0.0)];
    crawl.push(finish(strand(path, [0.17, 0.14, 0.11, 0.07, 0.008], { sides: 6, rings: 8, flute: 0.2, twist: 0.3 }), bark(i + 40, [0, 0, 0], 0.16), 34));
    crawl.push(finish(strand([path[2], at(1.0 + len * 0.72, bend * 1.6, 0.2), at(1.0 + len * 0.86, bend * 2.1, 0.0)], [0.07, 0.05, 0.006], { sides: 4, rings: 3 }), fade(wood, deep, () => 0.3), 40));
  }
  out.tendrils = join(crawl);
  return out;
}

/**
 * Thornveil, the forest's jailer: a tree-lich whose ribs are a cage of roots around a burning heart. A carved mask under
 * a crown of antler branches (one side snapped), a mantle of hanging moss, arms that reach the ground and a dress of
 * roots. Parts: core (its own glow), cageL/cageR hinged at the flanks, armL/armR at the shoulders, tendrils.
 */
export function warden(color: number, accent: number): ModelRig {
  const g = sculpted(`warden ${color} ${accent}`, () => wardenPieces(color, accent));
  const r = rig(4.9);
  const flesh = hide();
  const glow = glowMat(accent, 2.2);
  const core = glowMat(accent, 3.5);
  track(r, flesh, glow, core);
  r.glow.push(glow, core);
  const heart = mesh(g.heart, core, ...HEART);
  r.body.add(mesh(g.flesh, flesh), mesh(g.lit, glow), heart);
  r.parts.core = heart;
  r.parts.coreMat = heart;
  for (const [side, s] of [['L', -1], ['R', 1]] as const) {
    hinge(r, `cage${side}`, [CAGE[0] * s, CAGE[1], CAGE[2]], g[`cage${side}`], flesh);
    hinge(r, `arm${side}`, [SHOULDER[0] * s, SHOULDER[1], SHOULDER[2]], g[`arm${side}`], flesh);
  }
  hinge(r, 'tendrils', [0, 0, 0], g.tendrils, flesh);
  return r;
}
