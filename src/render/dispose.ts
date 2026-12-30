import * as THREE from 'three';
import type { HeroRig } from './heroAssets';
import { ENEMY_OUTLINE } from './models';
import { undress } from './wornGear';

/**
 * GPU release helpers (KZS-032). Every floor builds a new world view; whatever its layers created must be
 * released when the floor ends, or buffers and materials pile up run after run (soak test, `e2e/soak.mjs`).
 */

/**
 * Disposes every geometry and material under `root` (each once, however many meshes share it) and the
 * instance buffers of instanced meshes and the bone textures of skinned ones. Only for trees the caller owns entirely: a geometry or material
 * also used outside the tree would be re-uploaded or recompiled on its next draw. `keep` lists materials the
 * tree borrows from elsewhere (module-level shared ones), which are left alone. Textures are not touched:
 * the layers using this helper create none.
 */
export function disposeTree(root: THREE.Object3D, keep: ReadonlySet<THREE.Material> = NONE): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const bones = new Set<THREE.Skeleton>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) geometries.add(m.geometry);
    const mat = m.material;
    if (Array.isArray(mat)) for (const x of mat) materials.add(x);
    else if (mat) materials.add(mat);
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) bones.add((o as THREE.SkinnedMesh).skeleton);
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
  });
  for (const g of geometries) g.dispose();
  for (const b of bones) b.dispose();
  for (const m of materials) if (!keep.has(m)) m.dispose();
}

/**
 * Disposes a model rig: every geometry and material under its root, plus the materials it lists as its own
 * (`rig.materials`, some of which a model may hold outside the tree). Every model builds its own materials,
 * including those it keeps out of `rig.materials` because the actor shader must not touch them (the heroes'
 * accent rim shells); the one module-level material models share, the outline shell, stays alive.
 */
export function disposeRig(rig: { root: THREE.Object3D; materials: readonly THREE.Material[]; skinned?: readonly THREE.SkinnedMesh[]; outlines?: readonly THREE.Mesh[]; parts?: Record<string, THREE.Object3D> }): void {
  if (rig.skinned) {
    undress(rig as HeroRig);
    // An authored hero instance (render/heroAssets.ts): its geometry and palette belong to the shared template,
    // which outlives every instance; the instance owns its materials and its skeleton (and the bone texture).
    for (const s of new Set(rig.skinned.map((m) => m.skeleton))) s.dispose();
    for (const m of rig.materials) m.dispose();
    // Your Echo's edge has a light of its own, and its core is a mesh of its own.
    for (const o of rig.outlines ?? []) (o.material as THREE.Material).dispose();
    (rig.parts?.core as THREE.Mesh | undefined)?.geometry.dispose();
    return;
  }
  disposeTree(rig.root, SHARED_MODEL_MATERIALS);
  for (const m of rig.materials) m.dispose();
}

const NONE: ReadonlySet<THREE.Material> = new Set();
/** Materials shared by every model at module level: never disposed with a rig. */
const SHARED_MODEL_MATERIALS: ReadonlySet<THREE.Material> = new Set([ENEMY_OUTLINE]);
