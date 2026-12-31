import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { ACTOR_LOOK } from '../data/artDirection';
import { HERO_ASSETS, type HeroAssetEntry } from '../data/heroAssets';
import { glowMat, std, track, type ModelRig } from './models';
import { outlineShell } from './sculpt';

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
  /** The body's color: a palette of flat cells, or a sculpted hero's painted picture. */
  palette: THREE.Texture | null;
  /** A sculpted hero's relief (normals) and matter (R shade, G roughness, B metal). */
  relief?: THREE.Texture | null;
  matter?: THREE.Texture | null;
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
  /** The body wears painted relief and matter. */
  sculpted?: boolean;
  /** Share of the edge light in play, when the hero has one of his own (`HeroAssetEntry.rimPlay`). */
  rimPlay?: number;
  /** The model for close views (LOD0), not the one of play. */
  close?: boolean;
  clips: THREE.AnimationClip[];
}

/** The drawn edge light of a hero (`ACTOR_LOOK.rim`): a painted surface takes a share of it. */
export function heroRim(rig: ModelRig): number {
  const hero = rig as Partial<HeroRig>;
  return ACTOR_LOOK.rim.playerStrength * (!hero.sculpted ? 1 : hero.close ? HERO_ASSETS.sculpted.rim.close : hero.rimPlay ?? HERO_ASSETS.sculpted.rim.play);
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
  t.relief?.dispose();
  t.matter?.dispose();
  edges.get(t)?.dispose();
  edges.delete(t);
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
  const S = A.sculpted;
  r.sculpted = !!t.relief;
  r.close = lod === 0;
  r.rimPlay = t.entry.rimPlay;
  const body = std(0xffffff, r.sculpted
    ? {
        map: t.palette, normalMap: t.relief, roughnessMap: t.matter, metalnessMap: t.matter, aoMap: t.matter, aoMapIntensity: S.shade,
        normalScale: new THREE.Vector2(S.relief, S.relief), roughness: 1, metalness: S.metalness, flatShading: false,
      }
    : { map: t.palette, roughness: A.bodyRoughness, flatShading: false });
  const glow = glowMat(accent, r.sculpted ? S.accentIntensity : A.accentIntensity);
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

/** The Echo's edge: thickness (m) and light; and the dusk that the hero's own colors sink into. */
const EDGE = 0.018, EDGE_LIGHT = 0.5;
export const DUSK = 0x68648c;
/** One edge per hero file, freed with it. */
const edges = new WeakMap<HeroTemplate, THREE.BufferGeometry>();
function edgeOf(t: HeroTemplate, body: THREE.BufferGeometry): THREE.BufferGeometry {
  let g = edges.get(t);
  if (!g) {
    g = outlineShell(body, EDGE);
    for (const k of ['skinIndex', 'skinWeight']) g.setAttribute(k, body.getAttribute(k).clone());
    g.setIndex(body.index?.clone() ?? null);
    edges.set(t, g);
  }
  return g;
}

/**
 * Your Echo: the hero being played, in shadow. Same bones and clips; the colors sunk in dusk (`color` without a palette), the glow in
 * `accent`, a bright edge around the body and the core over the head.
 */
export function instantiateEcho(t: HeroTemplate, color: number, accent: number): HeroRig {
  const r = instantiateHero(t, 1, accent);
  const [body] = r.materials as THREE.MeshStandardMaterial[];
  body.color.setHex(t.palette ? DUSK : color);
  body.emissive.setHex(accent);
  body.emissiveIntensity = 0.12;
  const core = glowMat(accent, 2.5);
  // `track` notes what a material glows at rest: the body's changed.
  r.materials.length = 0;
  track(r, body, r.glow[0] as THREE.MeshStandardMaterial, r.eyes!, core);
  const of = r.skinned.find((m) => m.material === body) ?? r.skinned[0];
  const edge = new THREE.SkinnedMesh(edgeOf(t, of.geometry), new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).multiplyScalar(EDGE_LIGHT), side: THREE.BackSide }));
  edge.frustumCulled = false;
  of.parent!.add(edge);
  edge.position.copy(of.position);
  edge.quaternion.copy(of.quaternion);
  edge.scale.copy(of.scale);
  edge.bind(of.skeleton, of.bindMatrix);
  r.outlines.push(edge);
  const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), core);
  heart.position.y = r.top + 0.3;
  r.body.add(heart);
  r.parts.core = heart;
  return r;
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
