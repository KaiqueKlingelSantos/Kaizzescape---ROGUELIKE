import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { HERO_ASSETS, type HeroAssetEntry } from '../data/heroAssets';
import { glowMat, std, track, type ModelRig } from './models';

/**
 * Authored hero models (docs/characters/CHARACTER_ASSET_PIPELINE.md §7.3 and §10). A file is parsed once into a
 * template; every use is a `SkeletonUtils.clone` of it with one LOD kept and the materials rebuilt as the game's
 * own (`std`/`glowMat`), so the actor shader, hit flash, dissolve and status overlays treat the skinned hero
 * like every other actor. Clones share geometry and the palette texture with the template, never materials.
 */
export interface HeroTemplate {
  entry: HeroAssetEntry;
  scene: THREE.Group;
  clips: THREE.AnimationClip[];
  palette: THREE.Texture | null;
}

/** A skinned hero instance: the procedural rig contract plus what the animator drives. */
export interface HeroRig extends ModelRig {
  /** Every skinned mesh of the kept LOD (one per material). */
  skinned: THREE.SkinnedMesh[];
  /** The first mesh with the face shapes (LOD0 only; the others share its weight array), or null. */
  face: THREE.SkinnedMesh | null;
  /** The eye material (its `userData.baseIntensity` is the glow the animator asks for); a veiled hero's veil. */
  eyes: THREE.MeshStandardMaterial | null;
  /** A faceless hero (entry `face: 'veil'`): the expressions drive the eye material's glow instead of a face. */
  veil?: boolean;
  clips: THREE.AnimationClip[];
}

/** Releases the template's geometry, palette and loader materials (never while an instance is alive). */
export function disposeHeroTemplate(t: HeroTemplate): void {
  t.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    (m.material as THREE.Material).dispose();
  });
  t.palette?.dispose();
}

/** One instance with LOD `lod` kept and the materials rebuilt for the hero's accent color. */
export function instantiateHero(t: HeroTemplate, lod: 0 | 1, accent: number): HeroRig {
  const hero = t.entry.hero;
  const scene = SkeletonUtils.clone(t.scene) as THREE.Group;
  const drop = scene.getObjectByName(`${hero}_lod${lod === 0 ? 1 : 0}`);
  drop?.removeFromParent();

  const root = new THREE.Group();
  root.add(scene);
  const r: HeroRig = {
    root, body: scene, materials: [], glow: [], parts: {}, outlines: [], top: t.entry.top,
    skinned: [], face: null, eyes: null, clips: t.clips, veil: t.entry.face === 'veil',
  };
  const A = HERO_ASSETS;
  const body = std(0xffffff, { map: t.palette, roughness: A.bodyRoughness, flatShading: false });
  const glow = glowMat(accent, A.accentIntensity);
  glow.flatShading = false;
  const eyes = std(new THREE.Color(accent).multiplyScalar(0.3).getHex(), {
    emissive: new THREE.Color(accent), emissiveIntensity: A.eyesRest, roughness: 0.3, flatShading: false,
  });
  track(r, body, glow, eyes);
  r.glow.push(glow);
  r.eyes = eyes;

  scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const name = (m.material as THREE.Material).name;
    m.material = name === `${hero}_accent` ? glow : name === `${hero}_eyes` ? eyes : body;
    // The bind-pose bounds do not follow the bones; the camera always frames the hero anyway.
    m.frustumCulled = false;
    m.castShadow = true;
    r.skinned.push(m);
    if (m.morphTargetDictionary && 'blink' in m.morphTargetDictionary && m.morphTargetInfluences) {
      // Every primitive of the face LOD carries the same shapes: they share one weight array, so one write
      // moves the skin, the lash lines and the irises together. The face rests neutral whatever default
      // weights the file carries; the animator drives every shape.
      if (r.face) m.morphTargetInfluences = r.face.morphTargetInfluences;
      else {
        r.face = m;
        m.morphTargetInfluences.fill(0);
      }
    }
  });
  shareSkeleton(r.skinned);
  const handL = scene.getObjectByName('socket_hand_L');
  const handR = scene.getObjectByName('socket_hand_R');
  if (handL) r.parts.handL = handL;
  if (handR) r.parts.handR = handR;
  return r;
}

/**
 * The loader gives each primitive of a skinned node its own skeleton over the same bones, and `SkeletonUtils.clone`
 * keeps them apart: three bone textures uploaded per hero per frame. Primitives with the same bones and inverse
 * bind matrices are bound to the first one's skeleton instead (one upload per frame).
 */
function shareSkeleton(meshes: readonly THREE.SkinnedMesh[]): void {
  const first = meshes[0]?.skeleton;
  if (!first) return;
  for (const m of meshes) {
    const s = m.skeleton;
    if (s === first || s.bones.length !== first.bones.length) continue;
    const same = s.bones.every((b, i) => b === first.bones[i] && s.boneInverses[i].equals(first.boneInverses[i]));
    if (same) m.bind(first, m.bindMatrix);
  }
}

/** Sets a face shape weight (0–1) on the instance; unknown names are ignored (LOD1 has none). */
export function setFaceShape(r: HeroRig, name: string, weight: number): void {
  const f = r.face;
  if (!f?.morphTargetDictionary || !f.morphTargetInfluences) return;
  const i = f.morphTargetDictionary[name];
  if (i !== undefined) f.morphTargetInfluences[i] = weight;
}

/**
 * Lid closure 0–1 through the two blink shapes: 0–0.5 blends rest -> `blink_half`, 0.5–1 `blink_half` -> `blink`,
 * so the lid travels over the eye instead of cutting through it.
 */
export function setBlink(r: HeroRig, amount: number): void {
  const t = Math.min(1, Math.max(0, amount));
  setFaceShape(r, 'blink_half', t <= 0.5 ? t * 2 : 2 - t * 2);
  setFaceShape(r, 'blink', t <= 0.5 ? 0 : t * 2 - 1);
}
