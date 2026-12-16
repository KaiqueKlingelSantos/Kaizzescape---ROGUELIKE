import * as THREE from 'three';
import { FACE_SHAPES, HERO_ASSET_BY_CHARACTER, HERO_CLIPS, SOCKETS } from '../src/data/heroAssets';
import type { HeroTemplate } from '../src/render/heroAssets';

/**
 * A small stand-in for a parsed hero file, shaped like GLTFLoader's output for `kaizz.glb`: a skeleton with the
 * hand sockets, two LOD nodes of three skinned primitives each (body, accent, eyes; one skin per primitive), face
 * shapes on LOD0 only, and the 12 clips (a hips rotation each). Test-only: GLTFLoader's texture path needs a browser.
 */
export function fakeHeroTemplate(): HeroTemplate {
  const entry = HERO_ASSET_BY_CHARACTER.get('char.kaizz')!;
  const scene = new THREE.Group();
  const hips = new THREE.Bone();
  hips.name = 'hips';
  scene.add(hips);
  for (const s of SOCKETS) {
    const b = new THREE.Bone();
    b.name = s;
    hips.add(b);
  }
  const bones: THREE.Bone[] = [];
  hips.traverse((o) => { if ((o as THREE.Bone).isBone) bones.push(o as THREE.Bone); });
  scene.updateMatrixWorld(true);
  for (const lod of [0, 1]) {
    const node = new THREE.Group();
    node.name = `${entry.hero}_lod${lod}`;
    scene.add(node);
    for (const part of ['body', 'accent', 'eyes']) {
      const g = new THREE.BoxGeometry(0.3, 1, 0.3);
      const n = g.attributes.position.count;
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => (i % 4 === 0 ? 1 : 0)), 4));
      if (lod === 0) {
        g.morphAttributes.position = FACE_SHAPES.map((name) => {
          const a = new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3);
          a.name = name;
          return a;
        });
      }
      const mat = new THREE.MeshStandardMaterial();
      mat.name = `${entry.hero}_${part}`;
      const m = new THREE.SkinnedMesh(g, mat);
      if (lod === 0) m.updateMorphTargets();
      node.add(m);
      m.bind(new THREE.Skeleton(bones), m.matrixWorld);
    }
  }
  const q1 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.4).toArray();
  const clips = HERO_CLIPS.map((c) => new THREE.AnimationClip(c.name, c.length, [
    new THREE.QuaternionKeyframeTrack('hips.quaternion', [0, c.length], [0, 0, 0, 1, ...q1]),
  ]));
  return { entry, scene, clips, palette: null };
}
