import * as THREE from 'three';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Sculpting kit (docs/visual-overhaul/ART_DIRECTION_2.md §3): the shapes every model of the visual overhaul is made of.
 * Seeded, built in code, no asset files. A sculpted geometry is non-indexed with position, normal and painted vertex
 * colors, so pieces join into one mesh with one material (`vertexColors: true`).
 *
 *   form (block, rock, limb, blob, plate, leaves…) → `paint` it in its own space → `put` it in place → `join`.
 *
 * Load-time only: nothing here may run during play.
 */
export type Vec3 = readonly [number, number, number];

/** A small seeded generator for shape variation (presentation only; the simulation has its own streams). */
export class Hand {
  private s: number;
  constructor(seed: number) { this.s = (Math.imul(seed ^ 0x9e3779b9, 2654435761) >>> 0) || 1; }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number): number { return a + (b - a) * this.next(); }
  /** Symmetric around zero: −a … a. */
  off(a: number): number { return (this.next() * 2 - 1) * a; }
}

function lattice(x: number, y: number, z: number, seed: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647) + Math.imul(seed, 982451653);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise in [0, 1]. Read once or twice per painted corner of every piece, so the eight corners are written out. */
export function noise3(x: number, y: number, z: number, seed = 0): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let u = x - xi, v = y - yi, w = z - zi;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const a = lattice(xi, yi, zi, seed), b = lattice(xi, yi + 1, zi, seed);
  const c = lattice(xi, yi, zi + 1, seed), d = lattice(xi, yi + 1, zi + 1, seed);
  const ab = a + (lattice(xi + 1, yi, zi, seed) - a) * u, bb = b + (lattice(xi + 1, yi + 1, zi, seed) - b) * u;
  const cb = c + (lattice(xi + 1, yi, zi + 1, seed) - c) * u, db = d + (lattice(xi + 1, yi + 1, zi + 1, seed) - d) * u;
  const near = ab + (bb - ab) * v, far = cb + (db - cb) * v;
  return near + (far - near) * w;
}

