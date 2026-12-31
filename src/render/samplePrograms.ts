import * as THREE from 'three';
import type { ModelRig } from './models';

/**
 * What tells the shader programs of a model apart, as three.js does (`WebGLPrograms.getParameters`): two meshes with
 * the same line here are drawn by the same program, so the shader prewarm needs only one of them.
 */
export function programsOf(rig: ModelRig): string[] {
  const out = new Set<string>();
  rig.root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const kind = [(o as THREE.SkinnedMesh).isSkinnedMesh, (o as THREE.InstancedMesh).isInstancedMesh, mesh.receiveShadow, Object.keys(mesh.geometry.attributes).sort()].join();
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const s = m as THREE.MeshStandardMaterial;
      const maps = Object.entries(m).filter(([, v]) => (v as THREE.Texture | null)?.isTexture).map(([k]) => k);
      out.add([kind, m.type, m.side, m.transparent, m.vertexColors, s.fog, m.toneMapped, m.alphaTest > 0, m.premultipliedAlpha, m.blending === THREE.NormalBlending, s.flatShading, maps, JSON.stringify(m.defines ?? {}), m.customProgramCacheKey()].join('|'));
    }
  });
  return [...out];
}
