import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { HeroAssetEntry } from '../data/heroAssets';
import type { HeroTemplate } from './heroAssets';

/**
 * Parses a validated hero file into a template (CHARACTER_ASSET_PIPELINE.md §10). Kept apart from
 * `heroAssets.ts` so the glTF loader ships in its own chunk, loaded with the first hero file instead of at boot.
 */
export async function parseHeroTemplate(entry: HeroAssetEntry, data: ArrayBuffer): Promise<HeroTemplate> {
  const gltf = await new GLTFLoader().parseAsync(data, '');
  let palette: THREE.Texture | null = null;
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (!palette && mat.map) palette = mat.map;
  });
  if (entry.surface === 'sculpted') {
    const maps: { relief: THREE.Texture | null; matter: THREE.Texture | null } = { relief: null, matter: null };
    gltf.scene.traverse((o) => {
      const mat = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (!mat?.map) return;
      maps.relief ??= mat.normalMap;
      maps.matter ??= mat.roughnessMap;
    });
    // Painted pictures shrink through their smaller copies; seen aslant they keep their detail.
    for (const t of [palette, maps.relief, maps.matter] as (THREE.Texture | null)[]) if (t) t.anisotropy = 4;
    return { entry, scene: gltf.scene, clips: gltf.animations, palette, relief: maps.relief, matter: maps.matter };
  }
  if (palette) {
    const p = palette as THREE.Texture;
    // Cells are flat colors with a margin: linear filtering without mipmaps never bleeds between cells.
    p.colorSpace = THREE.SRGBColorSpace;
    p.minFilter = THREE.LinearFilter;
    p.magFilter = THREE.LinearFilter;
    p.generateMipmaps = false;
    p.needsUpdate = true;
  }
  return { entry, scene: gltf.scene, clips: gltf.animations, palette };
}