function indexed(pos: number[], idx: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

// ---------------------------------------------------------------- forms (indexed, position only)

/** A hewn block centered on its base: chamfered edges, corners knocked about by `wear` (meters). 44 triangles. */
export function block(w: number, h: number, d: number, opts: { chamfer?: number; wear?: number; taper?: number; seed?: number } = {}): THREE.BufferGeometry {
  const { chamfer = Math.min(w, h, d) * 0.12, wear = 0, taper = 0, seed = 1 } = opts;
  const hand = new Hand(seed);
  const half = [w / 2, h / 2, d / 2];
  const pos: number[] = [];
  // Three vertices per corner, one on each face that meets there.
  for (let c = 0; c < 8; c++) {
    const s = [c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1];
    const jog = [hand.off(wear), hand.off(wear), hand.off(wear)];
    const narrow = s[1] > 0 ? 1 - taper : 1;
    for (let k = 0; k < 3; k++) {
      const p = [0, 1, 2].map((a) => s[a] * (half[a] * (a === 1 ? 1 : narrow) - (a === k ? 0 : chamfer)) + jog[a]);
      pos.push(p[0], p[1] + h / 2, p[2]);
    }
  }
  const idx: number[] = [];
  const v = (c: number, k: number) => c * 3 + k;
  const center = new THREE.Vector3(0, h / 2, 0);
  const pt = (i: number) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  const tri = (a: number, b: number, c: number) => {
    const A = pt(a), n = pt(b).sub(A).cross(pt(c).sub(A));
    if (n.dot(A.sub(center)) >= 0) idx.push(a, b, c); else idx.push(a, c, b);
  };
  const quad = (a: number, b: number, c: number, e: number) => { tri(a, b, c); tri(a, c, e); };
  for (let k = 0; k < 3; k++) {
    const [u, t] = [1 << ((k + 1) % 3), 1 << ((k + 2) % 3)];
    for (const side of [0, 1 << k]) quad(v(side, k), v(side | u, k), v(side | u | t, k), v(side | t, k));
    // The four chamfered edges running along axis k join the faces of the two other axes.
    for (const c of [0, u, t, u | t]) quad(v(c, (k + 1) % 3), v(c | (1 << k), (k + 1) % 3), v(c | (1 << k), (k + 2) % 3), v(c, (k + 2) % 3));
  }
  for (let c = 0; c < 8; c++) tri(v(c, 0), v(c, 1), v(c, 2));
  return indexed(pos, idx);
}

/** A faceted boulder of about radius `r`, sitting on y = 0: a sphere cut by `cuts` random planes. */
export function rock(r: number, opts: { cuts?: number; detail?: number; squash?: number; seed?: number } = {}): THREE.BufferGeometry {
  const { cuts = 11, detail = 2, squash = 0.75, seed = 1 } = opts;
  const hand = new Hand(seed);
  const planes: Array<{ n: THREE.Vector3; h: number }> = [];
  for (let i = 0; i < cuts; i++) {
    // Evenly spread directions (golden spiral), nudged.
    const y = 1 - (2 * (i + 0.5)) / cuts;
    const a = i * 2.39996 + hand.off(0.5);
    const q = Math.sqrt(1 - y * y);
    planes.push({ n: new THREE.Vector3(Math.cos(a) * q + hand.off(0.25), y + hand.off(0.25), Math.sin(a) * q + hand.off(0.25)).normalize(), h: r * hand.range(0.68, 0.94) });
  }
  const g = weld(new THREE.IcosahedronGeometry(1, detail));
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const d = new THREE.Vector3();
  let low = Infinity;
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize();
    let k = r;
    for (const pl of planes) { const c = d.dot(pl.n); if (c > 0.05) k = Math.min(k, pl.h / c); }
    d.multiplyScalar(k);
    p.setXYZ(i, d.x, d.y * squash, d.z);
    low = Math.min(low, d.y * squash);
  }
  g.translate(0, -low * 0.82, 0);
  return g;
}

/** An organic mass: a sphere swollen and dented by noise. `grain` is the noise frequency, `lump` its share of the radius. */
export function blob(size: Vec3, opts: { detail?: number; lump?: number; grain?: number; seed?: number } = {}): THREE.BufferGeometry {
  const { detail = 2, lump = 0.22, grain = 1.6, seed = 1 } = opts;
  const g = weld(new THREE.IcosahedronGeometry(1, detail));
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + (noise3(x * grain + 7, y * grain + 3, z * grain + 5, seed) - 0.5) * 2 * lump;
    p.setXYZ(i, x * k * size[0], y * k * size[1], z * k * size[2]);
  }
  return g;
}

export interface LimbOptions {
  sides?: number;
  /** Rings along the limb (default: 3 per control point). */
  rings?: number;
  /** Lengthwise ridges, as a share of the radius, and how many turns they make: bark, sinew, twisted horn. */
  ridge?: number;
  ridges?: number;
  twist?: number;
  /** Random swelling, as a share of the radius. */
  knots?: number;
  /** Flattens the section along its second axis. */
  flat?: number;
  seed?: number;
}

