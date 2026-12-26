import * as THREE from 'three';
import type { CreatureGait, LegPath } from '../data/creatureGait';
import type { ModelRig } from './models';

/**
 * Legs for a model whose legs are welded into its body (docs/character-movement/CREATURE_GAITS.md). Every vertex near a
 * leg's path follows that leg's foot, the more the farther down the leg it is; the rest follows the body. The meshes
 * stay one draw each, outline included, and look the same while the feet rest.
 */
/** Under this height a hem that lies on the floor bends with nothing (m). */
const FLOOR = 0.2;
interface Weights { index: Uint8Array; weight: Uint8Array }
const WEIGHTS = new WeakMap<CreatureGait, Map<number, Weights>>();
/** The creature's bones: the trunk is bone 0, then one per foot, then the spine's or the hem's. */
export interface CreatureBones { feet: THREE.Bone[]; spine: THREE.Bone[]; hem: THREE.Bone | null }

/** The box beyond which a leg has no hold on a point: most points are far from most legs. */
function holdOf(p: LegPath): THREE.Box3 {
  const b = new THREE.Box3();
  for (const at of p.path) b.expandByPoint(new THREE.Vector3(...at));
  return b.expandByScalar(Math.max(...p.reach) * 1.5);
}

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

function weigh(g: THREE.BufferGeometry, m: THREE.Matrix4, gait: CreatureGait): Weights {
  const legs = gait.legs?.paths ?? [], extra = legs.length + 1, z = gait.spine?.z;
  const at = g.attributes.position, n = at.count, index = new Uint8Array(n * 4), weight = new Uint8Array(n * 4), v = new THREE.Vector3(), o = { t: 0, off: 0 }, holds = legs.map(holdOf);
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(at, i).applyMatrix4(m);
    let leg = 0, w = 0;
    for (let k = 0; k < legs.length; k++) {
      if (!holds[k].containsPoint(v)) continue;
      along(legs[k], v.x, v.y, v.z, o);
      // Full inside the leg's reach, gone at one and a half times that.
      const here = o.t * Math.min(1, Math.max(0, 3 - 2 * o.off));
      if (here > w) { w = here; leg = k; }
    }
    // What no leg takes belongs to the trunk, or is shared by two joints of the spine, or hangs from the trunk as hem.
    let home = 0, other = 0, share = 0;
    if (z) {
      let j = 0;
      while (j < z.length - 2 && v.z < z[j + 1]) j++;
      share = Math.min(1, Math.max(0, (z[j] - v.z) / (z[j] - z[j + 1])));
      home = extra + j;
      other = home + 1;
    } else if (gait.hem) {
      // Cloth that lies on the floor is all hem down there; cloth that hangs is, only at its tip.
      const floor = gait.hem.level ? FLOOR : 0, low = Math.min(1, Math.max(0, (gait.hem.top - v.y) / (gait.hem.top - floor)));
      share = low * Math.sqrt(low);
      other = extra;
    }
    const b = Math.round(w * 255), c = Math.round((255 - b) * share);
    index[i * 4] = home;
    index[i * 4 + 1] = leg + 1;
    index[i * 4 + 2] = other;
    weight[i * 4] = 255 - b - c;
    weight[i * 4 + 1] = b;
    weight[i * 4 + 2] = c;
  }
  return { index, weight };
}

/** Turns the body's own meshes into skinned ones; returns one bone per leg, at its foot (in the body's space), and the rest. */
export function legSkin(r: ModelRig, gait: CreatureGait): CreatureBones {
  const legs = gait.legs?.paths ?? [];
  const trunk = new THREE.Bone();
  const feet = legs.map((l, i) => { const b = new THREE.Bone(); b.name = `leg_${i}`; b.position.fromArray(l.path[l.path.length - 1]); return b; });
  const spine = (gait.spine?.z ?? []).map((z) => { const b = new THREE.Bone(); b.position.z = z; return b; });
  const hem = gait.hem ? new THREE.Bone() : null;
  const all = [trunk, ...feet, ...spine, ...(hem ? [hem] : [])];
  r.body.add(...all);
  const inverses = all.map((b) => new THREE.Matrix4().makeTranslation(-b.position.x, -b.position.y, -b.position.z));
  const parts = new Set(Object.values(r.parts)), meshes = r.body.children.filter((c): c is THREE.Mesh => (c as THREE.Mesh).isMesh && !parts.has(c) && c.children.length === 0);
  // Legs modeled as a part of their own: its meshes, and the shells they carry.
  if (gait.legs?.part) r.parts[gait.legs.part].traverse((c) => { if ((c as THREE.Mesh).isMesh) meshes.push(c as THREE.Mesh); });
  const skeleton = new THREE.Skeleton(all, inverses);
  meshes.forEach((m, i) => {
    m.updateMatrix();
    let byMesh = WEIGHTS.get(gait);
    if (!byMesh) WEIGHTS.set(gait, (byMesh = new Map()));
    let kept = byMesh.get(i);
    if (!kept) byMesh.set(i, (kept = weigh(m.geometry, m.matrix, gait)));
    // A mesh that only follows the trunk stays as it is.
    if (!gait.spine && !kept.weight.some((w, j) => j % 4 > 0 && w > 0)) return;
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
    for (const c of [...m.children]) s.add(c);
    m.parent!.add(s);
    m.removeFromParent();
    const o = r.outlines.indexOf(m);
    if (o >= 0) r.outlines[o] = s;
  });
  return { feet, spine, hem };
}
