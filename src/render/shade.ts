import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ACTOR_LOOK } from '../data/artDirection';
import { disposeTree } from './dispose';
import { instantiateHero, type HeroTemplate } from './heroAssets';
import { buildHero } from './heroes';
import type { ModelRig } from './models';

/** How far into the cast clip the arm is all the way out. */
const THROW = 0.4;

/** The shape of a model as it stands now, in one piece: positions and normals only, about its own root. */
export function frozen(rig: ModelRig): THREE.BufferGeometry {
  const at: number[] = [], v = new THREE.Vector3(), inv = new THREE.Matrix4();
  rig.root.updateMatrixWorld(true);
  inv.copy(rig.root.matrixWorld).invert();
  const outlines = new Set<THREE.Object3D>(rig.outlines);
  rig.root.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isMesh || !m.visible || outlines.has(m)) return;
    if (m.isSkinnedMesh) m.skeleton.update();
    const g = m.geometry, n = g.index ? g.index.count : g.getAttribute('position').count;
    for (let i = 0; i < n; i++) {
      m.getVertexPosition(g.index ? g.index.getX(i) : i, v).applyMatrix4(m.matrixWorld).applyMatrix4(inv);
      at.push(v.x, v.y, v.z);
    }
  });
  const loose = new THREE.BufferGeometry();
  loose.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  const g = mergeVertices(loose, 1e-3);
  loose.dispose();
  g.computeVertexNormals();
  return g;
}

/** The hero being played, still, with an arm thrown out: what the Echo raises wherever they threw from. */
export function throwingShade(t: HeroTemplate | null, heroId: string): THREE.BufferGeometry {
  const rig = t ? instantiateHero(t, 1, 0xffffff) : buildHero(heroId), clip = t?.clips.find((c) => c.name === 'cast');
  const mixer = clip ? new THREE.AnimationMixer(rig.body) : null;
  if (clip && mixer) {
    mixer.clipAction(clip).play();
    mixer.setTime(clip.duration * THROW);
  }
  rig.root.scale.setScalar(1);
  const g = frozen(rig).scale(ACTOR_LOOK.playerScale, ACTOR_LOOK.playerScale, ACTOR_LOOK.playerScale);
  mixer?.stopAllAction();
  // A clone of the file shares its geometry: only what was made here goes.
  if (t) for (const m of rig.materials) m.dispose(); else disposeTree(rig.root);
  return g;
}