/** A continuous limb through `path` with a radius per control point: roots, branches, arms, horns, tails. Closed ends. */
export function limb(path: readonly Vec3[], radii: readonly number[], opts: LimbOptions = {}): THREE.BufferGeometry {
  const { sides = 7, rings = (path.length - 1) * 3, ridge = 0, ridges = 3, twist = 0, knots = 0, flat = 1, seed = 1 } = opts;
  const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const pos: number[] = [];
  const idx: number[] = [];
  const t = new THREE.Vector3();
  const n = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const prev = new THREE.Vector3();
  for (let i = 0; i <= rings; i++) {
    const u = i / rings;
    curve.getPoint(u, c);
    curve.getTangent(u, t);
    if (i === 0) n.set(Math.abs(t.y) > 0.9 ? 1 : 0, Math.abs(t.y) > 0.9 ? 0 : 1, 0);
    else n.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(prev, t));
    n.addScaledVector(t, -n.dot(t)).normalize();
    b.crossVectors(t, n);
    prev.copy(t);
    const f = u * (radii.length - 1);
    const k = Math.min(radii.length - 2, Math.floor(f));
    const r = radii[k] + (radii[k + 1] - radii[k]) * (f - k);
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const q = r * (1 + ridge * Math.sin(a * ridges + twist * u * Math.PI * 2) + knots * (noise3(i * 0.9, j * 1.3, 0, seed) - 0.5) * 2);
      const cx = Math.cos(a) * q, cy = Math.sin(a) * q * flat;
      pos.push(c.x + n.x * cx + b.x * cy, c.y + n.y * cx + b.y * cy, c.z + n.z * cx + b.z * cy);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
    const a = i * sides + j, d = i * sides + ((j + 1) % sides);
    idx.push(a, d, a + sides, d, d + sides, a + sides);
  }
  for (const end of [0, rings]) {
    curve.getPoint(end / rings, c);
    const m = pos.length / 3;
    pos.push(c.x, c.y, c.z);
    for (let j = 0; j < sides; j++) {
      const a = end * sides + j, d = end * sides + ((j + 1) % sides);
      if (end === 0) idx.push(m, d, a); else idx.push(m, a, d);
    }
  }
  return indexed(pos, idx);
}

/** `profile` ([radius, height], bottom to top) turned around the vertical axis; `wobble` breaks the perfect circle. */
export function turned(profile: ReadonlyArray<readonly [number, number]>, sides: number, opts: { wobble?: number; seed?: number } = {}): THREE.BufferGeometry {
  const { wobble = 0, seed = 1 } = opts;
  const pos: number[] = [];
  const idx: number[] = [];
  profile.forEach(([r, y], i) => {
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const q = Math.max(1e-4, r * (1 + wobble * (noise3(Math.cos(a) * 1.5 + 9, i * 0.7, Math.sin(a) * 1.5 + 9, seed) - 0.5) * 2));
      pos.push(Math.cos(a) * q, y, Math.sin(a) * q);
    }
  });
  for (let i = 0; i < profile.length - 1; i++) for (let j = 0; j < sides; j++) {
    const a = i * sides + j, d = i * sides + ((j + 1) % sides);
    idx.push(a, a + sides, d, d, a + sides, d + sides);
  }
  return indexed(pos, idx);
}

/**
 * A curved plate with thickness, lying in the XY plane and facing +z: armor, bark, petals, shell. `outline` gives the
 * half-width at evenly spaced heights from bottom to top; `bow` and `curl` bend it across and along.
 */
