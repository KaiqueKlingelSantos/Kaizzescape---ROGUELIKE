import * as THREE from 'three';
import { ACTOR_LOOK } from '../data/artDirection';
import { CHARACTER_BY_ID } from '../data/characters';
import { EXPRESSIONS, HERO_ASSETS, HERO_PORTRAIT } from '../data/heroAssets';
import { applyActorShader, createActorUniforms } from '../render/actorShader';
import { veilIntensity, veilTarget } from '../render/heroAnimator';
import { parseHeroTemplate } from '../render/heroAssetParse';
import { instantiateHero, setFaceShape } from '../render/heroAssets';

/**
 * Dev-only portrait renderer (served by `npm run dev` at /portrait.html, not part of the build), driven by
 * `e2e/portraits.mjs`. It renders a hero's LOD0 with the game's materials and actor shader (accent rim), in the pose,
 * expression and framing of its `portrait` entry (design guidelines §7), on a transparent background.
 *
 * Not the game's post-processing chain: its fog, grade and vignette assume an opaque scene, so the portrait uses
 * the same tone mapping (ACES) and color space on a renderer with an alpha channel instead, and no bloom.
 *
 * Query: `hero` character id. With no hero it only lists the heroes that have a portrait. For art iteration in a
 * browser, `t`, `w`, `yaw`, `center`, `height`, `expr` and `under` (light intensity) override the entry's framing.
 * Sets `window.__kzsPortraitList` (characterId + url per hero), then `window.__kzsPortrait` (a PNG data URL)
 * and `window.__kzsViewer` = 'ready' or 'error: …'.
 */
type Win = { __kzsViewer: string; __kzsPortrait: string; __kzsPortraitList: { characterId: string; url: string }[] };
const win = window as unknown as Win;
const q = new URLSearchParams(location.search);
win.__kzsPortraitList = HERO_ASSETS.entries.filter((e) => e.portrait).map((e) => ({ characterId: e.characterId, url: e.portrait!.url }));

async function render(characterId: string): Promise<void> {
  const entry = HERO_ASSETS.entries.find((e) => e.characterId === characterId);
  // Framing overrides for art iteration (see the header); the script never passes them.
  const num = (k: string) => (q.has(k) ? Number(q.get(k)) : undefined);
  const spec = entry?.portrait && {
    ...entry.portrait,
    t: num('t') ?? entry.portrait.t, weight: num('w') ?? entry.portrait.weight, yaw: num('yaw') ?? entry.portrait.yaw,
    center: num('center') ?? entry.portrait.center, height: num('height') ?? entry.portrait.height,
    expression: (q.get('expr') as typeof entry.portrait.expression | null) ?? entry.portrait.expression,
  };
  const hero = CHARACTER_BY_ID.get(characterId);
  if (!entry || !spec || !hero) throw new Error(`no portrait entry for ${characterId}`);
  const P = HERO_PORTRAIT;

  const canvas = document.createElement('canvas');
  document.body.prepend(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(P.size, P.size, false);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = P.exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const res = await fetch(`/${entry.url}`);
  if (!res.ok) throw new Error(`fetch ${entry.url}: ${res.status}`);
  const template = await parseHeroTemplate(entry, await res.arrayBuffer());
  const rig = instantiateHero(template, 0, hero.accent);
  const uniforms = createActorUniforms(hero.accent, ACTOR_LOOK.rim.playerStrength);
  for (const m of rig.materials) applyActorShader(m, uniforms);
  setFaceShape(rig, spec.expression, spec.weight);
  // A veiled hero has no face: the expression sets the veil's glow instead (pipeline doc §13.2).
  if (rig.veil && rig.eyes) {
    rig.eyes.emissiveIntensity = veilIntensity(0, veilTarget(EXPRESSIONS.indexOf(spec.expression), spec.weight), false);
  }

  const clip = rig.clips.find((c) => c.name === spec.clip);
  if (!clip) throw new Error(`no clip ${spec.clip}`);
  const mixer = new THREE.AnimationMixer(rig.body);
  const action = mixer.clipAction(clip);
  action.play();
  action.time = spec.t;
  mixer.update(0);

  const scene = new THREE.Scene();
  scene.add(rig.root);
  rig.root.updateMatrixWorld(true);

  // Camera: on a circle around the hero, `yaw` from its front (+z), level with the frame's center.
  const yaw = THREE.MathUtils.degToRad(spec.yaw);
  const distance = spec.height / 2 / Math.tan(THREE.MathUtils.degToRad(P.fov) / 2);
  const camera = new THREE.PerspectiveCamera(P.fov, 1, 0.05, distance * 4);
  camera.position.set(Math.sin(yaw) * distance, spec.center, Math.cos(yaw) * distance);
  camera.lookAt(0, spec.center, 0);
  camera.updateMatrixWorld();

  scene.add(new THREE.HemisphereLight(P.sky, P.ground, P.hemiIntensity));
  const key = new THREE.DirectionalLight(P.key.color, P.key.intensity);
  const keyDir = new THREE.Vector3(...P.key.dir).normalize().applyQuaternion(camera.quaternion);
  key.position.set(0, spec.center, 0).addScaledVector(keyDir, 5);
  key.target.position.set(0, spec.center, 0);
  scene.add(key, key.target);

  const socket = rig.root.getObjectByName(spec.lightSocket);
  if (!socket) throw new Error(`no socket ${spec.lightSocket}`);
  const under = new THREE.PointLight(hero.accent, num('under') ?? P.under.intensity, P.under.distance, P.under.decay);
  const toCamera = camera.position.clone().sub(socket.getWorldPosition(new THREE.Vector3())).normalize();
  under.position.copy(socket.getWorldPosition(new THREE.Vector3())).addScaledVector(toCamera, P.under.forward);
  scene.add(under);

  renderer.render(scene, camera);
  win.__kzsPortrait = canvas.toDataURL('image/png');
}

const id = q.get('hero');
(id ? render(id) : Promise.resolve())
  .then(() => { win.__kzsViewer = 'ready'; })
  .catch((e: unknown) => { win.__kzsViewer = `error: ${String(e)}`; console.error(e); });
