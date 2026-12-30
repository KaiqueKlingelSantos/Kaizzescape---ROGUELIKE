import * as THREE from 'three';
import { ACTOR_LOOK, biomeLook } from '../src/data/artDirection';
import { CHARACTER_BY_ID } from '../src/data/characters';
import { HERO_ASSETS } from '../src/data/heroAssets';
import { applyActorShader, createActorUniforms } from '../src/render/actorShader';
import { parseHeroTemplate } from '../src/render/heroAssetParse';
import { heroRim, instantiateHero, setBlink, setFaceShape } from '../src/render/heroAssets';
import { dress, paintWorn, parseWornFile, wornFile, type WornPiece } from '../src/render/wornGear';

/**
 * Dev-only hero viewer: one hero in the light of a floor, `?hero=kaizz`; several
 * figures side by side with `yaws=0,45,180` (degrees from facing the camera), `clip=run&t=0.3` for a pose, `faces=blink,expr_hurt` a face each, `src=/other.glb` for another file of the hero, `view=iso|front`, `at=1&tall=2.2` for the height looked at and shown, `shape=1` for black figures on white, `gear=iron_brow:rare+quick_wraps,…` what each figure wears. `document.title` becomes "ready".
 */
const q = new URLSearchParams(location.search);
const hero = CHARACTER_BY_ID.get(`char.${q.get('hero') ?? 'kaizz'}`)!;
const entry = HERO_ASSETS.entries.find((e) => e.characterId === hero.id)!;
const bytes = async (url: string) => (await fetch(url)).arrayBuffer();
const gear = (q.get('gear') ?? '').split(',').filter(Boolean).map((s) => s.split(/[+ ]/).map((p): WornPiece => { const [def, rarity] = p.split(':'); return { def: `gear.${def}`, rarity: (rarity ?? 'common') as WornPiece['rarity'] }; }));
const worn = gear.length ? await paintWorn(parseWornFile(new Uint8Array(await bytes(`/${wornFile(q.get('hero') ?? 'kaizz')}`)))) : null;
const template = await parseHeroTemplate(entry, await bytes(q.get('src') ?? `/${entry.url}`));
const look = biomeLook(q.get('biome') ?? 'biome.forgotten_forest');
const front = q.get('view') === 'front';
const yaws = (q.get('yaws') ?? '0,50,180').split(',').map(Number);
const count = yaws.length;
const gap = Number(q.get('gap') ?? 1.35), tall = Number(q.get('tall') ?? 2.3), at = Number(q.get('at') ?? 1);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = look.light.exposure;
renderer.shadowMap.enabled = true;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x3a4030);
scene.add(new THREE.HemisphereLight(look.light.sky, look.light.ground, look.light.hemiIntensity * 1.2));
const key = new THREE.DirectionalLight(look.light.key, look.light.keyIntensity);
key.position.set(...(look.light.keyOffset as [number, number, number]));
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 });
scene.add(key);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: look.materials.paving, roughness: 0.95 }));
ground.receiveShadow = true;
scene.add(ground);

const yaw = Math.PI / 4, pitch = THREE.MathUtils.degToRad(front ? 8 : 42);
const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
for (let i = 0; i < count; i++) {
  const rig = instantiateHero(template, q.get('lod') === '0' ? 0 : 1, hero.accent);
  const u = createActorUniforms(hero.accent, heroRim(rig));
  for (const m of rig.materials) applyActorShader(m, u);
  if (worn) dress(rig, worn, gear[i % gear.length], u);
  rig.root.rotation.y = yaw + THREE.MathUtils.degToRad(yaws[i % yaws.length]);
  rig.root.position.addScaledVector(right, (i - (count - 1) / 2) * gap);
  scene.add(rig.root);
  const face = (q.get('faces') ?? '').split(',')[i];
  if (face === 'blink') setBlink(rig, 1);
  else if (face) setFaceShape(rig, face, 1);
  const clip = q.get('clip');
  if (clip) {
    const mixer = new THREE.AnimationMixer(rig.body);
    const c = rig.clips.find((x) => x.name === clip);
    if (!c) throw new Error(`no clip ${clip}: ${rig.clips.map((x) => x.name).join(' ')}`);
    mixer.clipAction(c).play();
    mixer.setTime(Number(q.get('t') ?? 0) + i * Number(q.get('dt') ?? 0));
  }
}
if (q.get('shape')) {
  scene.background = new THREE.Color(0xffffff);
  scene.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0x000000 });
  ground.visible = false;
}
const h = tall, w = (h * innerWidth) / innerHeight;
const camera = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 0.1, 200);
camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(60);
camera.position.y += at;
camera.lookAt(0, at, 0);
renderer.render(scene, camera);
document.title = 'ready';