export function plate(height: number, outline: readonly number[], thickness: number, opts: { bow?: number; curl?: number; cols?: number } = {}): THREE.BufferGeometry {
  const { bow = 0, curl = 0, cols = 4 } = opts;
  const rows = outline.length;
  const pos: number[] = [];
  const idx: number[] = [];
  for (const face of [1, -1]) for (let i = 0; i < rows; i++) for (let j = 0; j <= cols; j++) {
    const v = i / (rows - 1), u = (j / cols) * 2 - 1;
    // Thinner toward the rim, so the edge catches the light.
    const rim = 1 - 0.7 * Math.max(Math.abs(u) ** 3, Math.abs(v * 2 - 1) ** 4);
    pos.push(u * outline[i], v * height, -bow * u * u - curl * v * v + (face * thickness * rim) / 2);
  }
  const at = (f: number, i: number, j: number) => f * rows * (cols + 1) + i * (cols + 1) + j;
  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < cols; j++) {
      idx.push(at(0, i, j), at(0, i, j + 1), at(0, i + 1, j + 1), at(0, i, j), at(0, i + 1, j + 1), at(0, i + 1, j));
      idx.push(at(1, i, j), at(1, i + 1, j + 1), at(1, i, j + 1), at(1, i, j), at(1, i + 1, j), at(1, i + 1, j + 1));
    }
    idx.push(at(0, i, cols), at(1, i, cols), at(1, i + 1, cols), at(0, i, cols), at(1, i + 1, cols), at(0, i + 1, cols));
    idx.push(at(0, i, 0), at(1, i + 1, 0), at(1, i, 0), at(0, i, 0), at(0, i + 1, 0), at(1, i + 1, 0));
  }
  for (let j = 0; j < cols; j++) {
    idx.push(at(0, 0, j), at(1, 0, j), at(1, 0, j + 1), at(0, 0, j), at(1, 0, j + 1), at(0, 0, j + 1));
    const r = rows - 1;
    idx.push(at(0, r, j), at(1, r, j + 1), at(1, r, j), at(0, r, j), at(0, r, j + 1), at(1, r, j + 1));
  }
  return indexed(pos, idx);
}

/** Welds a geometry by position only, so noise and creases treat shared corners as one point. */
function weld(g: THREE.BufferGeometry): THREE.BufferGeometry {
  for (const name of Object.keys(g.attributes)) if (name !== 'position') g.deleteAttribute(name);
  const out = mergeVertices(g, 1e-4);
  if (out !== g) g.dispose();
  return out;
}

// ---------------------------------------------------------------- paint

/** Writes the color of one corner into `out`, from its position and normal in the piece's own space. */
export type Paint = (p: THREE.Vector3, n: THREE.Vector3, out: THREE.Color) => void;

/** Finishes a form: normals that stay sharp above `crease` degrees, then paint. Consumes `form`. */
export function paint(form: THREE.BufferGeometry, how: Paint | number, crease = 32): THREE.BufferGeometry {
  const g = toCreasedNormals(form, THREE.MathUtils.degToRad(crease));
  if (g !== form) form.dispose();
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const colors = new Float32Array(pos.count * 3);
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const c = new THREE.Color();
  if (typeof how === 'number') c.set(how);
  for (let i = 0; i < pos.count; i++) {
    if (typeof how !== 'number') how(p.fromBufferAttribute(pos, i), n.fromBufferAttribute(nor, i), c);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.userData.sculpted = true;
  return g;
}

export interface SurfacePaint {
  base: number;
  /** Tone toward which noise drifts (default: the base, darker). */
  mottle?: number;
  mottleSize?: number;
  /** Color of the lower part and the height (own space) at which it is gone: contact shadow, mud, damp. */
  foot?: number;
  footHeight?: number;
  /** Growth on upward faces: its color and coverage 0–1. */
  moss?: number;
  mossCover?: number;
  /** Lightens faces that are neither level nor upright: the worn chamfers of a block. */
  edge?: number;
  seed?: number;
}

/** The house paint: mottled base, dark foot, worn edges, growth on top. */
export function surface(s: SurfacePaint): Paint {
  const base = new THREE.Color(s.base);
  const mottle = s.mottle !== undefined ? new THREE.Color(s.mottle) : base.clone().multiplyScalar(0.72);
  const foot = new THREE.Color(s.foot ?? 0x000000).lerp(base, s.foot === undefined ? 0.4 : 0);
  const moss = new THREE.Color(s.moss ?? 0);
  const size = s.mottleSize ?? 2.2;
  const seed = s.seed ?? 1;
  return (p, n, out) => {
    const k = noise3(p.x * size + 11, p.y * size + 5, p.z * size + 17, seed);
    out.copy(base).lerp(mottle, k);
    if (s.edge) {
      const flat = Math.max(Math.abs(n.x), Math.abs(n.y), Math.abs(n.z));
      out.multiplyScalar(1 + s.edge * Math.min(1, Math.max(0, (0.97 - flat) * 6)));
    }
    if (s.footHeight) out.lerp(foot, 0.85 * (1 - Math.min(1, Math.max(0, p.y / s.footHeight))));
    if (s.moss !== undefined) {
      const cover = (s.mossCover ?? 0.5) * 1.3 - noise3(p.x * 3.1, p.y * 3.1, p.z * 3.1, seed + 9);
      out.lerp(moss, Math.min(1, Math.max(0, cover * 4)) * Math.min(1, Math.max(0, (n.y - 0.25) * 2.2)));
    }
  };
}

// ---------------------------------------------------------------- assembly

const euler = new THREE.Euler();
const quat = new THREE.Quaternion();
const mat = new THREE.Matrix4();

/** Moves a finished piece into place (rotation in radians, applied x, then y, then z). Returns the same geometry. */
export function put(g: THREE.BufferGeometry, at: Vec3, rot: Vec3 = [0, 0, 0], scale: Vec3 | number = 1): THREE.BufferGeometry {
  const s = typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale);
  g.applyMatrix4(mat.compose(new THREE.Vector3(...at), quat.setFromEuler(euler.set(rot[0], rot[1], rot[2], 'ZYX')), s));
  return g;
}

