import * as THREE from 'three';
import type { LegPath } from '../data/creatureGait';
import type { ModelRig } from './models';

/**
 * Legs for a model whose legs are welded into its body (docs/character-movement/CREATURE_GAITS.md). Every vertex near a
 * leg's path follows that leg's foot, the more the farther down the leg it is; the rest follows the body. The meshes
 * stay one draw each, outline included, and look the same while the feet rest.
 */
const WEIGHTS = new Map<string, { index: Uint8Array; weight: Uint8Array }>();

/** Along the path (0 hip, 1 foot) and how far off it (1 at the leg's reach) a point is. */
function along(p: LegPath, x: number, y: number, z: number, out: { t: number; off: number }): void {
  let total = 0, gone = 0, best = Infinity;
  for (let i = 1; i < p.path.length; i++) total += Math.hypot(p.path[i][0] - p.path[i - 1][0], p.path[i][1] - p.path[i - 1][1], p.path[i][2] - p.path[i - 1][2]);
  out.off = Infinity;
  for (let i = 1; i < p.path.length; i++) {
    const a = p.path[i - 1], b = p.path[i], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l2 = dx * dx + dy * dy + dz * dz, l = Math.sqrt(l2);
    const k = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / l2));
    const t = (gone + k * l) / total, d = Math.hypot(x - a[0] - dx * k, y - a[1] - dy * k, z - a[2] - dz * k) / (p.reach[0] + (p.reach[1] - p.reach[0]) * t * t);
    if (d < best) { best = d; out.t = t; out.off = d; }
    gone += l;
  }
}

function weigh(g: THREE.BufferGeometry, m: THREE.Matrix4, legs: readonly LegPath[]): { index: Uint8Array; weight: Uint8Array } {
  const at = g.attributes.position, n = at.count, index = new Uint8Array(n * 4), weight = new Uint8Array(n * 4), v = new THREE.Vector3(), o = { t: 0, off: 0 };
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(at, i).applyMatrix4(m);
    let leg = 0, w = 0;
    for (let k = 0; k < legs.length; k++) {
      along(legs[k], v.x, v.y, v.z, o);
      // Full inside the leg's reach, gone at one and a half times that.
      const here = o.t * Math.min(1, Math.max(0, 3 - 2 * o.off));
      if (here > w) { w = here; leg = k; }
    }
    const b = Math.round(w * 255);
    index[i * 4 + 1] = leg + 1;
    weight[i * 4] = 255 - b;
    weight[i * 4 + 1] = b;
  }
  return { index, weight };
}

/** Turns the body's own meshes into skinned ones; returns one bone per leg, at its foot (in the body's space). */
export function legSkin(r: ModelRig, legs: readonly LegPath[], key: string): THREE.Bone[] {
  const trunk = new THREE.Bone();
  const feet = legs.map((l, i) => { const b = new THREE.Bone(); b.name = `leg_${i}`; b.position.fromArray(l.path[l.path.length - 1]); return b; });
  r.body.add(trunk, ...feet);
  const all = [trunk, ...feet], inverses = all.map((b) => new THREE.Matrix4().makeTranslation(-b.position.x, -b.position.y, -b.position.z));
  const parts = new Set(Object.values(r.parts)), meshes = r.body.children.filter((c): c is THREE.Mesh => (c as THREE.Mesh).isMesh && !parts.has(c) && c.children.length === 0);
  const skeleton = new THREE.Skeleton(all, inverses);
  meshes.forEach((m, i) => {
    m.updateMatrix();
    const id = `${key} ${i} ${m.geometry.attributes.position.count}`;
    let kept = WEIGHTS.get(id);
    if (!kept) WEIGHTS.set(id, (kept = weigh(m.geometry, m.matrix, legs)));
    // A mesh no leg touches stays as it is.
    if (!kept.weight.some((w, j) => j % 4 === 1 && w > 0)) return;
    m.geometry.setAttribute('skinIndex', new THREE.BufferAttribute(kept.index, 4));
    m.geometry.setAttribute('skinWeight', new THREE.BufferAttribute(kept.weight, 4, true));
    const s = new THREE.SkinnedMesh(m.geometry, m.material);
    s.castShadow = m.castShadow;
    s.receiveShadow = m.receiveShadow;
    s.renderOrder = m.renderOrder;
    s.position.copy(m.position);
    s.quaternion.copy(m.quaternion);
    s.scale.copy(m.scale);
    // Bones and meshes both hang from the body: bind in its space, whatever the mesh's own place in it.
    s.bind(skeleton, m.matrix.clone());
    s.geometry.computeBoundingSphere();
    s.boundingSphere = s.geometry.boundingSphere!.clone();
    s.boundingSphere.radius += 0.6;
    r.body.remove(m);
    r.body.add(s);
    const o = r.outlines.indexOf(m);
    if (o >= 0) r.outlines[o] = s;
  });
  return feet;
}
