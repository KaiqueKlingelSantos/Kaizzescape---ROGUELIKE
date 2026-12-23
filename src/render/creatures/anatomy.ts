import * as THREE from 'three';
import { mesh, std, type ModelRig } from '../models';
import { noise3, paint, type Paint, type Vec3 } from '../sculpt';

/**
 * Forms shared by the sculpted creatures (docs/visual-overhaul/ART_DIRECTION_2.md §6), on top of the sculpting kit:
 * skins stretched over loops, strands (roots, bones, fingers), leaves, and paint that follows their carving.
 */

export const hide = (): THREE.MeshStandardMaterial => std(0xffffff, { vertexColors: true, flatShading: false, roughness: 0.88 });

/** Adds an animated part: a group at its pivot that carries one mesh. */
export function hinge(r: ModelRig, name: string, at: Vec3, geo: THREE.BufferGeometry, mat: THREE.Material): void {
  const g = new THREE.Group();
  g.position.set(...at);
  g.add(mesh(geo, mat));
  r.body.add(g);
  r.parts[name] = g;
}

/** `color` with its light multiplied by `k` and drifted toward `toward` by `t`. */
export function tone(color: number, k: number, toward = color, t = 0): number {
  const c = new THREE.Color(color).multiplyScalar(k);
  c.lerp(new THREE.Color(toward), t);
  return new THREE.Color(Math.min(1, c.r), Math.min(1, c.g), Math.min(1, c.b)).getHex();
}

/**
 * A skin stretched over loops of points (a loop of one point closes to a tip). Ends stay open: they are sunk into
 * something. `shade(i, j)` multiplies the paint of a point (carved grooves are dark, ridges are light) or replaces it.
 */
export function loft(loops: Vec3[][], shade: (i: number, j: number) => number | THREE.Color = () => 1): THREE.BufferGeometry {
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

export interface StrandOptions {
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
export function strand(path: readonly Vec3[], radii: readonly number[], o: StrandOptions = {}): THREE.BufferGeometry {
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
export function leaf(root: Vec3, tip: Vec3, width: number, facing: Vec3, bend = 0, thick = 0.16): THREE.BufferGeometry {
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
export function finish(form: THREE.BufferGeometry, how: Paint | number, crease = 50): THREE.BufferGeometry {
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
export function stand(g: THREE.BufferGeometry, at: Vec3, along: Vec3, facing: Vec3): THREE.BufferGeometry {
  const y = new THREE.Vector3(...along).normalize();
  const z = new THREE.Vector3(...facing);
  z.addScaledVector(y, -z.dot(y)).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  return g.applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z).setPosition(...at));
}

/** Runs from `root` to `tip` color between two heights or lengths measured by `at` (own space). */
export function fade(root: number, tip: number, at: (p: THREE.Vector3) => number, seed = 1): Paint {
  const a = new THREE.Color(root), b = new THREE.Color(tip);
  return (p, _n, out) => {
    const k = Math.min(1, Math.max(0, at(p)));
    out.copy(a).lerp(b, k).multiplyScalar(0.86 + noise3(p.x * 5, p.y * 5, p.z * 5, seed) * 0.28);
  };
}

export const near = (from: Vec3, reach: number) => (p: THREE.Vector3) => Math.hypot(p.x - from[0], p.y - from[1], p.z - from[2]) / reach;

/** A bump of height 1 at angle `at`, gone after `width` radians. */
export function bump(a: number, at: number, width: number): number {
  const d = Math.abs(Math.atan2(Math.sin(a - at), Math.cos(a - at))) / width;
  return d >= 1 ? 0 : (1 - d * d) ** 2;
}
