import * as THREE from 'three';
import type { BiomeLook } from '../data/artDirection';

/**
 * The painted thornbramble's material, shared by the hazard tiles and Thornveil's trail (they hurt alike, so they look
 * alike). The hazard's edge color lights only the thorn tips: danger reads as points, not as a red carpet.
 */
export function brambleMaterial(look: BiomeLook): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: new THREE.Color(look.materials.hazardEdge), emissiveIntensity: 0.95, roughness: 0.75 });
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= smoothstep( 0.25, 0.9, vColor.r );');
  };
  m.customProgramCacheKey = () => 'kzs-bramble';
  return m;
}
