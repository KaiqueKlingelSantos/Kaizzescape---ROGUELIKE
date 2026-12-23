import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ModelRig } from './models';
import { outlineShell } from './sculpt';

/** Outline thickness (meters) of sculpted pieces, whose shell is pushed along the normals instead of scaled. */
const SCULPTED_OUTLINE = 0.035;

/**
 * Draw-call budget for procedural models (docs/PERFORMANCE_REPORT.md §7.6, §7.7). The static pieces of a
 * model (plain meshes that are not animated parts) are merged into one mesh per material and shadow flag,
 * inside the body and inside every group under it: a group moves as one, so its pieces can share a mesh.
 * Animated parts and meshes with children stay separate.
 */

/** Containers whose static children may be merged: the body and every group under it. */
function containers(r: ModelRig): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  r.body.traverse((o) => { if (o === r.body || (o as THREE.Group).isGroup) out.push(o); });
  return out;
}

function isStatic(o: THREE.Object3D, animated: ReadonlySet<THREE.Object3D>): o is THREE.Mesh {
  const m = o as THREE.Mesh;
  return !!m.isMesh && !animated.has(m) && m.children.length === 0 && !Array.isArray(m.material);
}

/** A copy of `geo` with only position, normal and (`colors`) its painted colors, baked by `matrix` (non-indexed, so every part merges). */
function baked(geo: THREE.BufferGeometry, matrix: THREE.Matrix4, colors = false): THREE.BufferGeometry {
  const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(matrix);
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && !(colors && name === 'color')) g.deleteAttribute(name);
  return g;
}

function mergeInto(container: THREE.Object3D, geos: THREE.BufferGeometry[], material: THREE.Material, castShadow: boolean): THREE.Mesh | null {
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  if (!merged) return null;
  const out = new THREE.Mesh(merged, material);
  out.castShadow = castShadow;
  container.add(out);
  return out;
}

/** Merges each container's static children per material and shadow flag (buckets of one are left alone). */
function mergeChildren(container: THREE.Object3D, animated: ReadonlySet<THREE.Object3D>): void {
  const buckets = new Map<string, THREE.Mesh[]>();
  for (const child of container.children) {
    if (!isStatic(child, animated)) continue;
    const key = `${(child.material as THREE.Material).uuid}|${child.castShadow ? 1 : 0}`;
    const list = buckets.get(key);
    if (list) list.push(child);
    else buckets.set(key, [child]);
  }
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const colors = (list[0].material as THREE.MeshStandardMaterial).vertexColors;
    const geos = list.map((m) => { m.updateMatrix(); return baked(m.geometry, m.matrix, colors); });
    if (!mergeInto(container, geos, list[0].material as THREE.Material, list[0].castShadow)) continue;
    for (const m of list) {
      container.remove(m);
      m.geometry.dispose();
    }
  }
}

export function mergeStatic(r: ModelRig): ModelRig {
  const animated = new Set(Object.values(r.parts));
  for (const c of containers(r)) mergeChildren(c, animated);
  return r;
}

/**
 * Inverted-hull outlines plus static merging, for enemy models. A static piece that qualifies for an outline
 * (`shellScale` returns its scale, or 0) gets its shell baked into one outline mesh per container, so a model
 * pays one extra draw per container instead of one per piece. The shell of each piece is the same as a
 * per-mesh shell (the piece scaled about its own origin), so the look does not change. Animated parts keep a
 * child shell that follows them.
 */
export function mergeStaticOutlined(
  r: ModelRig, outline: THREE.Material, shellScale: (m: THREE.Mesh) => number,
): ModelRig {
  const animated = new Set(Object.values(r.parts));
  const scale = new THREE.Matrix4();
  const world = new THREE.Matrix4();
  for (const c of containers(r)) {
    const shells: THREE.BufferGeometry[] = [];
    for (const child of c.children) {
      if (!isStatic(child, animated)) continue;
      const s = shellScale(child);
      if (s <= 0) continue;
      child.updateMatrix();
      if (child.geometry.userData.sculpted) {
        const pushed = outlineShell(child.geometry, SCULPTED_OUTLINE);
        shells.push(baked(pushed, child.matrix));
        pushed.dispose();
        continue;
      }
      world.multiplyMatrices(child.matrix, scale.makeScale(s, s, s));
      shells.push(baked(child.geometry, world));
    }
    mergeChildren(c, animated);
    if (shells.length === 0) continue;
    const shell = mergeInto(c, shells, outline, false);
    if (shell) r.outlines.push(shell);
  }
  // Everything still unmerged and unoutlined (animated parts and their children): a shell parented to it.
  const done = new Set<THREE.Object3D>(r.outlines);
  const rest: THREE.Mesh[] = [];
  r.body.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || done.has(m)) return;
    if (m.parent && (m.parent === r.body || (m.parent as THREE.Group).isGroup) && isStatic(m, animated)) return;
    rest.push(m);
  });
  for (const m of rest) {
    const s = shellScale(m);
    if (s <= 0) continue;
    const sculpted = !!m.geometry.userData.sculpted;
    const shell = new THREE.Mesh(sculpted ? outlineShell(m.geometry, SCULPTED_OUTLINE) : m.geometry, outline);
    if (!sculpted) shell.scale.setScalar(s);
    shell.castShadow = false;
    m.add(shell);
    r.outlines.push(shell);
  }
  return r;
}