/** One geometry out of finished pieces, which are consumed. */
export function join(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = parts.length === 1 ? parts[0] : mergeGeometries(parts, false);
  if (!out) throw new Error('sculpt: pieces do not share the same attributes');
  if (out !== parts[0]) for (const p of parts) p.dispose();
  out.userData.sculpted = true;
  return out;
}

/** The geometries one model is assembled from, by name. */
export type Pieces = Record<string, THREE.BufferGeometry>;
const SCULPTED = new Map<string, Pieces>();

/**
 * The model's geometries: sculpted at first use and kept for the session, so later builds are cheap enough for the
 * middle of a fight. The caller gets its own copies, to dispose with its rig; the kept ones never reach the GPU. A
 * piece is copied when it is first read, so a model that uses only some of them leaves nothing behind.
 */
export function sculpted(key: string, make: () => Pieces): Pieces {
  let kept = SCULPTED.get(key);
  if (!kept) SCULPTED.set(key, (kept = make()));
  const own: Pieces = {};
  for (const [name, g] of Object.entries(kept)) {
    let copy: THREE.BufferGeometry | undefined;
    Object.defineProperty(own, name, { enumerable: true, get: () => (copy ??= g.clone()) });
  }
  return own;
}

/** Foliage: folded diamond leaves over a noisy shell, lit as one round mass. `size` is the shell's half-extents. */
export function leaves(size: Vec3, count: number, leaf: number, colors: { light: number; dark: number }, opts: { seed?: number; droop?: number } = {}): THREE.BufferGeometry {
  const { seed = 1, droop = 0.35 } = opts;
  const hand = new Hand(seed);
  const pos = new Float32Array(count * 18);
  const nor = new Float32Array(count * 18);
  const col = new Float32Array(count * 18);
  const light = new THREE.Color(colors.light);
  const dark = new THREE.Color(colors.dark);
  const c = new THREE.Color();
  const d = new THREE.Vector3(), out = new THREE.Vector3(), side = new THREE.Vector3(), tip = new THREE.Vector3(), v = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count;
    const a = i * 2.39996 + hand.off(0.3);
    const q = Math.sqrt(1 - y * y);
    d.set(Math.cos(a) * q, y, Math.sin(a) * q);
    const shell = 0.78 + noise3(d.x * 2 + 5, d.y * 2 + 5, d.z * 2 + 5, seed) * 0.4;
    out.set(d.x * size[0], d.y * size[1], d.z * size[2]).multiplyScalar(shell);
    side.set(-d.z, hand.off(0.5), d.x).normalize();
    tip.copy(d).multiplyScalar(0.75).add(v.set(hand.off(0.6), -droop, hand.off(0.6))).normalize();
    const l = leaf * hand.range(0.75, 1.25);
    const w = l * 0.34;
    const corners = [
      v.copy(out).toArray(),
      out.clone().addScaledVector(tip, l * 0.5).addScaledVector(side, w).addScaledVector(d, -w * 0.35).toArray(),
      out.clone().addScaledVector(tip, l).toArray(),
      out.clone().addScaledVector(tip, l * 0.5).addScaledVector(side, -w).addScaledVector(d, -w * 0.35).toArray(),
    ];
    [0, 1, 2, 0, 2, 3].forEach((k, j) => {
      const o = i * 18 + j * 3;
      pos.set(corners[k], o);
      n.copy(d).addScaledVector(side, k === 1 ? 0.35 : k === 3 ? -0.35 : 0).normalize();
      nor.set([n.x, n.y, n.z], o);
      // Lit crown, dark heart: the leaf's root is always darker than its tip.
      c.copy(dark).lerp(light, Math.min(1, Math.max(0, 0.45 + d.y * 0.45 + (k === 2 ? 0.22 : k === 0 ? -0.3 : 0) + hand.off(0.06))));
      col.set([c.r, c.g, c.b], o);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.userData.sculpted = true;
  return g;
}

/** A dark shell `thickness` meters outside `g`, pushed along welded normals so it never splits at hard edges. Position and normal only. */
export function outlineShell(g: THREE.BufferGeometry, thickness: number): THREE.BufferGeometry {
  // Copies of one sculpted piece share `userData`, so the shell is worked out once per piece and session (welding is
  // the slow part of building a creature). A piece that was moved after copying no longer matches and gets its own.
  const kept = g.userData.shell as { of: number[]; geometry: THREE.BufferGeometry } | undefined;
  const mark = shellMark(g, thickness);
  if (kept && kept.of.every((v, i) => v === mark[i])) return kept.geometry.clone();
  const made = weldedShell(g, thickness);
  if (!g.userData.sculpted) return made;
  g.userData.shell = { of: mark, geometry: made };
  return made.clone();
}

/** What a kept shell was made from: enough to notice another piece, a moved one or another thickness. */
function shellMark(g: THREE.BufferGeometry, thickness: number): number[] {
  const p = g.getAttribute('position');
  const l = p.count - 1;
  return [p.count, thickness, p.getX(0), p.getY(0), p.getZ(0), p.getX(l), p.getY(l), p.getZ(l)];
}

function weldedShell(g: THREE.BufferGeometry, thickness: number): THREE.BufferGeometry {
  const src = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const sum = new Map<string, THREE.Vector3>();
  const key = (i: number) => `${Math.round(src.getX(i) * 1e4)},${Math.round(src.getY(i) * 1e4)},${Math.round(src.getZ(i) * 1e4)}`;
  const seen = new Set<string>();
  for (let i = 0; i < src.count; i++) {
    const k = key(i);
    // Each distinct face direction counts once, however many triangles share it.
    const dir = `${k}|${nor.getX(i).toFixed(2)},${nor.getY(i).toFixed(2)},${nor.getZ(i).toFixed(2)}`;
    if (seen.has(dir)) continue;
    seen.add(dir);
    const v = sum.get(k) ?? new THREE.Vector3();
    v.x += nor.getX(i); v.y += nor.getY(i); v.z += nor.getZ(i);
    sum.set(k, v);
  }
  for (const v of sum.values()) v.normalize();
  const pos = new Float32Array(src.count * 3);
  for (let i = 0; i < src.count; i++) {
    const v = sum.get(key(i))!;
    pos.set([src.getX(i) + v.x * thickness, src.getY(i) + v.y * thickness, src.getZ(i) + v.z * thickness], i * 3);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute((nor.array as Float32Array).slice(), 3));
  return out;
}

export const triangles = (g: THREE.BufferGeometry): number => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
