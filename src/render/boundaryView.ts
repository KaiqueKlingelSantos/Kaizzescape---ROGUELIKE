import * as THREE from 'three';
import { applyAir } from './surfaceShader';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BiomeBoundary, BoundaryKind, BoundaryPart } from '../data/boundary';
import type { BoundaryPlan } from './boundary';

/**
 * World boundary view (docs/world/WORLD_BOUNDARY_SYSTEM.md §2): one instanced draw per boundary kind. Each kind's
 * parts are merged into one vertex-colored geometry; instances carry position, turn, lean, scale and a brightness
 * shade. Static, no shadows, no collision; the level's chunk culler takes them over like every large static mesh.
 */
const BLOB_DETAIL_SIZE = 1.5;
/** Geometry level: 0 full, 1 light (Low preset): 20-face blobs, cones and cylinders at most 5 sides. */
export type BoundaryLod = 0 | 1;
const LOW_SIDES = 5;

function partGeometry(p: BoundaryPart, lod: BoundaryLod): THREE.BufferGeometry {
  const [w, h, d] = p.size;
  let g: THREE.BufferGeometry;
  const sides = lod === 1 ? Math.min(p.sides ?? 7, LOW_SIDES) : (p.sides ?? 7);
  if (p.prim === 'cone') g = new THREE.ConeGeometry(0.5, 1, sides, 1, true).scale(w, h, d);
  else if (p.prim === 'cyl') g = new THREE.CylinderGeometry(0.5, 0.5, 1, sides, 1, false).scale(w, h, d);
  else if (p.prim === 'blob') g = new THREE.IcosahedronGeometry(0.5, lod === 0 && Math.max(w, h, d) >= BLOB_DETAIL_SIZE ? 1 : 0).scale(w, h, d);
  else g = new THREE.BoxGeometry(w, h, d);
  if (p.rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(p.rot[0], p.rot[1], p.rot[2])));
  g.translate(p.at[0], p.at[1], p.at[2]);
  const flat = g.index ? g.toNonIndexed() : g;
  if (flat !== g) g.dispose();
  flat.deleteAttribute('uv');
  flat.deleteAttribute('normal');
  const color = new THREE.Color(p.color);
  const n = flat.getAttribute('position').count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colors.set([color.r, color.g, color.b], i * 3);
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return flat;
}

/** The merged, vertex-colored geometry of one kind at scale 1 (flat-shaded: normals come from the faces). */
export function kindGeometry(kind: BoundaryKind, lod: BoundaryLod = 0): THREE.BufferGeometry {
  const parts = kind.parts.map((p) => partGeometry(p, lod));
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error(`boundary kind ${kind.id}: parts did not merge`);
  merged.computeVertexNormals();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/** One InstancedMesh per kind that has pieces, named `level.boundary.<kind id>`. `sculpted`: a kit's own geometry by kind id (render/kits), lit on its shaded side by `air` (SurfaceLook.air). */
export function buildBoundaryMeshes(plan: BoundaryPlan, kit: BiomeBoundary, lod: BoundaryLod = 0, sculpted: Record<string, (fine: boolean) => THREE.BufferGeometry> = {}, air = 0): THREE.InstancedMesh[] {
  const out: THREE.InstancedMesh[] = [];
  const base = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, flatShading: true });
  let baseUsed = false;
  let smooth: THREE.MeshStandardMaterial | null = null;
  const dummy = new THREE.Object3D();
  const shade = new THREE.Color();
  kit.kinds.forEach((kind, k) => {
    const list = plan.pieces[k];
    if (list.length === 0) return;
    const own = sculpted[kind.id] as ((fine: boolean) => THREE.BufferGeometry) | undefined;
    const mat = kind.glow
      ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, flatShading: true, emissive: new THREE.Color(kind.glow.color), emissiveIntensity: kind.glow.intensity })
      : own ? (smooth ??= applyAir(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), air)) : base;
    if (mat === base) baseUsed = true;
    const mesh = new THREE.InstancedMesh(own ? own(lod === 0) : kindGeometry(kind, lod), mat, list.length);
    mesh.name = `level.boundary.${kind.id}`;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    list.forEach((p, i) => {
      dummy.position.set(p.x, p.base, p.y);
      dummy.rotation.set(p.tiltX, p.rot, p.tiltZ, 'YXZ');
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, shade.setScalar(p.shade * kit.tone));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    out.push(mesh);
  });
  if (!baseUsed) base.dispose();
  return out;
}
